import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { KortexConfig } from "./config.js";
import { chat, type Usage } from "./gateway.js";

/**
 * CV/résumé reference library — SEPARATE from the blog style library. Holds the
 * universal base rules (XYZ bullets, ATS, no-fabrication) plus category-specific
 * conventions (tech / executive / career-switcher …). kortex looks in its own
 * ~/.kortex/library first, then falls back to ~/.wryt/library so it works today
 * off the cv-*.md files wryt already ships.
 */

export interface CvCategory {
  name: string; // e.g. "cv-tech-engineering"
  conventions: string; // the *-conventions.md body
  example: string; // the *-example.md body, if present
}

function libraryDirs(): string[] {
  return [path.join(os.homedir(), ".kortex", "library"), path.join(os.homedir(), ".wryt", "library")];
}

function readFirst(filename: string): string {
  for (const dir of libraryDirs()) {
    try {
      const body = fs.readFileSync(path.join(dir, filename), "utf8").trim();
      if (body) return body;
    } catch {
      /* try next dir */
    }
  }
  return "";
}

/** The universal base rules that apply to every CV (XYZ, ATS, never fabricate). */
export function loadCvBase(): string {
  return readFirst("cv-000-base-rules.md") || DEFAULT_BASE;
}

/** All CV categories (from *-conventions.md files across the library dirs). */
export function loadCvCategories(): CvCategory[] {
  const seen = new Map<string, CvCategory>();
  for (const dir of libraryDirs()) {
    let files: string[];
    try {
      files = fs.readdirSync(dir).filter((f) => /^cv-.*-conventions\.md$/i.test(f));
    } catch {
      continue;
    }
    for (const f of files) {
      const base = f.replace(/-conventions\.md$/i, ""); // e.g. cv-tech-engineering
      if (seen.has(base)) continue;
      try {
        const conventions = fs.readFileSync(path.join(dir, f), "utf8").trim();
        let example = "";
        try { example = fs.readFileSync(path.join(dir, `${base}-example.md`), "utf8").trim(); } catch { /* optional */ }
        seen.set(base, { name: base, conventions, example });
      } catch {
        /* skip */
      }
    }
  }
  return [...seen.values()];
}

const DEFAULT_BASE = `# CV base rules
- Every achievement bullet: start with a strong past-tense verb, include a number/metric where truthful, and say what you did to cause it (XYZ). Never fabricate a number.
- Never invent facts, companies, dates, or metrics. If something is missing, write a clear [ADD: …] placeholder instead of making it up.
- Reverse-chronological. Clean single-column layout (no tables/columns — ATS-safe). Mirror the target role's real keywords where truthful.
- Convert task-descriptions ("Responsible for X") into outcome bullets.`;

/** A last-resort category so the pipeline runs even with no library. */
const GENERIC_CATEGORY: CvCategory = {
  name: "cv-generic",
  conventions: `# Generic CV conventions
Sections: Name/contact, a short Summary tuned to the target role, Skills, Experience (reverse-chronological, XYZ bullets), Education, optional Projects. Keep it to one page for early/mid career, two for senior.`,
  example: "",
};

/** A one-line descriptor of a category for the router. */
function categoryDescriptor(c: CvCategory): string {
  const title = (c.conventions.match(/^#\s*(.+)$/m)?.[1] ?? c.name.replace(/^cv-/, "").replace(/-/g, " ")).trim();
  return `${title}`.replace(/\s+/g, " ").slice(0, 160);
}

/**
 * Pick the best-fit CV category for a target role using the MODEL — a backend
 * engineer gets tech conventions, a VP gets executive, a re-inventor gets the
 * career-switcher conventions, etc. Falls back to the first/generic category.
 */
export async function pickCvCategory(cfg: KortexConfig, role: string, usage: Usage): Promise<CvCategory> {
  const cats = loadCvCategories();
  if (cats.length === 0) return GENERIC_CATEGORY;
  if (cats.length === 1) return cats[0];
  const menu = cats.map((c) => `- ${c.name}: ${categoryDescriptor(c)}`).join("\n");
  const msg = await chat(
    cfg,
    {
      messages: [
        { role: "system", content: `Choose which CV convention set best fits the TARGET ROLE (technical IC → engineering; senior leadership/VP/C-level → executive; changing fields → career-switcher; etc.). Reply with ONLY the exact name from the list.\n\nCATEGORIES:\n${menu}` },
        { role: "user", content: `TARGET ROLE: ${role}` },
      ],
      maxTokens: 30,
      temperature: 0,
    },
    usage,
  );
  const pick = typeof msg?.content === "string" ? msg.content.trim().toLowerCase() : "";
  return cats.find((c) => pick.includes(c.name) || c.name.includes(pick.replace(/\s+/g, "-"))) ?? cats[0];
}

/** Assemble the full reference (base rules + the matched category's conventions
 * and worked example) that the plan/write stages ground on. */
export function cvReference(base: string, cat: CvCategory): string {
  return (
    `=== UNIVERSAL BASE RULES (apply to every CV) ===\n${base.slice(0, 3500)}\n\n` +
    `=== CATEGORY CONVENTIONS (${cat.name}) ===\n${cat.conventions.slice(0, 3500)}` +
    (cat.example ? `\n\n=== A WORKED EXAMPLE IN THIS CATEGORY (for shape/voice, never copy verbatim) ===\n${cat.example.slice(0, 3000)}` : "")
  );
}
