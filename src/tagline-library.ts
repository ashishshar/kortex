import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { KortexConfig } from "./config.js";
import { chat, type Usage } from "./gateway.js";

/**
 * The copywriting reference the `tagline` agent grounds on — same idea as the
 * blog styles and CV conventions. Base craft rules (always applied) + ONE
 * matched CATEGORY of real, attributed examples, so a SaaS brief gets SaaS
 * taglines and a brand brief gets brand slogans — never mixed. Nothing is
 * hardcoded copy; the files dictate the voice, the examples, and the failure
 * modes, and an LLM router picks the category from the brief.
 *
 * Files are searched: ~/.kortex/library → ~/.wryt/library → the library/ dir
 * BUNDLED with the package (so it works on a fresh install; users can override
 * any card by dropping their own into ~/.kortex/library).
 */

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIRS = [
  path.join(os.homedir(), ".kortex", "library"),
  path.join(os.homedir(), ".wryt", "library"),
  path.join(HERE, "..", "library"), // bundled with the package (dist/ -> ../library)
];

export interface TaglineCategory { name: string; description: string; match: string[]; body: string }

function readCardRaw(name: string): string | null {
  const file = name.endsWith(".md") ? name : `${name}.md`;
  for (const d of DIRS) {
    const p = path.join(d, file);
    try { if (fs.existsSync(p) && fs.statSync(p).isFile()) return fs.readFileSync(p, "utf8"); } catch { /* ignore */ }
  }
  return null;
}

function parseCard(raw: string, fallbackName: string): TaglineCategory {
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

/** The always-applied base craft rules (swap test, mechanics, banned phrases). */
export function loadTaglineBase(): string {
  const raw = readCardRaw("tagline-000-base-rules");
  return raw ? parseCard(raw, "tagline-000-base-rules").body : "";
}

function listCategoryFiles(): string[] {
  const names = new Set<string>();
  for (const d of DIRS) {
    try { for (const f of fs.readdirSync(d)) if (/^tagline-cat-.*\.md$/.test(f)) names.add(f); } catch { /* ignore */ }
  }
  return [...names];
}

/** All available tagline categories (consumer-app, saas-b2b, brand-slogan, website). */
export function loadTaglineCategories(): TaglineCategory[] {
  return listCategoryFiles()
    .map((f) => { const raw = readCardRaw(f); return raw ? parseCard(raw, f.replace(/\.md$/, "")) : null; })
    .filter((c): c is TaglineCategory => c !== null);
}

function keywordMatch(cats: TaglineCategory[], brief: string): TaglineCategory | null {
  const t = brief.toLowerCase();
  let best: TaglineCategory | null = null;
  let bestScore = 0;
  for (const c of cats) {
    const score = c.match.filter((k) => t.includes(k)).length;
    if (score > bestScore) { best = c; bestScore = score; }
  }
  return best;
}

/** LLM router: pick the single best-fit category for the brief (keyword fallback). */
export async function pickTaglineCategory(cfg: KortexConfig, brief: string, usage: Usage): Promise<TaglineCategory | null> {
  const cats = loadTaglineCategories();
  if (cats.length === 0) return null;
  if (cats.length === 1) return cats[0];
  const menu = cats.map((c) => `- ${c.name}: ${c.description}`).join("\n");
  const msg = await chat(cfg, {
    messages: [
      { role: "system", content: `Pick the SINGLE best-fit tagline category for the brief. Reply with ONLY the category name, nothing else.\n\nCATEGORIES:\n${menu}` },
      { role: "user", content: brief },
    ],
    maxTokens: 20,
    temperature: 0,
  }, usage);
  const pick = typeof msg?.content === "string" ? msg.content.trim().toLowerCase() : "";
  return cats.find((c) => pick.includes(c.name.toLowerCase())) ?? keywordMatch(cats, brief) ?? cats[0];
}

/** Assemble the grounding reference: base rules + the matched category's examples. */
export function taglineReference(base: string, category: TaglineCategory | null): string {
  const parts: string[] = [];
  if (base) parts.push(base);
  if (category?.body) parts.push(`## Category reference — ${category.name}\n(${category.description})\n\n${category.body}`);
  return parts.join("\n\n---\n\n").trim();
}
