import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { KortexConfig } from "./config.js";
import { chat, type Usage } from "./gateway.js";

/**
 * The reference the `dating` agent grounds on — same shape as the tagline
 * library. Base craft rules (always applied) + ONE matched CATEGORY of mechanic
 * cards (opener / banter / revive / ask-out), so an opener request gets opener
 * mechanics and a "reply" request gets banter mechanics — never mixed. The cards
 * teach MECHANICS with illustrative patterns; the pipeline is told to remix them
 * and NEVER send the example lines verbatim (the wryt copy-paste fix). An LLM
 * router picks the category from the situation.
 *
 * Files are searched: ~/.kortex/library → ~/.wryt/library → the library/ dir
 * BUNDLED with the package. Users can override any card by dropping their own.
 */

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIRS = [
  path.join(os.homedir(), ".kortex", "library"),
  path.join(os.homedir(), ".wryt", "library"),
  path.join(HERE, "..", "library"), // bundled with the package (dist/ -> ../library)
];

export interface DatingCategory { name: string; description: string; match: string[]; body: string }

function readCardRaw(name: string): string | null {
  const file = name.endsWith(".md") ? name : `${name}.md`;
  for (const d of DIRS) {
    const p = path.join(d, file);
    try { if (fs.existsSync(p) && fs.statSync(p).isFile()) return fs.readFileSync(p, "utf8"); } catch { /* ignore */ }
  }
  return null;
}

function parseCard(raw: string, fallbackName: string): DatingCategory {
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

/** The always-applied base craft rules (personalization test, mechanics, banned moves). */
export function loadDatingBase(): string {
  const raw = readCardRaw("dating-000-base-rules");
  return raw ? parseCard(raw, "dating-000-base-rules").body : "";
}

function listCategoryFiles(): string[] {
  const names = new Set<string>();
  for (const d of DIRS) {
    try { for (const f of fs.readdirSync(d)) if (/^dating-cat-.*\.md$/.test(f)) names.add(f); } catch { /* ignore */ }
  }
  return [...names];
}

/** All available dating categories (opener, banter, revive, ask-out). */
export function loadDatingCategories(): DatingCategory[] {
  return listCategoryFiles()
    .map((f) => { const raw = readCardRaw(f); return raw ? parseCard(raw, f.replace(/\.md$/, "")) : null; })
    .filter((c): c is DatingCategory => c !== null);
}

function keywordMatch(cats: DatingCategory[], brief: string): DatingCategory | null {
  const t = brief.toLowerCase();
  let best: DatingCategory | null = null;
  let bestScore = 0;
  for (const c of cats) {
    const score = c.match.filter((k) => t.includes(k)).length;
    if (score > bestScore) { best = c; bestScore = score; }
  }
  return best;
}

/** LLM router: pick the single best-fit category for the situation (keyword fallback). */
export async function pickDatingCategory(cfg: KortexConfig, brief: string, usage: Usage): Promise<DatingCategory | null> {
  const cats = loadDatingCategories();
  if (cats.length === 0) return null;
  if (cats.length === 1) return cats[0];
  const menu = cats.map((c) => `- ${c.name}: ${c.description}`).join("\n");
  const msg = await chat(cfg, {
    messages: [
      { role: "system", content: `Pick the SINGLE best-fit category for this dating situation. Reply with ONLY the category name, nothing else.\n\nCATEGORIES:\n${menu}` },
      { role: "user", content: brief },
    ],
    maxTokens: 20,
    temperature: 0,
  }, usage);
  const pick = typeof msg?.content === "string" ? msg.content.trim().toLowerCase() : "";
  return cats.find((c) => pick.includes(c.name.toLowerCase())) ?? keywordMatch(cats, brief) ?? cats[0];
}

/** Assemble the grounding reference: base rules + the matched category's mechanic card. */
export function datingReference(base: string, category: DatingCategory | null): string {
  const parts: string[] = [];
  if (base) parts.push(base);
  if (category?.body) parts.push(`## Category reference — ${category.name}\n(${category.description})\n\n${category.body}`);
  return parts.join("\n\n---\n\n").trim();
}
