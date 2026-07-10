import type { KortexConfig } from "./config.js";
import { gateway } from "./gateway.js";
import type { ToolCtx } from "./types.js";
import { robustPlan, robustWrite, matchStyle } from "./blog-pipeline.js";
import type { BlogStyle } from "./library.js";

/**
 * A tool an agent can ACT with. `parameters` is a JSON Schema object (the
 * OpenAI function-calling shape); `run` receives the model's parsed arguments,
 * the config, and a shared context (state + usage + trace), and returns a
 * string OBSERVATION fed back into the ReAct loop.
 */
export interface Tool {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  run: (args: Record<string, unknown>, cfg: KortexConfig, ctx: ToolCtx) => Promise<string> | string;
}

/** Wrap a Tool in the OpenAI tools[] spec shape the gateway expects. */
export function toolSpec(t: Tool): Record<string, unknown> {
  return { type: "function", function: { name: t.name, description: t.description, parameters: t.parameters } };
}

// ── generic web tools (available to any agent) ───────────────────────────────

export const webSearch: Tool = {
  name: "web_search",
  description: "Search the web for current facts, news, data, or to learn what an unfamiliar brand/product/person actually is. Returns the top results as title + url + snippet.",
  parameters: { type: "object", properties: { query: { type: "string", description: "A concise, specific search query." } }, required: ["query"] },
  run: async (args, cfg) => {
    const q = String(args.query ?? "").trim().slice(0, 200);
    if (!q) return "No query provided.";
    const data = await gateway(cfg, "/research", { query: q }, 30_000);
    const results = (data?.results as Array<{ title?: string; url?: string; description?: string }> | undefined) ?? [];
    if (results.length === 0) return "No results found.";
    return results.slice(0, 5).map((r) => `- ${r.title ?? ""} (${r.url ?? ""}): ${r.description ?? ""}`).join("\n");
  },
};

export const readUrl: Tool = {
  name: "read_url",
  description: "Fetch a specific web page and return its readable text content.",
  parameters: { type: "object", properties: { url: { type: "string", description: "The full URL to read." } }, required: ["url"] },
  run: async (args, cfg) => {
    const url = String(args.url ?? "").trim();
    if (!/^https?:\/\//i.test(url)) return "Provide a full http(s) URL.";
    const data = await gateway(cfg, "/research", { url }, 30_000);
    const md = (data?.markdown as string | undefined) ?? "";
    return md.length > 100 ? md.slice(0, 6000) : "Couldn't read that page (empty or blocked).";
  },
};

// ── blog-pipeline tools (the blogger's plan / write stages) ──────────────────

/** plan_blog — runs the robust plan⇄validate loop, stores the outline + chosen
 * style in shared state, and returns the outline so the agent can see it. */
export const planBlogTool: Tool = {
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
    const style = matchStyle(topic, args.style ? String(args.style) : undefined);
    const outline = await robustPlan(cfg, topic, style, ctx);
    ctx.state.blog_outline = outline;
    ctx.state.blog_style = style.name;
    ctx.state.blog_topic = topic;
    return `OUTLINE READY (style: ${style.name}):\n\n${outline}`;
  },
};

/** write_blog — runs the robust write⇄validate loop from the stored outline,
 * stores the finished post in shared state, and returns it so the agent can
 * craft titles/hooks from it. */
export const writeBlogTool: Tool = {
  name: "write_blog",
  description: "Write the full blog post from the outline created by plan_blog. Runs an internal write→validate retry loop. Call this AFTER plan_blog. Returns the finished post.",
  parameters: { type: "object", properties: {}, required: [] },
  run: async (_args, cfg, ctx) => {
    const outline = typeof ctx.state.blog_outline === "string" ? ctx.state.blog_outline : "";
    if (!outline) return "No outline in state — call plan_blog first.";
    const styleName = typeof ctx.state.blog_style === "string" ? ctx.state.blog_style : undefined;
    const topic = typeof ctx.state.blog_topic === "string" ? ctx.state.blog_topic : "";
    const style: BlogStyle = matchStyle(topic, styleName);
    const post = await robustWrite(cfg, outline, style, ctx);
    ctx.state.blog_post = post;
    return `DRAFT WRITTEN (${post.split(/\s+/).length} words). The full post is saved and will be shown to the user automatically — now write the alternate titles and tweet hooks.\n\n${post}`;
  },
};
