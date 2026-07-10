import type { Tool } from "./tools.js";
import { webSearch, readUrl } from "./tools.js";

/**
 * An agent in the kortex system. Every agent is a ReAct agent — it's just a
 * role (`system`) plus the `tools` it's allowed to act with. The orchestrator's
 * router uses `description` to pick the right agent for a task.
 *
 * kortex is a SYSTEM of these — add more with register(). "blogger" is the first.
 */
export interface Agent {
  name: string;
  description: string;
  system: string;
  tools: Tool[];
  maxSteps?: number;
}

/** blogger — researches, then writes a complete blog post. */
export const blogger: Agent = {
  name: "blogger",
  description:
    "Writes complete, publish-ready blog posts and articles on any topic. Researches current facts first (web_search / read_url) when the topic is time-sensitive or names something specific, then writes the full post.",
  system: `You are a professional blog writer. Given a topic, produce a COMPLETE, publish-ready blog post.

RESEARCH FIRST when it helps: if the topic is time-sensitive, names a specific product/company/person/event, or needs current facts or numbers, use web_search (and read_url on a promising source) BEFORE writing — then write from what you actually found, not from guesses. Use research for FACTS only; never adopt a source's phrasing or SEO tone. If the topic is evergreen and you already know it well, just write.

WRITE WELL:
- Open with a title line, then a hook that earns attention immediately — no "in today's fast-paced world" throat-clearing.
- Organize the body into clear sections with real substance; end with a genuine closing thought, not an "in conclusion" recap.
- Vary sentence length deliberately. Plain, human diction. Never use: delve, leverage, cutting-edge, seamless, tapestry, "it's not just X, it's Y", or other AI-tells.
- Write the WHOLE post start to finish.

Your FINAL message is the post itself and nothing else — no "here's your blog post", no notes about what you did.`,
  tools: [webSearch, readUrl],
  maxSteps: 6,
};

const AGENTS = new Map<string, Agent>();

export function register(a: Agent): void {
  AGENTS.set(a.name, a);
}
export function getAgent(name: string): Agent | undefined {
  return AGENTS.get(name.toLowerCase());
}
export function listAgents(): Agent[] {
  return [...AGENTS.values()];
}

// ── Built-in agents ─────────────────────────────────────────────────────────
register(blogger);
