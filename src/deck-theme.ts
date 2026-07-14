import type { KortexConfig } from "./config.js";
import { chat, type ContentPart, type Usage } from "./gateway.js";
import { imagesToContentParts } from "./visual-refs.js";

/**
 * Dynamic deck skin from screenshot refs + a per-run design DIRECTION.
 * Colors alone are not enough — layoutFamily changes actual PPTX geometry.
 */

export type LayoutFamily = "classic-bar" | "full-bleed-band" | "editorial-serif" | "brutal-blocks";
export type MetricsStyle = "cards" | "plates" | "naked";
export type RuleStyle = "short" | "full" | "none";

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
  const metricsStyle = pickEnum(raw.metricsStyle, ["cards", "plates", "naked"] as const, f.metricsStyle);
  let cardRadius = typeof raw.cardRadius === "number" && Number.isFinite(raw.cardRadius) ? raw.cardRadius : f.cardRadius;
  cardRadius = Math.max(0, Math.min(0.2, cardRadius));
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
}

/**
 * Vision pass: brand screenshots drive palette; funded-deck refs teach craft.
 * Direction is brand-matched (not random), so different companies diverge.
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
  const refFiles = pickDirectionImages(imageFiles, direction, seed, brand.length ? 3 : 5);
  // Brand first so palette follows the company, not Airbnb coral by default.
  const files = [...brand, ...refFiles.filter((f) => !brand.includes(f))].slice(0, 6);

  if (files.length === 0) {
    return themeFromDirection(direction, {
      note: `${direction.label} (no screenshots)`,
      directionId: direction.id,
    });
  }

  const parts: ContentPart[] = [
    ...imagesToContentParts(files),
    {
      type: "text",
      text: `Art-direct a UNIQUE pitch-deck theme for THIS company.

PRIMARY images (if any look like a product/marketing site): extract THEIR palette, contrast, and mood.
SECONDARY images: funded-deck refs — steal CRAFT (whitespace, hierarchy), never logos or their exact colors if they fight the brand.

Brand-matched direction (prefer, soft lock):
- id: ${direction.id}
- vibe: ${direction.hint}
- preferred layoutFamily: ${direction.layoutFamily}
- preferred coverStyle: ${direction.coverStyle}

Brief: ${briefHint.slice(0, 400) || "(none)"}
Site hints: ${siteHint.slice(0, 300) || "(none)"}

Rules:
- Hex WITHOUT #. Accent MUST feel native to the brand images — not default coral #FF5A5F or generic navy unless the brand is that.
- You MAY set layoutFamily to one of: classic-bar | full-bleed-band | editorial-serif | brutal-blocks — pick what fits THIS brand (prefer ${direction.layoutFamily}).
- fontSans/fontSerif: Arial, Helvetica, Georgia, or Times New Roman only.
- density: sparse|balanced|dense
- note: one sentence naming brand cue + direction.

ONLY JSON:
{
  "ink": "……", "paper": "……", "soft": "……",
  "accent": "……", "accent2": "……",
  "muted": "……", "mutedLight": "……", "line": "……",
  "white": "FFFFFF", "darkBg": "……",
  "fontSans": "Arial", "fontSerif": "Georgia",
  "density": "sparse",
  "layoutFamily": "${direction.layoutFamily}",
  "coverStyle": "${direction.coverStyle}",
  "note": "…"
}`,
    },
  ];

  const msg = await chat(
    cfg,
    {
      messages: [
        {
          role: "system",
          content:
            "You are a presentation art director. Brand site images own the palette. Funded-deck refs teach craft only. Output ONLY JSON. Never collapse every brand into the same coral+navy skin.",
        },
        { role: "user", content: parts },
      ],
      maxTokens: 550,
      temperature: 0.7,
    },
    usage,
  );

  const content = typeof msg?.content === "string" ? msg.content : "";
  const parsed = parseThemeJson(content);
  const layoutFamily = pickEnum(
    parsed?.layoutFamily,
    ["classic-bar", "full-bleed-band", "editorial-serif", "brutal-blocks"] as const,
    direction.layoutFamily,
  );
  const coverStyle = parsed?.coverStyle === "dark-field" || parsed?.coverStyle === "light-field"
    ? parsed.coverStyle
    : direction.coverStyle;

  return themeFromDirection(direction, {
    ...parsed,
    coverStyle,
    layoutFamily,
    // Keep secondary geometry from brand-matched direction for consistency
    titleAlign: direction.titleAlign,
    ruleStyle: direction.ruleStyle,
    metricsStyle: direction.metricsStyle,
    cardRadius: direction.cardRadius,
    directionId: direction.id,
    note: parsed?.note
      ? String(parsed.note)
      : `${direction.label} · brand-led ${direction.id}`,
  });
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
