/**
 * Stop successive webpage runs from feeling identical:
 * ban recently used layouts / accents when picking the next one.
 */

import fs from "node:fs";
import path from "node:path";
import { ensureOutDir } from "./outdir.js";
import {
  LAYOUT_VARIANTS,
  hashSeed,
  type LayoutVariant,
} from "./webpage-layouts.js";
import {
  ensureThemeVariety,
  pickThemePreset,
  type WebpageTheme,
} from "./webpage-theme.js";

export interface RecentPageLook {
  layouts: string[];
  accents: string[];
  modes: string[];
  notes: string[];
}

/** Read last N exported .plan.json fingerprints from pages/. */
export function recentPageLooks(limit = 6): RecentPageLook {
  const dir = ensureOutDir("pages");
  let files: string[] = [];
  try {
    files = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith(".plan.json"))
      .map((f) => path.join(dir, f))
      .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)
      .slice(0, limit);
  } catch {
    return { layouts: [], accents: [], modes: [], notes: [] };
  }
  const layouts: string[] = [];
  const accents: string[] = [];
  const modes: string[] = [];
  const notes: string[] = [];
  for (const f of files) {
    try {
      const j = JSON.parse(fs.readFileSync(f, "utf8")) as {
        layout?: string;
        theme?: { accent?: string; mode?: string; note?: string };
      };
      if (typeof j.layout === "string" && j.layout) layouts.push(j.layout);
      if (j.theme?.accent) accents.push(String(j.theme.accent).toUpperCase());
      if (j.theme?.mode) modes.push(String(j.theme.mode));
      if (j.theme?.note) notes.push(String(j.theme.note).slice(0, 80));
    } catch { /* skip */ }
  }
  return { layouts, accents, modes, notes };
}

export function pickLayoutFresh(seed: string, banned: string[]): LayoutVariant {
  const prefer = LAYOUT_VARIANTS.filter((v) => !banned.includes(v));
  const pool = prefer.length ? prefer : [...LAYOUT_VARIANTS];
  return pool[hashSeed(seed + "|layout") % pool.length];
}

/** Soft ban: warm-cream + terracotta cluster that kept repeating for webinars. */
function isWarmCreamCluster(theme: WebpageTheme): boolean {
  const warmBg = /^(F5F1EA|F7F4EF|F6F4EF|F5F7FB|FAFAF8|F6F5F1)$/i.test(theme.bg);
  const terra = /^(C86432|C96E3D|C45C26|FF6B3D|E07A3D|D97757)$/i.test(theme.accent);
  return warmBg && terra;
}

export function pickThemeFresh(seed: string, theme: WebpageTheme, bannedAccents: string[]): WebpageTheme {
  let t = ensureThemeVariety(theme, seed);
  const accentBanned = bannedAccents.map((a) => a.toUpperCase()).includes(t.accent.toUpperCase());
  if (accentBanned || isWarmCreamCluster(t)) {
    // Walk presets until we find one whose accent isn't banned and isn't the cream cluster.
    for (let i = 0; i < 8; i++) {
      const alt = pickThemePreset(`${seed}|fresh|${i}`);
      const ban = bannedAccents.map((a) => a.toUpperCase()).includes(alt.accent.toUpperCase());
      if (!ban && !isWarmCreamCluster(alt)) {
        t = { ...alt, note: `${alt.note} (fresh vs recent runs)` };
        break;
      }
    }
  }
  return t;
}

/** One-line creative angle the planner/writer must honor — changes every run. */
export const DIVERSITY_ANGLES = [
  "ANGLE: skepticism-first — open on the founder friction, delay the pitch.",
  "ANGLE: outcome-numeric — lead with a concrete [ADD: metric] frame, sparse chrome.",
  "ANGLE: workshop energy — agenda/timeline as the hero, registration secondary.",
  "ANGLE: intimate circle — small-cohort tone, not stadium marketing.",
  "ANGLE: systems thesis — one bold claim, chapters as reasoning steps.",
  "ANGLE: before/after — contrast messy status quo vs clear post-session state.",
  "ANGLE: operator craft — checklist/tools aesthetic, utilitarian not glossy.",
  "ANGLE: keynote hush — huge type, almost no ornament, one image only in lower half.",
] as const;

export function pickDiversityAngle(seed: string): string {
  return DIVERSITY_ANGLES[hashSeed(seed + "|angle") % DIVERSITY_ANGLES.length];
}

export function diversityBlurb(seed: string, recent: RecentPageLook): string {
  const angle = pickDiversityAngle(seed);
  const avoid = [
    recent.layouts.length ? `Do NOT reuse layouts: ${[...new Set(recent.layouts)].join(", ")}` : "",
    recent.accents.length ? `Do NOT reuse accents: ${[...new Set(recent.accents)].map((a) => "#" + a).join(", ")}` : "",
    "Do NOT reuse the previous headline phrasing or the same section titles if a prior MyMindBase webinar page exists.",
    "Headline, subhead, and CTA wording must be freshly invented for THIS run — not a paraphrase of 'Register for the live session'.",
  ].filter(Boolean);
  return `## RUN DIVERSITY (mandatory — this run must look and read different from recent exports)
${angle}
${avoid.map((x) => `- ${x}`).join("\n")}`;
}
