// Phase 8: CMS service (public content, articles, events, testimonial safeguarding gate, newsletter, contact inbox).
import { getPool, type QueryExecutor } from "../config/database.js";
import { DEFAULT_PUBLIC_SITE_CONTENT } from "../db/seed-data.js";
import { SOCKET_EVENTS } from "../sockets/events.js";
import type { AuthenticatedRequestUser } from "../types/index.js";
import {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../utils/errors.js";
import { logger } from "../utils/logger.js";
import { cacheService } from "./cache.service.js";
import { isMailConfigured, sendNewsletterEmail, type NewsletterContent } from "./mail.service.js";
import { notifyUsers } from "./notifications.service.js";
import { realtimeService } from "./realtime.service.js";
import { announceContactMessageChange } from "./support.service.js";

export interface CmsServiceDeps {
  query: QueryExecutor["query"];
}

let customDeps: CmsServiceDeps | null = null;

export function setCmsServiceDeps(deps: CmsServiceDeps | null): void {
  customDeps = deps;
}

function getQuery(): QueryExecutor["query"] {
  if (customDeps) return customDeps.query;
  return (text, params) => getPool().query(text, params ? [...params] : undefined);
}

/**
 * HARD SAFEGUARDING GATE (defense-in-depth mirroring PostgreSQL CHECK constraint):
 * Rejects status = 'approved' with 422 Unprocessable Entity if isMinor=true,
 * consentRecorded!=true, or verified!=true.
 */
export function assertTestimonialSafeguarding(state: {
  status: string;
  isMinor: boolean;
  consentRecorded: boolean;
  verified: boolean;
}): void {
  if (state.status !== "approved") return;

  if (state.isMinor) {
    throw new ValidationError(
      "Safeguarding violation: testimonials from minors (under 18) can NEVER be approved for public display."
    );
  }
  if (!state.consentRecorded) {
    throw new ValidationError(
      "Safeguarding violation: explicit consent must be recorded before approving a testimonial."
    );
  }
  if (!state.verified) {
    throw new ValidationError(
      "Safeguarding violation: testimonial must be verified before approval."
    );
  }
}

export async function getCmsPublicContent() {
  const query = getQuery();
  const res = await query<{ content_json: Record<string, unknown>; updated_at: string }>(
    "SELECT content_json, updated_at FROM public_site_content WHERE id = 'default'"
  );
  return (
    res.rows[0] ?? {
      content_json: DEFAULT_PUBLIC_SITE_CONTENT,
      updated_at: new Date().toISOString(),
    }
  );
}

export async function updateCmsPublicContent(
  user: AuthenticatedRequestUser,
  contentJson: Record<string, unknown>
) {
  const query = getQuery();
  const res = await query(
    `
      INSERT INTO public_site_content (id, content_json, last_edited_by)
      VALUES ('default', $1::jsonb, $2)
      ON CONFLICT (id) DO UPDATE
      SET content_json = EXCLUDED.content_json,
          last_edited_by = EXCLUDED.last_edited_by,
          updated_at = NOW()
      RETURNING id, content_json, updated_at
    `,
    [JSON.stringify(contentJson), user.id]
  );

  cacheService.invalidatePrefix("public:");
  realtimeService.broadcastInvalidation({
    rooms: ["public", "role:content_editor", "role:admin"],
    entity: "cms",
    scope: "public",
    domainEvent: SOCKET_EVENTS.CMS_UPDATED,
  });

  return res.rows[0];
}

// --- Articles ---
export async function listCmsArticles() {
  const query = getQuery();
  const res = await query("SELECT * FROM articles ORDER BY updated_at DESC LIMIT 200");
  return res.rows;
}

export async function createCmsArticle(
  user: AuthenticatedRequestUser,
  input: Record<string, unknown>
) {
  const query = getQuery();
  const res = await query<{ id: string }>(
    `
      INSERT INTO articles (
        slug, title, excerpt, body, category, cover_media_id,
        author_id, author_public_title, status, publish_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING *
    `,
    [
      input.slug,
      input.title,
      input.excerpt,
      input.body,
      input.category,
      input.coverMediaId ?? null,
      user.id,
      input.authorPublicTitle ?? "Songa Editorial Team",
      input.status ?? "draft",
      input.publishAt ?? null,
    ]
  );

  cacheService.invalidatePrefix("public:");
  realtimeService.broadcastInvalidation({
    rooms: ["public", "role:content_editor", "role:admin"],
    entity: "cms",
    scope: "public",
    ids: res.rows[0]?.id ? [res.rows[0].id] : undefined,
    domainEvent: SOCKET_EVENTS.CMS_UPDATED,
  });

  return res.rows[0];
}

export async function updateCmsArticle(
  articleId: string,
  patch: Record<string, unknown>
) {
  const query = getQuery();
  const res = await query(
    `
      UPDATE articles
      SET title = COALESCE($1, title),
          excerpt = COALESCE($2, excerpt),
          body = COALESCE($3, body),
          category = COALESCE($4, category),
          cover_media_id = COALESCE($5, cover_media_id),
          status = COALESCE($6, status),
          publish_at = COALESCE($7, publish_at),
          updated_at = NOW()
      WHERE id = $8
      RETURNING *
    `,
    [
      patch.title ?? null,
      patch.excerpt ?? null,
      patch.body ?? null,
      patch.category ?? null,
      patch.coverMediaId ?? null,
      patch.status ?? null,
      patch.publishAt ?? null,
      articleId,
    ]
  );
  if (res.rows.length === 0) throw new NotFoundError("Article not found");

  cacheService.invalidatePrefix("public:");
  realtimeService.broadcastInvalidation({
    rooms: ["public", "role:content_editor", "role:admin"],
    entity: "cms",
    scope: "public",
    ids: [articleId],
    domainEvent: SOCKET_EVENTS.CMS_UPDATED,
  });

  return res.rows[0];
}

export async function deleteCmsArticle(articleId: string) {
  const query = getQuery();
  const res = await query("DELETE FROM articles WHERE id = $1 RETURNING id", [articleId]);
  if (res.rows.length === 0) throw new NotFoundError("Article not found");
  cacheService.invalidatePrefix("public:");
  return { deleted: true };
}

// --- Events ---
export async function listCmsEvents() {
  const query = getQuery();
  const res = await query(
    `
      SELECT e.*, COUNT(r.id)::int AS registrations_count
      FROM events e
      LEFT JOIN event_registrations r ON r.event_id = e.id
      GROUP BY e.id
      ORDER BY e.date DESC
      LIMIT 200
    `
  );
  return res.rows;
}

async function resolveEventCoverMediaId(
  query: QueryExecutor["query"],
  userId: string,
  title: string,
  coverMediaId: unknown,
  coverImageUrl: unknown
): Promise<string | null> {
  if (typeof coverMediaId === "string" && coverMediaId.trim()) {
    return coverMediaId.trim();
  }
  if (typeof coverImageUrl === "string" && coverImageUrl.trim()) {
    const url = coverImageUrl.trim();
    const mimeMatch = /^data:(image\/[a-zA-Z0-9.+-]+);base64,/.exec(url);
    const mimeType = mimeMatch?.[1] ?? "image/jpeg";
    const key = `events/flyer-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const mediaRes = await query<{ id: string }>(
      `
        INSERT INTO media_items (
          file_name, s3_bucket, s3_key, url, alt, category, size_bytes, mime_type,
          source, uploaded_by
        )
        VALUES ($1, $2, $3, $4, $5, 'events', $6, $7, 'songa', $8)
        RETURNING id
      `,
      [
        `${title.slice(0, 80) || "event-flyer"}.jpg`,
        "inline-media",
        key,
        url,
        title.trim() || "Event cover flyer",
        url.length,
        mimeType,
        userId,
      ]
    );
    return mediaRes.rows[0]?.id ?? null;
  }
  return null;
}

/** Coordinators may only touch events that belong to a program they are assigned to. */
function assertEventProgram(user: AuthenticatedRequestUser, programId: unknown): void {
  if (user.role !== "coordinator") return;
  if (typeof programId !== "string" || !user.assignedProgramIds.includes(programId)) {
    throw new ForbiddenError("You can only manage events for your own program");
  }
}

function assertEventTimes(startTime: unknown, endTime: unknown): void {
  const clock = (time: unknown) => String(time ?? "").padStart(5, "0").slice(0, 5);
  if (clock(endTime) <= clock(startTime)) {
    throw new ValidationError("The end time must be after the start time");
  }
}

async function getEventOrThrow(eventId: string) {
  const res = await getQuery()<{
    program_id: string | null;
    start_time: string;
    end_time: string;
  }>("SELECT program_id, start_time, end_time FROM events WHERE id = $1", [eventId]);
  const event = res.rows[0];
  if (!event) throw new NotFoundError("Event not found");
  return event;
}

export async function createCmsEvent(
  user: AuthenticatedRequestUser,
  input: Record<string, unknown>
) {
  const query = getQuery();
  const resolvedProgramId =
    input.programId ??
    (user.role === "coordinator" ? user.assignedProgramIds[0] ?? null : null);
  assertEventProgram(user, resolvedProgramId);
  assertEventTimes(input.startTime, input.endTime);
  const coverMediaId = await resolveEventCoverMediaId(
    query,
    user.id,
    String(input.title ?? "Event flyer"),
    input.coverMediaId,
    input.coverImageUrl
  );

  const res = await query<{ id: string }>(
    `
      INSERT INTO events (
        slug, title, category, description, date, start_time, end_time,
        location, mode, capacity, status, program_id, cover_media_id
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      RETURNING *
    `,
    [
      input.slug,
      input.title,
      input.category,
      input.description,
      input.date,
      input.startTime,
      input.endTime,
      input.location,
      input.mode ?? "in_person",
      input.capacity ?? null,
      input.status ?? "upcoming",
      resolvedProgramId,
      coverMediaId,
    ]
  );

  cacheService.invalidatePrefix("public:");
  cacheService.invalidatePrefix("coordinator:");
  realtimeService.broadcastInvalidation({
    rooms: ["public", "role:content_editor", "role:coordinator", "role:admin"],
    entity: "events",
    scope: "public",
    ids: res.rows[0]?.id ? [res.rows[0].id] : undefined,
    domainEvent: SOCKET_EVENTS.EVENT_UPDATED,
  });

  return res.rows[0];
}

export async function updateCmsEvent(
  user: AuthenticatedRequestUser,
  eventId: string,
  patch: Record<string, unknown>
) {
  const query = getQuery();
  const current = await getEventOrThrow(eventId);
  assertEventProgram(user, current.program_id);
  if (patch.programId) assertEventProgram(user, patch.programId);
  if (patch.startTime || patch.endTime) {
    assertEventTimes(patch.startTime ?? current.start_time, patch.endTime ?? current.end_time);
  }
  const coverMediaId = await resolveEventCoverMediaId(
    query,
    user.id,
    String(patch.title ?? "Event flyer"),
    patch.coverMediaId,
    patch.coverImageUrl
  );

  const res = await query(
    `
      UPDATE events
      SET title = COALESCE($1, title),
          category = COALESCE($2, category),
          description = COALESCE($3, description),
          date = COALESCE($4, date),
          start_time = COALESCE($5, start_time),
          end_time = COALESCE($6, end_time),
          location = COALESCE($7, location),
          mode = COALESCE($8, mode),
          capacity = COALESCE($9, capacity),
          status = COALESCE($10, status),
          program_id = COALESCE($11, program_id),
          cover_media_id = COALESCE($12, cover_media_id),
          updated_at = NOW()
      WHERE id = $13
      RETURNING *
    `,
    [
      patch.title ?? null,
      patch.category ?? null,
      patch.description ?? null,
      patch.date ?? null,
      patch.startTime ?? null,
      patch.endTime ?? null,
      patch.location ?? null,
      patch.mode ?? null,
      patch.capacity ?? null,
      patch.status ?? null,
      patch.programId ?? null,
      coverMediaId,
      eventId,
    ]
  );
  if (res.rows.length === 0) throw new NotFoundError("Event not found");

  cacheService.invalidatePrefix("public:");
  cacheService.invalidatePrefix("coordinator:");
  realtimeService.broadcastInvalidation({
    rooms: ["public", "role:content_editor", "role:coordinator", "role:admin"],
    entity: "events",
    scope: "public",
    ids: [eventId],
    domainEvent: SOCKET_EVENTS.EVENT_UPDATED,
  });

  return res.rows[0];
}

export async function deleteCmsEvent(eventId: string) {
  const query = getQuery();
  const res = await query("DELETE FROM events WHERE id = $1 RETURNING id", [eventId]);
  if (res.rows.length === 0) throw new NotFoundError("Event not found");
  cacheService.invalidatePrefix("public:");
  cacheService.invalidatePrefix("coordinator:");
  realtimeService.broadcastInvalidation({
    rooms: ["public", "role:content_editor", "role:coordinator", "role:admin"],
    entity: "events",
    scope: "public",
    ids: [eventId],
    domainEvent: SOCKET_EVENTS.EVENT_UPDATED,
  });
  return { deleted: true };
}

export async function listEventRegistrations(
  user: AuthenticatedRequestUser,
  eventId: string
) {
  const query = getQuery();
  if (user.role === "coordinator") {
    assertEventProgram(user, (await getEventOrThrow(eventId)).program_id);
  }
  const res = await query(
    `
      SELECT id, event_id, user_id, name, email, phone, created_at
      FROM event_registrations
      WHERE event_id = $1
      ORDER BY created_at DESC
    `,
    [eventId]
  );
  return res.rows;
}

// --- Testimonials (with HARD SAFEGUARDING GATE) ---
export async function listCmsTestimonials() {
  const query = getQuery();
  const res = await query("SELECT * FROM testimonials ORDER BY created_at DESC LIMIT 200");
  return res.rows;
}

export async function createCmsTestimonial(input: {
  personName: string;
  role?: string;
  quote: string;
  programId?: string;
  consentRecorded: boolean;
  verified: boolean;
  isMinor: boolean;
  status: "pending" | "approved" | "hidden";
}) {
  assertTestimonialSafeguarding(input);
  const query = getQuery();
  const res = await query(
    `
      INSERT INTO testimonials (
        person_name, role, quote, program_id, consent_recorded, verified, is_minor, status
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *
    `,
    [
      input.personName,
      input.role ?? null,
      input.quote,
      input.programId ?? null,
      input.consentRecorded,
      input.verified,
      input.isMinor,
      input.status,
    ]
  );
  cacheService.invalidatePrefix("public:");
  return res.rows[0];
}

export async function updateCmsTestimonial(
  testimonialId: string,
  patch: {
    personName?: string;
    role?: string;
    quote?: string;
    consentRecorded?: boolean;
    verified?: boolean;
    isMinor?: boolean;
    status?: "pending" | "approved" | "hidden";
  }
) {
  const query = getQuery();
  const existingRes = await query<{
    id: string;
    status: string;
    is_minor: boolean;
    consent_recorded: boolean;
    verified: boolean;
  }>(
    "SELECT id, status, is_minor, consent_recorded, verified FROM testimonials WHERE id = $1",
    [testimonialId]
  );
  const current = existingRes.rows[0];
  if (!current) throw new NotFoundError("Testimonial not found");

  const nextState = {
    status: patch.status ?? current.status,
    isMinor: patch.isMinor ?? current.is_minor,
    consentRecorded: patch.consentRecorded ?? current.consent_recorded,
    verified: patch.verified ?? current.verified,
  };
  assertTestimonialSafeguarding(nextState);

  const updated = await query(
    `
      UPDATE testimonials
      SET person_name = COALESCE($1, person_name),
          role = COALESCE($2, role),
          quote = COALESCE($3, quote),
          consent_recorded = $4,
          verified = $5,
          is_minor = $6,
          status = $7,
          updated_at = NOW()
      WHERE id = $8
      RETURNING *
    `,
    [
      patch.personName ?? null,
      patch.role ?? null,
      patch.quote ?? null,
      nextState.consentRecorded,
      nextState.verified,
      nextState.isMinor,
      nextState.status,
      current.id,
    ]
  );

  cacheService.invalidatePrefix("public:");
  realtimeService.broadcastInvalidation({
    rooms: ["public", "role:content_editor", "role:admin"],
    entity: "cms",
    scope: "public",
    ids: [current.id],
    domainEvent: SOCKET_EVENTS.CMS_UPDATED,
  });

  return updated.rows[0];
}

export async function deleteCmsTestimonial(testimonialId: string) {
  const query = getQuery();
  const res = await query("DELETE FROM testimonials WHERE id = $1 RETURNING id", [
    testimonialId,
  ]);
  if (res.rows.length === 0) throw new NotFoundError("Testimonial not found");
  cacheService.invalidatePrefix("public:");
  return { deleted: true };
}

// --- Newsletter & Contact Inbox ---
export async function listNewsletterSubscribers() {
  const query = getQuery();
  const res = await query(
    "SELECT * FROM newsletter_subscribers ORDER BY created_at DESC LIMIT 500"
  );
  return res.rows;
}

export async function unsubscribeNewsletterSubscriber(subscriberId: string) {
  const query = getQuery();
  const res = await query(
    `
      UPDATE newsletter_subscribers
      SET status = 'unsubscribed', unsubscribed_at = NOW()
      WHERE id = $1
      RETURNING *
    `,
    [subscriberId]
  );
  if (res.rows.length === 0) throw new NotFoundError("Subscriber not found");
  return res.rows[0];
}

const NEWSLETTER_BATCH = 5;
/** One newsletter at a time, so a second click never sends it twice. */
let newsletterSending = false;

/** Starts sending and returns at once; the sender gets a notification with the result. */
export async function sendNewsletterCampaign(
  user: AuthenticatedRequestUser,
  input: NewsletterContent
) {
  if (!isMailConfigured()) {
    throw new AppError(
      "Email is not set up yet, so the newsletter was not sent.",
      503,
      "MAIL_NOT_CONFIGURED"
    );
  }
  if (newsletterSending) {
    throw new ConflictError("A newsletter is being sent now. Please wait until it is finished.");
  }
  newsletterSending = true;
  try {
    const query = getQuery();
    const res = await query<{ id: string; email: string }>(
      "SELECT id, email FROM newsletter_subscribers WHERE status = 'subscribed' ORDER BY created_at"
    );
    if (res.rows.length === 0) throw new ValidationError("There are no active subscribers yet.");
    await logNewsletter(
      user.id,
      "newsletter_sending",
      `Started sending '${input.subject}' to ${res.rows.length} subscribers`,
      "success"
    );
    void deliverNewsletter(user.id, input, res.rows)
      .catch((err) => logger.error({ err }, "Newsletter sending stopped"))
      .finally(() => {
        newsletterSending = false;
      });
    return { queued: true, subject: input.subject, recipientCount: res.rows.length };
  } catch (err) {
    newsletterSending = false;
    throw err;
  }
}

async function deliverNewsletter(
  senderId: string,
  input: NewsletterContent,
  subscribers: Array<{ id: string; email: string }>
): Promise<void> {
  let sent = 0;
  for (let i = 0; i < subscribers.length; i += NEWSLETTER_BATCH) {
    const results = await Promise.all(
      subscribers
        .slice(i, i + NEWSLETTER_BATCH)
        .map((s) => sendNewsletterEmail({ ...input, to: s.email, subscriberId: s.id }))
    );
    sent += results.filter(Boolean).length;
  }
  const failed = subscribers.length - sent;
  const summary = `'${input.subject}' was sent to ${sent} of ${subscribers.length} subscribers`;
  await logNewsletter(senderId, "newsletter_sent", summary, failed ? "failed" : "success");
  await notifyUsers(getQuery(), [senderId], {
    title: failed ? "Newsletter sent, with some failures" : "Newsletter sent",
    body: failed ? `${summary}. ${failed} could not be delivered.` : `${summary}.`,
    category: "system",
    link: "/content/newsletter",
  });
}

async function logNewsletter(
  userId: string,
  action: string,
  description: string,
  status: "success" | "failed"
): Promise<void> {
  await getQuery()(
    `
      INSERT INTO audit_logs (user_id, action, module, description, status)
      VALUES ($1, $2, 'newsletter', $3, $4)
    `,
    [userId, action, description, status]
  );
}

export async function listContactMessages() {
  const query = getQuery();
  const res = await query(
    "SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT 200"
  );
  return res.rows;
}

export async function updateContactMessage(
  messageId: string,
  patch: { status?: string; assignedTo?: string | null; internalNotes?: string }
) {
  const query = getQuery();
  const res = await query(
    `
      UPDATE contact_messages
      SET status = COALESCE($1, status),
          assigned_to = COALESCE($2, assigned_to),
          internal_notes = COALESCE($3, internal_notes),
          updated_at = NOW()
      WHERE id = $4
      RETURNING *
    `,
    [patch.status ?? null, patch.assignedTo ?? null, patch.internalNotes ?? null, messageId]
  );
  const updated = res.rows[0];
  if (!updated) throw new NotFoundError("Contact message not found");
  await announceContactMessageChange(updated);
  return updated;
}
