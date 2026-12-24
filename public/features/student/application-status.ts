/** Application statuses in the words of the learner, and what happens next. */
const STATUS: Record<string, { label: string; next: string }> = {
  draft: { label: "Not sent yet", next: "Finish your answers and send it." },
  submitted: { label: "Sent", next: "We have it. The Songa team will read it soon." },
  under_review: {
    label: "We are reading it",
    next: "The Songa team is reading your answers. You will see the decision here.",
  },
  information_required: {
    label: "We need more from you",
    next: "Read our message, change your answers or add files, then send it again.",
  },
  waitlisted: {
    label: "On the waiting list",
    next: "The course is full now. We will tell you if a place opens.",
  },
  accepted: {
    label: "Accepted",
    next: "Well done! The Songa team will now add you to the course.",
  },
  enrolled: { label: "Joined", next: "You are in the course. You can start learning." },
  rejected: {
    label: "Not accepted",
    next: "You did not get a place this time. You can apply for another course.",
  },
  withdrawn: { label: "Taken back", next: "You took this application back. Nobody is reading it." },
};

export const applicationLabel = (status: string) =>
  STATUS[status]?.label ?? status.replace(/_/g, " ");

export const applicationNext = (status: string) => STATUS[status]?.next ?? "";

const OPEN = ["submitted", "under_review", "information_required", "waitlisted"];

/** The learner may take it back until there is a decision. */
export const canWithdraw = (status: string) => OPEN.includes(status);

export const isWaitingForAnswer = (status: string) =>
  OPEN.includes(status) && status !== "information_required";

export const needsLearner = (status: string) =>
  status === "draft" || status === "information_required";
