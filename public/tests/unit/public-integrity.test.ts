import { describe, expect, it } from "vitest";
import { createSeedDatabase } from "@/lib/mock-data/seed";
import { buildEventIcsContent } from "@/lib/utils/ics";

describe("Phase 1 public data integrity & ICS generation", () => {
  const db = createSeedDatabase(new Date("2027-01-15T00:00:00Z"));

  it("never marks 2027 planned activities as active", () => {
    const planned2027 = db.activities.filter((a) => a.plannedYear === 2027);
    expect(planned2027.length).toBe(2);
    planned2027.forEach((act) => {
      expect(act.status).toBe("planned");
    });

    const opps2027 = db.opportunities.filter(
      (o) =>
        o.activityId === "act_public_speaking_2027" ||
        o.activityId === "act_career_readiness_2027"
    );
    opps2027.forEach((opp) => {
      expect(opp.status).toBe("coming_soon");
    });
  });

  it("keeps all seed testimonials unverified and pending for public safety", () => {
    expect(db.testimonials.length).toBe(4);
    db.testimonials.forEach((t) => {
      expect(t.verified).toBe(false);
      expect(t.status).toBe("pending");
    });
  });

  it("seeds full linked mock volume counts", () => {
    expect(db.users.length).toBe(60);
    expect(db.programs.length).toBe(2);
    expect(db.activities.length).toBe(6);
    expect(db.cohorts.length).toBe(6);
    expect(db.opportunities.length).toBe(12);
    expect(db.applications.length).toBe(45);
    expect(db.events.length).toBe(10);
    expect(db.articles.length).toBe(12);
    expect(db.products.length).toBe(6);
  });

  it("generates valid RFC 5545 .ics calendar payload for events", () => {
    const ics = buildEventIcsContent(db.events[0]);
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("BEGIN:VEVENT");
    expect(ics).toContain("TZID=Africa/Kigali");
    expect(ics).toContain("END:VCALENDAR");
  });
});
