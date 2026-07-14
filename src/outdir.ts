import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * One place for every Kortex deliverable (decks, pages, resumes, images…).
 *
 * Resolve order:
 *   1. KORTEX_OUT env
 *   2. ~/.kortex/config.json → "outDir"
 *   3. ~/Documents/kortex  (or ~/kortex if Documents is missing)
 *
 * Always created on first use. Never dump into the process cwd / git repo.
 */

const CONFIG = path.join(os.homedir(), ".kortex", "config.json");

function defaultRoot(): string {
  const docs = path.join(os.homedir(), "Documents");
  try {
    if (fs.existsSync(docs) && fs.statSync(docs).isDirectory()) {
      return path.join(docs, "kortex");
    }
  } catch { /* fall through */ }
  return path.join(os.homedir(), "kortex");
}

function configOutDir(): string | null {
  try {
    const j = JSON.parse(fs.readFileSync(CONFIG, "utf8")) as { outDir?: string };
    if (typeof j.outDir === "string" && j.outDir.trim()) return j.outDir.trim();
  } catch { /* no config */ }
  return null;
}

function expandHome(p: string): string {
  if (p === "~") return os.homedir();
  if (p.startsWith("~/")) return path.join(os.homedir(), p.slice(2));
  return p;
}

/** Absolute output directory (does not create it). */
export function resolveOutDir(): string {
  const fromEnv = process.env.KORTEX_OUT?.trim();
  const raw = fromEnv || configOutDir() || defaultRoot();
  return path.resolve(expandHome(raw));
}

/**
 * Ensure the shared output folder exists and return its absolute path.
 * Optional `kind` nests under the root (e.g. "decks", "pages") — still one tree.
 */
export function ensureOutDir(kind?: string): string {
  const root = resolveOutDir();
  const dir = kind ? path.join(root, kind) : root;
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/** Persist outDir into ~/.kortex/config.json (keeps apiKey/baseUrl). */
export function saveOutDir(dir: string): string {
  const absolute = path.resolve(expandHome(dir.trim()));
  fs.mkdirSync(absolute, { recursive: true });
  let prev: Record<string, unknown> = {};
  try {
    prev = JSON.parse(fs.readFileSync(CONFIG, "utf8")) as Record<string, unknown>;
  } catch { /* fresh */ }
  fs.mkdirSync(path.dirname(CONFIG), { recursive: true });
  fs.writeFileSync(CONFIG, JSON.stringify({ ...prev, outDir: absolute }, null, 2));
  return absolute;
}
