/**
 * Landing-page planner — locked LandingPagePlan before HTML write.
 * Same shape as blogger plan_blog / deck plan_deck: plan⇄validate, then write fills it.
 */

import type { KortexConfig } from "./config.js";
import { chat, type Usage } from "./gateway.js";
import type { AgentEvent } from "./types.js";
import { ANTI_GENERIC } from "./sharpen.js";
import {
  htmlFromLandingPlanVariant,
  pickLayoutVariant,
  type LayoutVariant,
} from "./webpage-layouts.js";
import type { WebpageTheme } from "./webpage-theme.js";

export type LandingSectionKind =
  | "hero"
  | "proof"
  | "problem"
  | "features"
  | "how"
  | "details"
  | "cta"
  | "faq"
  | "footer";

export type LandingFalSlot = "hero" | "feature1" | "feature2" | "feature3" | "feature4" | "none";

const FAL_SLOTS = new Set(["hero", "feature1", "feature2", "feature3", "feature4"]);

export interface LandingPlanSection {
  id: string;
  kind: LandingSectionKind | string;
  purpose: string;
  keyCopy: string;
  falImage: LandingFalSlot | string;
}

export interface LandingPagePlan {
  thesis: string;
  audience: string;
  headline: string;
  subheadline: string;
  primaryCta: string;
  secondaryCta: string;
  sections: LandingPlanSection[];
  seoTitle: string;
  seoDescription: string;
}

const SECTION_KINDS = new Set([
  "hero", "proof", "problem", "features", "how", "details", "cta", "faq", "footer",
]);

const MAX_PLAN_ITERS = 4;

function parseJsonObject(text: string): Record<string, unknown> | null {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    return JSON.parse(m[0]) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function normalizeLandingPlan(raw: unknown): LandingPagePlan | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const thesis = typeof o.thesis === "string" ? o.thesis.trim() : "";
  const audience = typeof o.audience === "string" ? o.audience.trim() : "";
  const headline = typeof o.headline === "string" ? o.headline.trim() : "";
  const subheadline = typeof o.subheadline === "string" ? o.subheadline.trim() : "";
  const primaryCta = typeof o.primaryCta === "string" ? o.primaryCta.trim() : "";
  const secondaryCta = typeof o.secondaryCta === "string" ? o.secondaryCta.trim() : "";
  const seoTitle = typeof o.seoTitle === "string" ? o.seoTitle.trim() : "";
  const seoDescription = typeof o.seoDescription === "string" ? o.seoDescription.trim() : "";
  const sectionsRaw = Array.isArray(o.sections) ? o.sections : [];
  const sections: LandingPlanSection[] = [];
  for (const s of sectionsRaw) {
    if (!s || typeof s !== "object") continue;
    const row = s as Record<string, unknown>;
    const id = typeof row.id === "string" ? row.id.trim() : "";
    const kind = typeof row.kind === "string" ? row.kind.trim().toLowerCase() : "";
    const purpose = typeof row.purpose === "string" ? row.purpose.trim() : "";
    const keyCopy = typeof row.keyCopy === "string" ? row.keyCopy.trim() : "";
    const falImage = typeof row.falImage === "string" ? row.falImage.trim().toLowerCase() : "none";
    if (!id || !kind || !purpose) continue;
    sections.push({ id, kind, purpose, keyCopy: keyCopy || purpose, falImage });
  }
  if (!thesis || !headline || !primaryCta || sections.length < 3) return null;
  return {
    thesis,
    audience: audience || "target users",
    headline,
    subheadline: subheadline || "",
    primaryCta,
    secondaryCta,
    sections,
    seoTitle: seoTitle || headline.slice(0, 60),
    seoDescription: seoDescription || subheadline.slice(0, 160) || headline,
  };
}

export function lintLandingPlan(plan: LandingPagePlan): string | null {
  if (plan.thesis.length < 20) {
    return "thesis too short — explain why THIS page shape fits THIS product/audience.";
  }
  if (plan.headline.length < 12) {
    return "headline too short — state a specific outcome/transformation.";
  }
  if (/^(landing page|ai[ -]?powered generator|welcome)$/i.test(plan.headline.trim())) {
    return "headline looks generic — state the outcome, not the product category.";
  }
  if (plan.primaryCta.length < 4 || /^(submit|click here|learn more)$/i.test(plan.primaryCta)) {
    return `primaryCta must say what happens next (not "${plan.primaryCta}").`;
  }
  if (plan.sections.length < 4 || plan.sections.length > 9) {
    return `Plan must have 4–9 sections (got ${plan.sections.length}).`;
  }
  if (plan.sections[0]?.kind !== "hero") {
    return `First section must be hero (got ${plan.sections[0]?.kind}).`;
  }
  const last = plan.sections[plan.sections.length - 1];
  if (last.kind !== "cta" && last.kind !== "footer") {
    return `Last section should be cta or footer (got ${last.kind}).`;
  }
  let heroFal = false;
  const falSlots = new Set<string>();
  for (let i = 0; i < plan.sections.length; i++) {
    const s = plan.sections[i];
    if (!SECTION_KINDS.has(s.kind)) {
      return `Section ${i + 1}: invalid kind "${s.kind}". Use: ${[...SECTION_KINDS].join(", ")}.`;
    }
    if (s.purpose.length < 10) {
      return `Section ${i + 1} (${s.id}): purpose too thin.`;
    }
    const fal = s.falImage;
    if (fal !== "none" && !FAL_SLOTS.has(fal)) {
      return `Section ${i + 1}: falImage must be none | hero | feature1–feature4 (got "${fal}").`;
    }
    if (fal === "hero") heroFal = true;
    if (fal !== "none") {
      if (falSlots.has(fal)) return `Duplicate falImage slot "${fal}" — each slot once.`;
      falSlots.add(fal);
    }
  }
  if (!heroFal) {
    return `Hero section must set falImage "hero" so fal.ai can generate a real hero still.`;
  }
  if (plan.seoTitle.length < 20) {
    return "seoTitle too short (aim ~50–60 chars of specific benefit).";
  }
  if (plan.seoDescription.length < 60) {
    return "seoDescription too short (aim 140–160 chars with core benefit).";
  }
  return null;
}

/** Soft check — empty drafts only (export/fallback handles the rest). */
export function lintHtmlAgainstPlan(html: string, _plan: LandingPagePlan): string | null {
  if (!html || html.length < 200) return "Draft empty or truncated — write a complete HTML document.";
  return null;
}

/** Deterministic fallback — rotates layout by seed so runs don't look identical. */
export function htmlFromLandingPlan(
  plan: LandingPagePlan,
  theme: {
    bg: string; surface: string; ink: string; muted: string; accent: string; accentText: string;
    heroBg: string; heroInk: string; border: string; radius: string; fontDisplay: string; fontBody: string;
    heroLayout?: WebpageTheme["heroLayout"];
    note?: string;
  },
  opts?: { variant?: LayoutVariant; seed?: string },
): string {
  const variant =
    opts?.variant
    ?? pickLayoutVariant(opts?.seed || `${plan.seoTitle}|${plan.headline}|${theme.accent}|${Date.now()}`);
  const fullTheme = {
    mode: "dark" as const,
    accentSoft: theme.accent,
    ctaBandBg: theme.surface,
    ctaBandInk: theme.ink,
    shadow: "none",
    density: "sparse" as const,
    heroLayout: theme.heroLayout ?? "split",
    depthLanguage: "bold-contrast" as const,
    note: theme.note ?? "fallback",
    ...theme,
  };
  return htmlFromLandingPlanVariant(plan, fullTheme, variant);
}

export function planToWriterBlurb(plan: LandingPagePlan): string {
  const secs = plan.sections
    .map(
      (s, i) =>
        `${i + 1}. **${s.kind}** (\`${s.id}\`) — ${s.purpose}\n` +
        `   copy cue: ${s.keyCopy}\n` +
        `   fal: ${s.falImage === "none" ? "none" : `data-kortex-img="${s.falImage}"`}`,
    )
    .join("\n");
  return `## LOCKED LANDING PLAN (law — do not invent a different page arc)
thesis: ${plan.thesis}
audience: ${plan.audience}

HERO COPY (use closely — may polish wording slightly):
- h1: ${plan.headline}
- sub: ${plan.subheadline}
- primary CTA: ${plan.primaryCta}
- secondary CTA: ${plan.secondaryCta || "(optional)"}

SEO:
- title: ${plan.seoTitle}
- description: ${plan.seoDescription}

Sections (${plan.sections.length}) in order:
${secs}

Implement EXACTLY these sections in order. Place data-kortex-img for every fal slot above. Do not add extra marketing sections. Unknown facts → [ADD:].
Design must feel 2026 (large type, bento/editorial, real whitespace) — not early-web card templates.`;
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

export interface PlanLandingOpts {
  brief: string;
  research: string;
  pageType: string;
  refDna: string;
  onEvent?: (e: AgentEvent) => void;
}

/**
 * Planner write⇄validate loop. Locks a LandingPagePlan before HTML generation.
 */
export async function robustPlanLanding(
  cfg: KortexConfig,
  usage: Usage,
  opts: PlanLandingOpts,
): Promise<LandingPagePlan> {
  const system = `<role>You are a conversion landing-page PLANNER. Design a unique page plan for THIS product — not a generic SaaS template dump.</role>

<rules>
- Output ONLY JSON (no markdown fences).
- thesis: why THIS section arc for THIS audience (1–2 sentences)
- audience: who the page is for
- headline: outcome/transformation (not product-category label)
- subheadline: how / for whom
- primaryCta: what happens next (not Submit / Click Here / Learn More alone)
- secondaryCta: optional softer CTA or ""
- sections: 4–9 items; FIRST kind must be "hero"; LAST kind "cta" or "footer"
- kinds: hero|proof|problem|features|how|details|cta|faq|footer
- Each section: id (slug), kind, purpose, keyCopy, falImage
- falImage: hero MUST use "hero"; assign feature1–feature4 on visual sections (features/how/proof/details) when an image helps; else "none". Prefer 3–5 real stills on a long page — not hero-only.
- seoTitle ~50–60 chars; seoDescription ~140–160 chars with core benefit
- Ground in brief + research; unknowns stay as [ADD:] cues in keyCopy — never invent testimonials/metrics
</rules>

<output_format>
{
  "thesis": "…",
  "audience": "…",
  "headline": "…",
  "subheadline": "…",
  "primaryCta": "…",
  "secondaryCta": "…",
  "seoTitle": "…",
  "seoDescription": "…",
  "sections": [
    { "id": "hero", "kind": "hero", "purpose": "…", "keyCopy": "…", "falImage": "hero" }
  ]
}
</output_format>`;

  const pageTypeNote = opts.pageType ? `Matched page type: ${opts.pageType}` : "";
  const research = opts.research ? `\n<web_data>\n${opts.research.slice(0, 3000)}\n</web_data>` : "";
  const dna = opts.refDna ? `\n<visual_dna note="steal section rhythm / whitespace / CTA banding — never copy brands">\n${opts.refDna.slice(0, 2500)}\n</visual_dna>` : "";

  let plan: LandingPagePlan | null = null;
  let fixes = "";

  for (let i = 0; i < MAX_PLAN_ITERS; i++) {
    opts.onEvent?.({ type: "stage", text: `planning landing page — attempt ${i + 1}/${MAX_PLAN_ITERS}` });
    const revision = plan
      ? `\n<revision>\n<previous_plan>${JSON.stringify(plan)}</previous_plan>\n<gaps_to_fix>${fixes}</gaps_to_fix>\n</revision>`
      : "";
    const user = `<input>
<brief>${opts.brief.slice(0, 4000)}</brief>
${pageTypeNote}
${research}
${dna}
</input>${revision}

Return ONLY the JSON plan.`;

    const raw = await complete(cfg, system, user, usage, 2200, i > 0 ? 0.5 : 0.75);
    const parsed = normalizeLandingPlan(parseJsonObject(raw));
    if (!parsed) {
      fixes = "JSON invalid or missing required fields (thesis, headline, primaryCta, ≥3 sections).";
      opts.onEvent?.({ type: "stage", text: `plan check: retry — ${fixes}` });
      continue;
    }
    const lint = lintLandingPlan(parsed);
    if (lint) {
      plan = parsed;
      fixes = lint;
      opts.onEvent?.({ type: "stage", text: `plan check: retry — ${lint.slice(0, 120)}` });
      continue;
    }

    // Deterministic lint passed — lock without a taste-coach loop (was burning minutes on headline polish).
    opts.onEvent?.({ type: "stage", text: "landing plan check: ok" });
    return parsed;
  }

  // Graceful degrade — ship best plan or minimal fallback
  if (plan && !lintLandingPlan(plan)) return plan;
  opts.onEvent?.({ type: "stage", text: "plan fallback skeleton locked" });
  return {
    thesis: "Outcome-led hero, proof of value, clear features, final CTA — adapted to the brief.",
    audience: "people who need this product's core outcome",
    headline: opts.brief.split(/[.!?\n]/)[0]?.trim().slice(0, 80) || "Get the outcome without the busywork",
    subheadline: "Built for people who want results fast — without inventing unverified claims.",
    primaryCta: "Start free",
    secondaryCta: "See how it works",
    seoTitle: "Get the outcome faster — product landing page",
    seoDescription: "A focused landing page that states the outcome, shows how it works, and invites a clear next step. Replace [ADD:] facts with your real numbers.",
    sections: [
      { id: "hero", kind: "hero", purpose: "State outcome + primary CTA", keyCopy: opts.brief.slice(0, 120), falImage: "hero" },
      { id: "problem", kind: "problem", purpose: "Name the friction", keyCopy: "[ADD: main friction]", falImage: "none" },
      { id: "features", kind: "features", purpose: "3 concrete benefits", keyCopy: "Specific outcomes, not feature fluff", falImage: "feature1" },
      { id: "how", kind: "how", purpose: "Simple how-it-works", keyCopy: "3 steps", falImage: "none" },
      { id: "cta", kind: "cta", purpose: "Final conversion band", keyCopy: "Start free", falImage: "none" },
    ],
  };
}
