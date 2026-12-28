// Phase 5: Safeguarded public website service (strict sanitization, zero PII, atomic RSVP locks).
import {
  getPool,
  withTransaction,
  type QueryExecutor,
} from "../config/database.js";
import { DEFAULT_PUBLIC_SITE_CONTENT } from "../db/seed-data.js";
import { SOCKET_EVENTS } from "../sockets/events.js";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from "../utils/errors.js";
import { cacheService } from "./cache.service.js";
import { readUnsubscribeToken } from "./mail.service.js";
import { realtimeService } from "./realtime.service.js";

export interface PublicServiceDeps {
  query: QueryExecutor["query"];
  transaction: <T>(fn: (tx: QueryExecutor) => Promise<T>) => Promise<T>;
}

let customDeps: PublicServiceDeps | null = null;

export function setPublicServiceDeps(deps: PublicServiceDeps | null): void {
  customDeps = deps;
  cacheService.invalidatePrefix("public:");
}

function getDeps(): PublicServiceDeps {
  if (customDeps) return customDeps;
  return {
    query: (text, params) => getPool().query(text, params ? [...params] : undefined),
    transaction: (fn) => withTransaction((client) => fn(client)),
  };
}

function formatIcsDateTime(isoDate: string, hhmm: string): string {
  const dateCompact = isoDate.slice(0, 10).replace(/-/g, "");
  const timeCompact = `${hhmm.replace(":", "").padEnd(4, "0")}00`;
  return `${dateCompact}T${timeCompact}`;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function safeMediaUrlSql(alias = "m"): string {
  const base = (process.env.BACKEND_PUBLIC_URL || "http://localhost:4000").replace(/\/+$/, "");
  return `CASE WHEN ${alias}.id IS NULL THEN NULL WHEN ${alias}.url LIKE 'data:%' AND length(${alias}.url) > 8192 THEN '${base}/api/v1/public/media/' || ${alias}.id::text || '/image' ELSE ${alias}.url END`;
}

export async function getPublicSiteContent() {
  const cacheKey = "public:site-content";
  const cached = cacheService.get<Record<string, unknown>>(cacheKey);
  if (cached) return cached;

  const { query } = getDeps();
  const res = await query<{ content_json: Record<string, unknown> }>(
    "SELECT content_json FROM public_site_content WHERE id = 'default'"
  );
  const content =
    res.rows[0]?.content_json ??
    (DEFAULT_PUBLIC_SITE_CONTENT as unknown as Record<string, unknown>);
  cacheService.set(cacheKey, content);
  return content;
}

export async function getPublicBootstrap() {
  const cacheKey = "public:bootstrap";
  const cached = cacheService.get<Record<string, unknown>>(cacheKey);
  if (cached) return cached;

  const { query } = getDeps();
  const [publicContent, programs, opportunitiesRes, eventsRes, testimonialsRes] =
    await Promise.all([
      getPublicSiteContent(),
      getPublicPrograms(),
      query(
        `
          SELECT o.id, o.slug, o.title, o.program_id, p.slug AS program_slug, p.name AS program_name,
                 o.activity_id, o.category, o.summary, o.age_min, o.age_max, o.gender_focus,
                 o.location, o.mode, o.opens_at, o.deadline, o.start_date, o.status,
                 ${safeMediaUrlSql("m")} AS cover_image_url, m.alt AS cover_image_alt
          FROM opportunities o
          INNER JOIN programs p ON p.id = o.program_id
          LEFT JOIN media_items m ON m.id = o.cover_media_id
          WHERE o.status IN ('open', 'closing_soon')
            AND COALESCE(o.publish_status, 'published') = 'published'
          ORDER BY o.deadline ASC
          LIMIT 3
        `
      ),
      query(
        `
          SELECT e.id, e.slug, e.title, e.category, e.description, e.date, e.start_time, e.end_time,
                 e.location, e.mode, e.capacity, e.status, e.program_id,
                 ${safeMediaUrlSql("m")} AS cover_image_url, m.alt AS cover_image_alt,
                 COUNT(r.id)::int AS registrations_count
          FROM events e
          LEFT JOIN media_items m ON m.id = e.cover_media_id
          LEFT JOIN event_registrations r ON r.event_id = e.id
          WHERE e.status = 'upcoming'
          GROUP BY e.id, m.id, m.url, m.alt
          ORDER BY e.date ASC
          LIMIT 3
        `
      ),
      // HARD SAFEGUARDING RULE: verified adult testimonials with recorded consent ONLY
      query(
        `
          SELECT id, person_name, role, quote, program_id
          FROM testimonials
          WHERE status = 'approved'
            AND verified = TRUE
            AND consent_recorded = TRUE
            AND is_minor = FALSE
          ORDER BY created_at DESC
          LIMIT 12
        `
      ),
    ]);

  const upcomingEvents = eventsRes.rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    title: row.title,
    category: row.category,
    description: row.description,
    date: row.date,
    startTime: row.start_time,
    endTime: row.end_time,
    location: row.location,
    mode: row.mode,
    capacity: row.capacity,
    registrationsCount: Number(row.registrations_count ?? 0),
    remainingSeats:
      row.capacity !== null && row.capacity !== undefined
        ? Math.max(0, Number(row.capacity) - Number(row.registrations_count ?? 0))
        : null,
    status: row.status,
    programId: row.program_id,
    coverImageUrl: row.cover_image_url ?? null,
    coverImageAlt: row.cover_image_alt ?? null,
  }));

  const payload = {
    publicContent,
    programs,
    featuredOpportunities: opportunitiesRes.rows,
    upcomingEvents,
    testimonials: testimonialsRes.rows,
  };

  cacheService.set(cacheKey, payload);
  return payload;
}

export async function getPublicPrograms() {
  const cacheKey = "public:programs:list";
  const cached = cacheService.get<unknown[]>(cacheKey);
  if (cached) return cached;

  const { query } = getDeps();
  const [programsRes, activitiesRes] = await Promise.all([
    query(
      `
        SELECT id, slug, name, short_name, audience, description, mission, status
        FROM programs
        WHERE status = 'active'
        ORDER BY name ASC
      `
    ),
    query(
      `
        SELECT id, program_id, name, description, status, planned_year, type
        FROM program_activities
        ORDER BY planned_year ASC NULLS FIRST, name ASC
      `
    ),
  ]);

  const activitiesByProgram = new Map<string, unknown[]>();
  for (const act of activitiesRes.rows) {
    const pid = String(act.program_id);
    const list = activitiesByProgram.get(pid) ?? [];
    list.push({
      id: act.id,
      programId: act.program_id,
      name: act.name,
      description: act.description,
      status: act.status,
      plannedYear: act.planned_year ?? null,
      type: act.type,
    });
    activitiesByProgram.set(pid, list);
  }

  const programs = programsRes.rows.map((p) => ({
    id: p.id,
    slug: p.slug,
    name: p.name,
    shortName: p.short_name,
    audience: p.audience,
    description: p.description,
    mission: p.mission,
    status: p.status,
    activities: activitiesByProgram.get(String(p.id)) ?? [],
  }));

  cacheService.set(cacheKey, programs);
  return programs;
}

export async function getPublicProgramBySlug(slug: string) {
  const { query } = getDeps();
  const programs = (await getPublicPrograms()) as Array<{
    id: string;
    slug: string;
    [key: string]: unknown;
  }>;
  const program = programs.find((p) => p.slug === slug);
  if (!program) {
    throw new NotFoundError("Program not found");
  }

  const oppsRes = await query(
    `
      SELECT o.id, o.slug, o.title, o.activity_id, o.category, o.summary,
             o.age_min, o.age_max, o.gender_focus, o.location, o.mode,
             o.opens_at, o.deadline, o.start_date, o.status,
             ${safeMediaUrlSql("m")} AS cover_image_url, m.alt AS cover_image_alt
      FROM opportunities o
      LEFT JOIN media_items m ON m.id = o.cover_media_id
      WHERE o.program_id = $1
        AND o.status <> 'draft'
        AND COALESCE(o.publish_status, 'published') = 'published'
      ORDER BY o.deadline ASC
    `,
    [program.id]
  );

  return {
    ...program,
    opportunities: oppsRes.rows,
  };
}

export async function getPublicOpportunities(filters: {
  page: number;
  pageSize: number;
  program?: string;
  status?: string;
  category?: string;
  search?: string;
}) {
  const cacheKey = `public:opportunities:${JSON.stringify(filters)}`;
  const cached = cacheService.get<{ items: unknown[]; page: number; pageSize: number }>(cacheKey);
  if (cached) return cached;

  const { query } = getDeps();
  const conditions: string[] = [
    "o.status <> 'draft'",
    "COALESCE(o.publish_status, 'published') = 'published'",
  ];
  const params: unknown[] = [];

  if (filters.program) {
    params.push(filters.program);
    conditions.push(`p.slug = $${params.length}`);
  }
  if (filters.status) {
    params.push(filters.status);
    conditions.push(`o.status = $${params.length}`);
  }
  if (filters.category) {
    params.push(filters.category);
    conditions.push(`o.category = $${params.length}`);
  }
  if (filters.search) {
    params.push(`%${filters.search}%`);
    conditions.push(
      `(o.title ILIKE $${params.length} OR o.summary ILIKE $${params.length})`
    );
  }

  const offset = (filters.page - 1) * filters.pageSize;
  const limitParam = params.length + 1;
  const offsetParam = params.length + 2;

  const res = await query(
    `
      SELECT o.id, o.slug, o.title, o.program_id, p.slug AS program_slug, p.name AS program_name,
             o.activity_id, o.category, o.summary, o.description, o.eligibility,
             o.benefits, o.requirements, o.age_min, o.age_max, o.gender_focus,
             o.location, o.mode, o.opens_at, o.deadline, o.start_date, o.status,
             ${safeMediaUrlSql("m")} AS cover_image_url, m.alt AS cover_image_alt
      FROM opportunities o
      INNER JOIN programs p ON p.id = o.program_id
      LEFT JOIN media_items m ON m.id = o.cover_media_id
      WHERE ${conditions.join(" AND ")}
      ORDER BY o.created_at DESC
      LIMIT $${limitParam} OFFSET $${offsetParam}
    `,
    [...params, filters.pageSize, offset]
  );

  const result = {
    items: res.rows,
    page: filters.page,
    pageSize: filters.pageSize,
  };
  cacheService.set(cacheKey, result);
  return result;
}

export async function getPublicOpportunityBySlug(slug: string) {
  const { query } = getDeps();
  const res = await query(
    `
      SELECT o.id, o.slug, o.title, o.program_id, p.slug AS program_slug, p.name AS program_name,
             o.activity_id, o.category, o.summary, o.description, o.eligibility,
             o.benefits, o.requirements, o.age_min, o.age_max, o.gender_focus,
             o.location, o.mode, o.opens_at, o.deadline, o.start_date, o.status,
             ${safeMediaUrlSql("m")} AS cover_image_url, m.alt AS cover_image_alt
      FROM opportunities o
      INNER JOIN programs p ON p.id = o.program_id
      LEFT JOIN media_items m ON m.id = o.cover_media_id
      WHERE o.slug = $1
        AND o.status <> 'draft'
        AND COALESCE(o.publish_status, 'published') = 'published'
    `,
    [slug]
  );

  const opp = res.rows[0];
  if (!opp) {
    throw new NotFoundError("Opportunity not found");
  }
  return opp;
}

export async function getPublicEvents(filters: {
  page: number;
  pageSize: number;
  status?: "upcoming" | "past";
  category?: string;
}) {
  const { query } = getDeps();
  const conditions: string[] = ["e.status IN ('upcoming', 'past')"];
  const params: unknown[] = [];

  if (filters.status) {
    params.push(filters.status);
    conditions.push(`e.status = $${params.length}`);
  }
  if (filters.category) {
    params.push(filters.category);
    conditions.push(`e.category = $${params.length}`);
  }

  const cacheKey = `public:events:${JSON.stringify(filters)}`;
  const cached = cacheService.get<{ items: unknown[]; page: number; pageSize: number }>(cacheKey);
  if (cached) return cached;

  const offset = (filters.page - 1) * filters.pageSize;
  const limitParam = params.length + 1;
  const offsetParam = params.length + 2;

  const res = await query(
    `
      SELECT e.id, e.slug, e.title, e.category, e.description, e.date, e.start_time, e.end_time,
             e.location, e.mode, e.capacity, e.status, e.program_id,
             ${safeMediaUrlSql("m")} AS cover_image_url, m.alt AS cover_image_alt,
             COUNT(r.id)::int AS registrations_count
      FROM events e
      LEFT JOIN media_items m ON m.id = e.cover_media_id
      LEFT JOIN event_registrations r ON r.event_id = e.id
      WHERE ${conditions.join(" AND ")}
      GROUP BY e.id, m.id, m.url, m.alt
      ORDER BY e.date ASC
      LIMIT $${limitParam} OFFSET $${offsetParam}
    `,
    [...params, filters.pageSize, offset]
  );

  const result = {
    items: res.rows.map((row) => ({
      id: row.id,
      slug: row.slug,
      title: row.title,
      category: row.category,
      description: row.description,
      date: row.date,
      startTime: row.start_time,
      endTime: row.end_time,
      location: row.location,
      mode: row.mode,
      capacity: row.capacity,
      registrationsCount: Number(row.registrations_count ?? 0),
      remainingSeats:
        row.capacity !== null && row.capacity !== undefined
          ? Math.max(0, Number(row.capacity) - Number(row.registrations_count ?? 0))
          : null,
      status: row.status,
      programId: row.program_id,
      coverImageUrl: row.cover_image_url ?? null,
      coverImageAlt: row.cover_image_alt ?? null,
    })),
    page: filters.page,
    pageSize: filters.pageSize,
  };
  cacheService.set(cacheKey, result);
  return result;
}

export async function getPublicEventBySlug(slug: string) {
  const { query } = getDeps();
  const res = await query(
    `
      SELECT e.id, e.slug, e.title, e.category, e.description, e.date, e.start_time, e.end_time,
             e.location, e.mode, e.capacity, e.status, e.program_id,
             ${safeMediaUrlSql("m")} AS cover_image_url, m.alt AS cover_image_alt,
             COUNT(r.id)::int AS registrations_count
      FROM events e
      LEFT JOIN media_items m ON m.id = e.cover_media_id
      LEFT JOIN event_registrations r ON r.event_id = e.id
      WHERE e.slug = $1 AND e.status IN ('upcoming', 'past')
      GROUP BY e.id, m.id, m.url, m.alt
    `,
    [slug]
  );

  const row = res.rows[0];
  if (!row) {
    throw new NotFoundError("Event not found");
  }

  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    category: row.category,
    description: row.description,
    date: row.date,
    startTime: row.start_time,
    endTime: row.end_time,
    location: row.location,
    mode: row.mode,
    capacity: row.capacity,
    registrationsCount: Number(row.registrations_count ?? 0),
    remainingSeats:
      row.capacity !== null && row.capacity !== undefined
        ? Math.max(0, Number(row.capacity) - Number(row.registrations_count ?? 0))
        : null,
    status: row.status,
    programId: row.program_id,
    coverImageUrl: row.cover_image_url ?? null,
    coverImageAlt: row.cover_image_alt ?? null,
  };
}

export async function buildPublicEventIcs(slug: string): Promise<{
  fileName: string;
  icsContent: string;
}> {
  const event = await getPublicEventBySlug(slug);
  const isoDate =
    event.date instanceof Date
      ? event.date.toISOString().slice(0, 10)
      : String(event.date).slice(0, 10);

  const dtStart = formatIcsDateTime(isoDate, String(event.startTime));
  const dtEnd = formatIcsDateTime(isoDate, String(event.endTime));
  const dtStamp = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Songa Scholars Foundation//Events//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${event.id}@songascholars.org`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART;TZID=Africa/Kigali:${dtStart}`,
    `DTEND;TZID=Africa/Kigali:${dtEnd}`,
    `SUMMARY:${escapeIcsText(String(event.title))}`,
    `DESCRIPTION:${escapeIcsText(String(event.description))}`,
    `LOCATION:${escapeIcsText(String(event.location))}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  return {
    fileName: `${event.slug}.ics`,
    icsContent: `${lines.join("\r\n")}\r\n`,
  };
}

export async function getPublicNews(filters: {
  page: number;
  pageSize: number;
  category?: string;
}) {
  const { query } = getDeps();
  const conditions: string[] = [
    "a.status = 'published'",
    "(a.publish_at IS NULL OR a.publish_at <= NOW())",
  ];
  const params: unknown[] = [];

  if (filters.category) {
    params.push(filters.category);
    conditions.push(`a.category = $${params.length}`);
  }

  const cacheKey = `public:news:${JSON.stringify(filters)}`;
  const cached = cacheService.get<{ items: unknown[]; page: number; pageSize: number }>(cacheKey);
  if (cached) return cached;

  const offset = (filters.page - 1) * filters.pageSize;
  const limitParam = params.length + 1;
  const offsetParam = params.length + 2;

  const res = await query(
    `
      SELECT a.id, a.slug, a.title, a.excerpt, a.category, a.author_public_title,
             a.publish_at, a.created_at,
             ${safeMediaUrlSql("m")} AS cover_image_url, m.alt AS cover_image_alt
      FROM articles a
      LEFT JOIN media_items m ON m.id = a.cover_media_id
      WHERE ${conditions.join(" AND ")}
      ORDER BY COALESCE(a.publish_at, a.created_at) DESC
      LIMIT $${limitParam} OFFSET $${offsetParam}
    `,
    [...params, filters.pageSize, offset]
  );

  const result = {
    items: res.rows,
    page: filters.page,
    pageSize: filters.pageSize,
  };
  cacheService.set(cacheKey, result);
  return result;
}

export async function getPublicArticleBySlug(slug: string) {
  const { query } = getDeps();
  const res = await query(
    `
      SELECT a.id, a.slug, a.title, a.excerpt, a.body, a.category,
             a.author_public_title, a.publish_at, a.created_at,
             ${safeMediaUrlSql("m")} AS cover_image_url, m.alt AS cover_image_alt
      FROM articles a
      LEFT JOIN media_items m ON m.id = a.cover_media_id
      WHERE a.slug = $1
        AND a.status = 'published'
        AND (a.publish_at IS NULL OR a.publish_at <= NOW())
    `,
    [slug]
  );

  const article = res.rows[0];
  if (!article) {
    throw new NotFoundError("Article not found");
  }
  return article;
}

export async function getPublicShopProducts() {
  const cacheKey = "public:shop:products";
  const cached = cacheService.get<unknown[]>(cacheKey);
  if (cached) return cached;

  const { query } = getDeps();
  const res = await query(
    `
      SELECT p.id, p.name, p.colour, p.price_rwf, p.stock, p.status,
             ${safeMediaUrlSql("m")} AS image_url, m.alt AS image_alt
      FROM products p
      LEFT JOIN media_items m ON m.id = p.media_id
      ORDER BY p.status ASC, p.name ASC
    `
  );

  cacheService.set(cacheKey, res.rows);
  return res.rows;
}

export async function getPublicFaq() {
  const content = await getPublicSiteContent();
  return Array.isArray(content.faq) ? content.faq : [];
}

// ============================================================================
// PUBLIC WRITE OPERATIONS
// ============================================================================

export async function subscribeNewsletter(input: {
  email: string;
  consent: true;
}) {
  const normalizedEmail = input.email.trim().toLowerCase();
  const { query } = getDeps();

  const res = await query<{ id: string; status: string }>(
    `
      INSERT INTO newsletter_subscribers (email, status, consent_recorded_at)
      VALUES ($1, 'subscribed', NOW())
      ON CONFLICT (email) DO UPDATE
      SET status = 'subscribed',
          consent_recorded_at = NOW(),
          unsubscribed_at = NULL
      RETURNING id, status
    `,
    [normalizedEmail]
  );

  realtimeService.broadcastInvalidation({
    rooms: ["role:content_editor", "role:admin"],
    entity: "cms",
    scope: "role",
    domainEvent: SOCKET_EVENTS.CMS_UPDATED,
  });

  return {
    subscribed: true,
    id: res.rows[0]?.id,
  };
}

export async function unsubscribeNewsletterByToken(token: string) {
  const subscriberId = readUnsubscribeToken(token);
  if (!subscriberId) {
    throw new BadRequestError("This unsubscribe link is not complete. Please open it again from the email.");
  }
  const { query } = getDeps();
  await query(
    `
      UPDATE newsletter_subscribers
      SET status = 'unsubscribed', unsubscribed_at = NOW()
      WHERE id = $1 AND status = 'subscribed'
    `,
    [subscriberId]
  );
  realtimeService.broadcastInvalidation({
    rooms: ["role:content_editor", "role:admin"],
    entity: "cms",
    scope: "role",
    domainEvent: SOCKET_EVENTS.CMS_UPDATED,
  });
  return { unsubscribed: true };
}

export async function submitPublicContact(input: {
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  topic: string;
}) {
  const { query } = getDeps();
  const res = await query<{ id: string; created_at: string }>(
    `
      INSERT INTO contact_messages (name, email, phone, subject, message, topic, status)
      VALUES ($1, $2, $3, $4, $5, $6, 'new')
      RETURNING id, created_at
    `,
    [
      input.name.trim(),
      input.email.trim().toLowerCase(),
      input.phone?.trim() || null,
      input.subject.trim(),
      input.message.trim(),
      input.topic,
    ]
  );

  realtimeService.broadcastInvalidation({
    rooms: ["role:content_editor", "role:admin"],
    entity: "cms",
    scope: "role",
    ids: res.rows[0]?.id ? [res.rows[0].id] : undefined,
    domainEvent: SOCKET_EVENTS.CMS_UPDATED,
  });

  return {
    received: true,
    id: res.rows[0]?.id,
    message: "Thank you. Your message has been received by the Songa Scholars team.",
  };
}

export async function registerForPublicEvent(
  slug: string,
  input: { name: string; email: string; phone?: string },
  /** The signed-in learner, when the place is taken inside the portal. */
  userId: string | null = null
) {
  const normalizedEmail = input.email.trim().toLowerCase();
  const { transaction } = getDeps();

  const result = await transaction(async (tx) => {
    // Row-level lock prevents concurrent overbooking
    const eventRes = await tx.query<{
      id: string;
      status: string;
      capacity: number | null;
    }>(
      "SELECT id, status, capacity FROM events WHERE slug = $1 FOR UPDATE",
      [slug]
    );

    const event = eventRes.rows[0];
    if (!event) {
      throw new NotFoundError("Event not found");
    }
    if (event.status !== "upcoming") {
      throw new ValidationError("Registration is only open for upcoming events");
    }

    const existingRes = await tx.query<{ id: string }>(
      "SELECT id FROM event_registrations WHERE event_id = $1 AND email = $2",
      [event.id, normalizedEmail]
    );
    if (existingRes.rows[0]) {
      return {
        registered: true,
        alreadyRegistered: true,
        eventId: event.id,
        registrationId: existingRes.rows[0].id,
      };
    }

    const countRes = await tx.query<{ count: number }>(
      "SELECT COUNT(*)::int AS count FROM event_registrations WHERE event_id = $1",
      [event.id]
    );
    const currentCount = Number(countRes.rows[0]?.count ?? 0);

    if (event.capacity !== null && currentCount >= Number(event.capacity)) {
      throw new ConflictError("This event has reached full capacity");
    }

    const inserted = await tx.query<{ id: string }>(
      `
        INSERT INTO event_registrations (event_id, name, email, phone, user_id)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id
      `,
      [event.id, input.name.trim(), normalizedEmail, input.phone?.trim() || null, userId]
    );

    return {
      registered: true,
      alreadyRegistered: false,
      eventId: event.id,
      registrationId: inserted.rows[0]?.id,
    };
  });

  cacheService.invalidatePrefix("public:");
  realtimeService.broadcastInvalidation({
    rooms: ["public", "role:coordinator", "role:content_editor", "role:admin"],
    entity: "events",
    scope: "public",
    ids: [result.eventId],
    domainEvent: SOCKET_EVENTS.EVENT_UPDATED,
  });

  return result;
}

export async function joinOpportunityWaitlist(
  slug: string,
  input: { email: string }
) {
  const normalizedEmail = input.email.trim().toLowerCase();
  const { query } = getDeps();

  const oppRes = await query<{ id: string; status: string }>(
    "SELECT id, status FROM opportunities WHERE slug = $1",
    [slug]
  );
  const opp = oppRes.rows[0];
  if (!opp) {
    throw new NotFoundError("Opportunity not found");
  }
  if (opp.status !== "coming_soon") {
    throw new ValidationError(
      "Notify-me waitlist is only available for coming-soon (planned) courses"
    );
  }

  await query(
    `
      INSERT INTO opportunity_waitlist (opportunity_id, email)
      VALUES ($1, $2)
      ON CONFLICT (opportunity_id, email) DO NOTHING
    `,
    [opp.id, normalizedEmail]
  );
  cacheService.invalidatePrefix("learning:student:");

  realtimeService.broadcastInvalidation({
    rooms: ["role:coordinator", "role:admin"],
    entity: "opportunities",
    scope: "role",
    ids: [opp.id],
    domainEvent: SOCKET_EVENTS.OPPORTUNITY_UPDATED,
  });

  return {
    subscribed: true,
    opportunityId: opp.id,
  };
}
