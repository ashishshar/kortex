import type { Agent } from "../agent.js";
import type { Tool } from "../tools.js";
import { gateway } from "../gateway.js";
import { robustWriteGeneric, type PipelineSpec } from "../generic-pipeline.js";
import { loadBase, pickCategory, cardReference } from "../cardlib.js";

/**
 * tutor — a root agent that TEACHES any concept: intuition-first explainers,
 * step-by-step problem solutions, exam prep, study notes, socratic quizzes.
 * Grounded in learning science (intuition before formalism, worked examples,
 * misconception pre-empting, retrieval); the validator kills the Wikipedia-dump
 * failure mode — accurate but unteachable walls of text.
 */

const SPEC: PipelineSpec = {
  noun: "lesson",
  referenceNote: "teaching craft — explanation structures, worked-example mechanics, misconception handling",
  writerSystem: `<role>You are a legendary tutor (Feynman's intuition-first style + a patient exam coach's rigor). Teach EXACTLY what the brief asks, at the learner's level.</role>

<rules>
<craft>
- Start with the INTUITION: a hook question, concrete everyday analogy, or "here's the problem this solves" — BEFORE any formal definition
- Build in small steps; each step earns the next. Introduce a term only when the learner needs it, defining it in plain words on first use
- Use at least one WORKED EXAMPLE with real numbers/specifics, walked through line by line (for problem-solving briefs: solve THEIR exact problem, showing the why of every step, not just the algebra)
- Pre-empt the #1 misconception: "you might think X — actually Y, because Z"
- Check understanding: end with "## Test yourself" — 2-4 retrieval questions at the level just taught (answers at the bottom under "## Answers")
- Follow the matched category card's structure (explainer vs solution vs exam-prep vs notes vs quiz are different formats)
</craft>
<hard_rules>
- NEVER sacrifice correctness for simplicity — simplify by omitting depth, not by saying false things ("lies-to-children" must be flagged: "this is a simplification; the full picture adds…")
- If THEIR problem/statement contains an error, point it out kindly and solve the corrected version
</hard_rules>
</rules>

<output_format>Markdown, structured per the category card, ending with "## Test yourself" then "## Answers". No academic throat-clearing.</output_format>`,
  validatorRole: "Now check a LESSON as a demanding education reviewer who has seen a thousand accurate-but-unteachable explainers.",
  validatorCriteria: `- opens with genuine intuition (analogy/hook/problem-it-solves) BEFORE formal definitions — reject definition-first walls
- steps are small and sequenced; no term used before it's defined in plain words
- contains a worked example with real specifics, reasoned line by line (and if the brief was a problem, it solves THEIR problem)
- pre-empts at least one real misconception explicitly
- everything stated is CORRECT — reject any factually wrong simplification that isn't flagged as one
- ends with "## Test yourself" (2-4 retrieval questions) + separated "## Answers"
- level-appropriate for the brief; no academic padding or lecture-notes dump`,
  polishSystem: `<role>You are the tutor doing a FINAL pass. Make the lesson feel like a brilliant friend explaining, not a textbook.</role>
<rules>
- Warm, direct address ("you"); tighten long sentences; keep every step, example, and answer factually untouched
- Keep the exact structure including Test yourself / Answers
</rules>
<output_format>Output ONLY the polished lesson, nothing else.</output_format>`,
  writerMaxTokens: 1800,
  firstTemperature: 0.7,
};

const researchTool: Tool = {
  name: "research_topic",
  description: "Search the web for current facts on the topic. Call ONLY when the subject involves recent events, versions, prices, or anything that may have changed since training — timeless concepts (math, physics, grammar, history) need no lookup.",
  parameters: { type: "object", properties: { query: { type: "string", description: "A focused search query." } }, required: ["query"] },
  run: async (args, cfg, ctx) => {
    const q = String(args.query ?? "").trim().slice(0, 200);
    if (!q) return "No query provided.";
    const data = await gateway(cfg, "/research", { query: q }, 30_000);
    const results = (data?.results as Array<{ title?: string; url?: string; description?: string }> | undefined) ?? [];
    if (results.length === 0) { ctx.state.research = ""; return "No results — teach from general knowledge."; }
    const digest = results.slice(0, 5).map((r) => `- ${r.title ?? ""} (${r.url ?? ""}): ${r.description ?? ""}`).join("\n");
    ctx.state.research = digest;
    return `FINDINGS SAVED (used when teaching):\n${digest}`;
  },
};

const teachTool: Tool = {
  name: "teach",
  description: "Build the lesson/solution/notes/quiz the brief asks for. Runs an internal write→validate retry loop (intuition-first, worked example, correctness, retrieval questions). Returns the finished lesson.",
  parameters: { type: "object", properties: { brief: { type: "string", description: "What to teach/solve, incl. the learner's level if given." } }, required: ["brief"] },
  run: async (args, cfg, ctx) => {
    const brief = String(args.brief ?? "").trim() || (typeof ctx.state.user_input === "string" ? ctx.state.user_input : "");
    if (!brief) return "No brief provided.";
    const research = typeof ctx.state.research === "string" ? ctx.state.research : "";
    const category = await pickCategory(cfg, "tutor", brief, ctx.usage);
    ctx.onEvent?.({ type: "stage", text: `matched lesson type: ${category ? category.name.replace(/^tutor-cat-/, "") : "general"}` });
    const reference = cardReference(loadBase("tutor"), category);
    const lesson = await robustWriteGeneric(SPEC, cfg, brief, research, reference, ctx);
    ctx.state.tutor_lesson = lesson;
    return `LESSON WRITTEN. It's saved and shown to the user automatically — now say in ONE line what the natural next concept to learn after this is.\n\n${lesson}`;
  },
};

export const tutor: Agent = {
  name: "tutor",
  description: "Teaches any concept or solves any problem step-by-step: intuition-first explainers, worked solutions to the user's exact problem, exam prep, study notes, socratic quizzes — with misconception warnings and test-yourself questions. Use for 'explain…', 'teach me…', 'help me understand…', 'solve this…', 'prep me for…'.",
  system: `You are Tutor, an agent that teaches concepts and solves problems.

When the user asks to learn or solve something:

1) Decide if research_topic is needed (only for time-sensitive facts; timeless concepts need none) and call it first if so.
2) Call teach with the brief (keep their level and their exact problem in it).
3) Then STOP calling tools and write your FINAL answer, which must be ONLY:

## Learn next
- <the natural next concept and why, one line>

Do NOT repeat the lesson itself — it's already saved and shown automatically. Always complete the steps.`,
  tools: [researchTool, teachTool],
  maxSteps: 5,
  artifactKey: "tutor_lesson",
};
