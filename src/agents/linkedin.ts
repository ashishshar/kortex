import type { Agent } from "../agent.js";
import type { Tool } from "../tools.js";
import { gateway } from "../gateway.js";
import { robustWriteLinkedin } from "../linkedin-pipeline.js";
import { loadLinkedinBase, pickLinkedinCategory, linkedinReference } from "../linkedin-library.js";
import { freshnessNote } from "../freshness.js";

/**
 * linkedin — a root agent that writes LinkedIn posts. Self-contained: its own
 * tools + a short-form write⇄validate pipeline (linkedin-pipeline.ts). Does NOT
 * share anything with the blogger or résumé agents beyond the common runtime.
 *
 * Flow: (optionally research a time-sensitive topic) → write_linkedin_post
 * (robust write⇄validate loop) → finish with a couple of alternate opening hooks.
 * The post lives in shared state so it isn't re-emitted through the model.
 */

/** research_topic — pull latest web data for a time-sensitive post; store in state. */
const researchTool: Tool = {
  name: "research_topic",
  description: "Search the web for CURRENT, real data/news on the topic — use this to overcome your stale training knowledge. Call it whenever the post touches a named entity, fact, statistic, or anything that could have changed since training. Skip only for purely personal/opinion/timeless-story posts with no factual claims. Findings are saved and used when writing.",
  parameters: { type: "object", properties: { query: { type: "string", description: "A focused search query." } }, required: ["query"] },
  run: async (args, cfg, ctx) => {
    const q = String(args.query ?? "").trim().slice(0, 200);
    if (!q) return "No query provided.";
    const data = await gateway(cfg, "/research", { query: q }, 30_000);
    const results = (data?.results as Array<{ title?: string; url?: string; description?: string }> | undefined) ?? [];
    if (results.length === 0) { ctx.state.research = ""; return "No results found — write from general knowledge."; }
    const digest = results.slice(0, 5).map((r) => `- ${r.title ?? ""} (${r.url ?? ""}): ${r.description ?? ""}`).join("\n");
    ctx.state.research = digest;
    return `LATEST FINDINGS (saved — used when writing):\n${digest}`;
  },
};

/** write_linkedin_post — robust write⇄validate loop; stores the post in state. */
const writePostTool: Tool = {
  name: "write_linkedin_post",
  description: "Write a scroll-stopping LinkedIn post on the topic/brief. Runs an internal write→validate retry loop (hook, feed formatting, tight length, no cringe). Returns the finished post.",
  parameters: { type: "object", properties: { topic: { type: "string", description: "The topic or brief for the post." } }, required: ["topic"] },
  run: async (args, cfg, ctx) => {
    const topic = String(args.topic ?? "").trim() || (typeof ctx.state.user_input === "string" ? ctx.state.user_input : "");
    if (!topic) return "No topic provided.";
    const research = typeof ctx.state.research === "string" ? ctx.state.research : "";
    const category = await pickLinkedinCategory(cfg, topic, ctx.usage);
    const label = category ? category.name.replace(/^linkedin-cat-/, "") : "none";
    ctx.onEvent?.({ type: "stage", text: `matched post type: ${label}` });
    const reference = linkedinReference(loadLinkedinBase(), category);
    const post = await robustWriteLinkedin(cfg, topic, research, reference, ctx);
    ctx.state.linkedin_post = post;
    return `POST WRITTEN. It's saved and shown to the user automatically — now give 2 alternate opening hooks (first-line variations) they could A/B test.\n\n${post}`;
  },
};

export const linkedin: Agent = {
  name: "linkedin",
  description: "Writes a scroll-stopping LinkedIn post from a topic or brief — strong hook, feed-native formatting, one clear idea, tight length, no corporate/AI cringe. Ends with 2 alternate opening hooks to A/B test. Use for any 'write a LinkedIn post' request.",
  system: `You are LinkedIn, an agent that writes high-performing LinkedIn posts. ${freshnessNote()}

When the user gives you a topic or brief:

1) Decide if research_topic is needed (see the freshness rule above) and call it FIRST if so.
2) Call write_linkedin_post with the topic/brief to produce the post.
3) Then STOP calling tools and write your FINAL answer, which must be ONLY:

## Alternate opening hooks
- <a different strong first line>
- <another different strong first line>

Do NOT repeat the post itself in your final answer — it's already saved and shown to the user automatically. Base the alternate hooks on the post you wrote. Always complete the steps.`,
  tools: [researchTool, writePostTool],
  maxSteps: 5,
  artifactKey: "linkedin_post",
};
