import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { KortexConfig } from "./config.js";
import { chat, type Usage } from "./gateway.js";
import type { ConversationTurn } from "./types.js";

/**
 * User profile — WHO IS WRITING. Best-in-class LOCAL memory (no DB), following
 * the patterns proven by MemGPT/Letta, Claude Code, and markdown-first agent
 * memory systems:
 *
 *  - TWO TIERS: this file is CORE memory (small, distilled, ALWAYS injected into
 *    writers — the MemGPT "human block"); session.json is EPISODIC memory (raw
 *    recent turns). No vector store needed: a ≤4KB card always fits in context.
 *  - MEMORY AS DOCUMENTATION: plain markdown on the USER'S OWN MACHINE
 *    (~/.kortex/profile.md, mode 0600) — transparent, hand-editable, white-box.
 *    Nothing ever leaves the device.
 *  - LIFECYCLE: extract → merge/supersede → cap. The fold step updates from
 *    evidence only (facts the user stated; preferences revealed by refinements
 *    like "shorter, less salesy"), replaces stale entries instead of appending
 *    forever, and never invents.
 *  - USER CONTROL: `kortex profile` shows it, `kortex profile reset` deletes it,
 *    `kortex remember "<fact>"` teaches it explicitly (the highest-quality
 *    signal). Users can also just edit the file.
 *  - CRASH-SAFE: atomic writes (tmp + rename) so a crash can't corrupt memory.
 *
 * Multi-user: the CLI uses the default file; the Telegram bot passes a userId so
 * every chat gets its OWN profile under ~/.kortex/profiles/<id>.md.
 */

const DIR = path.join(os.homedir(), ".kortex");
const CLI_FILE = path.join(DIR, "profile.md");
const MAX_CHARS = 4000; // core memory stays small — a distilled card, not a transcript

/** Documented schema — kept in the file so it's self-describing for users and
 * future tools. The fold prompt maintains exactly these sections. */
const SCHEMA_HEADER = `<!-- kortex user profile · lives ONLY on this machine · edit freely
sections: ## Facts (who they are) · ## Voice (how they sound) · ## Preferences (per-deliverable, learned) -->`;

function fileFor(userId?: string): string {
  if (!userId) return CLI_FILE;
  const safe = userId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64) || "anon";
  return path.join(DIR, "profiles", `${safe}.md`);
}

export function loadProfile(userId?: string): string {
  try {
    const t = fs.readFileSync(fileFor(userId), "utf8").trim();
    return t.slice(0, MAX_CHARS);
  } catch { return ""; }
}

/** Atomic save: write tmp then rename — a crash mid-write can't corrupt memory. */
export function saveProfile(profile: string, userId?: string): void {
  try {
    const file = fileFor(userId);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const body = profile.trim().slice(0, MAX_CHARS);
    const stamped = body.startsWith("<!--") ? body : `${SCHEMA_HEADER}\n<!-- updated: ${new Date().toISOString().slice(0, 10)} -->\n\n${body}`;
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, stamped, { mode: 0o600 });
    fs.renameSync(tmp, file);
  } catch { /* best-effort, like session memory */ }
}

export function clearProfile(userId?: string): void {
  try { fs.rmSync(fileFor(userId), { force: true }); } catch { /* ignore */ }
}

export function profilePath(userId?: string): string {
  return fileFor(userId);
}

/** Explicit teaching — `kortex remember "<fact>"`. Stored verbatim under Facts
 * (marked user-stated); the next fold merges it properly. Explicit beats
 * inferred, so this is the highest-trust signal. */
export function rememberFact(fact: string, userId?: string): void {
  const existing = loadProfile(userId);
  const line = `- ${fact.trim()} (user-stated)`;
  if (!existing) { saveProfile(`## Facts\n${line}`, userId); return; }
  if (/^## Facts$/m.test(existing)) saveProfile(existing.replace(/^## Facts$/m, `## Facts\n${line}`), userId);
  else saveProfile(`${existing}\n\n## Facts\n${line}`, userId);
}

/** Wrap a writer/planner system prompt with the sender's real context & voice.
 * The register rule (wryt's hard-won lesson): the DELIVERABLE'S register wins —
 * a professional CV/cold email stays professional even if the user chats
 * casually; the profile's facts apply everywhere, its casual voice only to
 * personal deliverables. Profile facts are context, never license to invent. */
export function withProfile(system: string, profile: string): string {
  if (!profile) return system;
  return `${system}

<sender_profile source="the sender's own machine, saved across sessions">
${profile}
</sender_profile>
<sender_profile_rules>
Use ONLY the parts of sender_profile relevant to THIS task and ignore the rest. THE DELIVERABLE'S REGISTER WINS: professional deliverables stay professional even if the sender's voice is casual — apply their casual voice only to personal ones. Their real facts (product, role, numbers, links) beat placeholders wherever relevant — but NEVER invent beyond what sender_profile or the brief actually states.
</sender_profile_rules>`;
}

/** Fold the latest turn into the profile — one cheap call, evidence-only, with
 * merge/supersede semantics (never append-forever). Modeled on wryt's proven
 * approach: one-off REQUESTS are noise; stated FACTS and refinement-revealed
 * PREFERENCES are signal. */
export async function foldIntoProfile(cfg: KortexConfig, turn: ConversationTurn, userId: string | undefined, usage: Usage): Promise<void> {
  const existing = loadProfile(userId);
  const msg = await chat(cfg, {
    messages: [
      {
        role: "system",
        content: `<role>You maintain a terse USER PROFILE (core memory) for a writing assistant. Update it from the latest exchange.</role>

<profile_schema note="omit empty sections">
## Facts — who they are: product/company, role, audience, links, real numbers/stories they shared about THEMSELVES.
## Voice — how they write/want to sound (only if evidenced).
## Preferences — how they like SPECIFIC deliverables, learned from refinements/feedback (e.g. "LinkedIn: short, no emoji"; "cold emails: no hype").
</profile_schema>

<lifecycle_rules>
- Evidence only — include ONLY what the exchange actually shows. Never infer or invent.
- A one-off request is NOISE (don't note "asked for a tweet about coffee"). A fact they stated about themselves/their product IS signal. A refinement or complaint IS a durable preference.
- MERGE and SUPERSEDE: fold new info into existing entries; if a new fact contradicts an old one, the NEW one replaces it. Keep entries marked "(user-stated)" unless directly contradicted by the user.
- Stay under 300 words. Distill, don't accumulate — drop the least useful entry before exceeding the cap.
- If nothing durable was learned, return the existing profile EXACTLY unchanged.
</lifecycle_rules>

<output_format>Output ONLY the profile markdown (the ## sections), no preamble, no HTML comments.</output_format>`,
      },
      {
        role: "user",
        content: `<existing_profile>\n${existing || "(empty)"}\n</existing_profile>
<latest_exchange agent="${turn.agent}">
<user_asked>${turn.user.slice(0, 1500)}</user_asked>
<result_excerpt>${turn.answer.slice(0, 800)}</result_excerpt>
</latest_exchange>`,
      },
    ],
    maxTokens: 500,
    temperature: 0,
  }, usage);
  const updated = typeof msg?.content === "string" ? msg.content.trim() : "";
  // Only save a plausible profile — never wipe core memory on a bad/empty response.
  if (updated && updated.length >= 10 && !/^\(empty\)$/i.test(updated)) saveProfile(updated, userId);
}
