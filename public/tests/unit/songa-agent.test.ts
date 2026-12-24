import { beforeEach, describe, expect, it } from "vitest";
import {
  isQueryInSongaScope,
  processSongaAgentQuery,
} from "@/lib/agent/songa-agent";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { loadSampleData } from "../fixtures/seed";

function getCtx(pathname = "/") {
  const state = useDemoStore.getState();
  return {
    db: state.db,
    session: state.session,
    activeUser: getActiveDemoUser(state),
    pathname,
  };
}

describe("Songa Agentic Assistant", () => {
  beforeEach(() => {
    loadSampleData();
  });

  it("strictly blocks off-topic questions outside Songa Scholars Foundation", async () => {
    const offTopicPrompts = [
      "What is the weather in Tokyo today?",
      "Give me a pasta recipe",
      "Who is the president of Rwanda?",
      "Tell me a joke",
      "What is the price of bitcoin?",
      "Solve this equation: 4x + 5 = 21",
      "Write a python script to sort a list",
    ];

    for (const prompt of offTopicPrompts) {
      expect(isQueryInSongaScope(prompt, useDemoStore.getState().db)).toBe(false);
      const reply = await processSongaAgentQuery(prompt, getCtx());
      expect(reply.outOfScope).toBe(true);
      expect(reply.executions?.[0]?.tool).toBe("guardrail_block");
      expect(reply.text).toContain("Songa Scholars Foundation");
    }
  });

  it("answers comprehensive foundation, program, and 2027 planned questions accurately", async () => {
    const aboutReply = await processSongaAgentQuery("What is Songa's mission and philosophy?", getCtx());
    expect(aboutReply.outOfScope).toBeFalsy();
    expect(aboutReply.text).toContain("Preparation Before Opportunity");
    expect(aboutReply.text).toContain("Kigali, Rwanda");

    const programsReply = await processSongaAgentQuery("What programs does Songa offer?", getCtx());
    expect(programsReply.text).toContain("Songa Leadership Academy");
    expect(programsReply.text).toContain("Songa Girls Initiative");
    expect(programsReply.text).toContain("Tech Sisters");
    expect(programsReply.text).toContain("Planned for 2027");

    const plannedReply = await processSongaAgentQuery("When does the Communication and Public Speaking Course start?", getCtx());
    expect(plannedReply.text).toContain("planned for 2027");
    expect(plannedReply.actions?.some((a) => a.type === "open_form" && a.form === "notify_2027")).toBe(true);
  });

  it("never leaks draft opportunities in opportunity listings", async () => {
    const reply = await processSongaAgentQuery("Show open opportunities", getCtx());
    expect(reply.text).toContain("Leadership Academy Bootcamp");
    expect(reply.text).not.toContain("Draft Sample");
    expect(reply.links?.some((l) => l.href === "/opportunities")).toBe(true);
  });

  it("evaluates age eligibility and flags parent/guardian consent for ages 15-17", async () => {
    const minorReply = await processSongaAgentQuery("Can a 16-year-old apply?", getCtx());
    expect(minorReply.executions?.[0]?.tool).toBe("check_eligibility");
    expect(minorReply.text).toContain("parent/guardian consent");
    expect(minorReply.links?.some((l) => l.href === "/safeguarding")).toBe(true);

    const tooYoungReply = await processSongaAgentQuery("I am 12 years old, can I join?", getCtx());
    expect(tooYoungReply.text).toContain("not yet eligible");

    const overMaxReply = await processSongaAgentQuery("I am 42 years old, can I join?", getCtx());
    expect(overMaxReply.text).toContain("Volunteer Mentor");
  });

  it("auto-navigates to requested public pages and detects already-on-page state", async () => {
    const navShop = await processSongaAgentQuery("Take me to the Scrunchies Shop", getCtx("/"));
    expect(navShop.autoNavigate).toEqual({
      href: "/shop",
      label: "Girls' Scrunchies Shop",
    });
    expect(navShop.executions?.[0]?.tool).toBe("navigate");

    const alreadyOnShop = await processSongaAgentQuery("Go to shop", getCtx("/shop"));
    expect(alreadyOnShop.autoNavigate).toBeUndefined();
    expect(alreadyOnShop.text).toContain("already on");
  });

  it("executes direct newsletter subscription and 2027 Notify Me waitlist updates", async () => {
    const subReply = await processSongaAgentQuery(
      "Subscribe scholar.agent@example.test to the newsletter",
      getCtx()
    );
    expect(subReply.executions?.[0]?.tool).toBe("subscribe_newsletter");
    const subscribers = useDemoStore.getState().db.newsletterSubscribers;
    expect(subscribers.some((s) => s.email === "scholar.agent@example.test")).toBe(true);

    const notifyReply = await processSongaAgentQuery(
      "Notify me at future.speaker@example.test for public speaking",
      getCtx()
    );
    expect(notifyReply.executions?.[0]?.tool).toBe("notify_opportunity");
    const waitlist = useDemoStore.getState().db.notifyWaitlist;
    expect(waitlist.some((w) => w.email === "future.speaker@example.test")).toBe(true);
  });

  it("opens inline forms for event RSVP, scrunchies orders, and school visits", async () => {
    const rsvpReply = await processSongaAgentQuery(
      "Register for the Tech Sisters workshop event",
      getCtx()
    );
    expect(rsvpReply.inlineForm?.kind).toBe("event_rsvp");
    expect(rsvpReply.inlineForm?.preset?.eventId).toBe("evt_002");

    const shopReply = await processSongaAgentQuery("I want to buy scrunchies", getCtx());
    expect(shopReply.inlineForm?.kind).toBe("scrunchies_order");

    const schoolReply = await processSongaAgentQuery(
      "Can my school host a Career Compass session?",
      getCtx()
    );
    expect(schoolReply.inlineForm?.kind).toBe("contact_enquiry");
    expect(schoolReply.inlineForm?.preset?.topic).toBe("Programs");
  });

  it("knows signed-in user status and all 9 platform portals", async () => {
    const rolesReply = await processSongaAgentQuery("Explain all platform portals", getCtx());
    expect(rolesReply.text).toContain("Applicant");
    expect(rolesReply.text).toContain("Super Administrator");

    useDemoStore.getState().switchDemoRole("applicant");
    const statusReply = await processSongaAgentQuery("Check my applications status", getCtx());
    expect(statusReply.text).toContain("Aline Uwase");
    expect(statusReply.links?.some((l) => l.href === "/applicant")).toBe(true);

    const dashNav = await processSongaAgentQuery("Take me to my dashboard", getCtx());
    expect(dashNav.autoNavigate?.href).toBe("/applicant");
  });
});
