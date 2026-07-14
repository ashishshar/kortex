import type { Agent } from "../agent.js";
import type { Tool } from "../tools.js";
import { gateway } from "../gateway.js";
import { robustWriteTwitter } from "../twitter-pipeline.js";
import { loadTwitterBase, pickTwitterCategory, twitterReference } from "../twitter-library.js";
import { freshnessNote } from "../freshness.js";

/**
 * twitter — a root agent that writes Twitter/X posts (a single punchy tweet or a
 * thread). Self-contained: its own tools + a short-form write⇄validate pipeline
 * (twitter-pipeline.js) that enforces the 280-char limit deterministically.
 * Shares nothing with the other agents beyond the runtime.
 *
 * Flow: (optionally research a time-sensitive topic) → write_x_post (robust
 * write⇄validate loop) → finish with 2 alternate opening tweets. The post lives
 * in shared state so it isn't re-emitted through the model.
 */

/** research_topic — pull latest web data for a time-sensitive post; store in state. */
const researchTool: Tool = {
  name: "research_topic",
  description: "Search the web for CURRENT, real data/news on the topic — use this to overcome your stale training knowledge. Call it whenever the post touches a named entity, fact, statistic, or anything that could have changed since training. Skip only for purely personal/opinion/timeless-take posts with no factual claims. Findings are saved and used when writing.",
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

/** write_x_post — robust write⇄validate loop (280-char enforced); stores the post in state. */
const writePostTool: Tool = {
  name: "write_x_post",
  description: "Write a scroll-stopping Twitter/X post — a single punchy tweet or a numbered thread — on the topic/brief. Runs an internal write→validate retry loop that enforces the 280-char-per-tweet limit and X voice (hook, punchy, minimal hashtags). Returns the finished post.",
  parameters: { type: "object", properties: { topic: { type: "string", description: "The topic or brief for the post." } }, required: ["topic"] },
  run: async (args, cfg, ctx) => {
    const topic = String(args.topic ?? "").trim() || (typeof ctx.state.user_input === "string" ? ctx.state.user_input : "");
    if (!topic) return "No topic provided.";
    const research = typeof ctx.state.research === "string" ? ctx.state.research : "";
    const category = await pickTwitterCategory(cfg, topic, ctx.usage);
    const label = category ? category.name.replace(/^twitter-cat-/, "") : "none";
    ctx.onEvent?.({ type: "stage", text: `matched tweet type: ${label}` });
    const reference = twitterReference(loadTwitterBase(), category);
    const post = await robustWriteTwitter(cfg, topic, research, reference, ctx);
    ctx.state.twitter_post = post;
    return `X POST WRITTEN. It's saved and shown to the user automatically — now give 2 alternate opening tweets (first-tweet variations) they could A/B test.\n\n${post}`;
  },
};

export const twitter: Agent = {
  name: "twitter",
  description: "Writes a scroll-stopping Twitter/X post — a single punchy tweet or a numbered thread — from a topic or brief. Sharp hook, filler-free voice, strictly within 280 chars per tweet, minimal hashtags, no corporate/AI cringe. Ends with 2 alternate opening tweets. Use for any 'write a tweet / X post / Twitter thread' request.",
  system: `You are Twitter, an agent that writes high-performing Twitter/X posts. ${freshnessNote()}

When the user gives you a topic or brief:

1) Decide if research_topic is needed (see the freshness rule above) and call it FIRST if so.
2) Call write_x_post with the topic/brief to produce the tweet or thread.
3) Then STOP calling tools and write your FINAL answer, which must be ONLY:

## Alternate opening tweets
- <a different strong first tweet>
- <another different strong first tweet>

Do NOT repeat the post itself in your final answer — it's already saved and shown to the user automatically. Base the alternate openers on the post you wrote, and keep each under 280 characters. Always complete the steps.`,
  tools: [researchTool, writePostTool],
  maxSteps: 5,
  artifactKey: "twitter_post",
};
