import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { KortexConfig } from "./config.js";
import { chat, type Usage } from "./gateway.js";

/**
 * Learner profile — WHO IS LEARNING. The tutor's student model, separate from
 * the writer profile (which captures who's WRITING and how they sound). This is
 * what turns the tutor from a generic explainer into a PERSONAL tutor: it knows
 * this student's level, goal, what they've mastered, where they struggle, their
 * misconceptions, and how they like to learn — and every lesson adapts to it.
 *
 * Same proven local-memory patterns as profile.ts: distilled markdown card on
 * the user's own machine (~/.kortex/learner.md, mode 0600), atomic writes,
 * evidence-only fold with merge/supersede, per-user files for multi-user hosts.
 */

const DIR = path.join(os.homedir(), ".kortex");
const CLI_FILE = path.join(DIR, "learner.md");
const MAX_CHARS = 4500;

const SCHEMA_HEADER = `<!-- kortex learner profile · lives ONLY on this machine · edit freely
sections: ## Level · ## Goal · ## Mastered · ## Struggling · ## Misconceptions · ## Style · ## Recent -->`;

function fileFor(userId?: string): string {
  if (!userId) return CLI_FILE;
  const safe = userId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64) || "anon";
  return path.join(DIR, "learners", `${safe}.md`);
}

export function loadLearner(userId?: string): string {
  try {
    return fs.readFileSync(fileFor(userId), "utf8").trim().slice(0, MAX_CHARS);
  } catch { return ""; }
}

export function saveLearner(profile: string, userId?: string): void {
  try {
    const file = fileFor(userId);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const body = profile.trim().slice(0, MAX_CHARS);
    const stamped = body.startsWith("<!--") ? body : `${SCHEMA_HEADER}\n<!-- updated: ${new Date().toISOString().slice(0, 10)} -->\n\n${body}`;
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, stamped, { mode: 0o600 });
    fs.renameSync(tmp, file);
  } catch { /* best-effort */ }
}

export function clearLearner(userId?: string): void {
  try { fs.rmSync(fileFor(userId), { force: true }); } catch { /* ignore */ }
}

export function learnerPath(userId?: string): string {
  return fileFor(userId);
}

/** Inject the student model into the tutor's teach prompt. Strong, explicit
 * block — the lesson MUST adapt to it (level, prior knowledge, weak spots,
 * goal, style), not treat it as optional flavor. */
export function learnerBlock(learner: string): string {
  if (!learner) return "";
  return `## THIS STUDENT — adapt the ENTIRE lesson to them
${learner}

<adaptation_rules>
- Pitch difficulty at their LEVEL — do not re-explain what they've mastered, do not assume knowledge they lack.
- BUILD ON what they've mastered ("remember X? this extends it") and deliberately shore up what they're STRUGGLING with.
- Pre-empt THEIR specific misconceptions (from the profile), not just generic ones.
- Frame toward their GOAL (their exam's question style, weighting, timing) when one is set.
- Match their STYLE (example-heavy vs theory, pace, language mix) where it doesn't hurt correctness.
- If the profile is empty/thin, teach well at a sensible default AND end by gently asking their level + goal so next time is tailored.
</adaptation_rules>`;
}

interface FoldInput {
  /** What the student asked to learn/solve this session. */
  brief: string;
  /** The lesson that was produced (excerpt is enough). */
  lesson: string;
  /** Optional: results of a graded quiz — the strongest mastery signal. */
  quizResult?: string;
}

/** Fold a tutor session into the learner profile — evidence-only, merge/supersede,
 * the SAME lifecycle discipline as the writer-profile fold, but mining LEARNING
 * signals: level, goal, newly-mastered vs struggling concepts, misconceptions,
 * style. Quiz results (when present) are the highest-trust mastery evidence. */
export async function foldLearner(cfg: KortexConfig, input: FoldInput, userId: string | undefined, usage: Usage): Promise<void> {
  const existing = loadLearner(userId);
  const msg = await chat(cfg, {
    messages: [
      {
        role: "system",
        content: `<role>You maintain a terse LEARNER PROFILE (student model) for a personal tutor. Update it from the latest tutoring session — evidence only.</role>

<profile_schema note="omit empty sections; keep it a distilled card, not a log">
## Level — grade/level, PER SUBJECT if they differ (e.g. "Maths: class 11, JEE track"; "Chemistry: shaky on class-10 basics").
## Goal — exam/outcome + deadline + target if stated (e.g. "JEE Main Jan 2027, target 99%ile").
## Mastered — concepts they've PROVEN they understand (strongest evidence = a correct quiz answer). Add the concept, not the whole topic.
## Struggling — concepts they got wrong or found hard, WITH the kind of error (conceptual / careless / formula-recall) when known.
## Misconceptions — specific wrong beliefs they showed (e.g. "thinks heavier objects fall faster").
## Style — how they like to learn: example-heavy vs theory, pace, language/mix (e.g. Hinglish), format.
## Recent — last few topics taught, newest first (max 5), for session continuity.
</profile_schema>

<lifecycle_rules>
- Evidence only — include ONLY what the session actually shows. Never infer a level or goal they didn't state or demonstrate.
- MERGE and SUPERSEDE: a concept that moves from Struggling → Mastered (e.g. they later answer it right) MOVES sections, not duplicated. New level/goal replaces old.
- The Recent list is a rolling window — drop the oldest beyond 5.
- Stay under 350 words. Distill, don't accumulate.
- If nothing durable was learned this session, return the existing profile EXACTLY unchanged.
</lifecycle_rules>

<output_format>Output ONLY the profile markdown (## sections), no preamble, no HTML comments.</output_format>`,
      },
      {
        role: "user",
        content: `<existing_learner_profile>\n${existing || "(empty)"}\n</existing_learner_profile>
<latest_session>
<student_asked>${input.brief.slice(0, 1200)}</student_asked>
<lesson_excerpt>${input.lesson.slice(0, 900)}</lesson_excerpt>
${input.quizResult ? `<quiz_result note="highest-trust mastery evidence">${input.quizResult.slice(0, 900)}</quiz_result>` : ""}
</latest_session>`,
      },
    ],
    maxTokens: 600,
    temperature: 0,
  }, usage);
  const updated = typeof msg?.content === "string" ? msg.content.trim() : "";
  if (updated && updated.length >= 10 && !/^\(empty\)$/i.test(updated)) saveLearner(updated, userId);
}
