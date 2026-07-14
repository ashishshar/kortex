import type { Usage } from "./gateway.js";

/** One completed exchange in an interactive session — used for session memory so
 * follow-ups ("make it shorter", "now do one for X") keep the earlier context. */
export interface ConversationTurn {
  user: string;
  answer: string;
  agent: string;
}

/** An event emitted during an agent run, for a live trace in the terminal.
 * "stage" carries pipeline progress (e.g. "planning outline (attempt 2)"). */
export interface AgentEvent {
  type: "thought" | "action" | "observation" | "stage" | "final";
  text?: string;
  tool?: string;
  args?: string;
}

/** Shared context handed to every tool: mutable `state` (the ADK-style scratch
 * pad — blog_outline, blog_post, etc.), token `usage`, and the trace sink.
 * `ask` is the OPTIONAL input channel — a tool can pause and interview the user
 * (present only in an interactive session; undefined in one-shot/piped mode, so
 * tools must degrade gracefully when it's absent). */
export interface ToolCtx {
  state: Record<string, unknown>;
  usage: Usage;
  onEvent?: (e: AgentEvent) => void;
  ask?: (prompt: string, opts?: { multiline?: boolean }) => Promise<string>;
}
