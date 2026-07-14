import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ContentPart } from "./gateway.js";

/**
 * Visual reference packs — REAL layout boards (PNG) the writer SEES via vision,
 * not just text keypoints. Packs live under library/visual-refs/<domain>/<pack>/
 * with a manifest.json + PNG/JPEG/WebP files.
 *
 * Search order (first wins per relative path): ~/.kortex/library/visual-refs →
 * ~/.wryt/library/visual-refs → bundled library/visual-refs.
 */

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOTS = [
  path.join(os.homedir(), ".kortex", "library", "visual-refs"),
  path.join(os.homedir(), ".wryt", "library", "visual-refs"),
  path.join(HERE, "..", "library", "visual-refs"),
];

export interface VisualRefPack {
  id: string;
  domain: "deck" | "webpage";
  description: string;
  match: string[];
  /** Category card name hints (e.g. deck-cat-pitch, webpage-theme-cat-minimal-mono). */
  categoryHints: string[];
  /** Higher wins when keyword scores tie — use for real screenshot packs over wireframes. */
  priority: number;
  images: string[];
  dna: string;
  maxImages: number;
}

interface Manifest {
  id: string;
  description?: string;
  match?: string[];
  categoryHints?: string[];
  priority?: number;
  images?: string[];
  dnaFile?: string;
  maxImages?: number;
}

function listPackDirs(domain: string): Array<{ root: string; packId: string }> {
  const out: Array<{ root: string; packId: string }> = [];
  const seen = new Set<string>();
  for (const root of ROOTS) {
    const domainDir = path.join(root, domain);
    let entries: string[] = [];
    try { entries = fs.readdirSync(domainDir); } catch { continue; }
    for (const packId of entries) {
      if (seen.has(packId)) continue;
      const packDir = path.join(domainDir, packId);
      try {
        if (!fs.statSync(packDir).isDirectory()) continue;
        if (!fs.existsSync(path.join(packDir, "manifest.json"))) continue;
        seen.add(packId);
        out.push({ root: domainDir, packId });
      } catch { /* ignore */ }
    }
  }
  return out;
}

function loadPack(domain: "deck" | "webpage", packId: string, domainDir: string): VisualRefPack | null {
  const packDir = path.join(domainDir, packId);
  let raw: string;
  try { raw = fs.readFileSync(path.join(packDir, "manifest.json"), "utf8"); }
  catch { return null; }
  let man: Manifest;
  try { man = JSON.parse(raw) as Manifest; }
  catch { return null; }
  const images = (man.images?.length ? man.images : fs.readdirSync(packDir).filter((f) => /\.(png|jpe?g|webp|gif)$/i.test(f)).sort())
    .map((f) => path.join(packDir, f))
    .filter((p) => fs.existsSync(p));
  let dna = "";
  const dnaFile = man.dnaFile || "dna.md";
  try { dna = fs.readFileSync(path.join(packDir, dnaFile), "utf8").trim(); } catch { /* optional */ }
  return {
    id: man.id || packId,
    domain,
    description: man.description || packId,
    match: (man.match || []).map((s) => s.toLowerCase()),
    categoryHints: (man.categoryHints || []).map((s) => s.toLowerCase()),
    priority: typeof man.priority === "number" ? man.priority : 0,
    images,
    dna,
    maxImages: Math.min(Math.max(man.maxImages ?? 4, 1), 6),
  };
}

export function listVisualPacks(domain: "deck" | "webpage"): VisualRefPack[] {
  return listPackDirs(domain)
    .map(({ root, packId }) => loadPack(domain, packId, root))
    .filter((p): p is VisualRefPack => p !== null && p.images.length > 0);
}

function mimeFor(file: string): string {
  const e = path.extname(file).toLowerCase();
  if (e === ".jpg" || e === ".jpeg") return "image/jpeg";
  if (e === ".webp") return "image/webp";
  if (e === ".gif") return "image/gif";
  return "image/png";
}

/** Encode local image files as OpenAI-compatible image_url data URLs. */
export function imagesToContentParts(files: string[]): ContentPart[] {
  const parts: ContentPart[] = [];
  for (const file of files) {
    try {
      const buf = fs.readFileSync(file);
      // Keep token cost sane — skip absurdly large attachments.
      if (buf.length > 2_500_000) continue;
      const b64 = buf.toString("base64");
      parts.push({ type: "image_url", image_url: { url: `data:${mimeFor(file)};base64,${b64}` } });
    } catch { /* skip unreadable */ }
  }
  return parts;
}

function scorePack(pack: VisualRefPack, brief: string, categoryName: string): number {
  const t = brief.toLowerCase();
  const cat = categoryName.toLowerCase();
  let score = pack.priority;
  for (const k of pack.match) if (k && t.includes(k)) score += 3;
  for (const h of pack.categoryHints) {
    if (!h) continue;
    if (cat.includes(h) || h.includes(cat) || cat.endsWith(h) || cat.includes(h.replace(/^.*-cat-/, ""))) score += 8;
  }
  return score;
}

/**
 * Pick the best visual pack(s) for this brief/category and return:
 * - multimodal image parts for the writer
 * - local image file paths (for theme extraction)
 * - DNA text to fold into the text reference
 * - a short stage label
 */
export function pickVisualGrounding(
  domain: "deck" | "webpage",
  brief: string,
  categoryName: string,
): { parts: ContentPart[]; files: string[]; allFiles: string[]; dna: string; label: string; packIds: string[] } {
  const packs = listVisualPacks(domain);
  if (packs.length === 0) return { parts: [], files: [], allFiles: [], dna: "", label: "no visual refs", packIds: [] };

  const ranked = packs
    .map((p) => ({ p, score: scorePack(p, brief, categoryName) }))
    .sort((a, b) => b.score - a.score || b.p.priority - a.p.priority);

  const chosen: VisualRefPack[] = [];
  // Prefer a scored hit; otherwise fall back to the highest-priority pack
  // so vision is still active (better than text-only).
  if (ranked[0].score > 0) {
    chosen.push(ranked[0].p);
    // Optional second pack if it's also a clear match and we have room.
    if (ranked[1] && ranked[1].score >= 6 && ranked[1].p.id !== ranked[0].p.id) chosen.push(ranked[1].p);
  } else {
    chosen.push(ranked[0].p);
  }

  const files: string[] = [];
  const allFiles: string[] = [];
  const dnaParts: string[] = [];
  const ids: string[] = [];
  let budget = 5;
  for (const pack of chosen) {
    ids.push(pack.id);
    if (pack.dna) dnaParts.push(`## Visual DNA — ${pack.id}\n${pack.dna}`);
    allFiles.push(...pack.images);
    const take = pack.images.slice(0, Math.min(pack.maxImages, budget));
    files.push(...take);
    budget -= take.length;
    if (budget <= 0) break;
  }

  const parts = imagesToContentParts(files);
  const label = parts.length
    ? `visual refs: ${ids.join("+")} (${parts.length} screenshots)`
    : `visual pack ${ids.join("+")} found but images unreadable`;
  return { parts, files, allFiles: allFiles.length ? allFiles : files, dna: dnaParts.join("\n\n"), label, packIds: ids };
}
