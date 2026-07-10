import type { Tool } from "./tools.js";
import { planBlogTool, writeBlogTool } from "./tools.js";

/**
 * An agent in the kortex system. Every agent is a ReAct agent — a role
 * (`system`) plus the `tools` it can act with. The orchestrator's router uses
 * `description` to pick the right agent for a task.
 */
export interface Agent {
  name: string;
  description: string;
  system: string;
  tools: Tool[];
  maxSteps?: number;
}

/**
 * blogger — the root ReAct agent of the blog pipeline. It plans (a retry-loop
 * outline matched to a reference blogger style), writes (a retry-loop draft),
 * then finishes with alternate titles + tweet hooks. The full post is written
 * to shared state by write_blog, so the agent's own final message only needs to
 * carry the titles/hooks — the post is never re-emitted or mangled.
 */
export const blogger: Agent = {
  name: "blogger",
  description: "Writes complete, publish-ready blog posts. Plans a style-matched outline (with a validate/retry loop), writes the full draft (with a validate/retry loop), and ends with alternate titles and tweet hooks.",
  system: `You are Blogger, the orchestrator of a blog-writing pipeline. When the user gives you a topic:

1) Call plan_blog with the topic (pass a "style" only if the user explicitly named a blogger/style to match) to create a validated outline.
2) Call write_blog to produce the full draft from that outline.
3) Then STOP calling tools and write your FINAL answer, which must be ONLY:

## Alternate titles
1. <title>
2. <title>
3. <title>

## Tweet hooks
- <tweet-length hook>
- <tweet-length hook>

Do NOT repeat the blog post itself in your final answer — it is already saved and will be shown to the user automatically. Base the titles and hooks on the post you just wrote. Always complete all three steps; never stop after planning.`,
  tools: [planBlogTool, writeBlogTool],
  maxSteps: 5,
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
