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

const NO_FABRICATION = `HARD RULE — NEVER FABRICATE: use ONLY facts, companies, dates, titles, and numbers present in the candidate's real experience below. Never invent a metric, employer, or achievement. When something useful is missing, write a clear [ADD: …] placeholder (e.g. "[ADD: % improvement]") rather than making one up.`;

// ── plan → validate → loop ───────────────────────────────────────────────────

async function planCv(cfg: KortexConfig, role: string, experience: string, reference: string, prev: { plan: string; fixes: string } | null, usage: Usage): Promise<string> {
  const system = `You are a résumé strategist. Produce a concise CV PLAN in Markdown for the TARGET ROLE, grounded in the reference conventions below. The plan is a SKELETON, not the finished CV: the section list and order, a one-line angle for the Summary, and for each role which real experiences/achievements to emphasize and how they map to the target role's requirements.

${NO_FABRICATION}

Tailor to the target role using the reference conventions (section choices, ordering, emphasis). Keep it tight — headings + short notes, not prose. Return ONLY the plan in Markdown.

${reference}`;
  const revision = prev ? `\n\nYOUR PREVIOUS PLAN (revise it to fix the gaps below — do NOT start over):\n${prev.plan}\n\nGAPS TO FIX:\n${prev.fixes}` : "";
  return complete(cfg, system, `TARGET ROLE: ${role}\n\nCANDIDATE'S REAL EXPERIENCE (the only source of facts):\n${experience.slice(0, 8000)}${revision}`, usage, 1200, prev ? 0.3 : 0.5);
}

async function validateCvPlan(cfg: KortexConfig, plan: string, reference: string, usage: Usage): Promise<ValidationResult> {
  const system = `Validate a CV PLAN against the reference conventions. It passes if it: covers the sections this category/role expects, is ordered sensibly, tailors emphasis to the target role, and stays within the candidate's real experience (invents nothing — gaps are [ADD:] placeholders, not fabricated facts). Structure/coverage is the hard requirement; do not fail on subjective wording.
If it passes, respond EXACTLY "ok". Otherwise "retry:" then the specific gaps, one per line. No other text.

${reference.slice(0, 2500)}`;
  return parseValidation(await complete(cfg, system, `PLAN:\n${plan}`, usage, 220, 0));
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
  const system = `Write a COMPLETE, ATS-friendly CV in Markdown from the PLAN, for the TARGET ROLE, following the reference conventions.

${NO_FABRICATION}

Rules:
- Every achievement bullet uses the XYZ formula: strong past-tense verb + a real number/metric (or an [ADD: metric] placeholder) + how you did it. Convert any "responsible for …" into an outcome bullet.
- Clean single-column Markdown (headings, bullets) — no tables/columns (ATS-safe). Reverse-chronological experience. Mirror the target role's real keywords where truthful.
- Write the WHOLE CV and finish it — every section complete. A tight, complete CV beats a long one that trails off.
- Output ONLY the CV in Markdown — no preamble, no notes about what you did.

=== REFERENCE (base rules + category conventions) ===
${reference}`;
  const revision = prev ? `\n\nYOUR PREVIOUS DRAFT (fix the issues below, keep what works, do NOT start over):\n${prev.cv.slice(0, 10000)}\n\nISSUES TO FIX:\n${prev.fixes}` : "";
  return complete(cfg, system, `TARGET ROLE: ${role}\n\nPLAN:\n${plan}\n\nCANDIDATE'S REAL EXPERIENCE (the only source of facts):\n${experience.slice(0, 8000)}${revision}`, usage, 3500, 0.4);
}

async function validateCv(cfg: KortexConfig, cv: string, experience: string, reference: string, usage: Usage): Promise<ValidationResult> {
  const system = `Check a written CV. It passes if: achievement bullets follow XYZ (verb + number-or-[ADD:]-placeholder + method), it is ATS-clean (single column, no tables), it is complete (no cut-off sections), and — critically — it invents NO fact absent from the candidate's real experience (any number/company/date/title not in the experience must be an [ADD:] placeholder, not a fabricated value).
If it passes, respond EXACTLY "ok". Otherwise "retry:" then the specific fixes, one per line (flag any fabricated fact explicitly). No other text.`;
  return parseValidation(await complete(cfg, system, `CANDIDATE'S REAL EXPERIENCE (facts must come only from here):\n${experience.slice(0, 6000)}\n\nCV TO CHECK:\n${cv.slice(0, 16000)}`, usage, 260, 0));
}

export async function robustWriteCv(cfg: KortexConfig, plan: string, role: string, experience: string, reference: string, ctx: { usage: Usage; onEvent?: (e: AgentEvent) => void }): Promise<string> {
  let cv = "";
  let fixes = "";
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    ctx.onEvent?.({ type: "stage", text: `writing CV — attempt ${i + 1}/${MAX_ITERATIONS}` });
    cv = await writeCv(cfg, plan, role, experience, reference, i > 0 ? { cv, fixes } : null, ctx.usage);
    const v = await validateCv(cfg, cv, experience, reference, ctx.usage);
    ctx.onEvent?.({ type: "stage", text: v.ok ? "CV check: ok" : `CV check: retry — ${v.fixes.replace(/\s+/g, " ").slice(0, 110)}` });
    if (v.ok) return cv;
    fixes = v.fixes;
  }
  ctx.onEvent?.({ type: "stage", text: "CV still imperfect after 3 tries — proceeding with the best draft (graceful degrade)" });
  return cv;
}
