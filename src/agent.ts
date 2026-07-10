import type { Tool } from "./tools.js";

/**
 * A ROOT agent in the kortex system. Every agent is a ReAct agent — a role
 * (`system`) plus the `tools` it can act with. Adding a new root agent is
 * self-contained: create a module under `src/agents/`, export an `Agent`, and
 * register it in `src/agents/index.ts`. The orchestrator's router picks between
 * all registered agents by their `description`.
 *
 * kortex is designed as a SYSTEM OF MANY such root agents (blogger is the first).
 */
export interface Agent {
  name: string;
  /** One line the router uses to decide when THIS agent should handle a task. */
  description: string;
  /** The agent's role/instructions (its ReAct system prompt). */
  system: string;
  /** The tools this agent may act with. */
  tools: Tool[];
  /** Max ReAct steps before a forced wrap-up. Default 8. */
  maxSteps?: number;
  /** If set, the state key holding this agent's large primary artifact (e.g.
   * "blog_post", "cv_markdown"). The orchestrator shows that artifact plus the
   * agent's short final message, so the artifact is never re-emitted through the
   * model. Keeps the orchestrator generic — it never names a specific agent's
   * internal keys. */
  artifactKey?: string;
}

const AGENTS = new Map<string, Agent>();

export function register(a: Agent): void {
  AGENTS.set(a.name.toLowerCase(), a);
}
export function getAgent(name: string): Agent | undefined {
  return AGENTS.get(name.toLowerCase());
}
export function listAgents(): Agent[] {
  return [...AGENTS.values()];
}
