import type { Agent } from "../agent.js";
import type { Tool } from "../tools.js";
import type { BlogStyle } from "../library.js";
import { gateway } from "../gateway.js";
import { robustPlan, robustWrite, matchStyle, pickStyle } from "../blog-pipeline.js";
import { freshnessNote } from "../freshness.js";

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

function looksLikeNamedProduct(brief: string): boolean {
  if (/\b(my|our|company|startup|brand|product|app|saas|platform|tool|service|website|site)\b/i.test(brief)) return true;
  if (/[A-Z][a-zA-Z]*[A-Z0-9]/.test(brief)) return true;
  return /\b[a-z0-9-]+\.(ai|io|com|co|app|dev|net|org)\b/i.test(brief);
}

function extractSiteUrls(text: string): string[] {
  const urls: string[] = [];
  for (const m of text.match(/https?:\/\/[^\s)>"']+/gi) || []) {
    urls.push(m.replace(/[.,;:!?)]+$/, ""));
  }
  for (const d of text.match(/\b(?:www\.)?[a-z0-9][a-z0-9-]*\.(?:ai|io|com|co|app|dev|net|org)\b/gi) || []) {
    const host = d.replace(/^www\./i, "");
    if (!urls.some((u) => u.toLowerCase().includes(host.toLowerCase()))) urls.push(`https://${host}`);
  }
  return [...new Set(urls)].slice(0, 2);
}

function productResearchQuery(brief: string): string {
  const domain = brief.match(/\b([a-z0-9-]+\.(?:ai|io|com|co|app|dev|net|org))\b/i)?.[1];
  const camel = brief.match(/\b[A-Z][a-zA-Z0-9]*[A-Z0-9][a-zA-Z0-9]*\b/)?.[0];
  const stripped = brief
    .replace(/^\s*(can you |could you |please )?(write|make|create|draft|generate)\s+(me\s+)?(a|an)\s+/i, "")
    .replace(/\b(blog( post)?|article|essay|post)\s+(to |that |which )?(explain|about|on|for|covering)\s+/i, "")
    .replace(/\b(my website is|website is|site is|url is)\s+/i, "");
  const proper = stripped.match(/\b[A-Z][a-zA-Z0-9]{2,}(?:\s+[A-Z][a-zA-Z0-9]+)?\b/)?.[0];
  const subject = domain || camel || proper || stripped.slice(0, 80);
  return `${subject} — what this product/company is, what it does, key features, who it is for`.slice(0, 200);
}

/** Ground a named product/site: read the URL if given, then search by product identity. */
async function groundProductFacts(
  cfg: Parameters<Tool["run"]>[1],
  brief: string,
  ctx: Parameters<Tool["run"]>[2],
): Promise<string> {
  const parts: string[] = [];
  for (const url of extractSiteUrls(brief)) {
    ctx.onEvent?.({ type: "stage", text: `reading the site: ${url}` });
    try {
      const data = await gateway(cfg, "/research", { url }, 45_000);
      const md = typeof data?.markdown === "string" ? data.markdown.trim() : "";
      const title = typeof data?.title === "string" ? data.title : "";
      if (md.length > 80) {
        parts.push(`SITE CONTENT from ${url}${title ? ` (${title})` : ""} — ground the post in THIS:\n${md.slice(0, 4500)}`);
      }
    } catch { /* blocked / timeout */ }
  }
  const q = productResearchQuery(brief);
  ctx.onEvent?.({ type: "stage", text: `researching the product: ${q.slice(0, 60)}…` });
  try {
    const data = await gateway(cfg, "/research", { query: q }, 30_000);
    const results = (data?.results as Array<{ title?: string; url?: string; description?: string }> | undefined) ?? [];
    if (results.length) {
      parts.push(`WEB FINDINGS:\n${results.slice(0, 8).map((r) => `- ${r.title ?? ""} (${r.url ?? ""}): ${r.description ?? ""}`).join("\n")}`);
    }
  } catch { /* ignore */ }
  return parts.join("\n\n");
}

/** research_topic — pull the LATEST web data on the topic; store it in state so
 * plan_blog and write_blog ground the outline and post in current facts. The
 * root agent decides WHEN to call this (time-sensitive topics), per the lesson
 * that model judgment beats a regex gate. */
const researchTopicTool: Tool = {
  name: "research_topic",
  description: "Search the web for CURRENT, real data, statistics, news, or developments on the topic — use this to overcome your stale training knowledge. Call this FIRST (before plan_blog) whenever the topic touches a named entity, fact, statistic, or anything that could have changed since training. Skip only for a purely timeless/personal topic with no factual claims. The findings are saved and used by the outline and the post.",
  parameters: {
    type: "object",
    properties: { query: { type: "string", description: "A focused search query for the latest data on the topic." } },
    required: ["query"],
  },
  run: async (args, cfg, ctx) => {
    const q = String(args.query ?? "").trim().slice(0, 200);
    if (!q) return "No query provided.";
    // If the query (or prior brief) names a site, read it too.
    const brief = [q, typeof ctx.state.user_input === "string" ? ctx.state.user_input : ""].join(" ");
    const digest = await groundProductFacts(cfg, brief.includes(".") ? brief : q, ctx);
    if (!digest) {
      ctx.state.research = "";
      return "No results found — proceed without web data.";
    }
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

    // Auto-ground named products/sites when the model skipped research_topic —
    // otherwise blogs invent a generic product story (same bug as webpage).
    let research = typeof ctx.state.research === "string" ? ctx.state.research : "";
    const brief = [topic, typeof ctx.state.user_input === "string" ? ctx.state.user_input : ""].filter(Boolean).join("\n");
    if (!research && (looksLikeNamedProduct(brief) || extractSiteUrls(brief).length > 0)) {
      research = await groundProductFacts(cfg, brief, ctx);
      if (research) {
        ctx.state.research = research;
        ctx.onEvent?.({ type: "stage", text: "product research saved — grounding the blog in real facts" });
      } else {
        ctx.onEvent?.({ type: "stage", text: "product research found nothing — proceeding with the brief only" });
      }
    }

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
  system: `You are Blogger, the orchestrator of a blog-writing pipeline. ${freshnessNote()}

When the user gives you a topic:

1) Decide if research_topic is needed (see the freshness rule above) and call it FIRST if so. ALWAYS research when the topic names a real company, product, or website URL — never invent what they do from memory.
2) Call plan_blog with the topic (pass a "style" only if the user explicitly named a blogger/style to match) to create a validated outline. plan_blog will auto-research named products/sites if you skipped step 1.
3) Call write_blog to produce the full draft from that outline. When web/site data is present, describe what THAT product actually does — no generic filler.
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
