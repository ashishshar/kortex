import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { KortexConfig } from "./config.js";
import { chat, type Usage } from "./gateway.js";

/**
 * Reference blogger-style library. The Planner and Writer match the outline
 * shape and the prose voice to one of these MD files (each captures a popular
 * blogger's structure/tone). kortex looks in its own ~/.kortex/library first,
 * then falls back to ~/.wryt/library — so it works today off the blog-*.md
 * style files wryt already ships, and you can override per-file by dropping the
 * same-named file into ~/.kortex/library.
 */

export interface BlogStyle {
  name: string; // filename without extension, e.g. "blog-startup-tech-paul-graham"
  body: string; // the full style reference (voice, structure, rhythm, diction…)
  keywords: string[]; // from a `keywords:` line if present — used to match a topic
}

function libraryDirs(): string[] {
  return [path.join(os.homedir(), ".kortex", "library"), path.join(os.homedir(), ".wryt", "library")];
}

/** Files that are blog *style* references (a writer's voice), not audience/
 * index/problem cards that happen to start with "blog-". */
function isStyleFile(f: string): boolean {
  return /^blog-.*\.md$/i.test(f) && !/(index|audience|voice|problem|inspiration|writer-styles)/i.test(f);
}

export function loadBlogStyles(): BlogStyle[] {
  const seen = new Map<string, BlogStyle>();
  for (const dir of libraryDirs()) {
    let files: string[];
    try {
      files = fs.readdirSync(dir).filter(isStyleFile);
    } catch {
      continue;
    }
    for (const f of files) {
      const name = f.replace(/\.md$/i, "");
      if (seen.has(name)) continue; // first dir (kortex) wins
      try {
        const body = fs.readFileSync(path.join(dir, f), "utf8").trim();
        const kwLine = body.match(/^keywords:\s*(.+)$/im);
        const keywords = kwLine ? kwLine[1].split(",").map((k) => k.trim().toLowerCase()).filter(Boolean) : [];
        seen.set(name, { name, body, keywords });
      } catch {
        /* skip unreadable */
      }
    }
  }
  return [...seen.values()];
}

/** A last-resort style so the pipeline still runs with no library present. */
const GENERIC_STYLE: BlogStyle = {
  name: "generic-clear",
  body: `# Style: clear, practical, human
## Voice
Plainspoken and direct. A knowledgeable person explaining something to a smart peer — not a lecture, not marketing.
## Structure
Title, a short intro that states the point, a set of focused sections (as many as the argument needs — no fixed count) each making one clear move, a brief conclusion that lands the takeaway.
## Rhythm
Vary sentence length. Mostly short-to-medium sentences; the occasional longer one for a nuanced point.
## Diction
Ordinary words over impressive ones. No corporate filler, no AI clichés.`,
  keywords: [],
};

/** Pick the best-fit reference style for a topic. Honors an explicit style name
 * (substring match), else scores each style's keywords against the topic; falls
 * back to the first available style, or a built-in generic if the library is empty. */
export function matchStyle(topic: string, requested?: string): BlogStyle {
  const styles = loadBlogStyles();
  if (styles.length === 0) return GENERIC_STYLE;
  if (requested) {
    const r = requested.toLowerCase().replace(/\s+/g, "-");
    const hit = styles.find((s) => s.name.includes(r) || r.includes(s.name.replace(/^blog-/, "")));
    if (hit) return hit;
  }
  // Score by WORD overlap (not whole-phrase): tokenize each style's keywords into
  // words ≥4 chars and count how many appear as substrings of the topic, so
  // "startup" hits "startups" and the keyword "founder advice" contributes both
  // "founder" and "advice". Whole-phrase matching missed almost everything.
  const t = topic.toLowerCase();
  const styleName = (s: BlogStyle) => s.name.replace(/^blog-/, "").replace(/-/g, " ");
  let best = styles[0];
  let bestScore = -1;
  for (const s of styles) {
    const words = new Set(
      `${s.keywords.join(" ")} ${styleName(s)}`.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 4),
    );
    let score = 0;
    for (const w of words) if (t.includes(w)) score += 1;
    if (score > bestScore) {
      bestScore = score;
      best = s;
    }
  }
  return best;
}

/** A one-line descriptor of a style for the router: its title heading + a few
 * keywords (what this writer's voice is good for). */
function styleDescriptor(s: BlogStyle): string {
  const title = (s.body.match(/^#\s*(.+)$/m)?.[1] ?? s.name.replace(/^blog-/, "").replace(/-/g, " ")).trim();
  const kw = s.keywords.slice(0, 8).join(", ");
  return `${title}${kw ? ` — good for: ${kw}` : ""}`.replace(/\s+/g, " ").slice(0, 200);
}

/**
 * Pick the best-fit writer style for a topic using the MODEL, not keyword
 * overlap — so a horror topic gets a storyteller, a trading/AI topic gets an
 * analytical voice, etc., instead of everything defaulting to whichever style
 * happens to be first. Honors an explicit `requested` style (no call needed).
 * Falls back to the keyword matcher if the router call fails or is unavailable.
 */
export async function pickStyle(cfg: KortexConfig, topic: string, requested: string | undefined, usage: Usage): Promise<BlogStyle> {
  const styles = loadBlogStyles();
  if (styles.length === 0) return GENERIC_STYLE;
  if (requested) {
    const r = requested.toLowerCase().replace(/\s+/g, "-");
    const hit = styles.find((s) => s.name.includes(r) || r.includes(s.name.replace(/^blog-/, "")));
    if (hit) return hit;
  }
  if (styles.length === 1) return styles[0];
  const menu = styles.map((s) => `- ${s.name}: ${styleDescriptor(s)}`).join("\n");
  const msg = await chat(
    cfg,
    {
      messages: [
        {
          role: "system",
          content: `Choose which writer's VOICE best fits a blog topic — pick the single best-fit for the topic's genre/sector (a narrative topic wants a storyteller; an analytical/tech/finance topic wants an analytical voice; a persuasion topic wants a punchy marketer; etc.). Reply with ONLY the exact style name from the list, nothing else.\n\nSTYLES:\n${menu}`,
        },
        { role: "user", content: `TOPIC: ${topic}` },
      ],
      maxTokens: 30,
      temperature: 0,
    },
    usage,
  );
  const pick = typeof msg?.content === "string" ? msg.content.trim().toLowerCase() : "";
  const hit = styles.find((s) => pick.includes(s.name) || s.name.includes(pick.replace(/\s+/g, "-")));
  return hit ?? matchStyle(topic, requested); // fall back to keyword match on a bad/empty reply
}
