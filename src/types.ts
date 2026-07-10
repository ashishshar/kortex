import type { Usage } from "./gateway.js";

/** An event emitted during an agent run, for a live trace in the terminal.
 * "stage" carries pipeline progress (e.g. "planning outline (attempt 2)"). */
export interface AgentEvent {
  type: "thought" | "action" | "observation" | "stage" | "final";
  text?: string;
  tool?: string;
  args?: string;
}

/** Shared context handed to every tool: mutable `state` (the ADK-style scratch
 * pad — blog_outline, blog_post, etc.), token `usage`, and the trace sink. */
export interface ToolCtx {
  state: Record<string, unknown>;
  usage: Usage;
  onEvent?: (e: AgentEvent) => void;
}
