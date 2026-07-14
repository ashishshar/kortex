/**
 * Creative refs — SEPARATE library of category DNA + prompts used to remix
 * landing pages, decks, images, and videos. NOT hardcoded CSS/design skins.
 *
 * Layout:
 *   library/creative-refs/<domain>/<category-id>/
 *     manifest.json
 *     dna.md          (layout / craft mechanics to remix)
 *     prompts.md      (optional — image/video prompt patterns)
 *     example.html    (optional — STRUCTURAL HTML layout ref to remix, never ship)
 *
 * Override locally (wins first):
 *   ~/.kortex/library/creative-refs/…
 *
 * Screenshot boards still live under library/visual-refs (seen via vision).
 * This folder grows DNA + real HTML layout refs for landings.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));

export type CreativeDomain = "webpage" | "deck" | "image" | "video";

const ROOTS = [
  path.join(os.homedir(), ".kortex", "library", "creative-refs"),
  path.join(HERE, "..", "library", "creative-refs"),
];

export interface CreativeRefPack {
  id: string;
  domain: CreativeDomain;
  category: string;
  description: string;
  match: string[];
  categoryHints: string[];
  priority: number;
  /** Layout / craft mechanics — never paste as final design. */
  dna: string;
  /** Prompt patterns for image/video (may be empty for webpage/deck). */
  prompts: string;
  /** Structural HTML layout ref (webpage) — remix structure; never ship verbatim. */
  html: string;
  dir: string;
}

interface Manifest {
  id: string;
  category?: string;
  description?: string;
  match?: string[];
  categoryHints?: string[];
  priority?: number;
  dnaFile?: string;
  promptsFile?: string;
  htmlFile?: string;
}

function listPackDirs(domain: CreativeDomain): Array<{ root: string; packId: string }> {
  const out: Array<{ root: string; packId: string }> = [];
  const seen = new Set<string>();
  for (const root of ROOTS) {
    const domainDir = path.join(root, domain);
    let entries: string[] = [];
    try {
      entries = fs.readdirSync(domainDir);
    } catch {
      continue;
    }
    for (const packId of entries) {
      if (seen.has(packId)) continue;
      const packDir = path.join(domainDir, packId);
      try {
        if (!fs.statSync(packDir).isDirectory()) continue;
        if (!fs.existsSync(path.join(packDir, "manifest.json"))) continue;
        seen.add(packId);
        out.push({ root: domainDir, packId });
      } catch {
        /* skip */
      }
    }
  }
  return out;
}

function loadPack(domain: CreativeDomain, packId: string, domainDir: string): CreativeRefPack | null {
  const packDir = path.join(domainDir, packId);
  let raw: string;
  try {
    raw = fs.readFileSync(path.join(packDir, "manifest.json"), "utf8");
  } catch {
    return null;
  }
  let man: Manifest;
  try {
    man = JSON.parse(raw) as Manifest;
  } catch {
    return null;
  }
  const dnaFile = man.dnaFile || "dna.md";
  const promptsFile = man.promptsFile || "prompts.md";
  const htmlFile = man.htmlFile || "example.html";
  let dna = "";
  let prompts = "";
  let html = "";
  try {
    dna = fs.readFileSync(path.join(packDir, dnaFile), "utf8").trim();
  } catch {
    /* empty */
  }
  try {
    prompts = fs.readFileSync(path.join(packDir, promptsFile), "utf8").trim();
  } catch {
    /* optional */
  }
  try {
    html = fs.readFileSync(path.join(packDir, htmlFile), "utf8").trim();
  } catch {
    /* optional */
  }
  if (!dna && !prompts && !html) return null;
  return {
    id: man.id || packId,
    domain,
    category: (man.category || packId).toLowerCase(),
    description: man.description || packId,
    match: (man.match || []).map((s) => s.toLowerCase()),
    categoryHints: (man.categoryHints || []).map((s) => s.toLowerCase()),
    priority: typeof man.priority === "number" ? man.priority : 1,
    dna,
    prompts,
    html,
    dir: packDir,
  };
}

export function listCreativePacks(domain: CreativeDomain): CreativeRefPack[] {
  const packs: CreativeRefPack[] = [];
  for (const { root, packId } of listPackDirs(domain)) {
    const p = loadPack(domain, packId, root);
    if (p) packs.push(p);
  }
  return packs;
}

function scorePack(pack: CreativeRefPack, brief: string, categoryHint?: string): number {
  const text = `${brief} ${categoryHint || ""}`.toLowerCase();
  let score = pack.priority;
  for (const m of pack.match) {
    if (m && text.includes(m)) score += 8;
  }
  if (categoryHint) {
    const hint = categoryHint.toLowerCase();
    if (pack.categoryHints.some((h) => hint.includes(h) || h.includes(hint))) score += 12;
    if (hint.includes(pack.category) || pack.category.includes(hint.replace(/^webpage-cat-|^deck-cat-|^image-cat-|^video-cat-/, ""))) {
      score += 14;
    }
  }
  return score;
}

/**
 * Pick up to `limit` category DNA packs for this brief — remix these, never copy.
 * Rotates mid-tier picks with a seed so the same brief doesn't always get the same pair.
 */
export function pickCreativeRefs(
  domain: CreativeDomain,
  brief: string,
  opts?: { categoryHint?: string; limit?: number; rotateSeed?: string },
): {
  packs: CreativeRefPack[];
  label: string;
  /** Combined DNA (+ prompts) for writer/planner reference. */
  blurb: string;
} {
  const limit = Math.min(Math.max(opts?.limit ?? 2, 1), 4);
  const all = listCreativePacks(domain);
  if (!all.length) {
    return { packs: [], label: "creative refs: none", blurb: "" };
  }
  const ranked = all
    .map((p) => ({ p, score: scorePack(p, brief, opts?.categoryHint) }))
    .sort((a, b) => b.score - a.score || a.p.id.localeCompare(b.p.id));

  const top = ranked[0].p;
  const seed = opts?.rotateSeed || `${brief}|${Date.now()}`;
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h = h >>> 0;

  const pool = ranked.slice(1, Math.min(ranked.length, 10)).map((r) => r.p);
  const chosen: CreativeRefPack[] = [top];
  while (chosen.length < limit && pool.length) {
    const idx = h % pool.length;
    h = Math.imul(h ^ idx, 16777619) >>> 0;
    chosen.push(pool.splice(idx, 1)[0]);
  }

  const label = `creative refs: ${chosen.map((p) => p.category).join(" + ")}`;
  const blurb = chosen
    .map((p) => {
      // Prefer DNA + short structural notes — dumping full identical example.html clones the same skin every run.
      const htmlHint = p.html
        ? `#### Layout hint (structure only — invent YOUR own classes/CSS)\nRemix rhythm from ${p.category}: look for hero composition + section pattern in this sketch, then rebuild uniquely. Do NOT paste classes/selectors.\n\`\`\`html\n${p.html.slice(0, 1800)}\n\`\`\``
        : "";
      const parts = [
        `### Creative ref · ${p.category} (${p.id})`,
        p.description,
        p.dna ? `#### DNA (remix mechanics — never copy)\n${p.dna.slice(0, 2800)}` : "",
        p.prompts ? `#### Prompt patterns (remix — never paste verbatim)\n${p.prompts.slice(0, 1800)}` : "",
        htmlHint,
      ].filter(Boolean);
      return parts.join("\n\n");
    })
    .join("\n\n---\n\n");

  return { packs: chosen, label, blurb };
}
