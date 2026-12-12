import crypto from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import type { QueryResult, QueryResultRow } from "pg";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import type { QueryExecutor } from "../src/config/database.js";
import { DEFAULT_PUBLIC_SITE_CONTENT } from "../src/db/seed-data.js";
import { cacheService } from "../src/services/cache.service.js";
import { setPublicServiceDeps } from "../src/services/public.service.js";
import {
  setRealtimeObserver,
  type RealtimeEmittedEvent,
} from "../src/services/realtime.service.js";
import { SOCKET_EVENTS } from "../src/sockets/events.js";

describe("Phase 5: Public APIs, Safeguarding, ETag/304 Caching & Atomic Event RSVP", () => {
  let server: http.Server | null = null;
  let baseUrl = "";
  const emittedEvents: RealtimeEmittedEvent[] = [];
  const executedSql: string[] = [];

  const eventCapacity = 1;
  const eventRegistrations = new Map<string, { id: string; email: string }>();

  beforeEach(async () => {
    cacheService.clear();
    emittedEvents.length = 0;
    executedSql.length = 0;
    eventRegistrations.clear();

    setRealtimeObserver((evt) => {
      emittedEvents.push(evt);
    });

    const query = async <T extends QueryResultRow = QueryResultRow>(
      text: string,
      params: readonly unknown[] = []
    ): Promise<QueryResult<T>> => {
      const sql = text.replace(/\s+/g, " ").trim();
      executedSql.push(sql);

      const ok = <R extends QueryResultRow>(rows: R[] = []): QueryResult<R> => ({
        rows,
        command: "SELECT",
        rowCount: rows.length,
        oid: 0,
        fields: [],
      });

      if (sql.includes("FROM public_site_content")) {
        return ok([
          { content_json: DEFAULT_PUBLIC_SITE_CONTENT },
        ]) as unknown as QueryResult<T>;
      }

      if (sql.includes("FROM programs WHERE status = 'active'")) {
        return ok([
          {
            id: "prog-1",
            slug: "leadership-academy",
            name: "Songa Leadership Academy",
            short_name: "Leadership Academy",
            audience: "Young men and women (ages 15–35)",
            description: "Leadership program",
            mission: "Lead with clarity",
            status: "active",
          },
        ]) as unknown as QueryResult<T>;
      }

      if (sql.includes("FROM program_activities")) {
        return ok([
          {
            id: "act-1",
            program_id: "prog-1",
            name: "Communication and Public Speaking Course",
            description: "Public speaking",
            status: "planned",
            planned_year: 2027,
            type: "course",
          },
        ]) as unknown as QueryResult<T>;
      }

      if (sql.includes("FROM testimonials")) {
        // Only return verified adult consented testimonial
        return ok([
          {
            id: "tst-1",
            person_name: "Verified Adult Scholar",
            role: "Alumni",
            quote: "Songa prepared me well.",
            program_id: "prog-1",
          },
        ]) as unknown as QueryResult<T>;
      }

      if (sql.includes("FROM opportunities o") && sql.includes("WHERE o.slug = $1")) {
        if (params[0] === "draft-course") {
          return ok() as unknown as QueryResult<T>;
        }
        return ok([
          {
            id: "opp-open-1",
            slug: String(params[0]),
            title: "Leadership Bootcamp",
            status: "open",
          },
        ]) as unknown as QueryResult<T>;
      }

      if (sql.includes("SELECT id, status FROM opportunities WHERE slug = $1")) {
        if (params[0] === "public-speaking-2027") {
          return ok([
            { id: "opp-2027", status: "coming_soon" },
          ]) as unknown as QueryResult<T>;
        }
        return ok([{ id: "opp-open-1", status: "open" }]) as unknown as QueryResult<T>;
      }

      if (sql.includes("FROM events WHERE slug = $1 FOR UPDATE")) {
        if (params[0] === "kigali-info-session") {
          return ok([
            {
              id: "evt-1",
              status: "upcoming",
              capacity: eventCapacity,
            },
          ]) as unknown as QueryResult<T>;
        }
        return ok() as unknown as QueryResult<T>;
      }

      if (sql.includes("FROM events e") && sql.includes("WHERE e.slug = $1")) {
        return ok([
          {
            id: "evt-1",
            slug: "kigali-info-session",
            title: "Songa Info Session",
            category: "Info Session",
            description: "Learn about Songa",
            date: "2026-12-20",
            start_time: "14:00",
            end_time: "15:30",
            location: "Kigali, Rwanda",
            mode: "in_person",
            capacity: eventCapacity,
            registrations_count: eventRegistrations.size,
            status: "upcoming",
            program_id: "prog-1",
            cover_image_url: null,
            cover_image_alt: null,
          },
        ]) as unknown as QueryResult<T>;
      }

      if (sql.includes("FROM event_registrations WHERE event_id = $1 AND email = $2")) {
        const existing = eventRegistrations.get(String(params[1]));
        return ok(existing ? [{ id: existing.id }] : []) as unknown as QueryResult<T>;
      }

      if (sql.includes("SELECT COUNT(*)::int AS count FROM event_registrations")) {
        return ok([{ count: eventRegistrations.size }]) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("INSERT INTO event_registrations")) {
        const id = crypto.randomUUID();
        const email = String(params[2]);
        eventRegistrations.set(email, { id, email });
        return ok([{ id }]) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("INSERT INTO newsletter_subscribers")) {
        return ok([{ id: crypto.randomUUID(), status: "subscribed" }]) as unknown as QueryResult<T>;
      }

      if (sql.startsWith("INSERT INTO contact_messages")) {
        return ok([
          { id: crypto.randomUUID(), created_at: new Date().toISOString() },
        ]) as unknown as QueryResult<T>;
      }

      if (sql.includes("FROM articles a") && sql.includes("WHERE a.slug = $1")) {
        if (params[0] === "draft-article") {
          return ok() as unknown as QueryResult<T>;
        }
        return ok([
          {
            id: "art-1",
            slug: "published-story",
            title: "Preparation Before Opportunity",
            excerpt: "Excerpt",
            body: "Full body",
            category: "Stories",
            author_public_title: "Songa Editorial Team",
          },
        ]) as unknown as QueryResult<T>;
      }

      return ok() as unknown as QueryResult<T>;
    };

    const executor: QueryExecutor = { query };
    setPublicServiceDeps({
      query,
      transaction: async <T>(fn: (tx: QueryExecutor) => Promise<T>) => fn(executor),
    });

    const app = createApp({
      nodeEnv: "test",
      corsAllowedOrigins: "http://localhost:3000",
      cookieSecret: "phase5-test-cookie-secret-minimum-32-chars",
      enableHttpLogging: false,
      rateLimitMaxRequests: 1000,
      publicFormRateLimitMaxRequests: 1000,
    });

    server = http.createServer(app);
    await new Promise<void>((resolve) => {
      server!.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterEach(async () => {
    setPublicServiceDeps(null);
    setRealtimeObserver(null);
    cacheService.clear();
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server!.close((err) => (err ? reject(err) : resolve()));
      });
      server = null;
    }
  });

  it("returns weak ETag, Cache-Control, and HTTP 304 Not Modified on public GET endpoints", async () => {
    const first = await fetch(`${baseUrl}/api/v1/public/bootstrap`);
    expect(first.status).toBe(200);
    const etag = first.headers.get("etag");
    expect(etag).toMatch(/^W\/"/);
    expect(first.headers.get("cache-control")).toContain("stale-while-revalidate=120");

    const payload = (await first.json()) as {
      testimonials: Array<{ person_name: string }>;
      programs: Array<{ activities: Array<{ status: string; plannedYear: number }> }>;
    };
    expect(payload.testimonials).toHaveLength(1);
    expect(payload.programs[0]?.activities[0]).toMatchObject({
      status: "planned",
      plannedYear: 2027,
    });

    // Verify SQL enforced testimonial safeguarding filter
    const testimonialSql = executedSql.find((s) => s.includes("FROM testimonials"));
    expect(testimonialSql).toContain("status = 'approved'");
    expect(testimonialSql).toContain("verified = TRUE");
    expect(testimonialSql).toContain("consent_recorded = TRUE");
    expect(testimonialSql).toContain("is_minor = FALSE");

    // Conditional GET with matching If-None-Match -> 304 Not Modified
    const second = await fetch(`${baseUrl}/api/v1/public/bootstrap`, {
      headers: { "If-None-Match": etag! },
    });
    expect(second.status).toBe(304);
  });

  it("blocks draft opportunities/articles and generates RFC 5545 Kigali .ics without exposing attendee PII", async () => {
    const draftOpp = await fetch(`${baseUrl}/api/v1/public/opportunities/draft-course`);
    expect(draftOpp.status).toBe(404);

    const draftArt = await fetch(`${baseUrl}/api/v1/public/news/draft-article`);
    expect(draftArt.status).toBe(404);

    const eventRes = await fetch(`${baseUrl}/api/v1/public/events/kigali-info-session`);
    expect(eventRes.status).toBe(200);
    const eventJson = (await eventRes.json()) as Record<string, unknown>;
    expect(eventJson.registrationsCount).toBe(0);
    expect(eventJson.remainingSeats).toBe(1);
    expect(eventJson.attendees).toBeUndefined();

    const icsRes = await fetch(`${baseUrl}/api/v1/public/events/kigali-info-session/ics`);
    expect(icsRes.status).toBe(200);
    expect(icsRes.headers.get("content-type")).toContain("text/calendar");
    const icsText = await icsRes.text();
    expect(icsText).toContain("BEGIN:VCALENDAR");
    expect(icsText).toContain("TZID=Africa/Kigali:20261220T140000");
    expect(icsText).toContain("SUMMARY:Songa Info Session");
  });

  it("enforces atomic event RSVP capacity lock, newsletter consent, contact inbox, 2027 notify-me, and Socket.IO broadcasts", async () => {
    // 1. Newsletter rejects consent: false -> 422
    const badNews = await fetch(`${baseUrl}/api/v1/public/newsletter/subscribe`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "user@example.com", consent: false }),
    });
    expect(badNews.status).toBe(422);

    const okNews = await fetch(`${baseUrl}/api/v1/public/newsletter/subscribe`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "user@example.com", consent: true }),
    });
    expect(okNews.status).toBe(201);

    // 2. Contact Us submission -> 201 + cms:updated broadcast
    const contactRes = await fetch(`${baseUrl}/api/v1/public/contact`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Aline Uwase",
        email: "aline@example.com",
        subject: "School Career Compass Request",
        message: "We would like to invite Songa to our secondary school in Kigali.",
        topic: "Programs",
      }),
    });
    expect(contactRes.status).toBe(201);

    // 3. Atomic Event RSVP (capacity = 1)
    const rsvp1 = await fetch(`${baseUrl}/api/v1/public/events/kigali-info-session/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "First Guest", email: "first@example.com" }),
    });
    expect(rsvp1.status).toBe(201);
    expect(
      executedSql.some((s) => s.includes("FROM events WHERE slug = $1 FOR UPDATE"))
    ).toBe(true);

    // Duplicate email is idempotent (200)
    const rsvpDup = await fetch(`${baseUrl}/api/v1/public/events/kigali-info-session/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "First Guest", email: "first@example.com" }),
    });
    expect(rsvpDup.status).toBe(200);

    // Second distinct guest exceeds capacity -> 409 Conflict
    const rsvpFull = await fetch(`${baseUrl}/api/v1/public/events/kigali-info-session/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Second Guest", email: "second@example.com" }),
    });
    expect(rsvpFull.status).toBe(409);

    // 4. Notify-me rejects open opportunity (422) and accepts 2027 coming_soon (201)
    const badNotify = await fetch(
      `${baseUrl}/api/v1/public/opportunities/leadership-bootcamp/notify-me`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "future@example.com" }),
      }
    );
    expect(badNotify.status).toBe(422);

    const okNotify = await fetch(
      `${baseUrl}/api/v1/public/opportunities/public-speaking-2027/notify-me`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "future@example.com" }),
      }
    );
    expect(okNotify.status).toBe(201);

    // Confirm Socket.IO invalidation events were broadcast
    expect(emittedEvents.some((e) => e.event === SOCKET_EVENTS.EVENT_UPDATED)).toBe(true);
    expect(emittedEvents.some((e) => e.event === SOCKET_EVENTS.CMS_UPDATED)).toBe(true);
    expect(emittedEvents.some((e) => e.event === SOCKET_EVENTS.OPPORTUNITY_UPDATED)).toBe(true);
  });
});
