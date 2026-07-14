/**
 * Deck planner — one locked DeckPlan (thesis + slide list) before writing.
 * Funded-deck DNA grounds craft; company site catalog grounds needsProof.
 * Writer fills ONLY this plan after validation locks it.
 */

import type { KortexConfig } from "./config.js";
import { chat, type Usage } from "./gateway.js";
import type { AgentEvent } from "./types.js";
import { ANTI_GENERIC } from "./sharpen.js";
import { parseSlideMarkdown } from "./deck-export.js";

export type DeckProofNeed =
  | "none"
  | "metric"
  | "fal"
  | `fal:${string}`
  | `site:${string}`;

export interface DeckPlanSlide {
  intent: string;
  type: string;
  claim: string;
  needsProof: DeckProofNeed | string;
}

export interface DeckPlan {
  thesis: string;
  openWith: string;
  slides: DeckPlanSlide[];
}

const VALID_TYPES = new Set([
  "title", "section", "content", "two-column", "quote", "stat",
  "matrix", "metrics", "steps", "split", "photo-band",
]);

const VISUAL_TYPES = new Set(["split", "photo-band"]);

const MAX_PLAN_ITERS = 3;

function parseJsonObject(text: string): Record<string, unknown> | null {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    return JSON.parse(m[0]) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function normalizeDeckPlan(raw: unknown): DeckPlan | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const thesis = typeof o.thesis === "string" ? o.thesis.trim() : "";
  const openWith = typeof o.openWith === "string" ? o.openWith.trim() : "";
  const slidesRaw = Array.isArray(o.slides) ? o.slides : [];
  const slides: DeckPlanSlide[] = [];
  for (const s of slidesRaw) {
    if (!s || typeof s !== "object") continue;
    const row = s as Record<string, unknown>;
    const intent = typeof row.intent === "string" ? row.intent.trim() : "";
    const type = typeof row.type === "string" ? row.type.trim().toLowerCase() : "";
    const claim = typeof row.claim === "string" ? row.claim.trim() : "";
    const needsProof = typeof row.needsProof === "string" ? row.needsProof.trim().toLowerCase() : "none";
    if (!intent || !type || !claim) continue;
    slides.push({ intent, type, claim, needsProof });
  }
  if (!thesis || !openWith || slides.length === 0) return null;
  return { thesis, openWith, slides };
}

/** Deterministic plan lint. catalogKeys = site page keys (hero, brands, …). */
export function lintDeckPlan(
  plan: DeckPlan,
  opts: { catalogKeys?: string[]; hasTractionSignal?: boolean } = {},
): string | null {
  const n = plan.slides.length;
  if (n < 8 || n > 14) {
    return `Plan must have 8–14 slides (got ${n}).`;
  }
  if (plan.thesis.length < 20) {
    return `thesis too short — explain why THIS arc fits THIS company.`;
  }
  if (plan.openWith.length < 12) {
    return `openWith too short — justify the opening beat.`;
  }
  const catalog = new Set((opts.catalogKeys ?? []).map((k) => k.toLowerCase()));
  let siteProofs = 0;
  let visualBeats = 0;

  for (let i = 0; i < plan.slides.length; i++) {
    const s = plan.slides[i];
    if (!VALID_TYPES.has(s.type)) {
      return `Slide ${i + 1}: invalid type "${s.type}". Use one of: ${[...VALID_TYPES].join(", ")}.`;
    }
    const proof = s.needsProof;
    if (proof.startsWith("site:")) {
      const key = proof.slice(5);
      siteProofs++;
      if (catalog.size && !catalog.has(key)) {
        return `Slide ${i + 1}: needsProof "${proof}" not in site catalog (${[...catalog].join(", ") || "empty"}). Use a listed page or "none".`;
      }
      if (!VISUAL_TYPES.has(s.type)) {
        return `Slide ${i + 1}: site proof requires type split or photo-band (got ${s.type}).`;
      }
      visualBeats++;
    } else if (proof === "fal" || proof.startsWith("fal:")) {
      if (!VISUAL_TYPES.has(s.type)) {
        return `Slide ${i + 1}: fal proof requires type split or photo-band (got ${s.type}).`;
      }
      visualBeats++;
    } else if (proof !== "none" && proof !== "metric") {
      return `Slide ${i + 1}: needsProof must be none | metric | fal | fal:<slot> | site:<pageKey> (got "${proof}").`;
    }
    if (s.type === "metrics" || s.type === "stat") {
      if (opts.hasTractionSignal === false && /traction|revenue|mrr|arr|users|growth/i.test(`${s.intent} ${s.claim}`)) {
        return `Slide ${i + 1}: no traction signals in brief/research — drop fake traction metrics or mark needsProof none with [ADD:] intent, not invented numbers.`;
      }
    }
  }

  if (catalog.size > 0 && siteProofs < 2) {
    return `Site catalog exists — plan needs ≥2 slides with needsProof site:<page> on split/photo-band (found ${siteProofs}).`;
  }
  if (catalog.size > 0 && visualBeats < 2) {
    return `Site catalog exists — need ≥2 visual beats (split/photo-band with site proof).`;
  }
  if (catalog.size === 0 && visualBeats < 1) {
    // No real site — require at least one fal visual so the deck isn't text-only
    return `No site catalog — plan ≥1 split/photo-band with needsProof "fal" (fal.ai still) so the deck has a real visual.`;
  }

  const first = plan.slides[0];
  const last = plan.slides[plan.slides.length - 1];
  if (first.type !== "title") {
    return `First slide must be type title (got ${first.type}).`;
  }
  if (last.type !== "title" && last.type !== "content") {
    return `Last slide should be title or content close (got ${last.type}).`;
  }
  return null;
}

/**
 * After write: draft must roughly follow locked plan (count, types, site markers).
 */
export function lintDraftAgainstPlan(md: string, plan: DeckPlan): string | null {
  const slides = parseSlideMarkdown(md);
  const pn = plan.slides.length;
  if (slides.length < Math.max(8, pn - 2) || slides.length > pn + 2) {
    return `Draft has ${slides.length} slides but locked plan has ${pn}. Follow the plan (±2 max).`;
  }

  // Require each planned site proof key to appear at least once (before capture rewrite)
  const onlyNumeric = /\[\[SITE_SHOT:\d+\]\]/i.test(md) && !/\[\[SITE_SHOT:[a-zA-Z]/i.test(md);
  if (!onlyNumeric) {
    const needed = plan.slides
      .filter((s) => s.needsProof.startsWith("site:"))
      .map((s) => s.needsProof.slice(5).toLowerCase());
    for (const key of [...new Set(needed)]) {
      if (!new RegExp(`\\[\\[SITE_SHOT:${key}\\]\\]`, "i").test(md)) {
        return `Locked plan requires [[SITE_SHOT:${key}]] but draft is missing it. Put - [[SITE_SHOT:${key}]] on the matching split/photo-band slide.`;
      }
    }
    const falNeeded = plan.slides.filter((s) => s.needsProof === "fal" || s.needsProof.startsWith("fal:"));
    if (falNeeded.length && !/\[\[FAL_IMG/i.test(md) && !/\[\[LOCAL_IMG:/i.test(md)) {
      return `Locked plan requires fal visuals — put - [[FAL_IMG:slot]] on each fal split/photo-band slide.`;
    }
  }

  // Soft type check on first / last
  if (slides[0]?.type !== "title") {
    return `Draft must open with a title slide (plan requires it).`;
  }

  return null;
}

export function planToWriterBlurb(plan: DeckPlan): string {
  const lines = plan.slides.map((s, i) =>
    `${i + 1}. **${s.type}** — ${s.claim}\n   intent: ${s.intent} · proof: ${s.needsProof}`,
  );
  return `## LOCKED DECK PLAN (law — do not invent a different arc)
thesis: ${plan.thesis}
openWith: ${plan.openWith}

Slides (${plan.slides.length}):
${lines.join("\n")}

Write exactly these beats in order. For needsProof site:X use dash bullet - [[SITE_SHOT:X]] on that slide.
For needsProof fal or fal:slot use dash bullet - [[FAL_IMG:slot]] (fal.ai generates a still — not a fake screenshot of a real site).
For needsProof metric use metrics/stat. For none do not force a screenshot.`;
}

export function hasTractionSignal(text: string): boolean {
  return /\b(mrr|arr|revenue|\$\d|users?|customers?|growth\s*%|retained|paying|bookings)\b/i.test(text);
}

async function complete(
  cfg: KortexConfig,
  system: string,
  user: string,
  usage: Usage,
  maxTokens: number,
  temperature: number,
): Promise<string> {
  const msg = await chat(
    cfg,
    {
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      maxTokens,
      temperature,
    },
    usage,
  );
  return typeof msg?.content === "string" ? msg.content.trim() : "";
}

function parseValidation(text: string): { ok: boolean; fixes: string } {
  const t = text.trim();
  if (/^\s*ok\b/i.test(t)) return { ok: true, fixes: "" };
  return { ok: false, fixes: t.replace(/^\s*retry[:\s-]*/i, "").trim() || "unspecified issues" };
}

export interface PlanDeckOpts {
  brief: string;
  research: string;
  siteCatalog: string;
  catalogKeys: string[];
  refDna: string;
  onEvent?: (e: AgentEvent) => void;
}

/**
 * Planner write⇄validate loop. Locks a per-company DeckPlan grounded on ref DNA.
 */
export async function robustPlanDeck(
  cfg: KortexConfig,
  usage: Usage,
  opts: PlanDeckOpts,
): Promise<DeckPlan> {
  const traction = hasTractionSignal(`${opts.brief}\n${opts.research}`);
  const catalogNote = opts.catalogKeys.length
    ? `Site pages available for needsProof: ${opts.catalogKeys.map((k) => `site:${k}`).join(", ")}. Use ≥2 site proofs on split/photo-band. Optional: 1 slide with needsProof "fal" for a conceptual fal.ai still (vision / market metaphor) — never replace a real product page with fal.`
    : `No site catalog — use needsProof "fal" or "fal:product" / "fal:vision" on ≥1 split/photo-band (fal.ai stills). Also "none" or "metric" where appropriate. Do NOT invent site: keys.`;

  const system = `<role>You are a pitch-deck PLANNER. Design a unique slide plan for THIS company — not a generic Sequoia 13-slide clone.</role>

<rules>
- Output ONLY JSON (no markdown fences).
- thesis: why THIS arc for THIS company (1–2 sentences)
- openWith: why we open this way
- slides: 8–14 items with intent, type, claim, needsProof
- types: title|content|split|photo-band|metrics|stat|matrix|steps|two-column|quote|section
- needsProof: "none" | "metric" | "fal" | "fal:<slot>" | "site:<pageKey>" (only site keys that exist)
- Remixed funded-deck MECHANICS from reference DNA (one idea/slide, visceral problem, honest traction, concrete ask) — NEVER copy those companies' content
- Skip beats with no facts; prefer [ADD:] honesty over fake traction
- First slide title; end on title or content close
</rules>

<output_format>
{
  "thesis": "…",
  "openWith": "…",
  "slides": [
    { "intent": "…", "type": "title", "claim": "…", "needsProof": "none" }
  ]
}
</output_format>`;

  let plan: DeckPlan | null = null;
  let fixes = "";
  for (let i = 0; i < MAX_PLAN_ITERS; i++) {
    opts.onEvent?.({ type: "stage", text: `planning deck · attempt ${i + 1} of ${MAX_PLAN_ITERS}` });
    const revision = i > 0 && plan
      ? `\n<revision>\n<previous_plan>${JSON.stringify(plan)}</previous_plan>\n<issues_to_fix>${fixes}</issues_to_fix>\n</revision>`
      : "";
    const user = `<brief>${opts.brief}</brief>
<web_and_site>${opts.research.slice(0, 2800)}</web_and_site>
${opts.siteCatalog ? `<site_catalog>${opts.siteCatalog.slice(0, 2000)}</site_catalog>` : ""}
<ref_dna note="funded-deck craft — remix mechanics only">${opts.refDna.slice(0, 2500) || "(none)"}</ref_dna>
<constraints>${catalogNote}
Traction signals in brief/research: ${traction ? "yes — metrics OK if real" : "no — do not invent traction metrics slides"}</constraints>${revision}`;

    const raw = await complete(cfg, system, user, usage, 2200, i === 0 ? 0.55 : 0.3);
    const parsed = normalizeDeckPlan(parseJsonObject(raw));
    if (!parsed) {
      fixes = "Return valid JSON with thesis, openWith, and slides[].";
      opts.onEvent?.({ type: "stage", text: "plan needs fix · invalid JSON" });
      continue;
    }
    plan = parsed;
    const lint = lintDeckPlan(plan, { catalogKeys: opts.catalogKeys, hasTractionSignal: traction });
    if (lint) {
      fixes = lint;
      opts.onEvent?.({ type: "stage", text: `plan needs fix · ${lint.slice(0, 90)}` });
      continue;
    }

    opts.onEvent?.({ type: "stage", text: "reviewing plan · craft + company fit" });
    const coachSys = `${ANTI_GENERIC}

<role>Check a DECK PLAN as a sharp investor-deck coach grounded in funded-deck craft DNA.</role>
<criteria>
- unique to THIS company (not a name-swappable generic seed template)
- openWith justified by the brief/site
- uses reference DNA mechanics (sparse slides, proof where real, honest gaps)
- NOT a forced identical Sequoia 13-clone when a shorter wedge fits
- site proof assignments match claims when a catalog exists
</criteria>
<response_format>If it passes, respond EXACTLY "ok". Otherwise "retry:" then specific fixes.</response_format>`;

    const v = parseValidation(
      await complete(
        cfg,
        coachSys,
        `<plan>${JSON.stringify(plan, null, 2)}</plan>\n<brief>${opts.brief.slice(0, 600)}</brief>\n<dna>${opts.refDna.slice(0, 1200)}</dna>`,
        usage,
        220,
        0,
      ),
    );
    if (v.ok) {
      opts.onEvent?.({ type: "stage", text: "plan ok" });
      return plan;
    }
    // Soft-accept after hard lint passed and one coach retry
    if (i >= 1) {
      opts.onEvent?.({ type: "stage", text: "plan structure ok — accepting (coach soft feedback only)" });
      return plan;
    }
    fixes = v.fixes;
    opts.onEvent?.({ type: "stage", text: `plan needs revision · ${v.fixes.replace(/\s+/g, " ").slice(0, 90)}` });
  }

  if (plan) {
    opts.onEvent?.({ type: "stage", text: "plan still imperfect after retries — locking best plan" });
    return plan;
  }
  // Absolute fallback — minimal product-led skeleton
  const fallback: DeckPlan = {
    thesis: "Product-led seed arc from the brief — fill [ADD:] gaps honestly.",
    openWith: "Open with positioning, then problem and product proof.",
    slides: [
      { intent: "cover", type: "title", claim: "Company + one-liner", needsProof: "none" },
      { intent: "problem", type: "content", claim: "Buyer pains", needsProof: "none" },
      { intent: "solution", type: "split", claim: "What we are", needsProof: opts.catalogKeys.includes("hero") ? "site:hero" : "none" },
      { intent: "why now", type: "content", claim: "Timing", needsProof: "none" },
      { intent: "product", type: "photo-band", claim: "How it works", needsProof: opts.catalogKeys[1] ? `site:${opts.catalogKeys[1]}` : (opts.catalogKeys[0] ? `site:${opts.catalogKeys[0]}` : "none") },
      { intent: "market", type: "content", claim: "Market", needsProof: "none" },
      { intent: "model", type: "content", claim: "Business model", needsProof: "none" },
      { intent: "competition", type: "matrix", claim: "Competition 2x2", needsProof: "none" },
      { intent: "team", type: "content", claim: "Team unfair advantage", needsProof: "none" },
      { intent: "ask", type: "metrics", claim: "The ask", needsProof: "metric" },
      { intent: "close", type: "title", claim: "Close", needsProof: "none" },
    ],
  };
  opts.onEvent?.({ type: "stage", text: "plan fallback skeleton locked" });
  return fallback;
}
