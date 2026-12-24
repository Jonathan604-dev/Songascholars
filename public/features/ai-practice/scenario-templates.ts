import type { PracticeScenario } from "@/lib/api/ai-practice-api";

type Template = Omit<PracticeScenario, "id" | "programId" | "status">;

/** Starting points staff can change before they publish. */
export const SCENARIO_TEMPLATES: Template[] = [
  {
    title: "Job interview",
    situation:
      "You applied for a junior assistant job at a shop in Kigali. The manager invited you to an interview.",
    aiRole:
      "A friendly but busy shop manager who wants to know if the student is reliable and ready to learn.",
    openingLine: "Good morning, and welcome. Please, tell me a little about yourself.",
    criteria: [
      "Introduces themselves clearly",
      "Gives a real example of a strength",
      "Asks a question about the job",
    ],
  },
  {
    title: "Selling your product",
    situation: "You sell handmade scrunchies at a market. A customer stops at your table.",
    aiRole:
      "A curious customer who likes the product but thinks the price is high and asks for a discount.",
    openingLine: "Oh, these are nice. How much is this one?",
    criteria: [
      "Greets the customer and explains the product",
      "Answers the price question with confidence",
      "Closes the sale politely",
    ],
  },
  {
    title: "Solving a problem in a team",
    situation:
      "You lead a group project. One member missed two meetings and has not done their part. You meet to talk about it.",
    aiRole:
      "A team member who feels a little embarrassed and stressed, and becomes open if treated with respect.",
    openingLine: "Hi. You said you wanted to talk to me about the project?",
    criteria: [
      "Explains the problem without blaming",
      "Listens and asks what happened",
      "Agrees on a clear next step",
    ],
  },
];
