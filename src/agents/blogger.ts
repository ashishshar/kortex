import type { Agent } from "../agent.js";
import type { Tool } from "../tools.js";
import type { BlogStyle } from "../library.js";
import { gateway } from "../gateway.js";
import { robustPlan, robustWrite, matchStyle, pickStyle } from "../blog-pipeline.js";

/**
 * blogger — the first root agent. A self-contained module: its Agent definition
 * AND its own tools (plan_blog / write_blog) live here, so it's easy to see
 * everything one agent does in one place. Copy this file's shape to add the next
 * root agent.
 *
 * It's a ReAct agent that plans (retry-loop outline, style-matched), writes
 * (retry-loop draft), then finishes with alternate titles + tweet hooks. The
 * full post is written to shared state so it's never re-emitted through the model.
 */

/** research_topic — pull the LATEST web data on the topic; store it in state so
 * plan_blog and write_blog ground the outline and post in current facts. The
 * root agent decides WHEN to call this (time-sensitive topics), per the lesson
 * that model judgment beats a regex gate. */
const researchTopicTool: Tool = {
  name: "research_topic",
  description: "Search the web for the LATEST data, statistics, news, or recent developments on the topic. Call this FIRST (before plan_blog) when the topic is time-sensitive or would benefit from current facts/numbers — 'latest', trends, recent events, fast-moving fields, anything dated. Skip it for evergreen topics. The findings are saved and used by the outline and the post.",
  parameters: {
    type: "object",
    properties: { query: { type: "string", description: "A focused search query for the latest data on the topic." } },
    required: ["query"],
  },
  run: async (args, cfg, ctx) => {
    const q = String(args.query ?? "").trim().slice(0, 200);
    if (!q) return "No query provided.";
    const data = await gateway(cfg, "/research", { query: q }, 30_000);
    const results = (data?.results as Array<{ title?: string; url?: string; description?: string }> | undefined) ?? [];
    if (results.length === 0) {
      ctx.state.research = "";
      return "No results found — proceed without web data.";
    }
    const digest = results.slice(0, 6).map((r) => `- ${r.title ?? ""} (${r.url ?? ""}): ${r.description ?? ""}`).join("\n");
    ctx.state.research = digest;
    return `LATEST FINDINGS (saved — the outline and post will use these facts):\n${digest}`;
  },
};

/** plan_blog — robust plan⇄validate loop; stores outline + style in state. */
const planBlogTool: Tool = {
  name: "plan_blog",
  description: "Create a validated blog OUTLINE for a topic, matched to a reference blogger style. Runs an internal plan→validate retry loop. Call this FIRST. Returns the outline.",
  parameters: {
    type: "object",
    properties: {
      topic: { type: "string", description: "The blog topic." },
      style: { type: "string", description: "Optional: a reference blogger style to match (e.g. 'paul-graham', 'seth-godin'). Omit to auto-match by topic." },
    },
    required: ["topic"],
  },
  run: async (args, cfg, ctx) => {
    const topic = String(args.topic ?? "").trim();
    if (!topic) return "No topic provided.";
    // Smart per-topic style selection (the model picks the best-fit writer for
    // the genre/sector), not the old keyword default that fell to Housel.
    const style = await pickStyle(cfg, topic, args.style ? String(args.style) : undefined, ctx.usage);
    ctx.onEvent?.({ type: "stage", text: `matched writing style: ${style.name}` });
    const research = typeof ctx.state.research === "string" ? ctx.state.research : "";
    const outline = await robustPlan(cfg, topic, style, ctx, research);
    ctx.state.blog_outline = outline;
    ctx.state.blog_style = style.name;
    ctx.state.blog_topic = topic;
    return `OUTLINE READY (style: ${style.name}):\n\n${outline}`;
  },
};

/** write_blog — robust write⇄validate loop from the stored outline; stores post. */
const writeBlogTool: Tool = {
  name: "write_blog",
  description: "Write the full blog post from the outline created by plan_blog. Runs an internal write→validate retry loop. Call this AFTER plan_blog. Returns the finished post.",
  parameters: { type: "object", properties: {}, required: [] },
  run: async (_args, cfg, ctx) => {
    const outline = typeof ctx.state.blog_outline === "string" ? ctx.state.blog_outline : "";
    if (!outline) return "No outline in state — call plan_blog first.";
    const styleName = typeof ctx.state.blog_style === "string" ? ctx.state.blog_style : undefined;
    const topic = typeof ctx.state.blog_topic === "string" ? ctx.state.blog_topic : "";
    const style: BlogStyle = matchStyle(topic, styleName);
    const research = typeof ctx.state.research === "string" ? ctx.state.research : "";
    const post = await robustWrite(cfg, outline, style, ctx, research);
    ctx.state.blog_post = post;
    return `DRAFT WRITTEN (${post.split(/\s+/).length} words). The full post is saved and will be shown to the user automatically — now write the alternate titles and tweet hooks.\n\n${post}`;
  },
};

export const blogger: Agent = {
  name: "blogger",
  description: "Writes complete, publish-ready blog posts. Plans a style-matched outline (with a validate/retry loop), writes the full draft (with a validate/retry loop), and ends with alternate titles and tweet hooks.",
  system: `You are Blogger, the orchestrator of a blog-writing pipeline. When the user gives you a topic:

1) If the topic is time-sensitive or would benefit from current data/statistics/recent developments (anything with "latest", trends, recent events, fast-moving fields, or a year/date), call research_topic FIRST to gather the latest facts. Skip it for evergreen topics.
2) Call plan_blog with the topic (pass a "style" only if the user explicitly named a blogger/style to match) to create a validated outline.
3) Call write_blog to produce the full draft from that outline.
4) Then STOP calling tools and write your FINAL answer, which must be ONLY:

## Alternate titles
1. <title>
2. <title>
3. <title>

## Tweet hooks
- <tweet-length hook>
- <tweet-length hook>

Do NOT repeat the blog post itself in your final answer — it is already saved and will be shown to the user automatically. Base the titles and hooks on the post you just wrote. Always complete all three steps; never stop after planning.`,
  tools: [researchTopicTool, planBlogTool, writeBlogTool],
  maxSteps: 6,
  artifactKey: "blog_post",
};
