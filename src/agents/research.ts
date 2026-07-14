import type { Agent } from "../agent.js";
import type { Tool } from "../tools.js";
import { gateway } from "../gateway.js";
import { robustWriteGeneric, type PipelineSpec } from "../generic-pipeline.js";
import { loadBase, pickCategory, cardReference } from "../cardlib.js";
import { freshnessNote } from "../freshness.js";

/**
 * research — a root agent that produces a grounded RESEARCH BRIEF on any
 * question: market/competitor/trend/comparison/explainer. It runs MULTIPLE web
 * searches (different angles) before writing, then a write⇄validate loop holds
 * the report to the category card's standard: findings with sources, numbers
 * over adjectives, a clear bottom line — never a generic essay.
 */

const SPEC: PipelineSpec = {
  noun: "research brief",
  referenceNote: "research-brief craft — structure, sourcing discipline, failure modes",
  writerSystem: `<role>You are a sharp research analyst writing a decision-ready RESEARCH BRIEF. The reader is busy — they want what's TRUE, what it MEANS, and what to DO.</role>

<rules>
<craft>
- Lead with a BOTTOM LINE UP FRONT: 2-3 sentences answering the actual question before any detail
- Organize findings under scannable ## headings that follow the category card's structure
- Every factual claim that came from web_data cites its source inline as (source: domain.com). Claims from general knowledge get no fake citation
- Numbers over adjectives: "grew 40% YoY" beats "growing fast". If a number is unknown, say "no reliable figure found" — NEVER invent one
- Separate FACTS (sourced) from ANALYSIS (your read) — mark analysis plainly ("My read:", "This suggests…")
- End with "## What I'd do next" — 2-4 concrete next actions or open questions
</craft>
<hard_rules>
- NEVER fabricate statistics, quotes, studies, or sources. Unverified ≠ unsayable — just label it as general knowledge or an estimate
- If web_data is thin or missing, say so explicitly at the top and write the best general-knowledge brief you can, clearly labeled
</hard_rules>
</rules>

<output_format>Markdown: bottom line first, ## sections per the category card, "## What I'd do next" last. No preamble, no meta-commentary.</output_format>`,
  validatorRole: "Now check a RESEARCH BRIEF as a skeptical executive who will make a real decision from it.",
  validatorCriteria: `- opens with a genuine bottom-line-up-front that answers the question (not throat-clearing)
- web_data claims carry inline (source: …) citations; NO invented statistics, studies, or sources anywhere
- facts and the writer's own analysis are clearly separated
- numbers are used where they exist; missing data is admitted, not papered over
- structure follows the category card; sections are scannable
- ends with concrete next actions / open questions
- no filler ("in today's fast-paced world"), no hedging every sentence, no generic essay padding`,
  polishSystem: `<role>You are a senior analyst doing a FINAL editorial pass on a research brief. Make it tighter and more decision-ready without changing any facts.</role>
<rules>
- Cut redundant sentences and filler; sharpen vague lines into specific ones
- Do NOT add, remove, or alter any factual claim, number, or citation
- Keep the exact section structure
</rules>
<output_format>Output ONLY the polished brief, nothing else.</output_format>`,
  writerMaxTokens: 2200,
  firstTemperature: 0.7,
};

const webResearchTool: Tool = {
  name: "web_research",
  description: "Search the web for current, real data on ONE angle of the question. Call this 2-4 times with DIFFERENT focused queries (the market size, the competitors, the recent news, the counter-evidence) BEFORE writing — a brief built on one search is weak. Findings accumulate and are used when writing.",
  parameters: { type: "object", properties: { query: { type: "string", description: "One focused search query for one angle." } }, required: ["query"] },
  run: async (args, cfg, ctx) => {
    const q = String(args.query ?? "").trim().slice(0, 200);
    if (!q) return "No query provided.";
    const data = await gateway(cfg, "/research", { query: q }, 30_000);
    const results = (data?.results as Array<{ title?: string; url?: string; description?: string }> | undefined) ?? [];
    if (results.length === 0) return "No results for this query — try a different angle or proceed.";
    const digest = results.slice(0, 5).map((r) => `- ${r.title ?? ""} (${r.url ?? ""}): ${r.description ?? ""}`).join("\n");
    const prev = typeof ctx.state.research === "string" ? ctx.state.research : "";
    ctx.state.research = `${prev}\n\n[query: ${q}]\n${digest}`.trim();
    return `FINDINGS SAVED for "${q}":\n${digest}`;
  },
};

const writeReportTool: Tool = {
  name: "write_research_brief",
  description: "Write the final research brief from ALL accumulated web findings. Runs an internal write→validate retry loop (bottom-line-first, sourced claims, no invented numbers). Call AFTER your web_research calls. Returns the finished brief.",
  parameters: { type: "object", properties: { question: { type: "string", description: "The research question / brief." } }, required: ["question"] },
  run: async (args, cfg, ctx) => {
    const question = String(args.question ?? "").trim() || (typeof ctx.state.user_input === "string" ? ctx.state.user_input : "");
    if (!question) return "No question provided.";
    const research = typeof ctx.state.research === "string" ? ctx.state.research : "";
    const category = await pickCategory(cfg, "research", question, ctx.usage);
    ctx.onEvent?.({ type: "stage", text: `matched brief type: ${category ? category.name.replace(/^research-cat-/, "") : "general"}` });
    const reference = cardReference(loadBase("research"), category);
    const report = await robustWriteGeneric(SPEC, cfg, question, research, reference, ctx);
    ctx.state.research_brief = report;
    return `BRIEF WRITTEN. It's saved and shown to the user automatically — now list the 2-3 weakest points of evidence (where the data was thin) so the user knows what to double-check.\n\n${report}`;
  },
};

export const research: Agent = {
  name: "research",
  description: "Researches any question with multiple web searches and writes a decision-ready research brief — market research, competitor analysis, X-vs-Y comparisons, trend reports, deep topic explainers. Bottom line first, sourced claims, no invented numbers. Use for 'research…', 'compare…', 'analyze the market for…', 'what's the state of…'.",
  system: `You are Research, an agent that produces grounded research briefs. ${freshnessNote()}

When the user gives you a question:

1) Call web_research 2-4 times with DIFFERENT focused queries covering distinct angles (the thing itself, competitors/alternatives, numbers/market data, recent developments or counter-evidence). Skip only if the question is purely conceptual with nothing to look up.
2) Call write_research_brief to produce the brief from everything found.
3) Then STOP calling tools and write your FINAL answer, which must be ONLY:

## Double-check before relying on this
- <the 2-3 weakest evidence points and what would confirm them>

Do NOT repeat the brief itself — it's already saved and shown automatically. Always complete all steps.`,
  tools: [webResearchTool, writeReportTool],
  maxSteps: 7,
  artifactKey: "research_brief",
};
