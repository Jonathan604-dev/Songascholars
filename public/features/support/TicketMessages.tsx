import type { SupportTicket } from "@/lib/api/support-api";
import { formatDateTime, formatPersonName } from "@/lib/utils/formatters";

/** The question and every answer, oldest first. The reader's own words are on the right. */
export function TicketMessages({
  ticket,
  side,
  learnerName,
}: {
  ticket: SupportTicket;
  side: "learner" | "team";
  learnerName: string;
}) {
  const all = [
    {
      id: ticket.id,
      fromLearner: true,
      name: learnerName,
      body: ticket.message,
      createdAt: ticket.createdAt,
    },
    ...ticket.replies,
  ];
  return (
    <ol className="space-y-3">
      {all.map((m) => {
        const mine = m.fromLearner === (side === "learner");
        const name = formatPersonName(m.name) || "Songa team";
        return (
          <li key={m.id} className={`flex flex-col ${mine ? "items-end" : "items-start"}`}>
            <div
              className={`max-w-[90%] whitespace-pre-wrap break-words rounded-xl px-4 py-2.5 text-sm ${
                mine ? "bg-[#14265B] text-white" : "bg-[#F1F5F9] text-[#1E293B] dark:bg-slate-800"
              }`}
            >
              {m.body}
            </div>
            <span className="mt-1 px-1 text-[11px] text-[#64748B]">
              {side === "learner" && m.fromLearner
                ? "You"
                : m.fromLearner
                  ? name
                  : `${name}, Songa team`}{" "}
              · {formatDateTime(m.createdAt)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
