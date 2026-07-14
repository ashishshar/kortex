import type { Agent } from "../agent.js";
import type { Tool } from "../tools.js";
import { gateway } from "../gateway.js";
import { robustWriteInstagram } from "../instagram-pipeline.js";
import { loadInstagramBase, pickInstagramCategory, instagramReference } from "../instagram-library.js";
import { freshnessNote } from "../freshness.js";

/**
 * instagram — a root agent that writes Instagram captions. Self-contained: its
 * own tools + a short-form write⇄validate pipeline (instagram-pipeline.js).
 * Shares nothing with the blogger/résumé/linkedin agents beyond the runtime.
 *
 * Flow: (optionally research a time-sensitive topic) → write_instagram_post
 * (robust write⇄validate loop) → finish with a visual idea + 2 alternate first
 * lines. The caption lives in shared state so it isn't re-emitted by the model.
 */

/** research_topic — pull latest web data for a time-sensitive caption; store in state. */
const researchTool: Tool = {
  name: "research_topic",
  description: "Search the web for CURRENT, real data/news on the topic — use this to overcome your stale training knowledge. Call it whenever the caption touches a named entity, fact, statistic, or anything that could have changed since training. Skip only for purely personal/lifestyle/timeless-story captions with no factual claims. Findings are saved and used when writing.",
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

/** write_instagram_post — robust write⇄validate loop; stores the caption in state. */
const writePostTool: Tool = {
  name: "write_instagram_post",
  description: "Write a scroll-stopping Instagram caption on the topic/brief. Runs an internal write→validate retry loop (hook in the ~125-char fold, tasteful emoji, scannable, one CTA, curated hashtags). Returns the finished caption + hashtags.",
  parameters: { type: "object", properties: { topic: { type: "string", description: "The topic or brief for the caption." } }, required: ["topic"] },
  run: async (args, cfg, ctx) => {
    const topic = String(args.topic ?? "").trim() || (typeof ctx.state.user_input === "string" ? ctx.state.user_input : "");
    if (!topic) return "No topic provided.";
    const research = typeof ctx.state.research === "string" ? ctx.state.research : "";
    const category = await pickInstagramCategory(cfg, topic, ctx.usage);
    const label = category ? category.name.replace(/^instagram-cat-/, "") : "none";
    ctx.onEvent?.({ type: "stage", text: `matched caption type: ${label}` });
    const reference = instagramReference(loadInstagramBase(), category);
    const post = await robustWriteInstagram(cfg, topic, research, reference, ctx);
    ctx.state.instagram_post = post;
    return `CAPTION WRITTEN. It's saved and shown to the user automatically — now suggest a visual (the image/reel concept to pair with it) and 2 alternate opening lines they could A/B test.\n\n${post}`;
  },
};

export const instagram: Agent = {
  name: "instagram",
  description: "Writes a scroll-stopping Instagram caption from a topic or brief — a hook inside the ~125-char fold, tasteful emoji, scannable line breaks, one clear CTA, and a curated hashtag block. Ends with a suggested visual and 2 alternate opening lines. Use for any 'write an Instagram post/caption' request.",
  system: `You are Instagram, an agent that writes high-performing Instagram captions. ${freshnessNote()}

When the user gives you a topic or brief:

1) Decide if research_topic is needed (see the freshness rule above) and call it FIRST if so.
2) Call write_instagram_post with the topic/brief to produce the caption + hashtags.
3) Then STOP calling tools and write your FINAL answer, which must be ONLY:

## Visual to pair
- <a concrete image or reel concept that fits the caption>

## Alternate opening lines
- <a different strong first line>
- <another different strong first line>

Do NOT repeat the caption itself in your final answer — it's already saved and shown to the user automatically. Base the visual idea and alternate lines on the caption you wrote. Always complete the steps.`,
  tools: [researchTool, writePostTool],
  maxSteps: 5,
  artifactKey: "instagram_post",
};
