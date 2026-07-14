import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { KortexConfig } from "./config.js";
import { chat, type Usage } from "./gateway.js";

/**
 * The reference the `twitter` agent grounds on — same shape as the LinkedIn /
 * Instagram / email libraries. Base craft rules + ONE matched CATEGORY (single /
 * thread-value / thread-story / hot-take), so a how-to thread gets value-thread
 * mechanics and a one-liner gets single-tweet mechanics — never mixed. Cards
 * teach MECHANICS; the pipeline remixes and NEVER copies the example lines.
 */

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIRS = [
  path.join(os.homedir(), ".kortex", "library"),
  path.join(os.homedir(), ".wryt", "library"),
  path.join(HERE, "..", "library"),
];

export interface TwitterCategory { name: string; description: string; match: string[]; body: string }

function readCardRaw(name: string): string | null {
  const file = name.endsWith(".md") ? name : `${name}.md`;
  for (const d of DIRS) {
    const p = path.join(d, file);
    try { if (fs.existsSync(p) && fs.statSync(p).isFile()) return fs.readFileSync(p, "utf8"); } catch { /* ignore */ }
  }
  return null;
}

function parseCard(raw: string, fallbackName: string): TwitterCategory {
  const fm = raw.match(/^---\n([\s\S]*?)\n---\s*/);
  const body = (fm ? raw.slice(fm[0].length) : raw).trim();
  const meta: Record<string, string> = {};
  if (fm) for (const line of fm[1].split("\n")) { const m = line.match(/^(\w+):\s*(.*)$/); if (m) meta[m[1]] = m[2].trim(); }
  return {
    name: meta.name || fallbackName,
    description: meta.description || "",
    match: (meta.match || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean),
    body,
  };
}

/** The always-applied base craft rules (hook, 280 limit, one idea, banned phrases). */
export function loadTwitterBase(): string {
  const raw = readCardRaw("twitter-000-base-rules");
  return raw ? parseCard(raw, "twitter-000-base-rules").body : "";
}

function listCategoryFiles(): string[] {
  const names = new Set<string>();
  for (const d of DIRS) {
    try { for (const f of fs.readdirSync(d)) if (/^twitter-cat-.*\.md$/.test(f)) names.add(f); } catch { /* ignore */ }
  }
  return [...names];
}

export function loadTwitterCategories(): TwitterCategory[] {
  return listCategoryFiles()
    .map((f) => { const raw = readCardRaw(f); return raw ? parseCard(raw, f.replace(/\.md$/, "")) : null; })
    .filter((c): c is TwitterCategory => c !== null);
}

function keywordMatch(cats: TwitterCategory[], brief: string): TwitterCategory | null {
  const t = brief.toLowerCase();
  let best: TwitterCategory | null = null;
  let bestScore = 0;
  for (const c of cats) {
    const score = c.match.filter((k) => t.includes(k)).length;
    if (score > bestScore) { best = c; bestScore = score; }
  }
  return best;
}

/** LLM router: pick the single best-fit tweet type for the brief (keyword fallback). */
export async function pickTwitterCategory(cfg: KortexConfig, brief: string, usage: Usage): Promise<TwitterCategory | null> {
  const cats = loadTwitterCategories();
  if (cats.length === 0) return null;
  if (cats.length === 1) return cats[0];
  const menu = cats.map((c) => `- ${c.name}: ${c.description}`).join("\n");
  const msg = await chat(cfg, {
    messages: [
      { role: "system", content: `Pick the SINGLE best-fit tweet/thread type for the brief. Reply with ONLY the category name, nothing else.\n\nTYPES:\n${menu}` },
      { role: "user", content: brief },
    ],
    maxTokens: 24,
    temperature: 0,
  }, usage);
  const pick = typeof msg?.content === "string" ? msg.content.trim().toLowerCase() : "";
  return cats.find((c) => pick.includes(c.name.toLowerCase())) ?? keywordMatch(cats, brief) ?? cats[0];
}

/** Assemble the grounding reference: base rules + the matched category's card. */
export function twitterReference(base: string, category: TwitterCategory | null): string {
  const parts: string[] = [];
  if (base) parts.push(base);
  if (category?.body) parts.push(`## Tweet-type reference — ${category.name}\n(${category.description})\n\n${category.body}`);
  return parts.join("\n\n---\n\n").trim();
}
