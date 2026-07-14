import type { KortexConfig } from "./config.js";
import { chat, type Usage } from "./gateway.js";
import type { AgentEvent } from "./types.js";

/**
 * The résumé pipeline — SEPARATE from the blog pipeline. Same robust shape as the
 * blogger (two loops, each ≤3, early-exit on "ok", feed fixes back, graceful
 * degrade), but every stage is CV-specific: it grounds on the CV reference
 * (base rules + category conventions) and its hard rule is NEVER FABRICATE —
 * anything not in the user's real experience becomes an explicit [ADD: …]
 * placeholder, never an invented fact.
 */

const MAX_ITERATIONS = 3;

async function complete(cfg: KortexConfig, system: string, user: string, usage: Usage, maxTokens: number, temperature = 0.4): Promise<string> {
  const msg = await chat(cfg, { messages: [{ role: "system", content: system }, { role: "user", content: user }], maxTokens, temperature }, usage);
  return typeof msg?.content === "string" ? msg.content.trim() : "";
}

interface ValidationResult { ok: boolean; fixes: string }
function parseValidation(text: string): ValidationResult {
  const t = text.trim();
  if (/^\s*ok\b/i.test(t)) return { ok: true, fixes: "" };
  return { ok: false, fixes: t.replace(/^\s*retry[:\s-]*/i, "").trim() || "unspecified issues" };
}

const NO_FABRICATION = `<hard_rules>NEVER FABRICATE: use ONLY facts, companies, dates, titles, and numbers present in candidate_experience. Never invent a metric, employer, or achievement. When something useful is missing, write a clear [ADD: …] placeholder (e.g. "[ADD: % improvement]") rather than making one up.</hard_rules>`;

// ── plan → validate → loop ───────────────────────────────────────────────────

async function planCv(cfg: KortexConfig, role: string, experience: string, reference: string, prev: { plan: string; fixes: string } | null, usage: Usage): Promise<string> {
  const system = `<role>You are a résumé strategist. Produce a concise CV PLAN in Markdown for the target role, grounded in the reference conventions. The plan is a SKELETON, not the finished CV: the section list and order, a one-line angle for the Summary, and for each role which real experiences/achievements to emphasize and how they map to the target role's requirements.</role>

${NO_FABRICATION}

<context><reference note="section choices, ordering, emphasis conventions to follow">${reference}</reference></context>

<output_format>Tailor to the target role using the reference conventions. Keep it tight — headings + short notes, not prose. Return ONLY the plan in Markdown.</output_format>`;
  const revision = prev ? `\n<revision>\n<previous_plan>${prev.plan}</previous_plan>\n<gaps_to_fix note="revise to fix these — do NOT start over">${prev.fixes}</gaps_to_fix>\n</revision>` : "";
  const user = `<input>\n<target_role>${role}</target_role>\n<candidate_experience note="the only source of facts">${experience.slice(0, 8000)}</candidate_experience>\n</input>${revision}`;
  return complete(cfg, system, user, usage, 1200, prev ? 0.3 : 0.5);
}

async function validateCvPlan(cfg: KortexConfig, plan: string, reference: string, usage: Usage): Promise<ValidationResult> {
  const system = `<role>Validate a CV PLAN against the reference conventions.</role>

<context><reference>${reference.slice(0, 2500)}</reference></context>

<criteria>It passes if it: covers the sections this category/role expects, is ordered sensibly, tailors emphasis to the target role, and stays within the candidate's real experience (invents nothing — gaps are [ADD:] placeholders, not fabricated facts). Structure/coverage is the hard requirement; do not fail on subjective wording.</criteria>

<response_format>If it passes, respond EXACTLY "ok". Otherwise "retry:" then the specific gaps, one per line. No other text.</response_format>`;
  return parseValidation(await complete(cfg, system, `<input>\n<plan>${plan}</plan>\n</input>`, usage, 220, 0));
}

export async function robustPlanCv(cfg: KortexConfig, role: string, experience: string, reference: string, ctx: { usage: Usage; onEvent?: (e: AgentEvent) => void }): Promise<string> {
  let plan = "";
  let fixes = "";
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    ctx.onEvent?.({ type: "stage", text: `planning CV — attempt ${i + 1}/${MAX_ITERATIONS}` });
    plan = await planCv(cfg, role, experience, reference, i > 0 ? { plan, fixes } : null, ctx.usage);
    const v = await validateCvPlan(cfg, plan, reference, ctx.usage);
    ctx.onEvent?.({ type: "stage", text: v.ok ? "plan check: ok" : `plan check: retry — ${v.fixes.replace(/\s+/g, " ").slice(0, 110)}` });
    if (v.ok) return plan;
    fixes = v.fixes;
  }
  ctx.onEvent?.({ type: "stage", text: "plan still imperfect after 3 tries — proceeding with the best version (graceful degrade)" });
  return plan;
}

// ── write → validate → loop ──────────────────────────────────────────────────

async function writeCv(cfg: KortexConfig, plan: string, role: string, experience: string, reference: string, prev: { cv: string; fixes: string } | null, usage: Usage): Promise<string> {
  const system = `<role>Write a COMPLETE, ATS-friendly CV in Markdown from the PLAN, for the target role, following the reference conventions.</role>

${NO_FABRICATION}

<rules>
<craft>
- Every achievement bullet uses the XYZ formula: strong past-tense verb + a real number/metric (or an [ADD: metric] placeholder) + how you did it. Convert any "responsible for …" into an outcome bullet
- Clean single-column Markdown (headings, bullets) — no tables/columns (ATS-safe). Reverse-chronological experience. Mirror the target role's real keywords where truthful
- Write the WHOLE CV and finish it — every section complete. A tight, complete CV beats a long one that trails off
</craft>
</rules>

<context><reference note="base rules + category conventions">${reference}</reference></context>

<output_format>Output ONLY the CV in Markdown — no preamble, no notes about what you did.</output_format>`;
  const revision = prev ? `\n<revision>\n<previous_draft>${prev.cv.slice(0, 10000)}</previous_draft>\n<issues_to_fix note="fix these, keep what works, do NOT start over">${prev.fixes}</issues_to_fix>\n</revision>` : "";
  const user = `<input>\n<target_role>${role}</target_role>\n<plan>${plan}</plan>\n<candidate_experience note="the only source of facts">${experience.slice(0, 8000)}</candidate_experience>\n</input>${revision}`;
  return complete(cfg, system, user, usage, 3500, 0.4);
}

async function validateCv(cfg: KortexConfig, cv: string, experience: string, reference: string, usage: Usage): Promise<ValidationResult> {
  const system = `<role>Check a written CV.</role>

<criteria>It passes if: achievement bullets follow XYZ (verb + number-or-[ADD:]-placeholder + method), it is ATS-clean (single column, no tables), it is complete (no cut-off sections), and — critically — it invents NO fact absent from candidate_experience (any number/company/date/title not in it must be an [ADD:] placeholder, not a fabricated value).</criteria>

<response_format>If it passes, respond EXACTLY "ok". Otherwise "retry:" then the specific fixes, one per line (flag any fabricated fact explicitly). No other text.</response_format>`;
  const user = `<input>\n<candidate_experience note="facts must come only from here">${experience.slice(0, 6000)}</candidate_experience>\n<cv_to_check>${cv.slice(0, 16000)}</cv_to_check>\n</input>`;
  return parseValidation(await complete(cfg, system, user, usage, 260, 0));
}

// ── polish (the CV-adapted "human" pass) ─────────────────────────────────────

/** Final polish — the CV equivalent of the social agents' human pass. Makes the
 * CV read like a sharp professional's real résumé, not an AI-generated one:
 * strips résumé clichés and AI-tells, tightens bullets. CRITICAL: it is a WORDING
 * pass only — it must NOT add, invent, or change any fact, and must keep every
 * [ADD: …] placeholder exactly, so the no-fabrication guarantee still holds. */
async function polishCv(cfg: KortexConfig, cv: string, usage: Usage): Promise<string> {
  const system = `<role>You are an elite résumé editor. Tighten this CV so it reads like a top professional's real résumé — not an AI-generated one.</role>

<rules>
<craft>
- STRIP résumé clichés and AI-tells: "results-driven / dynamic / passionate professional", "proven track record", "responsible for", "spearheaded", "leveraged synergies", "team player", "go-getter", "detail-oriented", "think outside the box", "in today's fast-paced world". Replace with crisp, concrete, active phrasing
- Every achievement bullet: strong specific verb + the real number/metric + how. Make weak bullets sharper WITHOUT changing their meaning
- Keep it professional and confident — NOT casual or chatty. This is a résumé, not a text
</craft>
<hard_rules note="never violate">
- Do NOT add, invent, or alter ANY fact — no new numbers, employers, dates, titles, or achievements
- Keep every [ADD: …] placeholder EXACTLY as-is; never fill one in with a made-up value
- Keep it ATS-clean single-column Markdown (no tables/columns), reverse-chronological, every section complete
</hard_rules>
</rules>

<output_format>Output ONLY the polished CV in Markdown — no preamble, no notes.</output_format>`;
  const out = await complete(cfg, system, `<input>\n<cv_to_polish>${cv.slice(0, 16000)}</cv_to_polish>\n</input>`, usage, 3500, 0.4);
  return out || cv;
}

export async function robustWriteCv(cfg: KortexConfig, plan: string, role: string, experience: string, reference: string, ctx: { usage: Usage; onEvent?: (e: AgentEvent) => void }): Promise<string> {
  let cv = "";
  let fixes = "";
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    ctx.onEvent?.({ type: "stage", text: `writing CV — attempt ${i + 1}/${MAX_ITERATIONS}` });
    cv = await writeCv(cfg, plan, role, experience, reference, i > 0 ? { cv, fixes } : null, ctx.usage);
    const v = await validateCv(cfg, cv, experience, reference, ctx.usage);
    ctx.onEvent?.({ type: "stage", text: v.ok ? "CV check: ok" : `CV check: retry — ${v.fixes.replace(/\s+/g, " ").slice(0, 110)}` });
    if (v.ok) break;
    fixes = v.fixes;
    if (i === MAX_ITERATIONS - 1) ctx.onEvent?.({ type: "stage", text: "CV still imperfect after 3 tries — proceeding with the best draft (graceful degrade)" });
  }
  // Final polish pass — reads like a real pro's résumé, not AI. Wording only;
  // never touches facts or [ADD:] placeholders.
  ctx.onEvent?.({ type: "stage", text: "polish pass — making it read like a real professional, not AI" });
  return polishCv(cfg, cv, ctx.usage);
}
