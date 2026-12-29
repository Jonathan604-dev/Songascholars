export interface ChatMessage {
  id: string;
  senderId: string;
  recipientId: string;
  senderName: string;
  senderRole: string;
  recipientName: string;
  recipientRole: string;
  subject: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

export interface ChatContact {
  id: string;
  name: string;
  role: string;
  label: string;
}

export interface Conversation {
  id: string;
  name: string;
  role: string;
  label: string;
  /** Oldest first. */
  messages: ChatMessage[];
  unread: number;
}

const ROLE_NAMES: Record<string, string> = {
  applicant: "Student",
  participant: "Student",
  mentor: "Teacher",
  coordinator: "Program team",
  manager: "Program team",
  content_editor: "Songa team",
  finance: "Songa team",
  admin: "Songa admin",
  super_admin: "Songa admin",
};

export function roleName(role: string): string {
  return ROLE_NAMES[role] ?? "Songa team";
}

/** "Student · Career Compass". A label that is only the role again is left out. */
export function personLine(role: string, label?: string | null): string {
  const extra = label && !(label in ROLE_NAMES) ? label : "";
  return [roleName(role), extra].filter(Boolean).join(" · ");
}

/** One conversation per person, the newest first. */
export function toConversations(
  messages: ChatMessage[],
  contacts: ChatContact[],
  myId: string
): Conversation[] {
  const labels = new Map(contacts.map((c) => [c.id, c.label]));
  const byPerson = new Map<string, Conversation>();
  const oldestFirst = [...messages].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  for (const m of oldestFirst) {
    const incoming = m.recipientId === myId;
    const id = incoming ? m.senderId : m.recipientId;
    let chat = byPerson.get(id);
    if (!chat) {
      chat = {
        id,
        name: incoming ? m.senderName : m.recipientName,
        role: incoming ? m.senderRole : m.recipientRole,
        label: labels.get(id) ?? "",
        messages: [],
        unread: 0,
      };
      byPerson.set(id, chat);
    }
    chat.messages.push(m);
    if (incoming && !m.readAt) chat.unread += 1;
  }
  const last = (c: Conversation) => c.messages[c.messages.length - 1]?.createdAt ?? "";
  return [...byPerson.values()].sort((a, b) => last(b).localeCompare(last(a)));
}

/** Messages have a subject only when they come from somewhere else, for example a help request. */
export function shownSubject(message: ChatMessage, previous?: ChatMessage): string | null {
  const plain = (s?: string) => (s ?? "").replace(/^(re:\s*)+/i, "").trim();
  const subject = plain(message.subject);
  if (!subject || subject === "Message" || subject === plain(previous?.subject)) return null;
  return subject;
}
