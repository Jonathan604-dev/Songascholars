import type { PublicContentState } from "@/lib/content/public-copy";
import { useDemoStore } from "@/lib/store/demo-store";
import { liveStaffApi } from "@/lib/api/staff-api";
import { refreshAfterStaffWrite } from "@/lib/api/staff-sync";
import { normalizeTestimonial } from "@/lib/api/staff-normalizers";
import { normalizeArticle, normalizeOpportunity, type Row } from "@/lib/api/public-normalizers";
import { IS_LIVE, compact, isUuid, newSlug, toIsoDateTime, uuidOr } from "./live-helpers";
import { slugify } from "@/lib/utils/formatters";
import { simulateLatency } from "./service-utils";
import type {
  Article,
  ContactMessage,
  MediaItem,
  Opportunity,
  ProgramActivity,
  Testimonial,
} from "@/types";

export const cmsService = {
  async updatePublicContent(
    patch: Partial<PublicContentState>,
    actorName: string,
    actorId: string
  ): Promise<void> {
    if (IS_LIVE) {
      void actorName;
      void actorId;
      const current = useDemoStore.getState().db.publicContent;
      await liveStaffApi.updatePublicContent({ ...current, ...patch });
      await refreshAfterStaffWrite();
      return;
    }
    await simulateLatency();
    const nowIso = new Date().toISOString();
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      publicContent: {
        ...db.publicContent,
        ...patch,
        lastEditedBy: actorName,
        lastEditedAt: nowIso,
      },
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: actorId,
          action: "edit",
          module: "content",
          timestamp: nowIso,
          description: `Updated public website content sections`,
          status: "success" as const,
        },
        ...db.auditLogs,
      ],
    }));
  },

  async updateProgramPublicContent(
    input: {
      programId: string;
      description: string;
      mission: string;
    },
    actorId: string
  ): Promise<void> {
    if (IS_LIVE) {
      void actorId;
      await liveStaffApi.updateProgram(input.programId, {
        description: input.description,
        mission: input.mission,
      });
      await refreshAfterStaffWrite();
      return;
    }
    await simulateLatency();
    const nowIso = new Date().toISOString();
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      programs: db.programs.map((p) =>
        p.id === input.programId
          ? { ...p, description: input.description, mission: input.mission }
          : p
      ),
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: actorId,
          action: "edit",
          module: "content",
          timestamp: nowIso,
          description: `Updated public program copy for ${input.programId}`,
          status: "success" as const,
        },
        ...db.auditLogs,
      ],
    }));
  },

  async updateActivityPublicStatus(
    input: {
      activityId: string;
      description: string;
      status: ProgramActivity["status"];
    },
    actorId: string
  ): Promise<void> {
    if (IS_LIVE) {
      void actorId;
      const activity = useDemoStore
        .getState()
        .db.activities.find((a) => a.id === input.activityId);
      await liveStaffApi.updateActivityStatus(input.activityId, {
        status: input.status,
        plannedYear:
          input.status === "planned"
            ? activity?.plannedYear ?? new Date().getFullYear() + 1
            : null,
      });
      await refreshAfterStaffWrite();
      return;
    }
    await simulateLatency();
    const nowIso = new Date().toISOString();
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      activities: db.activities.map((a) =>
        a.id === input.activityId
          ? {
              ...a,
              description: input.description,
              status: input.status,
              plannedYear: input.status === "planned" ? 2027 : undefined,
            }
          : a
      ),
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: actorId,
          action: "edit",
          module: "content",
          timestamp: nowIso,
          description: `Updated activity ${input.activityId} public status to ${input.status}`,
          status: "success" as const,
        },
        ...db.auditLogs,
      ],
    }));
  },

  async saveArticle(
    input: Omit<Article, "id" | "slug" | "isDemo"> & {
      id?: string;
      slug?: string;
    },
    actorId: string
  ): Promise<Article> {
    if (IS_LIVE) {
      void actorId;
      const body = compact({
        title: input.title,
        excerpt: input.excerpt,
        body: input.body,
        category: input.category,
        authorPublicTitle: input.authorPublicTitle,
        status: input.status,
        publishAt: toIsoDateTime(input.publishAt),
      });
      const res = input.id
        ? await liveStaffApi.updateArticle(input.id, body)
        : await liveStaffApi.createArticle({ ...body, slug: input.slug ?? newSlug(input.title) });
      await refreshAfterStaffWrite();
      return normalizeArticle({ ...input, ...(res as Row) });
    }
    await simulateLatency();
    const nowIso = new Date().toISOString();
    let saved: Article | null = null;
    useDemoStore.getState().updateDb((db) => {
      if (input.id) {
        const articles = db.articles.map((a) => {
          if (a.id !== input.id) return a;
          saved = {
            ...a,
            ...input,
            slug: input.slug ?? a.slug,
          };
          return saved;
        });
        return {
          ...db,
          articles,
          auditLogs: [
            {
              id: `aud_${Date.now()}`,
              userId: actorId,
              action: "edit",
              module: "content",
              timestamp: nowIso,
              description: `Updated article "${input.title}" (${input.status})`,
              status: "success" as const,
            },
            ...db.auditLogs,
          ],
        };
      }

      saved = {
        ...input,
        id: `art_${Date.now()}`,
        slug: input.slug ?? `${slugify(input.title)}-${Date.now()}`,
        isDemo: true,
      };
      return {
        ...db,
        articles: [saved, ...db.articles],
        auditLogs: [
          {
            id: `aud_${Date.now()}`,
            userId: actorId,
            action: "create",
            module: "content",
            timestamp: nowIso,
            description: `Created article "${saved.title}" (${saved.status})`,
            status: "success" as const,
          },
          ...db.auditLogs,
        ],
      };
    });
    if (!saved) throw new Error("Failed to save article.");
    return saved;
  },

  async deleteArticle(articleId: string, actorId: string): Promise<void> {
    if (IS_LIVE) {
      void actorId;
      await liveStaffApi.deleteArticle(articleId);
      await refreshAfterStaffWrite();
      return;
    }
    await simulateLatency();
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      articles: db.articles.filter((a) => a.id !== articleId),
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: actorId,
          action: "delete",
          module: "content",
          timestamp: new Date().toISOString(),
          description: `Deleted article ${articleId}`,
          status: "success" as const,
        },
        ...db.auditLogs,
      ],
    }));
  },

  async saveOpportunity(
    input: Omit<Opportunity, "id" | "slug" | "isDemo"> & {
      id?: string;
      slug?: string;
    },
    actorId: string
  ): Promise<Opportunity> {
    if (IS_LIVE) {
      void actorId;
      if (!isUuid(input.programId) || !isUuid(input.activityId)) {
        throw new Error("Choose a program and activity before saving this opportunity.");
      }
      const body = compact({
        title: input.title,
        programId: input.programId,
        activityId: input.activityId,
        category: input.category,
        summary: input.summary,
        description: input.description,
        eligibility: input.eligibility,
        benefits: input.benefits,
        requirements: input.requirements,
        ageMin: input.ageMin,
        ageMax: input.ageMax,
        genderFocus: input.genderFocus,
        location: input.location,
        mode: input.mode,
        opensAt: toIsoDateTime(input.opensAt),
        deadline: toIsoDateTime(input.deadline),
        startDate: toIsoDateTime(input.startDate),
        status: input.status,
        coverImageUrl: input.coverImage,
      });
      const res = input.id
        ? await liveStaffApi.updateOpportunity(input.id, body)
        : await liveStaffApi.createOpportunity({ ...body, slug: input.slug ?? newSlug(input.title) });
      await refreshAfterStaffWrite();
      return normalizeOpportunity({ ...input, ...(res as Row) });
    }
    await simulateLatency();
    const nowIso = new Date().toISOString();
    let saved: Opportunity | null = null;
    useDemoStore.getState().updateDb((db) => {
      if (input.id) {
        const opportunities = db.opportunities.map((o) => {
          if (o.id !== input.id) return o;
          saved = { ...o, ...input, slug: input.slug ?? o.slug };
          return saved;
        });
        return {
          ...db,
          opportunities,
          auditLogs: [
            {
              id: `aud_${Date.now()}`,
              userId: actorId,
              action: "edit",
              module: "opportunities",
              timestamp: nowIso,
              description: `Updated opportunity "${input.title}"`,
              status: "success" as const,
            },
            ...db.auditLogs,
          ],
        };
      }

      saved = {
        ...input,
        id: `opp_${Date.now()}`,
        slug: input.slug ?? `${slugify(input.title)}-${Date.now()}`,
        isDemo: true,
      };
      return {
        ...db,
        opportunities: [saved, ...db.opportunities],
        auditLogs: [
          {
            id: `aud_${Date.now()}`,
            userId: actorId,
            action: "create",
            module: "opportunities",
            timestamp: nowIso,
            description: `Created opportunity "${saved.title}"`,
            status: "success" as const,
          },
          ...db.auditLogs,
        ],
      };
    });
    if (!saved) throw new Error("Failed to save opportunity.");
    return saved;
  },

  async saveTestimonial(
    input: Omit<Testimonial, "id"> & { id?: string },
    actorId: string
  ): Promise<Testimonial> {
    if (IS_LIVE) {
      void actorId;
      const body = compact({
        personName: input.personName,
        role: input.role,
        quote: input.quote,
        programId: uuidOr(input.programId),
        consentRecorded: input.consentRecorded,
        verified: input.verified,
        isMinor: input.isMinor ?? false,
        status: input.status,
      });
      const res = input.id
        ? await liveStaffApi.updateTestimonial(input.id, body)
        : await liveStaffApi.createTestimonial(body);
      await refreshAfterStaffWrite();
      return normalizeTestimonial({ ...input, ...(res as Row) });
    }
    await simulateLatency();
    // Safeguarding enforcement (Section 11.4)
    if (input.status === "approved") {
      if (input.isMinor) {
        throw new Error(
          "Safeguarding block: Minors' testimonials cannot be published."
        );
      }
      if (!input.consentRecorded || !input.verified) {
        throw new Error(
          "Publishing blocked: Both written consent and leadership verification must be recorded first."
        );
      }
    }

    const nowIso = new Date().toISOString();
    let saved: Testimonial | null = null;
    useDemoStore.getState().updateDb((db) => {
      if (input.id) {
        const testimonials = db.testimonials.map((t) => {
          if (t.id !== input.id) return t;
          saved = { ...t, ...input };
          return saved;
        });
        return {
          ...db,
          testimonials,
          auditLogs: [
            {
              id: `aud_${Date.now()}`,
              userId: actorId,
              action: input.status === "approved" ? "approve" : "edit",
              module: "content",
              timestamp: nowIso,
              description: `Updated testimonial for ${input.personName} (${input.status})`,
              status: "success" as const,
            },
            ...db.auditLogs,
          ],
        };
      }

      saved = { ...input, id: `tst_${Date.now()}` };
      return {
        ...db,
        testimonials: [saved, ...db.testimonials],
        auditLogs: [
          {
            id: `aud_${Date.now()}`,
            userId: actorId,
            action: "create",
            module: "content",
            timestamp: nowIso,
            description: `Added testimonial for ${saved.personName}`,
            status: "success" as const,
          },
          ...db.auditLogs,
        ],
      };
    });
    if (!saved) throw new Error("Failed to save testimonial.");
    return saved;
  },

  async addMediaItem(
    input: Omit<MediaItem, "id" | "uploadedAt">,
    actorId: string
  ): Promise<MediaItem> {
    if (IS_LIVE) {
      void input;
      void actorId;
      throw new Error(
        "Adding media by URL isn't supported by the live server. Upload files from the editor that uses them (articles, events, courses)."
      );
    }
    await simulateLatency();
    if (!input.alt.trim()) {
      throw new Error("Alt text is required for accessibility.");
    }
    const created: MediaItem = {
      ...input,
      id: `med_${Date.now()}`,
      uploadedAt: new Date().toISOString(),
    };
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      mediaItems: [created, ...db.mediaItems],
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: actorId,
          action: "create",
          module: "media",
          timestamp: created.uploadedAt,
          description: `Uploaded simulated media "${created.fileName}"`,
          status: "success" as const,
        },
        ...db.auditLogs,
      ],
    }));
    return created;
  },

  async deleteMediaItem(mediaId: string, actorId: string): Promise<void> {
    if (IS_LIVE) {
      void actorId;
      await liveStaffApi.deleteMedia(mediaId);
      await refreshAfterStaffWrite();
      return;
    }
    await simulateLatency();
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      mediaItems: db.mediaItems.filter((m) => m.id !== mediaId),
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: actorId,
          action: "delete",
          module: "media",
          timestamp: new Date().toISOString(),
          description: `Deleted media item ${mediaId}`,
          status: "success" as const,
        },
        ...db.auditLogs,
      ],
    }));
  },

  async unsubscribeSubscriber(
    subscriberId: string,
    actorId: string
  ): Promise<void> {
    if (IS_LIVE) {
      void actorId;
      await liveStaffApi.unsubscribe(subscriberId);
      await refreshAfterStaffWrite();
      return;
    }
    await simulateLatency();
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      newsletterSubscribers: db.newsletterSubscribers.map((s) =>
        s.id === subscriberId ? { ...s, status: "unsubscribed" as const } : s
      ),
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: actorId,
          action: "edit",
          module: "newsletter",
          timestamp: new Date().toISOString(),
          description: `Unsubscribed demo subscriber ${subscriberId}`,
          status: "success" as const,
        },
        ...db.auditLogs,
      ],
    }));
  },

  /** Returns how many subscribers the newsletter goes to. In demo mode nothing is sent. */
  async sendNewsletter(
    input: { subject: string; preheader?: string; headline?: string; body: string },
    actorId: string
  ): Promise<number> {
    const { subject } = input;
    if (IS_LIVE) {
      void actorId;
      const res = await liveStaffApi.sendCampaign(compact(input));
      await refreshAfterStaffWrite();
      return Number(res?.recipientCount ?? 0);
    }
    await simulateLatency();
    const activeCount = useDemoStore
      .getState()
      .db.newsletterSubscribers.filter((s) => s.status === "subscribed").length;
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: actorId,
          action: "create",
          module: "newsletter",
          timestamp: new Date().toISOString(),
          description: `Simulated newsletter send "${subject}" to ${activeCount} subscribers (no email delivered)`,
          status: "success" as const,
        },
        ...db.auditLogs,
      ],
    }));
    return activeCount;
  },

  async updateContactMessage(
    messageId: string,
    patch: Partial<ContactMessage>,
    actorId: string
  ): Promise<void> {
    if (IS_LIVE) {
      void actorId;
      await liveStaffApi.updateMessage(
        messageId,
        compact({
          status: patch.status,
          assignedTo: uuidOr(patch.assignedTo),
          internalNotes: patch.internalNotes,
        })
      );
      await refreshAfterStaffWrite();
      return;
    }
    await simulateLatency();
    useDemoStore.getState().updateDb((db) => ({
      ...db,
      contactMessages: db.contactMessages.map((m) =>
        m.id === messageId ? { ...m, ...patch } : m
      ),
      auditLogs: [
        {
          id: `aud_${Date.now()}`,
          userId: actorId,
          action: "edit",
          module: "messages",
          timestamp: new Date().toISOString(),
          description: `Updated contact message ${messageId} (${patch.status ?? "note"})`,
          status: "success" as const,
        },
        ...db.auditLogs,
      ],
    }));
  },
};
