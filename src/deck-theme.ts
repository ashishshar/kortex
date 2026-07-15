import type { KortexConfig } from "./config.js";
import { chat, type ContentPart, type Usage } from "./gateway.js";
import { imagesToContentParts } from "./visual-refs.js";

/**
 * Dynamic deck skin from screenshot refs + a per-run design DIRECTION.
 * Colors alone are not enough — layoutFamily changes actual PPTX geometry.
 */

export type LayoutFamily = "classic-bar" | "full-bleed-band" | "editorial-serif" | "brutal-blocks";
export type MetricsStyle = "cards" | "plates" | "naked" | "numeral";
export type RuleStyle = "short" | "full" | "none";

// ── Open design vocabulary the MODEL composes per deck (grounded in the ref
// images), instead of picking 1 of 4 hardcoded families. The renderer is an
// interpreter of these tokens — variety comes from the model's design
// reasoning, not from a fixed template list.
/** How the cover/section statement slides are composed. */
export type CoverComposition =
  | "left-anchor"      // title lower-left, accent bar above — classic modern
  | "centered"         // centered title block, editorial calm
  | "bottom-bar"       // title bottom, big empty field above — fashion/luxe
  | "oversized"        // giant title filling the field, tight tracking
  | "side-rail"        // vertical accent rail + title beside it
  | "tinted-field";    // full accent-tinted background, knockout title
/** How plain content slides lay their heading + body out. */
export type ContentLayout =
  | "stacked"          // heading top, bullets below (default)
  | "left-rail"        // narrow heading column left, body right
  | "wide-margin"      // heading indented, generous left margin, editorial
  | "centered";        // centered heading, centered narrow body
/** How the accent shows on content headings. */
export type AccentTreatment = "underbar" | "side-rail" | "block-tab" | "top-line" | "none";
/** Base background of body slides. */
export type SlideBackground = "light" | "paper" | "tinted" | "dark";
/** Heading type scale. */
export type HeadingScale = "compact" | "balanced" | "display";

export interface DeckTheme {
  ink: string;
  paper: string;
  soft: string;
  accent: string;
  accent2: string;
  muted: string;
  mutedLight: string;
  line: string;
  white: string;
  darkBg: string;
  fontSans: string;
  fontSerif: string;
  density: "sparse" | "balanced" | "dense";
  coverStyle: "dark-field" | "light-field";
  /** Changes real slide geometry in the exporter — not just paint colors. */
  layoutFamily: LayoutFamily;
  titleAlign: "left" | "center";
  ruleStyle: RuleStyle;
  metricsStyle: MetricsStyle;
  /** 0 = sharp rects, ~0.12 = soft cards */
  cardRadius: number;
  // ── open composition tokens the model designs (interpreted by the renderer) ──
  coverComposition: CoverComposition;
  contentLayout: ContentLayout;
  accentTreatment: AccentTreatment;
  background: SlideBackground;
  headingScale: HeadingScale;
  /** UPPERCASE eyebrow kicker labels above content headings. */
  headingUpper: boolean;
  note: string;
  /** Which run-direction forced variety this time. */
  directionId: string;
}

export interface DesignDirection {
  id: string;
  label: string;
  hint: string;
  layoutFamily: LayoutFamily;
  coverStyle: "dark-field" | "light-field";
  titleAlign: "left" | "center";
  ruleStyle: RuleStyle;
  metricsStyle: MetricsStyle;
  cardRadius: number;
  /** Prefer files whose basename includes one of these tokens when available. */
  imageHints: string[];
}

/** Rotate these so the same brief does NOT get the same skin every ask. */
export const DESIGN_DIRECTIONS: DesignDirection[] = [
  {
    id: "airbnb-sparse",
    label: "sparse light classic",
    hint: "Airy light field, charcoal ink, coral/red accent, huge whitespace, short accent bar — Airbnb 2008 sparseness.",
    layoutFamily: "classic-bar",
    coverStyle: "light-field",
    titleAlign: "left",
    ruleStyle: "short",
    metricsStyle: "plates",
    cardRadius: 0.06,
    imageHints: ["airbnb", "modern-buffer"],
  },
  {
    id: "midnight-signal",
    label: "midnight + signal accent",
    hint: "Near-black covers, high-contrast white type, ONE loud accent (lime/cyan/orange). Brutal, product-led, modern SaaS.",
    layoutFamily: "brutal-blocks",
    coverStyle: "dark-field",
    titleAlign: "left",
    ruleStyle: "full",
    metricsStyle: "cards",
    cardRadius: 0,
    imageHints: ["modern-brutalist", "buffer-title", "linkedin"],
  },
  {
    id: "editorial-paper",
    label: "editorial paper",
    hint: "Warm paper background, serif headlines, calm ink, muted accent, centered title energy — magazine investor brief.",
    layoutFamily: "editorial-serif",
    coverStyle: "light-field",
    titleAlign: "center",
    ruleStyle: "full",
    metricsStyle: "naked",
    cardRadius: 0.04,
    imageHints: ["linkedin", "buffer-business", "airbnb-market"],
  },
  {
    id: "band-split",
    label: "vertical brand band",
    hint: "Bold left vertical color band on covers, clean white body slides, singular accent — Buffer/modern template energy.",
    layoutFamily: "full-bleed-band",
    coverStyle: "light-field",
    titleAlign: "left",
    ruleStyle: "short",
    metricsStyle: "cards",
    cardRadius: 0.1,
    imageHints: ["buffer", "modern-buffer", "linkedin-elevator"],
  },
  {
    id: "ink-block",
    label: "ink block covers",
    hint: "Solid dark cover slabs, orange or electric accent bar, dense metrics plates, sharp corners — funded-deck aggression.",
    layoutFamily: "brutal-blocks",
    coverStyle: "dark-field",
    titleAlign: "left",
    ruleStyle: "none",
    metricsStyle: "plates",
    cardRadius: 0,
    imageHints: ["modern-brutalist", "buffer-competition", "airbnb-cover"],
  },
  {
    id: "clean-saas",
    label: "clean SaaS blue",
    hint: "Crisp white field, blue accent only, soft cards, short rules — Buffer/LinkedIn product calm.",
    layoutFamily: "classic-bar",
    coverStyle: "light-field",
    titleAlign: "left",
    ruleStyle: "short",
    metricsStyle: "cards",
    cardRadius: 0.12,
    imageHints: ["buffer", "linkedin", "modern-buffer"],
  },
];

export const FALLBACK_THEME: DeckTheme = {
  ink: "1A1C20",
  paper: "F7F6F3",
  soft: "EEF2FF",
  accent: "2E5E8F",
  accent2: "E85D04",
  muted: "6B6F78",
  mutedLight: "C9CCD3",
  line: "E2E0DA",
  white: "FFFFFF",
  darkBg: "1A1C20",
  fontSans: "Arial",
  fontSerif: "Georgia",
  density: "sparse",
  coverStyle: "dark-field",
  layoutFamily: "classic-bar",
  titleAlign: "left",
  ruleStyle: "short",
  metricsStyle: "cards",
  cardRadius: 0.1,
  coverComposition: "left-anchor",
  contentLayout: "stacked",
  accentTreatment: "underbar",
  background: "light",
  headingScale: "balanced",
  headingUpper: false,
  note: "fallback (no screenshot theme)",
  directionId: "fallback",
};

const SAFE_SANS = new Set(["Arial", "Helvetica", "Calibri", "Verdana", "Tahoma", "Trebuchet MS", "Segoe UI"]);
const SAFE_SERIF = new Set(["Georgia", "Times New Roman", "Times", "Garamond", "Palatino"]);

function stripHash(h: string): string {
  return h.replace(/^#/, "").trim().toUpperCase();
}

function isHex6(h: string): boolean {
  return /^[0-9A-F]{6}$/i.test(h);
}

function clampHex(raw: unknown, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  const h = stripHash(raw);
  return isHex6(h) ? h.toUpperCase() : fallback;
}

function pickFont(raw: unknown, safe: Set<string>, fallback: string): string {
  if (typeof raw !== "string") return fallback;
  const t = raw.trim();
  for (const s of safe) if (t.toLowerCase() === s.toLowerCase()) return s;
  const lower = t.toLowerCase();
  if (/inter|helvetica|sf pro|system|sans/.test(lower)) return "Arial";
  if (/georgia|serif|times|editorial/.test(lower)) return "Georgia";
  return fallback;
}

function pickEnum<T extends string>(raw: unknown, allowed: readonly T[], fallback: T): T {
  if (typeof raw !== "string") return fallback;
  const v = raw.trim().toLowerCase() as T;
  return (allowed as readonly string[]).includes(v) ? v : fallback;
}

/** New seed every call so the same brief still rotates directions. */
export function newRunSeed(): number {
  return (Date.now() ^ (Math.floor(Math.random() * 0xffff) << 16)) >>> 0;
}

export function pickDesignDirection(seed: number): DesignDirection {
  return DESIGN_DIRECTIONS[seed % DESIGN_DIRECTIONS.length];
}

/**
 * Brand-led direction: score the company's brief/site vibe against directions.
 * Seed only breaks ties — so Mindbase ≠ random coral Airbnb every time,
 * and two different brands rarely land on the same skin.
 */
export function pickDesignDirectionForBrand(
  brief: string,
  siteMarkdown = "",
  seed = newRunSeed(),
): DesignDirection {
  const t = `${brief}\n${siteMarkdown}`.toLowerCase();
  const scored = DESIGN_DIRECTIONS.map((d, i) => {
    let s = (seed + i * 3) % 5; // tiny jitter among ties
    if (d.id === "editorial-paper" && /\b(studio|film|creative|editorial|magazine|warm|serif|brand film)\b/.test(t)) s += 45;
    if (d.id === "clean-saas" && /\b(saas|b2b|software|platform|api|dashboard|blue)\b/.test(t)) s += 45;
    if (d.id === "midnight-signal" && /\b(ai|infra|developer|dark|crypto|security|agent)\b/.test(t)) s += 40;
    if (d.id === "ink-block" && /\b(aggressive|growth|series|funded|bold)\b/.test(t)) s += 35;
    if (d.id === "airbnb-sparse" && /\b(marketplace|consumer|travel|sparse|simple|clear)\b/.test(t)) s += 40;
    if (d.id === "band-split" && /\b(buffer|clean|modern|product-led|band)\b/.test(t)) s += 30;
    if (d.id === "editorial-paper" && /\b(avatar|video|production|campaign)\b/.test(t)) s += 25;
    if (d.id === "clean-saas" && /\b(managed|workflow|ops)\b/.test(t)) s += 15;
    return { d, s };
  });
  scored.sort((a, b) => b.s - a.s);
  if (scored[0].s < 12) return pickDesignDirection(seed);
  return scored[0].d;
}

/** Prefer images matching the direction, then fill from a rotated pack. */
export function pickDirectionImages(allFiles: string[], direction: DesignDirection, seed: number, n = 5): string[] {
  if (allFiles.length === 0) return [];
  const scored = allFiles.map((f, i) => {
    const base = f.split("/").pop()?.toLowerCase() ?? "";
    let score = 0;
    for (const h of direction.imageHints) if (h && base.includes(h.toLowerCase())) score += 10;
    // stable rotate
    score += ((i + seed) % allFiles.length) === 0 ? 1 : 0;
    return { f, score, i };
  });
  scored.sort((a, b) => b.score - a.score || ((a.i + seed) % 97) - ((b.i + seed) % 97));
  const out: string[] = [];
  for (const s of scored) {
    if (out.includes(s.f)) continue;
    out.push(s.f);
    if (out.length >= n) break;
  }
  // Ensure spread: if we still have room, walk pack from seed offset
  if (out.length < n) {
    for (let i = 0; i < allFiles.length && out.length < n; i++) {
      const f = allFiles[(seed + i * 2) % allFiles.length];
      if (!out.includes(f)) out.push(f);
    }
  }
  return out;
}

export function themeFromDirection(d: DesignDirection, palette?: Partial<DeckTheme>): DeckTheme {
  const base = normalizeDeckTheme({
    ...FALLBACK_THEME,
    ...palette,
    layoutFamily: d.layoutFamily,
    coverStyle: d.coverStyle,
    titleAlign: d.titleAlign,
    ruleStyle: d.ruleStyle,
    metricsStyle: d.metricsStyle,
    cardRadius: d.cardRadius,
    directionId: d.id,
    note: palette?.note || d.label,
  });
  return base;
}

export function normalizeDeckTheme(raw: Partial<DeckTheme> | null | undefined): DeckTheme {
  const f = FALLBACK_THEME;
  if (!raw) return { ...f };
  const density = raw.density === "dense" || raw.density === "balanced" || raw.density === "sparse" ? raw.density : f.density;
  const coverStyle = raw.coverStyle === "light-field" || raw.coverStyle === "dark-field" ? raw.coverStyle : f.coverStyle;
  const layoutFamily = pickEnum(
    raw.layoutFamily,
    ["classic-bar", "full-bleed-band", "editorial-serif", "brutal-blocks"] as const,
    f.layoutFamily,
  );
  const titleAlign = pickEnum(raw.titleAlign, ["left", "center"] as const, f.titleAlign);
  const ruleStyle = pickEnum(raw.ruleStyle, ["short", "full", "none"] as const, f.ruleStyle);
  const metricsStyle = pickEnum(raw.metricsStyle, ["cards", "plates", "naked", "numeral"] as const, f.metricsStyle);
  let cardRadius = typeof raw.cardRadius === "number" && Number.isFinite(raw.cardRadius) ? raw.cardRadius : f.cardRadius;
  cardRadius = Math.max(0, Math.min(0.2, cardRadius));
  const coverComposition = pickEnum(raw.coverComposition, ["left-anchor", "centered", "bottom-bar", "oversized", "side-rail", "tinted-field"] as const, f.coverComposition);
  const contentLayout = pickEnum(raw.contentLayout, ["stacked", "left-rail", "wide-margin", "centered"] as const, f.contentLayout);
  const accentTreatment = pickEnum(raw.accentTreatment, ["underbar", "side-rail", "block-tab", "top-line", "none"] as const, f.accentTreatment);
  const background = pickEnum(raw.background, ["light", "paper", "tinted", "dark"] as const, f.background);
  const headingScale = pickEnum(raw.headingScale, ["compact", "balanced", "display"] as const, f.headingScale);
  const headingUpper = typeof raw.headingUpper === "boolean" ? raw.headingUpper : f.headingUpper;
  return {
    ink: clampHex(raw.ink, f.ink),
    paper: clampHex(raw.paper, f.paper),
    soft: clampHex(raw.soft, f.soft),
    accent: clampHex(raw.accent, f.accent),
    accent2: clampHex(raw.accent2, f.accent2),
    muted: clampHex(raw.muted, f.muted),
    mutedLight: clampHex(raw.mutedLight, f.mutedLight),
    line: clampHex(raw.line, f.line),
    white: clampHex(raw.white, f.white),
    darkBg: clampHex(raw.darkBg ?? raw.ink, f.darkBg),
    fontSans: pickFont(raw.fontSans, SAFE_SANS, f.fontSans),
    fontSerif: pickFont(raw.fontSerif, SAFE_SERIF, f.fontSerif),
    density,
    coverStyle,
    layoutFamily,
    titleAlign,
    ruleStyle,
    metricsStyle,
    cardRadius,
    coverComposition,
    contentLayout,
    accentTreatment,
    background,
    headingScale,
    headingUpper,
    note: typeof raw.note === "string" && raw.note.trim() ? raw.note.trim().slice(0, 180) : f.note,
    directionId: typeof raw.directionId === "string" && raw.directionId ? raw.directionId.slice(0, 40) : f.directionId,
  };
}

function parseThemeJson(text: string): Partial<DeckTheme> | null {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    return JSON.parse(m[0]) as Partial<DeckTheme>;
  } catch {
    return null;
  }
}

export interface ExtractThemeOpts {
  briefHint?: string;
  siteHint?: string;
  /** Company site screenshots — PRIMARY palette source when present. */
  brandFiles?: string[];
  seed?: number;
  /** Optional stage reporter so the design validate/retry loop shows in the trace. */
  onEvent?: (e: { type: "stage"; text: string }) => void;
}

function hexToRgbTriplet(h: string): [number, number, number] {
  const s = h.replace(/^#/, "");
  return [parseInt(s.slice(0, 2), 16) || 0, parseInt(s.slice(2, 4), 16) || 0, parseInt(s.slice(4, 6), 16) || 0];
}
function colorDist(a: string, b: string): number {
  const [r1, g1, b1] = hexToRgbTriplet(a);
  const [r2, g2, b2] = hexToRgbTriplet(b);
  return Math.sqrt((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2);
}
/** The body-slide base color implied by the `background` token. */
function bodyBgHex(t: DeckTheme): string {
  return t.background === "paper" ? t.paper : t.background === "tinted" ? t.soft : t.background === "dark" ? t.darkBg : t.white;
}

/**
 * Deterministic design validator — the hard gate a proposed spec must pass
 * before the LLM design-director even looks at it. Catches unreadable/washed-out
 * palettes and the "generic default" skin that the model must NOT fall back to.
 * Returns a fix string (→ retry) or null (→ ok).
 */
export function lintDeckDesign(t: DeckTheme): string | null {
  const bg = bodyBgHex(t);
  if (colorDist(t.accent, bg) < 55) {
    return "accent is too close to the body background — pick an accent that clearly stands out on the slides.";
  }
  const textColor = t.background === "dark" ? t.white : t.ink;
  if (colorDist(textColor, bg) < 85) {
    return "body text will not be readable — increase contrast between ink and the background.";
  }
  if (t.coverComposition === "tinted-field" && colorDist(t.accent, "FFFFFF") < 60) {
    return "tinted-field cover uses a near-white accent as the full background — knockout title will be invisible; pick a saturated accent or a different coverComposition.";
  }
  const nearDefault =
    colorDist(t.accent, FALLBACK_THEME.accent) < 22 &&
    t.coverComposition === "left-anchor" &&
    t.background === "light" &&
    t.accentTreatment === "underbar";
  if (nearDefault) {
    return "this is the generic default look (default navy + left-anchor + underbar + light). Commit to a brand-specific palette AND a distinct coverComposition/background/accentTreatment.";
  }
  return null;
}

function parseDesignValidation(text: string): { ok: boolean; fixes: string } {
  const s = text.trim();
  if (/^\s*ok\b/i.test(s)) return { ok: true, fixes: "" };
  return { ok: false, fixes: s.replace(/^\s*retry[:\s-]*/i, "").trim() || "make it more coherent and brand-specific" };
}

/**
 * Vision pass: brand screenshots drive palette; funded-deck refs teach craft.
 * Now a validated ReAct-style step (propose → validate → retry), not a single
 * shot: a deterministic design lint + an LLM design-director must approve the
 * spec, mirroring plan_deck / write_deck_content. Direction is a loose seed only.
 */
export async function extractDeckThemeFromImages(
  cfg: KortexConfig,
  imageFiles: string[],
  usage: Usage,
  briefHintOrOpts: string | ExtractThemeOpts = "",
  seedArg?: number,
): Promise<DeckTheme> {
  const opts: ExtractThemeOpts = typeof briefHintOrOpts === "string"
    ? { briefHint: briefHintOrOpts, seed: seedArg }
    : briefHintOrOpts;
  const seed = opts.seed ?? newRunSeed();
  const briefHint = opts.briefHint ?? "";
  const siteHint = opts.siteHint ?? "";
  const direction = pickDesignDirectionForBrand(briefHint, siteHint, seed);

  const brand = (opts.brandFiles ?? []).filter((f) => f);
  // Design from MODERN boards only when they exist — the dated funded-deck
  // screenshots (Airbnb 2008 / Buffer) anchor the vision model to a 2010 look,
  // so they're excluded from the design vision (they still teach the WRITER
  // narrative craft elsewhere). Fall back to whatever pool exists otherwise.
  const modernPool = imageFiles.filter((f) => /modern-boards/.test(f));
  const designPool = modernPool.length ? modernPool : imageFiles;
  const refFiles = pickDirectionImages(designPool, direction, seed, brand.length ? 3 : 5);
  // Brand first so palette follows the company, not a reference accent by default.
  const files = [...brand, ...refFiles.filter((f) => !brand.includes(f))].slice(0, 6);

  if (files.length === 0) {
    return themeFromDirection(direction, {
      note: `${direction.label} (no screenshots)`,
      directionId: direction.id,
    });
  }

  const onEvent = opts.onEvent;
  const imgParts = imagesToContentParts(files);
  const basePromptText = `You are designing a UNIQUE, MODERN pitch-deck visual system for THIS company. Use your own design knowledge — the images are reference/inspiration, not a template to copy.

HOW TO USE THE IMAGES:
- If any image looks like the company's product/marketing site: extract ITS real palette, contrast, and mood — the deck should feel like the brand.
- The other images are MODERN 2025 deck design boards. Study their craft — big confident headlines, generous whitespace, ONE strong accent used decisively, edge-to-edge product imagery, real deck furniture (footer + page number + eyebrow tag). Design at THAT level of polish. Learn the craft; never copy their exact colors or marks.
- Aim for a deck that looks like it was designed in 2025, not 2010 — no clipart watermarks, no timid centered mid-size headings, no equal bordered cards with no hierarchy.

DESIGN A COHERENT SYSTEM (make real choices, vary them by brand — do not default everything):
- palette: a brand-native accent (NOT default coral #FF5A5F or generic navy unless the brand truly is), plus ink/paper/muted/line that support it.
- coverComposition — how the cover/section slides are built: left-anchor | centered | bottom-bar | oversized | side-rail | tinted-field
- contentLayout — how body slides lay out: stacked | left-rail | wide-margin | centered
- accentTreatment — how the accent appears on headings: underbar | side-rail | block-tab | top-line | none
- background — body-slide base: light | paper | tinted | dark
- headingScale — type presence: compact | balanced | display
- headingUpper — true for uppercase eyebrow-style headings, else false
- metricsStyle: cards | plates | naked | numeral
- coverStyle: dark-field | light-field
- cardRadius: 0 (sharp) … 0.14 (soft)
- fonts: fontSans (Arial/Helvetica) + fontSerif (Georgia/Times New Roman) only
- density: sparse|balanced|dense

Pick the combination that genuinely fits THIS brand's personality — a serene editorial studio and an aggressive dev-infra startup should look nothing alike.

Brief: ${briefHint.slice(0, 400) || "(none)"}
Site hints: ${siteHint.slice(0, 300) || "(none)"}
Loose starting hint (you may override entirely): ${direction.hint}

Hex WITHOUT #. Output ONLY JSON:
{
  "ink": "……", "paper": "……", "soft": "……",
  "accent": "……", "accent2": "……",
  "muted": "……", "mutedLight": "……", "line": "……",
  "white": "FFFFFF", "darkBg": "……",
  "fontSans": "Arial", "fontSerif": "Georgia",
  "density": "balanced",
  "coverStyle": "light-field",
  "coverComposition": "left-anchor",
  "contentLayout": "stacked",
  "accentTreatment": "underbar",
  "background": "light",
  "headingScale": "balanced",
  "headingUpper": false,
  "metricsStyle": "cards",
  "cardRadius": 0.06,
  "note": "one sentence naming the brand cue and the design system you chose"
}`;

  const designerSys =
    "You are a senior presentation designer with deep visual-design knowledge. Brand site images own the palette; reference decks teach craft only (never their era or logos). Compose a UNIQUE modern system per brand — never collapse every company into the same skin. Output ONLY JSON.";

  const MAX_DESIGN_ITERS = 3;
  let best: DeckTheme | null = null;
  let fixes = "";

  for (let i = 0; i < MAX_DESIGN_ITERS; i++) {
    onEvent?.({ type: "stage", text: `designing deck theme · attempt ${i + 1} of ${MAX_DESIGN_ITERS}` });
    const revision = i > 0
      ? `\n\nYOUR PREVIOUS SPEC WAS REJECTED. Required fixes:\n${fixes}\nReturn a corrected FULL JSON spec (all fields).`
      : "";
    const parts: ContentPart[] = [...imgParts, { type: "text", text: basePromptText + revision }];
    const msg = await chat(
      cfg,
      { messages: [{ role: "system", content: designerSys }, { role: "user", content: parts }], maxTokens: 650, temperature: i > 0 ? 0.6 : 0.85 },
      usage,
    );
    const parsed = parseThemeJson(typeof msg?.content === "string" ? msg.content : "");
    const coverStyle = parsed?.coverStyle === "dark-field" || parsed?.coverStyle === "light-field"
      ? parsed.coverStyle
      : direction.coverStyle;
    const theme = normalizeDeckTheme({
      ...parsed,
      coverStyle,
      directionId: direction.id,
      note: parsed?.note ? String(parsed.note) : `${direction.label} · brand-led`,
    });
    best = theme;

    // 1) Deterministic hard gate — readability + not-the-generic-default.
    const lint = lintDeckDesign(theme);
    if (lint) {
      fixes = lint;
      onEvent?.({ type: "stage", text: `design check: retry · ${lint.slice(0, 90)}` });
      continue;
    }

    // 2) LLM design-director validator — coherent, brand-fit, modern, non-generic.
    const judge = await chat(
      cfg,
      {
        messages: [
          {
            role: "system",
            content:
              "You are a demanding design director reviewing a pitch-deck visual spec. Approve ONLY a coherent, modern, brand-appropriate system that is clearly NOT a generic default. Reply EXACTLY 'ok', or 'retry:' then specific fixes. No other text.",
          },
          {
            role: "user",
            content: `Brand brief: ${briefHint.slice(0, 300) || "(none)"}
Spec: accent #${theme.accent} · ink #${theme.ink} · paper #${theme.paper} · background ${theme.background} · cover ${theme.coverComposition} · accent ${theme.accentTreatment} · content ${theme.contentLayout} · heading ${theme.headingScale}${theme.headingUpper ? " UPPER" : ""} · metrics ${theme.metricsStyle} · fonts ${theme.fontSans}/${theme.fontSerif}
Judge: does this feel like a distinct, modern 2025 deck that fits THIS brand (not a generic navy/coral template)? Are the palette and composition coherent and readable?`,
          },
        ],
        maxTokens: 160,
        temperature: 0,
      },
      usage,
    );
    const v = parseDesignValidation(typeof judge?.content === "string" ? judge.content : "ok");
    if (v.ok) {
      onEvent?.({ type: "stage", text: `design approved · ${theme.coverComposition}/${theme.background} · #${theme.accent}` });
      return theme;
    }
    fixes = v.fixes;
    onEvent?.({ type: "stage", text: `design check: retry · ${v.fixes.replace(/\s+/g, " ").slice(0, 90)}` });
    // Hard gate already passed; accept after one director revision rather than
    // burning every attempt on subjective taste.
    if (i >= 1) {
      onEvent?.({ type: "stage", text: "design hard-checks ok — accepting (director soft feedback only)" });
      return theme;
    }
  }

  return best ?? themeFromDirection(direction, { note: `${direction.label} (design fallback)`, directionId: direction.id });
}

export function themeToDnaBlurb(theme: DeckTheme): string {
  return `## Live design theme FOR THIS COMPANY (different brands → different layouts/colors)
- direction: ${theme.directionId} · layout: ${theme.layoutFamily} · cover: ${theme.coverStyle}
- metrics: ${theme.metricsStyle} · rule: ${theme.ruleStyle} · align: ${theme.titleAlign} · radius: ${theme.cardRadius}
- ink #${theme.ink} · paper #${theme.paper} · accent #${theme.accent} · accent2 #${theme.accent2}
- fonts: ${theme.fontSans} / ${theme.fontSerif} · density: ${theme.density}
- vibe: ${theme.note}
Write slide CONTENT that fits THIS system — not a generic template voice. Exporter paints the theme.`;
}
