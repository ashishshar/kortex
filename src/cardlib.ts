import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { KortexConfig } from "./config.js";
import { chat, type Usage } from "./gateway.js";

/**
 * Generic reference-card library — the SHARED loader behind the newer agents
 * (research / image / brainstorm / language / tutor). Same file format and
 * override chain as the per-agent libraries (email/tagline/dating/…):
 * `<prefix>-000-base-rules.md` (always applied) + `<prefix>-cat-*.md` category
 * cards with frontmatter (name/description/match), searched in
 * ~/.kortex/library → ~/.wryt/library → the bundled library/ dir.
 * Cards teach MECHANICS; pipelines are told to remix, never copy lines.
 */

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIRS = [
  path.join(os.homedir(), ".kortex", "library"),
  path.join(os.homedir(), ".wryt", "library"),
  path.join(HERE, "..", "library"),
];

export interface Card { name: string; description: string; match: string[]; body: string }

function readCardRaw(name: string): string | null {
  const file = name.endsWith(".md") ? name : `${name}.md`;
  for (const d of DIRS) {
    const p = path.join(d, file);
    try { if (fs.existsSync(p) && fs.statSync(p).isFile()) return fs.readFileSync(p, "utf8"); } catch { /* ignore */ }
  }
  return null;
}

function parseCard(raw: string, fallbackName: string): Card {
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

/** Base craft rules for a prefix (`<prefix>-000-base-rules.md`), or "". */
export function loadBase(prefix: string): string {
  const raw = readCardRaw(`${prefix}-000-base-rules`);
  return raw ? parseCard(raw, `${prefix}-000-base-rules`).body : "";
}

export function loadCategories(prefix: string): Card[] {
  const names = new Set<string>();
  const re = new RegExp(`^${prefix}-cat-.*\\.md$`);
  for (const d of DIRS) {
    try { for (const f of fs.readdirSync(d)) if (re.test(f)) names.add(f); } catch { /* ignore */ }
  }
  return [...names]
    .map((f) => { const raw = readCardRaw(f); return raw ? parseCard(raw, f.replace(/\.md$/, "")) : null; })
    .filter((c): c is Card => c !== null);
}

function keywordMatch(cats: Card[], brief: string): Card | null {
  const t = brief.toLowerCase();
  let best: Card | null = null;
  let bestScore = 0;
  for (const c of cats) {
    const score = c.match.filter((k) => t.includes(k)).length;
    if (score > bestScore) { best = c; bestScore = score; }
  }
  return best;
}

/** LLM router: pick the single best-fit category card for the brief (keyword fallback). */
export async function pickCategory(cfg: KortexConfig, prefix: string, brief: string, usage: Usage): Promise<Card | null> {
  const cats = loadCategories(prefix);
  if (cats.length === 0) return null;
  if (cats.length === 1) return cats[0];
  const menu = cats.map((c) => `- ${c.name}: ${c.description}`).join("\n");
  const msg = await chat(cfg, {
    messages: [
      { role: "system", content: `Pick the SINGLE best-fit category for the brief. Reply with ONLY the category name, nothing else.\n\nCATEGORIES:\n${menu}` },
      { role: "user", content: brief },
    ],
    maxTokens: 24,
    temperature: 0,
  }, usage);
  const pick = typeof msg?.content === "string" ? msg.content.trim().toLowerCase() : "";
  return cats.find((c) => pick.includes(c.name.toLowerCase())) ?? keywordMatch(cats, brief) ?? cats[0];
}

/** Assemble the grounding reference: base rules + the matched category card. */
export function cardReference(base: string, category: Card | null): string {
  const parts: string[] = [];
  if (base) parts.push(base);
  if (category?.body) parts.push(`## Category reference — ${category.name}\n(${category.description})\n\n${category.body}`);
  return parts.join("\n\n---\n\n").trim();
}
