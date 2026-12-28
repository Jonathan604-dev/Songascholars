import { beforeEach, describe, expect, it } from "vitest";
import { cmsService } from "@/lib/services";
import { useDemoStore } from "@/lib/store/demo-store";
import { loadSampleData } from "../fixtures/seed";

describe("Phase 9 content editor portal & safeguarding CMS workflows", () => {
  beforeEach(() => {
    loadSampleData();
    useDemoStore
      .getState()
      .switchDemoRole("content_editor", "usr_demo_content");
  });

  it("blocks testimonial publication without consent/verification or for minors", async () => {
    await expect(
      cmsService.saveTestimonial(
        {
          personName: "Test Fellow",
          quote: "Helpful workshop",
          consentRecorded: false,
          verified: true,
          isMinor: false,
          status: "approved",
        },
        "usr_demo_content"
      )
    ).rejects.toThrow(/consent/i);

    await expect(
      cmsService.saveTestimonial(
        {
          personName: "Minor Participant",
          quote: "Great experience",
          consentRecorded: true,
          verified: true,
          isMinor: true,
          status: "approved",
        },
        "usr_demo_content"
      )
    ).rejects.toThrow(/minors/i);

    const saved = await cmsService.saveTestimonial(
      {
        personName: "Verified Adult Fellow",
        role: "2027 Fellow",
        quote: "Preparation before opportunity changed my approach.",
        consentRecorded: true,
        verified: true,
        isMinor: false,
        status: "approved",
      },
      "usr_demo_content"
    );
    expect(saved.status).toBe("approved");
    expect(
      useDemoStore
        .getState()
        .db.testimonials.some((t) => t.id === saved.id && t.status === "approved")
    ).toBe(true);
  });

  it("updates publicContent and tracks lastEditedBy metadata", async () => {
    const currentHero = useDemoStore.getState().db.publicContent.hero;
    await cmsService.updatePublicContent(
      {
        hero: {
          ...currentHero,
          headline: "Preparation Before Opportunity — Kigali 2027",
        },
      },
      "Chantal Uwimana",
      "usr_demo_content"
    );

    const updated = useDemoStore.getState().db.publicContent;
    expect(updated.hero.headline).toBe(
      "Preparation Before Opportunity — Kigali 2027"
    );
    expect(updated.lastEditedBy).toBe("Chantal Uwimana");
    expect(updated.lastEditedAt).toBeTruthy();
  });

  it("creates, schedules/publishes, and deletes news articles", async () => {
    const created = await cmsService.saveArticle(
      {
        title: "2027 Kigali Youth Leadership Briefing",
        excerpt: "Overview of upcoming 2027 cohort workshops.",
        body: "Structured reflection and communication sessions in Kigali.",
        category: "Announcements",
        authorId: "usr_demo_content",
        authorPublicTitle: "Communications Lead",
        status: "scheduled",
        publishAt: "2027-02-01T09:00:00Z",
      },
      "usr_demo_content"
    );

    expect(created.status).toBe("scheduled");
    expect(
      useDemoStore.getState().db.articles.some((a) => a.id === created.id)
    ).toBe(true);

    await cmsService.deleteArticle(created.id, "usr_demo_content");
    expect(
      useDemoStore.getState().db.articles.some((a) => a.id === created.id)
    ).toBe(false);
  });

  it("requires alt text on media upload and supports newsletter & message updates", async () => {
    await expect(
      cmsService.addMediaItem(
        {
          fileName: "missing-alt.png",
          url: "/logo/Songa Scholars Foundation Logo.png",
          alt: "   ",
          category: "Branding",
          sizeBytes: 12000,
          source: "songa",
        },
        "usr_demo_content"
      )
    ).rejects.toThrow(/alt text/i);

    const media = await cmsService.addMediaItem(
      {
        fileName: "songa-logo-official.png",
        url: "/logo/Songa Scholars Foundation Logo.png",
        alt: "Official Songa Scholars Foundation emblem",
        category: "Branding",
        sizeBytes: 42000,
        source: "songa",
        attribution: "Songa Scholars Foundation",
      },
      "usr_demo_content"
    );
    expect(
      useDemoStore.getState().db.mediaItems.some((m) => m.id === media.id)
    ).toBe(true);

    const firstSub = useDemoStore.getState().db.newsletterSubscribers[0];
    if (firstSub) {
      await cmsService.unsubscribeSubscriber(firstSub.id, "usr_demo_content");
      const updatedSub = useDemoStore
        .getState()
        .db.newsletterSubscribers.find((s) => s.id === firstSub.id);
      expect(updatedSub?.status).toBe("unsubscribed");
    }

    const activeSent = await cmsService.sendNewsletter(
      { subject: "2027 Demo Digest", body: "Demo newsletter text" },
      "usr_demo_content"
    );
    expect(activeSent).toBeGreaterThanOrEqual(0);

    const firstMsg = useDemoStore.getState().db.contactMessages[0];
    if (firstMsg) {
      await cmsService.updateContactMessage(
        firstMsg.id,
        {
          status: "replied",
          internalNotes: "Follow-up logged in demo mode.",
        },
        "usr_demo_content"
      );
      const updatedMsg = useDemoStore
        .getState()
        .db.contactMessages.find((m) => m.id === firstMsg.id);
      expect(updatedMsg?.status).toBe("replied");
    }
  });
});
