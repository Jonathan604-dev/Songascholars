import type { ContactMessage, RoleKey } from "@/types";

export interface AgentLink {
  label: string;
  href: string;
  description?: string;
}

export type AgentAction =
  | {
      type: "navigate";
      label: string;
      href: string;
    }
  | {
      type: "open_form";
      label: string;
      form: AgentInlineFormKind;
      preset?: {
        eventId?: string;
        opportunityId?: string;
        topic?: ContactMessage["topic"];
        productId?: string;
      };
    }
  | {
      type: "switch_demo_role";
      label: string;
      role: RoleKey;
    };

export type AgentInlineFormKind =
  | "newsletter"
  | "event_rsvp"
  | "notify_2027"
  | "contact_enquiry"
  | "scrunchies_order";

export interface AgentToolExecution {
  tool:
    | "navigate"
    | "subscribe_newsletter"
    | "register_event"
    | "notify_opportunity"
    | "send_contact_message"
    | "check_eligibility"
    | "switch_demo_role"
    | "guardrail_block";
  status: "success" | "info" | "blocked";
  summary: string;
}

export interface AgentMessage {
  id: string;
  sender: "user" | "agent";
  text: string;
  createdAt: string;
  links?: AgentLink[];
  actions?: AgentAction[];
  followUps?: string[];
  executions?: AgentToolExecution[];
  inlineForm?: {
    kind: AgentInlineFormKind;
    preset?: {
      eventId?: string;
      opportunityId?: string;
      topic?: ContactMessage["topic"];
      productId?: string;
    };
    completed?: boolean;
  };
}

export interface AgentResponse {
  text: string;
  links?: AgentLink[];
  actions?: AgentAction[];
  followUps?: string[];
  executions?: AgentToolExecution[];
  autoNavigate?: {
    href: string;
    label: string;
  };
  inlineForm?: {
    kind: AgentInlineFormKind;
    preset?: {
      eventId?: string;
      opportunityId?: string;
      topic?: ContactMessage["topic"];
      productId?: string;
    };
  };
  outOfScope?: boolean;
}
