import type { KortexConfig } from "./config.js";
import { chat, type ContentPart, type Usage } from "./gateway.js";
import { imagesToContentParts } from "./visual-refs.js";

/**
 * Live landing-page design system extracted FROM best-in-class screenshots.
 * Writers implement these CSS tokens — not a fixed named theme card.
 */

export interface WebpageTheme {
  mode: "light" | "dark" | "mixed";
  bg: string;
  surface: string;
  ink: string;
  muted: string;
  accent: string;
  accentText: string;
  accentSoft: string;
  border: string;
  heroBg: string;
  heroInk: string;
  ctaBandBg: string;
  ctaBandInk: string;
  radius: string;
  shadow: string;
  fontDisplay: string;
  fontBody: string;
  density: "sparse" | "balanced" | "dense";
  heroLayout: "centered" | "split" | "editorial-left";
  depthLanguage: "flat-shadow" | "soft-gradient" | "stark-mono" | "bold-contrast";
  note: string;
}

export const FALLBACK_WEBPAGE_THEME: WebpageTheme = {
  mode: "dark",
  bg: "0B0B0C",
  surface: "141416",
  ink: "F4F4F5",
  muted: "A1A1AA",
  accent: "22C55E",
  accentText: "052E16",
  accentSoft: "14532D",
  border: "27272A",
  heroBg: "0B0B0C",
  heroInk: "FAFAFA",
  ctaBandBg: "141416",
  ctaBandInk: "F4F4F5",
  radius: "20px",
  shadow: "0 40px 80px rgba(0,0,0,0.35)",
  fontDisplay: '"Avenir Next", "Segoe UI", "Helvetica Neue", system-ui, sans-serif',
  fontBody: '"Segoe UI", "Helvetica Neue", system-ui, -apple-system, sans-serif',
  density: "sparse",
  heroLayout: "split",
  depthLanguage: "bold-contrast",
  note: "fallback 2026 product (no screenshot theme)",
};

/** Alternate presets — pick by seed so runs aren't stuck on dark+green. */
export const THEME_PRESETS: WebpageTheme[] = [
  FALLBACK_WEBPAGE_THEME,
  {
    mode: "light",
    bg: "F7F4EF",
    surface: "FFFFFF",
    ink: "1A1A1A",
    muted: "6B6560",
    accent: "C45C26",
    accentText: "FFFFFF",
    accentSoft: "F0E0D4",
    border: "E5DFD6",
    heroBg: "F7F4EF",
    heroInk: "1A1A1A",
    ctaBandBg: "1A1A1A",
    ctaBandInk: "F7F4EF",
    radius: "16px",
    shadow: "0 24px 60px rgba(26,26,26,0.08)",
    fontDisplay: '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif',
    fontBody: '"Segoe UI", "Helvetica Neue", system-ui, sans-serif',
    density: "sparse",
    heroLayout: "centered",
    depthLanguage: "soft-gradient",
    note: "warm light editorial",
  },
  {
    mode: "light",
    bg: "F4F7FB",
    surface: "FFFFFF",
    ink: "0F172A",
    muted: "64748B",
    accent: "2563EB",
    accentText: "FFFFFF",
    accentSoft: "DBEAFE",
    border: "E2E8F0",
    heroBg: "F4F7FB",
    heroInk: "0F172A",
    ctaBandBg: "0F172A",
    ctaBandInk: "F8FAFC",
    radius: "12px",
    shadow: "0 20px 50px rgba(15,23,42,0.08)",
    fontDisplay: '"Segoe UI", "Helvetica Neue", system-ui, sans-serif',
    fontBody: '"Segoe UI", "Helvetica Neue", system-ui, sans-serif',
    density: "balanced",
    heroLayout: "split",
    depthLanguage: "flat-shadow",
    note: "cool light product",
  },
  {
    mode: "dark",
    bg: "09090B",
    surface: "18181B",
    ink: "FAFAFA",
    muted: "A1A1AA",
    accent: "F4F4F5",
    accentText: "09090B",
    accentSoft: "27272A",
    border: "27272A",
    heroBg: "09090B",
    heroInk: "FAFAFA",
    ctaBandBg: "FAFAFA",
    ctaBandInk: "09090B",
    radius: "8px",
    shadow: "none",
    fontDisplay: '"Helvetica Neue", Helvetica, Arial, sans-serif',
    fontBody: '"Helvetica Neue", Helvetica, Arial, sans-serif',
    density: "sparse",
    heroLayout: "editorial-left",
    depthLanguage: "stark-mono",
    note: "stark mono dark",
  },
  {
    mode: "dark",
    bg: "0C1222",
    surface: "151C2C",
    ink: "E8EEF9",
    muted: "8B9BB8",
    accent: "38BDF8",
    accentText: "0B1220",
    accentSoft: "1E3A5F",
    border: "243044",
    heroBg: "0C1222",
    heroInk: "E8EEF9",
    ctaBandBg: "151C2C",
    ctaBandInk: "E8EEF9",
    radius: "18px",
    shadow: "0 40px 80px rgba(0,0,0,0.4)",
    fontDisplay: '"Avenir Next", "Segoe UI", system-ui, sans-serif',
    fontBody: '"Segoe UI", system-ui, sans-serif',
    density: "balanced",
    heroLayout: "split",
    depthLanguage: "bold-contrast",
    note: "deep navy product",
  },
  {
    mode: "light",
    bg: "FAFAF8",
    surface: "FFFFFF",
    ink: "111111",
    muted: "737373",
    accent: "111111",
    accentText: "FAFAF8",
    accentSoft: "E5E5E5",
    border: "E5E5E5",
    heroBg: "FAFAF8",
    heroInk: "111111",
    ctaBandBg: "111111",
    ctaBandInk: "FAFAF8",
    radius: "0px",
    shadow: "none",
    fontDisplay: '"Times New Roman", Times, serif',
    fontBody: '"Segoe UI", "Helvetica Neue", system-ui, sans-serif',
    density: "sparse",
    heroLayout: "centered",
    depthLanguage: "stark-mono",
    note: "gallery paper light",
  },
];

function seedHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function pickThemePreset(seed: string): WebpageTheme {
  const i = seedHash(seed || String(Date.now())) % THEME_PRESETS.length;
  return { ...THEME_PRESETS[i] };
}

/** If extracted theme is too close to default dark-green, remix onto another preset. */
export function ensureThemeVariety(theme: WebpageTheme, seed: string): WebpageTheme {
  const greenish = /^(22C55E|16A34A|4ADE80|7CFFB2|1F8A70|2F8F6B)$/i.test(theme.accent);
  const blackish = /^(0B0B0C|09090B|07090C|0A0A0A)$/i.test(theme.bg);
  if (greenish && blackish) {
    const alt = pickThemePreset(`${seed}|avoid-green`);
    return { ...alt, note: `${alt.note} (remixed away from default green)` };
  }
  return theme;
}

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

function pickEnum<T extends string>(raw: unknown, allowed: readonly T[], fallback: T): T {
  if (typeof raw !== "string") return fallback;
  const v = raw.trim().toLowerCase() as T;
  return (allowed as readonly string[]).includes(v) ? v : fallback;
}

function pickCss(raw: unknown, fallback: string, max = 120): string {
  if (typeof raw !== "string" || !raw.trim()) return fallback;
  // Block URL() / @import smuggling into theme output.
  const t = raw.trim().slice(0, max);
  if (/url\s*\(|@import|https?:/i.test(t)) return fallback;
  return t;
}

export function normalizeWebpageTheme(raw: Partial<WebpageTheme> | null | undefined): WebpageTheme {
  const f = FALLBACK_WEBPAGE_THEME;
  if (!raw) return { ...f };
  return {
    mode: pickEnum(raw.mode, ["light", "dark", "mixed"] as const, f.mode),
    bg: clampHex(raw.bg, f.bg),
    surface: clampHex(raw.surface, f.surface),
    ink: clampHex(raw.ink, f.ink),
    muted: clampHex(raw.muted, f.muted),
    accent: clampHex(raw.accent, f.accent),
    accentText: clampHex(raw.accentText, f.accentText),
    accentSoft: clampHex(raw.accentSoft, f.accentSoft),
    border: clampHex(raw.border, f.border),
    heroBg: clampHex(raw.heroBg, f.heroBg),
    heroInk: clampHex(raw.heroInk, f.heroInk),
    ctaBandBg: clampHex(raw.ctaBandBg, f.ctaBandBg),
    ctaBandInk: clampHex(raw.ctaBandInk, f.ctaBandInk),
    radius: pickCss(raw.radius, f.radius, 24),
    shadow: pickCss(raw.shadow, f.shadow, 100),
    fontDisplay: pickCss(raw.fontDisplay, f.fontDisplay, 140),
    fontBody: pickCss(raw.fontBody, f.fontBody, 140),
    density: pickEnum(raw.density, ["sparse", "balanced", "dense"] as const, f.density),
    heroLayout: pickEnum(raw.heroLayout, ["centered", "split", "editorial-left"] as const, f.heroLayout),
    depthLanguage: pickEnum(
      raw.depthLanguage,
      ["flat-shadow", "soft-gradient", "stark-mono", "bold-contrast"] as const,
      f.depthLanguage,
    ),
    note: typeof raw.note === "string" && raw.note.trim() ? raw.note.trim().slice(0, 200) : f.note,
  };
}

function parseThemeJson(text: string): WebpageTheme | null {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    return normalizeWebpageTheme(JSON.parse(m[0]) as Partial<WebpageTheme>);
  } catch {
    return null;
  }
}

/** Stable-ish subset so different briefs get different visual seeds from a big pack. */
export function seedPickImages(files: string[], brief: string, n: number): string[] {
  if (files.length <= n) return [...files];
  let h = 0;
  for (let i = 0; i < brief.length; i++) h = (h * 31 + brief.charCodeAt(i)) >>> 0;
  const start = h % files.length;
  const out: string[] = [];
  for (let i = 0; i < files.length && out.length < n; i++) {
    out.push(files[(start + i * 3) % files.length]);
  }
  // unique preserve order
  return [...new Set(out)].slice(0, n);
}

/**
 * Vision pass: study best-landing screenshots + brief → NEW theme tokens for this page.
 */
export async function extractWebpageThemeFromImages(
  cfg: KortexConfig,
  imageFiles: string[],
  usage: Usage,
  brief = "",
): Promise<WebpageTheme> {
  const files = seedPickImages(imageFiles, brief, 5);
  if (files.length === 0) return { ...FALLBACK_WEBPAGE_THEME };

  const parts: ContentPart[] = [
    ...imagesToContentParts(files),
    {
      type: "text",
      text: `These are BEST-IN-CLASS landing page SCREENSHOTS used as design references.
Invent a NEW design system for THIS product brief (remix mechanics only — never clone a brand look/logo/UI):

BRIEF:
${brief.slice(0, 900) || "(no brief)"}

Rules:
- Invent a NEW coherent 2026 design system tailored to the brief — remix screenshot mechanics only; never clone a brand.
- Vary across runs: light OR dark; warm OR cool OR mono. Do NOT always pick dark + green.
- FORBIDDEN defaults unless screenshots force them: accent #22C55E, bg #0B0B0C, Inter+purple gradients.
- Hex colors as 6-digit WITHOUT #.
- fontDisplay / fontBody: modern system-safe stacks only (no Google Fonts URLs).
- radius like "20px" or "1.25rem"; shadow contemporary OR none for stark skins.
- density / heroLayout / depthLanguage: pick values that fit THIS brief — change heroLayout across products.
- note: one sentence naming a DISTINCT remix vibe.

Respond with ONLY JSON. Example shapes (pick DIFFERENT colors for the real answer):
{"mode":"light","bg":"F7F4EF","surface":"FFFFFF","ink":"1A1A1A","muted":"6B6560","accent":"C45C26","accentText":"FFFFFF","accentSoft":"F0E0D4","border":"E5DFD6","heroBg":"F7F4EF","heroInk":"1A1A1A","ctaBandBg":"1A1A1A","ctaBandInk":"F7F4EF","radius":"16px","shadow":"0 24px 60px rgba(0,0,0,0.08)","fontDisplay":"\\"Iowan Old Style\\", Georgia, serif","fontBody":"\\"Segoe UI\\", system-ui, sans-serif","density":"sparse","heroLayout":"centered","depthLanguage":"soft-gradient","note":"warm editorial"}
{"mode":"dark","bg":"0C1222","surface":"151C2C","ink":"E8EEF9","muted":"8B9BB8","accent":"38BDF8","accentText":"0B1220","accentSoft":"1E3A5F","border":"243044","heroBg":"0C1222","heroInk":"E8EEF9","ctaBandBg":"151C2C","ctaBandInk":"E8EEF9","radius":"18px","shadow":"0 40px 80px rgba(0,0,0,0.4)","fontDisplay":"\\"Avenir Next\\", system-ui, sans-serif","fontBody":"\\"Segoe UI\\", system-ui, sans-serif","density":"balanced","heroLayout":"split","depthLanguage":"bold-contrast","note":"navy product"}
{"mode":"dark","bg":"09090B","surface":"18181B","ink":"FAFAFA","muted":"A1A1AA","accent":"F4F4F5","accentText":"09090B","accentSoft":"27272A","border":"27272A","heroBg":"09090B","heroInk":"FAFAFA","ctaBandBg":"FAFAFA","ctaBandInk":"09090B","radius":"8px","shadow":"none","fontDisplay":"\\"Helvetica Neue\\", Helvetica, sans-serif","fontBody":"\\"Helvetica Neue\\", Helvetica, sans-serif","density":"sparse","heroLayout":"editorial-left","depthLanguage":"stark-mono","note":"stark mono"}`,
    },
  ];

  const msg = await chat(
    cfg,
    {
      messages: [
        {
          role: "system",
          content:
            "You are a principal brand/product designer. Output ONLY valid JSON for a NEW landing-page theme. Avoid repeating the same dark-green SaaS skin.",
        },
        { role: "user", content: parts },
      ],
      maxTokens: 700,
      temperature: 0.85,
    },
    usage,
  );

  const content = typeof msg?.content === "string" ? msg.content : "";
  const parsed = parseThemeJson(content);
  if (!parsed) return pickThemePreset(`${brief}|theme-fail`);
  return ensureThemeVariety(parsed, brief);
}

/** Inject into writer reference — must be implemented as real CSS variables. */
export function webpageThemeToCssBlurb(theme: WebpageTheme): string {
  const t = theme;
  return `## LIVE DESIGN THEME (from screenshots — implement EXACTLY, do not swap for a generic skin)
Vibe: ${t.note}
Mode: ${t.mode} · density: ${t.density} · hero: ${t.heroLayout} · depth: ${t.depthLanguage}

Put this block in <style> (adapt only if you need prefers-color-scheme variants that still honor the same tokens):

:root {
  --bg: #${t.bg};
  --surface: #${t.surface};
  --ink: #${t.ink};
  --muted: #${t.muted};
  --accent: #${t.accent};
  --accent-text: #${t.accentText};
  --accent-soft: #${t.accentSoft};
  --border: #${t.border};
  --hero-bg: #${t.heroBg};
  --hero-ink: #${t.heroInk};
  --cta-band-bg: #${t.ctaBandBg};
  --cta-band-ink: #${t.ctaBandInk};
  --radius: ${t.radius};
  --shadow: ${t.shadow};
  --font-display: ${t.fontDisplay};
  --font-body: ${t.fontBody};
}

Hard requirements:
- body { background: var(--bg); color: var(--ink); font-family: var(--font-body); }
- Headings use var(--font-display)
- Primary buttons use var(--accent) / var(--accent-text)
- Hero section uses var(--hero-bg) / var(--hero-ink) and the ${t.heroLayout} composition
- Final CTA band uses var(--cta-band-bg) / var(--cta-band-ink)
- ONE depth language only: ${t.depthLanguage}
- Do NOT default to Inter + purple/blue rounded SaaS card soup if these tokens say otherwise
- Still ZERO external fonts/CDN — system stacks only`;
}
