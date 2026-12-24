// Help requests from signed-in learners and the answers of the Songa team.
// A request is a contact message with the topic "Support". Everything written after it travels
// as direct messages whose subject starts with the request's reference.
import { SOCKET_EVENTS } from "../sockets/events.js";
import type { AuthenticatedRequestUser } from "../types/index.js";
import { ConflictError, NotFoundError, ValidationError } from "../utils/errors.js";
import { toIsoText } from "../utils/dates.js";
import { getDeps, sendDirectMessage } from "./learning.service.js";
import { notifyUsers } from "./notifications.service.js";
import { realtimeService } from "./realtime.service.js";

interface TicketRow extends Record<string, unknown> {
  id: string;
  email: string;
  name: string;
  subject: string;
  message: string;
  status: "new" | "in_progress" | "replied" | "closed";
  created_at: string | Date;
  updated_at: string | Date;
}

interface ReplyRow extends Record<string, unknown> {
  id: string;
  ref: string;
  sender_id: string;
  recipient_id: string;
  body: string;
  created_at: string | Date;
  sender_name: string;
}

const TICKET_COLUMNS =
  "id, email, name, subject, message, status::text AS status, created_at, updated_at";
const REF_SQL = "SUBSTRING(dm.subject FROM '^Support request ([0-9A-F]{8})')";

const ticketRef = (id: string) => id.slice(0, 8).toUpperCase();
const ticketSubject = (t: TicketRow) =>
  `Support request ${ticketRef(t.id)}: ${t.subject}`.slice(0, 240);
const learnerLink = (id: string) => `/applicant/support?request=${id}`;

/** Every message about support that this learner sent or received, oldest first. */
async function listReplies(learnerId: string): Promise<ReplyRow[]> {
  const res = await getDeps().query<ReplyRow>(
    `
      SELECT dm.id, ${REF_SQL} AS ref, dm.sender_id, dm.recipient_id, dm.body, dm.created_at,
             CONCAT(u.first_name, ' ', u.last_name) AS sender_name
      FROM direct_messages dm
      INNER JOIN users u ON u.id = dm.sender_id
      WHERE (dm.sender_id = $1 OR dm.recipient_id = $1) AND ${REF_SQL} IS NOT NULL
      ORDER BY dm.created_at ASC
    `,
    [learnerId]
  );
  return res.rows;
}

function toTicket(ticket: TicketRow, learnerId: string | null, replies: ReplyRow[]) {
  return {
    id: ticket.id,
    reference: ticketRef(ticket.id),
    subject: ticket.subject,
    message: ticket.message,
    status: ticket.status,
    createdAt: toIsoText(ticket.created_at),
    updatedAt: toIsoText(ticket.updated_at),
    replies: replies
      .filter((r) => r.ref === ticketRef(ticket.id))
      .map((r) => ({
        id: r.id,
        fromLearner: r.sender_id === learnerId,
        name: r.sender_name.trim(),
        body: r.body,
        createdAt: toIsoText(r.created_at),
      })),
  };
}

function tellBothSides(learnerId: string | null): void {
  realtimeService.broadcastInvalidation({
    rooms: ["role:admin", "role:super_admin", "role:content_editor"],
    entity: "cms",
    scope: "role",
    domainEvent: SOCKET_EVENTS.CMS_UPDATED,
  });
  if (learnerId) {
    realtimeService.broadcastInvalidation({
      rooms: [`user:${learnerId}`],
      entity: "support",
      scope: "user",
    });
  }
}

export async function createSupportTicket(
  user: AuthenticatedRequestUser,
  input: { subject: string; message: string }
) {
  const { query } = getDeps();
  const userRes = await query<{ first_name: string; last_name: string; phone: string | null }>(
    "SELECT first_name, last_name, phone FROM users WHERE id = $1",
    [user.id]
  );
  const me = userRes.rows[0];
  const name = me ? `${me.first_name} ${me.last_name}`.trim() : user.email;

  const res = await query<{ id: string }>(
    `
      INSERT INTO contact_messages (name, email, phone, subject, message, topic, status)
      VALUES ($1, $2, $3, $4, $5, 'Support', 'new')
      RETURNING id
    `,
    [name, user.email, me?.phone ?? null, input.subject, input.message]
  );

  const team = await query<{ id: string; role: string }>(
    "SELECT id, role::text AS role FROM users WHERE role IN ('admin', 'super_admin') AND status = 'active'"
  );
  for (const [role, link] of [
    ["admin", "/admin/messages"],
    ["super_admin", "/super-admin/messages"],
  ] as const) {
    await notifyUsers(
      query,
      team.rows.filter((r) => r.role === role).map((r) => r.id),
      {
        title: `${name} needs help`,
        body: input.subject,
        category: "Support",
        link: `${link}?request=${res.rows[0]?.id ?? ""}`,
      }
    );
  }
  tellBothSides(user.id);

  return { ticketId: res.rows[0]?.id, status: "new" as const };
}

export async function listMySupportTickets(user: AuthenticatedRequestUser) {
  const [tickets, replies] = await Promise.all([
    getDeps().query<TicketRow>(
      `
        SELECT ${TICKET_COLUMNS} FROM contact_messages
        WHERE topic = 'Support' AND LOWER(email) = LOWER($1)
        ORDER BY created_at DESC
        LIMIT 100
      `,
      [user.email]
    ),
    listReplies(user.id),
  ]);
  return tickets.rows.map((t) => toTicket(t, user.id, replies));
}

async function getMyTicket(user: AuthenticatedRequestUser, id: string): Promise<TicketRow> {
  const res = await getDeps().query<TicketRow>(
    `SELECT ${TICKET_COLUMNS} FROM contact_messages
     WHERE id = $1 AND topic = 'Support' AND LOWER(email) = LOWER($2)`,
    [id, user.email]
  );
  const ticket = res.rows[0];
  if (!ticket) throw new NotFoundError("Support request not found");
  return ticket;
}

async function setStatus(id: string, status: TicketRow["status"]): Promise<void> {
  await getDeps().query(
    "UPDATE contact_messages SET status = $1, updated_at = NOW() WHERE id = $2",
    [status, id]
  );
}

/** The learner writes again. It goes to the person who answered last and opens the request again. */
export async function addToMySupportTicket(
  user: AuthenticatedRequestUser,
  id: string,
  message: string
) {
  const ticket = await getMyTicket(user, id);
  const lastAnswer = (await listReplies(user.id))
    .filter((r) => r.ref === ticketRef(id) && r.sender_id !== user.id)
    .at(-1);
  if (!lastAnswer) {
    throw new ConflictError("We have not answered yet. You can write more after our first answer.");
  }
  const roleRes = await getDeps().query<{ role: string }>(
    "SELECT role::text AS role FROM users WHERE id = $1",
    [lastAnswer.sender_id]
  );
  const inbox: Record<string, string> = {
    super_admin: "/super-admin/messages",
    content_editor: "/content/messages",
  };
  await sendDirectMessage(
    user,
    { recipientId: lastAnswer.sender_id, subject: ticketSubject(ticket), body: message },
    {
      title: "New message on a help request",
      link: `${inbox[roleRes.rows[0]?.role ?? ""] ?? "/admin/messages"}?request=${id}`,
    }
  );
  await setStatus(id, "new");
  tellBothSides(user.id);
  return { status: "new" as const };
}

export async function closeMySupportTicket(user: AuthenticatedRequestUser, id: string) {
  await getMyTicket(user, id);
  await setStatus(id, "closed");
  tellBothSides(user.id);
  return { status: "closed" as const };
}

async function getTicketWithLearner(id: string) {
  const { query } = getDeps();
  const res = await query<TicketRow>(
    `SELECT ${TICKET_COLUMNS} FROM contact_messages WHERE id = $1 AND topic = 'Support'`,
    [id]
  );
  const ticket = res.rows[0];
  if (!ticket) throw new NotFoundError("Support request not found");
  const learner = await query<{ id: string }>(
    "SELECT id FROM users WHERE LOWER(email) = LOWER($1) AND status = 'active'",
    [ticket.email]
  );
  return { ticket, learnerId: learner.rows[0]?.id ?? null };
}

export async function getSupportTicketForStaff(id: string) {
  const { ticket, learnerId } = await getTicketWithLearner(id);
  const replies = learnerId ? await listReplies(learnerId) : [];
  return { ...toTicket(ticket, learnerId, replies), canAnswer: learnerId !== null };
}

export async function answerSupportTicket(
  user: AuthenticatedRequestUser,
  id: string,
  message: string
) {
  const { ticket, learnerId } = await getTicketWithLearner(id);
  if (!learnerId) {
    throw new ValidationError("This person no longer has an active account. Please answer by email.");
  }
  await sendDirectMessage(
    user,
    { recipientId: learnerId, subject: ticketSubject(ticket), body: message },
    { title: "We answered your help request", link: learnerLink(id) }
  );
  await setStatus(id, "replied");
  tellBothSides(learnerId);
  return { status: "replied" as const };
}

/** Staff changed the status of a contact message. Shows it on the learner's page at once. */
export async function announceContactMessageChange(message: {
  topic?: unknown;
  email?: unknown;
}): Promise<void> {
  let learnerId: string | null = null;
  if (message.topic === "Support") {
    const res = await getDeps().query<{ id: string }>(
      "SELECT id FROM users WHERE LOWER(email) = LOWER($1)",
      [String(message.email ?? "")]
    );
    learnerId = res.rows[0]?.id ?? null;
  }
  tellBothSides(learnerId);
}
