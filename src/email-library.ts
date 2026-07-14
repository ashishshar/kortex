import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { KortexConfig } from "./config.js";
import { chat, type Usage } from "./gateway.js";

/**
 * The reference the `email` agent grounds on — same shape as the tagline/dating
 * libraries. Base craft rules (always applied) + ONE matched CATEGORY of mechanic
 * cards (cold-outreach / follow-up / sales-promo / newsletter / welcome /
 * networking / customer-reply), so a cold-email brief gets cold-email mechanics
 * and an apology gets apology mechanics — never mixed. Cards teach MECHANICS with
 * illustrative patterns; the pipeline is told to remix them and NEVER send the
 * example lines verbatim. An LLM router picks the category from the brief.
 *
 * Files are searched: ~/.kortex/library → ~/.wryt/library → the library/ dir
 * BUNDLED with the package. Users can override any card with their own.
 */

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIRS = [
  path.join(os.homedir(), ".kortex", "library"),
  path.join(os.homedir(), ".wryt", "library"),
  path.join(HERE, "..", "library"), // bundled with the package (dist/ -> ../library)
];

export interface EmailCategory { name: string; description: string; match: string[]; body: string }

function readCardRaw(name: string): string | null {
  const file = name.endsWith(".md") ? name : `${name}.md`;
  for (const d of DIRS) {
    const p = path.join(d, file);
    try { if (fs.existsSync(p) && fs.statSync(p).isFile()) return fs.readFileSync(p, "utf8"); } catch { /* ignore */ }
  }
  return null;
}

function parseCard(raw: string, fallbackName: string): EmailCategory {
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

/** The always-applied base craft rules (one-job rule, subject lines, banned phrases). */
export function loadEmailBase(): string {
  const raw = readCardRaw("email-000-base-rules");
  return raw ? parseCard(raw, "email-000-base-rules").body : "";
}

function listCategoryFiles(): string[] {
  const names = new Set<string>();
  for (const d of DIRS) {
    try { for (const f of fs.readdirSync(d)) if (/^email-cat-.*\.md$/.test(f)) names.add(f); } catch { /* ignore */ }
  }
  return [...names];
}

/** All available email categories. */
export function loadEmailCategories(): EmailCategory[] {
  return listCategoryFiles()
    .map((f) => { const raw = readCardRaw(f); return raw ? parseCard(raw, f.replace(/\.md$/, "")) : null; })
    .filter((c): c is EmailCategory => c !== null);
}

function keywordMatch(cats: EmailCategory[], brief: string): EmailCategory | null {
  const t = brief.toLowerCase();
  let best: EmailCategory | null = null;
  let bestScore = 0;
  for (const c of cats) {
    const score = c.match.filter((k) => t.includes(k)).length;
    if (score > bestScore) { best = c; bestScore = score; }
  }
  return best;
}

/** LLM router: pick the single best-fit category for the brief (keyword fallback). */
export async function pickEmailCategory(cfg: KortexConfig, brief: string, usage: Usage): Promise<EmailCategory | null> {
  const cats = loadEmailCategories();
  if (cats.length === 0) return null;
  if (cats.length === 1) return cats[0];
  const menu = cats.map((c) => `- ${c.name}: ${c.description}`).join("\n");
  const msg = await chat(cfg, {
    messages: [
      { role: "system", content: `Pick the SINGLE best-fit email category for the brief. Reply with ONLY the category name, nothing else.\n\nCATEGORIES:\n${menu}` },
      { role: "user", content: brief },
    ],
    maxTokens: 24,
    temperature: 0,
  }, usage);
  const pick = typeof msg?.content === "string" ? msg.content.trim().toLowerCase() : "";
  return cats.find((c) => pick.includes(c.name.toLowerCase())) ?? keywordMatch(cats, brief) ?? cats[0];
}

/** Assemble the grounding reference: base rules + the matched category's mechanic card. */
export function emailReference(base: string, category: EmailCategory | null): string {
  const parts: string[] = [];
  if (base) parts.push(base);
  if (category?.body) parts.push(`## Category reference — ${category.name}\n(${category.description})\n\n${category.body}`);
  return parts.join("\n\n---\n\n").trim();
}
