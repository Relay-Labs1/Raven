export type HandoffState = "sent" | "got_it" | "in_progress" | "blocked" | "done";
export type ReceiverState = Exclude<HandoffState, "sent">;

export interface HandoffEvent {
  id: number;
  kind: "created" | "state" | "note" | "edited" | "reminder" | "overdue" | "archived" | "reopened";
  actor: "sender" | "receiver" | "system";
  state: HandoffState | null;
  note: string | null;
  file_path: string | null;
  file_name: string | null;
  file_size: number | null;
  created_at: string;
}

export interface Handoff {
  slug: string;
  title: string;
  details: string | null;
  sender_name: string | null;
  receiver_name: string;
  due_at: string | null;
  state: HandoffState;
  state_changed_at: string;
  last_receiver_at: string | null;
  created_at: string;
  archived: boolean;
  events: HandoffEvent[];
  is_sender?: boolean;
  sender_push_count?: number;
  receiver_push_count?: number;
}

export interface HandoffSummary {
  slug: string;
  title: string;
  receiver_name: string;
  due_at: string | null;
  state: HandoffState;
  state_changed_at: string;
  created_at: string;
  archived: boolean;
}

export const STATES: Record<HandoffState, { label: string; verb: string; tone: string }> = {
  sent: { label: "Sent", verb: "Waiting for a reply", tone: "sent" },
  got_it: { label: "Got it", verb: "Seen and accepted", tone: "got" },
  in_progress: { label: "In progress", verb: "Being worked on", tone: "progress" },
  blocked: { label: "Blocked", verb: "Stuck, needs help", tone: "blocked" },
  done: { label: "Done", verb: "Finished", tone: "done" },
};

export const RECEIVER_STATES: ReceiverState[] = ["got_it", "in_progress", "blocked", "done"];
