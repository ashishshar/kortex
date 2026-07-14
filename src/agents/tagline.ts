import type { Agent } from "../agent.js";
import type { Tool } from "../tools.js";
import { gateway } from "../gateway.js";
import { robustWriteTagline } from "../tagline-pipeline.js";
import { loadTaglineBase, pickTaglineCategory, taglineReference } from "../tagline-library.js";
import { freshnessNote } from "../freshness.js";

/**
 * tagline — a root agent that writes taglines + product/brand descriptions.
 * Self-contained: its own tools + a short-form write⇄validate pipeline
 * (tagline-pipeline.js) that produces a COPY PACK (6-8 tagline options + a short
 * and long description). Shares nothing with the other agents beyond the runtime.
 *
 * Flow: (optionally research a real product) → write_copy_pack (robust
 * write⇄validate loop) → finish with a recommended pick. The pack lives in
 * shared state so it isn't re-emitted through the model.
 */

/** research_topic — pull latest web data about a real product/brand; store in state. */
const researchTool: Tool = {
  name: "research_topic",
  description: "Search the web for CURRENT, real details about a named existing product/brand (features, positioning, competitors) — use this to overcome your stale training knowledge, since what you remember about a real company may no longer be accurate. Call this whenever the brief names a real product/brand. Skip only for a brand-new or hypothetical idea with nothing to look up. Findings are saved and used when writing.",
  parameters: { type: "object", properties: { query: { type: "string", description: "A focused search query." } }, required: ["query"] },
  run: async (args, cfg, ctx) => {
    const q = String(args.query ?? "").trim().slice(0, 200);
    if (!q) return "No query provided.";
    const data = await gateway(cfg, "/research", { query: q }, 30_000);
    const results = (data?.results as Array<{ title?: string; url?: string; description?: string }> | undefined) ?? [];
    if (results.length === 0) { ctx.state.research = ""; return "No results found — write from the brief and general knowledge."; }
    const digest = results.slice(0, 5).map((r) => `- ${r.title ?? ""} (${r.url ?? ""}): ${r.description ?? ""}`).join("\n");
    ctx.state.research = digest;
    return `LATEST FINDINGS (saved — used when writing):\n${digest}`;
  },
};

/** write_copy_pack — robust write⇄validate loop; stores the copy pack in state. */
const writePackTool: Tool = {
  name: "write_copy_pack",
  description: "Write a copy pack — 6-8 distinct tagline options plus a short (meta-length) and long (elevator-pitch) description — for the product/brand/app in the brief. Runs an internal write→validate retry loop (punchy, cliché-free, benefit-led). Returns the pack.",
  parameters: { type: "object", properties: { brief: { type: "string", description: "The product/brand/app brief." } }, required: ["brief"] },
  run: async (args, cfg, ctx) => {
    const brief = String(args.brief ?? "").trim() || (typeof ctx.state.user_input === "string" ? ctx.state.user_input : "");
    if (!brief) return "No brief provided.";
    const research = typeof ctx.state.research === "string" ? ctx.state.research : "";
    const base = loadTaglineBase();
    const category = await pickTaglineCategory(cfg, brief, ctx.usage);
    const label = category ? category.name.replace(/^tagline-cat-/, "") : "none";
    ctx.onEvent?.({ type: "stage", text: `matched copy category: ${label}` });
    const reference = taglineReference(base, category);
    ctx.onEvent?.({ type: "stage", text: reference ? `grounding on ${reference.length} chars (base rules + ${label} examples)` : "no copywriting reference found — using built-in craft only" });
    const pack = await robustWriteTagline(cfg, brief, research, reference, ctx);
    ctx.state.tagline_pack = pack;
    return `COPY PACK WRITTEN. It's saved and shown to the user automatically — now recommend the single strongest tagline and one line on why it wins.\n\n${pack}`;
  },
};

export const tagline: Agent = {
  name: "tagline",
  description: "Writes taglines and product/brand descriptions from a brief — 6-8 distinct, memorable, cliché-free tagline options plus a short (meta-length) and a long (elevator-pitch) description. Ends with a recommended pick. Use for any 'write a tagline / slogan / product description / app description / one-liner' request.",
  system: `You are Tagline, an agent that writes taglines and product/brand descriptions. ${freshnessNote()}

When the user gives you a brief (a product, app, brand, or business):

1) If the brief names a REAL, existing product/brand, call research_topic FIRST — don't rely on stale memory of it. Skip only for a brand-new or hypothetical idea.
2) Call write_copy_pack with the brief to produce the tagline options + short and long descriptions.
3) Then STOP calling tools and write your FINAL answer, which must be ONLY:

## My pick
- **<the single strongest tagline from the pack>** — <one line on why it wins>

Do NOT repeat the full pack in your final answer — it's already saved and shown to the user automatically. Base your pick on the pack you wrote. Always complete the steps.`,
  tools: [researchTool, writePackTool],
  maxSteps: 5,
  artifactKey: "tagline_pack",
};
