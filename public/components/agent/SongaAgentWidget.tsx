"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Compass,
  Info,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  STARTER_PROMPTS,
  processSongaAgentQuery,
} from "@/lib/agent/songa-agent";
import type {
  AgentAction,
  AgentInlineFormKind,
  AgentMessage,
} from "@/lib/agent/types";
import { brandConfig } from "@/lib/config/brand.config";
import { ROLES_CONFIG, getDashboardBaseRoute } from "@/lib/config/roles.config";
import {
  contentService,
  eventsService,
  opportunitiesService,
} from "@/lib/services";
import { getActiveDemoUser, useDemoStore } from "@/lib/store/demo-store";
import { cn } from "@/lib/utils/cn";
import { formatRwf } from "@/lib/utils/formatters";
import type { ContactMessage } from "@/types";

function buildWelcomeMessage(): AgentMessage {
  return {
    id: "msg_welcome",
    sender: "agent",
    createdAt: new Date().toISOString(),
    text:
      `Hello! I'm the **${brandConfig.organizationName} Assistant**.\n\n` +
      `I can answer anything about Songa and this platform, navigate you to any page, check eligibility, subscribe you to the newsletter, register you for events, or send an enquiry directly.`,
    followUps: STARTER_PROMPTS.slice(0, 4),
    links: [
      { label: "Our Programs", href: "/programs" },
      { label: "Open Opportunities", href: "/opportunities" },
      { label: "Upcoming Events", href: "/events" },
    ],
  };
}

/**
 * Safely renders lightweight bold (**text**), italic (*text*), and inline code (`text`)
 * without dangerouslySetInnerHTML.
 */
function renderFormattedLine(line: string, keyPrefix: string): React.ReactNode[] {
  const tokenRegex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  const parts = line.split(tokenRegex);
  return parts.map((part, idx) => {
    const key = `${keyPrefix}-${idx}`;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={key} className="font-bold text-[#14265B]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return (
        <em key={key} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={key}
          className="rounded bg-[#E6EAF4] px-1 py-0.5 font-mono text-[11px] text-[#14265B]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
}

function FormattedMessageText({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <div className="space-y-1.5 text-[13px] leading-relaxed">
      {lines.map((line, i) => {
        if (!line.trim()) {
          return <div key={`sp-${i}`} className="h-1" />;
        }
        return <p key={`ln-${i}`}>{renderFormattedLine(line, `l${i}`)}</p>;
      })}
    </div>
  );
}

interface InlineActionFormProps {
  kind: AgentInlineFormKind;
  preset?: {
    eventId?: string;
    opportunityId?: string;
    topic?: ContactMessage["topic"];
    productId?: string;
  };
  onComplete: (summary: string, tool: "subscribe_newsletter" | "register_event" | "notify_opportunity" | "send_contact_message") => void;
}

function InlineActionForm({ kind, preset, onComplete }: InlineActionFormProps) {
  const state = useDemoStore();
  const activeUser = getActiveDemoUser(state);
  const upcomingEvents = React.useMemo(
    () => state.db.events.filter((e) => e.status === "upcoming"),
    [state.db.events]
  );
  const comingSoonOpps = React.useMemo(
    () => state.db.opportunities.filter((o) => o.status === "coming_soon"),
    [state.db.opportunities]
  );
  const availableProducts = React.useMemo(
    () => state.db.products.filter((p) => p.status === "available"),
    [state.db.products]
  );

  const defaultName = activeUser ? `${activeUser.firstName} ${activeUser.lastName}` : "";
  const defaultEmail = activeUser?.email ?? "";

  const [name, setName] = React.useState(defaultName);
  const [email, setEmail] = React.useState(defaultEmail);
  const [phone, setPhone] = React.useState(activeUser?.phone ?? "");
  const [consent, setConsent] = React.useState(true);
  const [eventId, setEventId] = React.useState(preset?.eventId ?? upcomingEvents[0]?.id ?? "");
  const [opportunityId, setOpportunityId] = React.useState(
    preset?.opportunityId ?? comingSoonOpps[0]?.id ?? ""
  );
  const [topic, setTopic] = React.useState<ContactMessage["topic"]>(preset?.topic ?? "General");
  const [subject, setSubject] = React.useState(
    preset?.topic === "Programs" ? "Career Compass School Session Request" : ""
  );
  const [message, setMessage] = React.useState("");
  const [productId, setProductId] = React.useState(
    preset?.productId ?? availableProducts[0]?.id ?? ""
  );
  const [quantity, setQuantity] = React.useState(1);
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !email.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }

    setSubmitting(true);
    try {
      if (kind === "newsletter") {
        if (!consent) {
          setError("Please confirm newsletter consent.");
          setSubmitting(false);
          return;
        }
        await contentService.subscribeNewsletter(email.trim());
        toast.success("Subscribed to Songa newsletter.");
        onComplete(
          `Subscribed ${email.trim().toLowerCase()} to the Songa newsletter.`,
          "subscribe_newsletter"
        );
        return;
      }

      if (kind === "notify_2027") {
        const opp = comingSoonOpps.find((o) => o.id === opportunityId) ?? comingSoonOpps[0];
        if (!opp) {
          setError("No 2027 course selected.");
          setSubmitting(false);
          return;
        }
        await opportunitiesService.registerNotifyMe(opp.id, email.trim());
        toast.success(`Added to 2027 Notify Me list for ${opp.title}.`);
        onComplete(
          `Registered ${email.trim().toLowerCase()} for 2027 updates on ${opp.title}.`,
          "notify_opportunity"
        );
        return;
      }

      if (kind === "event_rsvp") {
        if (!name.trim()) {
          setError("Please enter your full name.");
          setSubmitting(false);
          return;
        }
        const evt = upcomingEvents.find((item) => item.id === eventId) ?? upcomingEvents[0];
        if (!evt) {
          setError("Please select an upcoming event.");
          setSubmitting(false);
          return;
        }
        await eventsService.register(evt.id, {
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim() || undefined,
        });
        toast.success(`Registered for ${evt.title}.`);
        onComplete(
          `Registered ${name.trim()} for ${evt.title} (${evt.date}, ${evt.startTime} Kigali time).`,
          "register_event"
        );
        return;
      }

      if (kind === "scrunchies_order") {
        if (!name.trim() || !phone.trim()) {
          setError("Please enter your name, email, and phone number.");
          setSubmitting(false);
          return;
        }
        const prod = availableProducts.find((p) => p.id === productId) ?? availableProducts[0];
        if (!prod) {
          setError("Please select a scrunchie product.");
          setSubmitting(false);
          return;
        }
        const qty = Math.max(1, Math.min(50, quantity));
        await contentService.submitContactMessage({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          topic: "Scrunchies Order",
          subject: `Scrunchies order enquiry: ${prod.name} × ${qty}`,
          message: `Product: ${prod.name} (${prod.colour})\nQuantity: ${qty}\nEstimated total: ${formatRwf(
            prod.priceRwf * qty
          )}\nSubmitted via Songa Assistant.`,
        });
        toast.success("Scrunchies order enquiry saved.");
        onComplete(
          `Submitted order enquiry for ${prod.name} × ${qty} (${formatRwf(prod.priceRwf * qty)}).`,
          "send_contact_message"
        );
        return;
      }

      if (kind === "contact_enquiry") {
        if (!name.trim() || !message.trim()) {
          setError("Please fill in your name, email, and message.");
          setSubmitting(false);
          return;
        }
        const finalSubject = subject.trim() || `${topic} enquiry from ${name.trim()}`;
        await contentService.submitContactMessage({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim() || undefined,
          topic,
          subject: finalSubject,
          message: message.trim(),
        });
        toast.success("Message submitted to Songa.");
        onComplete(
          `Sent "${finalSubject}" (${topic}) to Songa's inbox.`,
          "send_contact_message"
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete action.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-2.5 space-y-2 rounded-[10px] border border-[#E5E7EB] bg-white p-3 text-xs"
    >
      {kind === "event_rsvp" && (
        <label className="block space-y-1">
          <span className="font-bold text-[#14265B]">Event</span>
          <select
            value={eventId}
            onChange={(e) => setEventId(e.target.value)}
            className="w-full rounded-[6px] border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs text-[#1E293B]"
          >
            {upcomingEvents.map((evt) => (
              <option key={evt.id} value={evt.id}>
                {evt.title} ({evt.date})
              </option>
            ))}
          </select>
        </label>
      )}

      {kind === "notify_2027" && (
        <label className="block space-y-1">
          <span className="font-bold text-[#14265B]">Planned 2027 Course</span>
          <select
            value={opportunityId}
            onChange={(e) => setOpportunityId(e.target.value)}
            className="w-full rounded-[6px] border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs text-[#1E293B]"
          >
            {comingSoonOpps.map((opp) => (
              <option key={opp.id} value={opp.id}>
                {opp.title} (2027)
              </option>
            ))}
          </select>
        </label>
      )}

      {kind === "scrunchies_order" && (
        <div className="grid grid-cols-3 gap-2">
          <label className="col-span-2 block space-y-1">
            <span className="font-bold text-[#14265B]">Scrunchie</span>
            <select
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className="w-full rounded-[6px] border border-[#E5E7EB] bg-white px-2 py-1.5 text-xs text-[#1E293B]"
            >
              {availableProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({formatRwf(p.priceRwf)})
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="font-bold text-[#14265B]">Qty</span>
            <input
              type="number"
              min={1}
              max={50}
              value={quantity}
              onChange={(e) => setQuantity(Number(e.target.value) || 1)}
              className="w-full rounded-[6px] border border-[#E5E7EB] px-2 py-1.5 text-xs text-[#1E293B]"
            />
          </label>
        </div>
      )}

      {kind === "contact_enquiry" && (
        <label className="block space-y-1">
          <span className="font-bold text-[#14265B]">Topic</span>
          <select
            value={topic}
            onChange={(e) => setTopic(e.target.value as ContactMessage["topic"])}
            className="w-full rounded-[6px] border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-xs text-[#1E293B]"
          >
            {(
              [
                "General",
                "Programs",
                "Partnership",
                "Volunteering",
                "Media",
                "Stories",
                "Scrunchies Order",
              ] as ContactMessage["topic"][]
            ).map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
      )}

      {(kind === "event_rsvp" || kind === "contact_enquiry" || kind === "scrunchies_order") && (
        <input
          type="text"
          placeholder="Your full name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="w-full rounded-[6px] border border-[#E5E7EB] px-2.5 py-1.5 text-xs text-[#1E293B]"
          required
        />
      )}

      <input
        type="email"
        placeholder="Your email address"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        className="w-full rounded-[6px] border border-[#E5E7EB] px-2.5 py-1.5 text-xs text-[#1E293B]"
        required
      />

      {(kind === "event_rsvp" || kind === "scrunchies_order") && (
        <input
          type="tel"
          placeholder={kind === "scrunchies_order" ? "Phone (+250...)" : "Phone (optional)"}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="w-full rounded-[6px] border border-[#E5E7EB] px-2.5 py-1.5 text-xs text-[#1E293B]"
          required={kind === "scrunchies_order"}
        />
      )}

      {kind === "contact_enquiry" && (
        <>
          <input
            type="text"
            placeholder="Subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="w-full rounded-[6px] border border-[#E5E7EB] px-2.5 py-1.5 text-xs text-[#1E293B]"
          />
          <textarea
            rows={2}
            placeholder="How can Songa help?"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full rounded-[6px] border border-[#E5E7EB] px-2.5 py-1.5 text-xs text-[#1E293B]"
            required
          />
        </>
      )}

      {kind === "newsletter" && (
        <label className="flex items-start gap-2 text-[11px] text-[#64748B]">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-0.5 accent-[#14265B]"
          />
          <span>I agree to receive Songa Scholars Foundation updates.</span>
        </label>
      )}

      {error && <p className="text-[11px] font-bold text-[#B91C1C]">{error}</p>}

      <button
        type="submit"
        disabled={submitting}
        className="w-full cursor-pointer rounded-[8px] bg-[#EF863E] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#D9702A] disabled:opacity-60"
      >
        {submitting
          ? "Processing..."
          : kind === "newsletter"
          ? "Subscribe Now"
          : kind === "notify_2027"
          ? "Join 2027 Notify Me"
          : kind === "event_rsvp"
          ? "Confirm Event RSVP"
          : kind === "scrunchies_order"
          ? "Send Order Enquiry"
          : "Send Message"}
      </button>
    </form>
  );
}

export function SongaAgentWidget() {
  const router = useRouter();
  const pathname = usePathname() || "/";
  const state = useDemoStore();
  const activeUser = getActiveDemoUser(state);

  const [open, setOpen] = React.useState(false);
  const [input, setInput] = React.useState("");
  const [thinking, setThinking] = React.useState(false);
  const [messages, setMessages] = React.useState<AgentMessage[]>(() => [
    buildWelcomeMessage(),
  ]);

  const scrollRef = React.useRef<HTMLDivElement | null>(null);
  const inputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (open) {
      inputRef.current?.focus();
    }
  }, [open]);

  React.useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, thinking, open]);

  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const sendMessage = React.useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || thinking) return;

      const userMsg: AgentMessage = {
        id: `usr_${Date.now()}`,
        sender: "user",
        text: trimmed,
        createdAt: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, userMsg]);
      setInput("");
      setThinking(true);

      try {
        // Brief natural agentic response pause
        await new Promise((resolve) => setTimeout(resolve, 180));
        const latestState = useDemoStore.getState();
        const latestUser = getActiveDemoUser(latestState);

        const reply = await processSongaAgentQuery(trimmed, {
          db: latestState.db,
          session: latestState.session,
          activeUser: latestUser,
          pathname,
        });

        const agentMsg: AgentMessage = {
          id: `agt_${Date.now()}`,
          sender: "agent",
          text: reply.text,
          createdAt: new Date().toISOString(),
          links: reply.links,
          actions: reply.actions,
          followUps: reply.followUps,
          executions: reply.executions,
          inlineForm: reply.inlineForm
            ? { ...reply.inlineForm, completed: false }
            : undefined,
        };

        setMessages((prev) => [...prev, agentMsg]);

        if (reply.autoNavigate) {
          router.push(reply.autoNavigate.href);
          toast.info(`Navigated to ${reply.autoNavigate.label}`);
        }
      } catch {
        toast.error("Could not answer that. Please try again.");
      } finally {
        setThinking(false);
      }
    },
    [pathname, router, thinking]
  );

  const handleActionClick = React.useCallback(
    (action: AgentAction) => {
      if (action.type === "navigate") {
        router.push(action.href);
        setMessages((prev) => [
          ...prev,
          {
            id: `act_${Date.now()}`,
            sender: "agent",
            text: `Navigated to **${action.label}** (\`${action.href}\`). Let me know if you need anything on this page!`,
            createdAt: new Date().toISOString(),
            executions: [
              {
                tool: "navigate",
                status: "success",
                summary: `Navigated to ${action.href}`,
              },
            ],
          },
        ]);
        return;
      }

      if (action.type === "open_form") {
        setMessages((prev) => [
          ...prev,
          {
            id: `frm_${Date.now()}`,
            sender: "agent",
            text: `Complete the quick form below for **${action.label}**:`,
            createdAt: new Date().toISOString(),
            inlineForm: {
              kind: action.form,
              preset: action.preset,
              completed: false,
            },
          },
        ]);
        return;
      }

      if (action.type === "switch_demo_role") {
        const def = ROLES_CONFIG[action.role];
        state.switchDemoRole(action.role);
        const dest = getDashboardBaseRoute(action.role);
        toast.success(`Switched to ${def.label} portal`);
        router.push(dest);
        setMessages((prev) => [
          ...prev,
          {
            id: `rol_${Date.now()}`,
            sender: "agent",
            text: `Switched into the **${def.label}** portal and navigated to \`${dest}\`.`,
            createdAt: new Date().toISOString(),
            executions: [
              {
                tool: "switch_demo_role",
                status: "success",
                summary: `Entered ${def.label} portal (${dest})`,
              },
            ],
          },
        ]);
      }
    },
    [router, state]
  );

  const handleInlineFormComplete = React.useCallback(
    (
      messageId: string,
      summary: string,
      tool:
        | "subscribe_newsletter"
        | "register_event"
        | "notify_opportunity"
        | "send_contact_message"
    ) => {
      setMessages((prev) => [
        ...prev.map((m) =>
          m.id === messageId && m.inlineForm
            ? { ...m, inlineForm: { ...m.inlineForm, completed: true } }
            : m
        ),
        {
          id: `done_${Date.now()}`,
          sender: "agent",
          text: `Done! ${summary}`,
          createdAt: new Date().toISOString(),
          executions: [{ tool, status: "success", summary }],
          followUps: ["Show open opportunities", "Upcoming events in Kigali"],
        },
      ]);
    },
    []
  );

  const handleReset = () => {
    setMessages([buildWelcomeMessage()]);
    setInput("");
  };

  return (
    <div className="no-print fixed right-5 bottom-5 z-50 flex flex-col items-end gap-3">
      {open && (
        <section
          role="dialog"
          aria-label="Songa Scholars Foundation Assistant"
          className="flex h-[min(76vh,600px)] w-[calc(100vw-2rem)] max-w-[410px] flex-col overflow-hidden rounded-[16px] border border-[#14265B]/15 bg-white shadow-2xl"
        >
          {/* Header */}
          <header className="flex items-center justify-between gap-2 bg-[#14265B] px-4 py-3 text-white">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#EF863E] text-white shadow-sm">
                <Sparkles className="h-4.5 w-4.5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="truncate font-serif text-sm font-bold text-white">
                  Songa Assistant
                </h2>
                <p className="truncate text-[11px] text-white/80">
                  Songa-only Agent · Answer, Act &amp; Navigate
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={handleReset}
                title="Start a new chat"
                aria-label="Start a new chat"
                className="cursor-pointer rounded-md p-1.5 text-white/80 transition-colors hover:bg-white/15 hover:text-white"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                title="Close assistant"
                aria-label="Close assistant"
                className="cursor-pointer rounded-md p-1.5 text-white/80 transition-colors hover:bg-white/15 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </header>

          {/* Context Bar */}
          <div className="flex items-center justify-between border-b border-[#E5E7EB] bg-[#F5F6FA] px-3.5 py-1.5 text-[11px] text-[#64748B]">
            <span className="flex items-center gap-1.5 truncate">
              <Compass className="h-3.5 w-3.5 shrink-0 text-[#EF863E]" aria-hidden="true" />
              <span className="truncate">
                Viewing:{" "}
                <strong className="text-[#14265B]">
                  {pathname}
                </strong>
              </span>
            </span>
            <span className="shrink-0 font-bold text-[#14265B]">
              {activeUser ? ROLES_CONFIG[activeUser.role].shortLabel : "Visitor"}
            </span>
          </div>

          {/* Messages */}
          <div
            ref={scrollRef}
            className="flex-1 space-y-3 overflow-y-auto bg-[#F5F6FA]/60 p-3.5"
          >
            {messages.map((msg) => {
              const isUser = msg.sender === "user";
              return (
                <div
                  key={msg.id}
                  className={cn(
                    "flex flex-col gap-1.5",
                    isUser ? "items-end" : "items-start"
                  )}
                >
                  <div
                    className={cn(
                      "max-w-[90%] rounded-[14px] px-3.5 py-2.5 shadow-xs",
                      isUser
                        ? "rounded-br-[4px] bg-[#14265B] text-white"
                        : "rounded-bl-[4px] border border-[#E5E7EB] bg-white text-[#1E293B]"
                    )}
                  >
                    {/* Tool execution badges */}
                    {msg.executions && msg.executions.length > 0 && (
                      <div className="mb-2 flex flex-wrap gap-1.5">
                        {msg.executions.map((exec, idx) => (
                          <span
                            key={`${msg.id}-ex-${idx}`}
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold",
                              exec.status === "success" &&
                                "bg-[#15803D]/10 text-[#15803D]",
                              exec.status === "info" &&
                                "bg-[#1D4ED8]/10 text-[#1D4ED8]",
                              exec.status === "blocked" &&
                                "bg-[#B45309]/15 text-[#B45309]"
                            )}
                          >
                            {exec.status === "success" && (
                              <CheckCircle2 className="h-3 w-3 shrink-0" />
                            )}
                            {exec.status === "info" && (
                              <Info className="h-3 w-3 shrink-0" />
                            )}
                            {exec.status === "blocked" && (
                              <ShieldAlert className="h-3 w-3 shrink-0" />
                            )}
                            <span>{exec.summary}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    {isUser ? (
                      <p className="text-[13px] leading-relaxed text-white">
                        {msg.text}
                      </p>
                    ) : (
                      <FormattedMessageText text={msg.text} />
                    )}

                    {/* Inline interactive agent form */}
                    {msg.inlineForm && !msg.inlineForm.completed && (
                      <InlineActionForm
                        kind={msg.inlineForm.kind}
                        preset={msg.inlineForm.preset}
                        onComplete={(summary, tool) =>
                          handleInlineFormComplete(msg.id, summary, tool)
                        }
                      />
                    )}

                    {/* Action buttons */}
                    {msg.actions && msg.actions.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {msg.actions.map((act, idx) => (
                          <button
                            key={`${msg.id}-act-${idx}`}
                            type="button"
                            onClick={() => handleActionClick(act)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-[8px] bg-[#EF863E] px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-[#D9702A]"
                          >
                            <span>{act.label}</span>
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Clickable page links */}
                    {msg.links && msg.links.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-[#E5E7EB]/80 pt-2">
                        {msg.links.map((link) => (
                          <Link
                            key={`${msg.id}-${link.href}-${link.label}`}
                            href={link.href}
                            className="inline-flex items-center gap-1 rounded-full border border-[#14265B]/20 bg-[#E6EAF4]/60 px-2.5 py-1 text-[11px] font-bold text-[#14265B] transition-colors hover:border-[#EF863E] hover:bg-[#FDEEE3]"
                          >
                            <span>{link.label}</span>
                            <ArrowRight className="h-3 w-3 text-[#EF863E]" />
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Follow-up prompt suggestions */}
                  {!isUser && msg.followUps && msg.followUps.length > 0 && (
                    <div className="flex max-w-[95%] flex-wrap gap-1.5 pt-0.5">
                      {msg.followUps.map((prompt) => (
                        <button
                          key={`${msg.id}-fu-${prompt}`}
                          type="button"
                          onClick={() => void sendMessage(prompt)}
                          className="cursor-pointer rounded-full border border-[#E5E7EB] bg-white px-2.5 py-1 text-[11px] text-[#14265B] transition-colors hover:border-[#EF863E] hover:bg-[#FDEEE3]"
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {thinking && (
              <div className="flex items-center gap-2 text-xs text-[#64748B]">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#14265B] text-white">
                  <Bot className="h-3.5 w-3.5" />
                </span>
                <span className="animate-pulse">Songa Assistant is checking...</span>
              </div>
            )}
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="flex items-center gap-2 border-t border-[#E5E7EB] bg-white p-2.5"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about Songa or tell me where to go..."
              aria-label="Message Songa Assistant"
              className="flex-1 rounded-[10px] border border-[#E5E7EB] bg-[#F5F6FA] px-3 py-2 text-xs text-[#1E293B] placeholder:text-[#64748B] focus:border-[#EF863E] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || thinking}
              aria-label="Send message"
              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[10px] bg-[#14265B] text-white transition-colors hover:bg-[#1F3A7A] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </section>
      )}

      {/* Floating Launcher Icon */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={open ? "Close Songa Assistant" : "Open Songa Assistant"}
        aria-expanded={open}
        className={cn(
          "group relative flex cursor-pointer items-center gap-2 rounded-full border-2 border-[#EF863E] bg-[#14265B] text-white shadow-xl transition-all hover:scale-105 hover:bg-[#1F3A7A]",
          open ? "h-13 w-13 justify-center p-0" : "h-13 px-4 sm:px-5"
        )}
      >
        {open ? (
          <X className="h-5 w-5" aria-hidden="true" />
        ) : (
          <>
            <span className="relative flex h-6 w-6 items-center justify-center">
              <Sparkles className="h-5 w-5 text-[#EF863E]" aria-hidden="true" />
              <span
                aria-hidden="true"
                className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-[#EF863E] ring-2 ring-[#14265B]"
              />
            </span>
            <span className="hidden text-sm font-bold tracking-wide sm:inline">
              Ask Songa
            </span>
          </>
        )}
      </button>
    </div>
  );
}
