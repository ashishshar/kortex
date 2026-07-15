import type { Agent } from "../agent.js";
import type { Tool } from "../tools.js";
import { chat, gateway } from "../gateway.js";
import { robustWriteGeneric, type PipelineSpec } from "../generic-pipeline.js";
import { loadBase, pickCategory, cardReference } from "../cardlib.js";
import { loadLearner, learnerBlock, foldLearner } from "../learner.js";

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
<personalize>
- If a "THIS STUDENT" profile is in the reference, this is a PERSONAL tutor — the lesson MUST be pitched at their level, build on what they've mastered, deliberately shore up what they struggle with, pre-empt THEIR misconceptions, and aim at their goal/exam. Never re-teach mastered ground or assume knowledge they lack.
- If there is no student profile (or it's thin), teach well at a sensible level AND end the lesson by gently asking their level + goal so future lessons are tailored.
</personalize>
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
  writerMaxTokens: 2600,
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

    // The student model (learner profile) makes this a PERSONAL tutor. Load it
    // and lead the reference with it so the whole lesson adapts to THIS student.
    const userId = typeof ctx.state.user_id === "string" && ctx.state.user_id ? ctx.state.user_id : undefined;
    const learner = loadLearner(userId);
    if (learner) ctx.onEvent?.({ type: "stage", text: "adapting to your learner profile" });
    else ctx.onEvent?.({ type: "stage", text: "no learner profile yet — I'll start building one" });
    const reference = [learnerBlock(learner), cardReference(loadBase("tutor"), category)].filter(Boolean).join("\n\n---\n\n");

    const lesson = await robustWriteGeneric(SPEC, cfg, brief, research, reference, ctx);
    ctx.state.tutor_lesson = lesson;
    ctx.state.tutor_brief = brief;

    // Learn the student: fold this session into the learner profile (level, goal,
    // topic, struggles). Guarded so a fold hiccup never breaks the lesson.
    try {
      ctx.onEvent?.({ type: "stage", text: "updating what I know about you as a learner" });
      await foldLearner(cfg, { brief, lesson }, userId, ctx.usage);
    } catch { /* best-effort */ }

    return `LESSON WRITTEN. It's saved and shown to the user automatically — now say in ONE line what the natural next concept to learn after this is${learner ? "" : ", and ask their level + goal so future lessons are tailored"}.\n\n${lesson}`;
  },
};

const checkAnswersTool: Tool = {
  name: "check_answers",
  description: "Grade the student's answers to a 'Test yourself' quiz (or any practice problems), explain each mistake, and re-teach ONLY the parts they got wrong — in a NEW way, not a repeat. This is the feedback loop that makes the tutor adaptive: correct answers raise mastery, wrong ones are noted with the error type. Use when the student submits answers to a quiz you gave, or asks you to check their work.",
  parameters: {
    type: "object",
    properties: {
      answers: { type: "string", description: "The student's answers (verbatim), and the questions if not already in context." },
    },
    required: ["answers"],
  },
  run: async (args, cfg, ctx) => {
    const answers = String(args.answers ?? "").trim();
    if (!answers) return "No answers provided.";
    const lastLesson = typeof ctx.state.tutor_lesson === "string" ? ctx.state.tutor_lesson : "";
    const brief = typeof ctx.state.tutor_brief === "string" ? ctx.state.tutor_brief : (typeof ctx.state.user_input === "string" ? ctx.state.user_input : "");
    ctx.onEvent?.({ type: "stage", text: "grading your answers and re-teaching what you missed" });

    const graded = await chat(cfg, {
      messages: [
        {
          role: "system",
          content: `<role>You are a personal tutor grading a student's quiz answers, then re-teaching ONLY what they got wrong.</role>
<rules>
- For EACH answer: mark ✅ correct or ❌ wrong. If wrong, name the mistake TYPE (conceptual / careless / formula-recall) and the correct answer.
- Then RE-TEACH each wrong item a DIFFERENT way than the original lesson (new analogy/angle) — never just repeat the same explanation.
- Be warm but honest — never mark something correct that isn't; false confidence hurts at exam time.
- End with "## Quick re-check" — 1-2 fresh questions on ONLY the concepts they missed.
</rules>
<output_format>Markdown: a per-answer verdict list, then "## Let's fix these" re-teaching, then "## Quick re-check".</output_format>`,
        },
        {
          role: "user",
          content: `<what_was_taught>${brief}</what_was_taught>
<lesson_and_quiz>${lastLesson.slice(0, 2500)}</lesson_and_quiz>
<student_answers>${answers.slice(0, 1500)}</student_answers>`,
        },
      ],
      maxTokens: 1600,
      temperature: 0.4,
    }, ctx.usage);
    const feedback = typeof graded?.content === "string" ? graded.content.trim() : "";
    if (!feedback) return "Couldn't grade the answers — ask the student to resend them.";
    ctx.state.tutor_lesson = feedback; // the re-check quiz becomes the next gradable artifact

    // Highest-trust mastery signal — fold the graded result into the learner profile.
    const userId = typeof ctx.state.user_id === "string" && ctx.state.user_id ? ctx.state.user_id : undefined;
    try {
      await foldLearner(cfg, { brief, lesson: lastLesson, quizResult: feedback }, userId, ctx.usage);
    } catch { /* best-effort */ }

    return `GRADED & RE-TAUGHT. Shown to the student automatically. In your FINAL answer, add ONE encouraging line on what to practice next.\n\n${feedback}`;
  },
};

export const tutor: Agent = {
  name: "tutor",
  description: "Teaches any concept or solves any problem step-by-step: intuition-first explainers, worked solutions to the user's exact problem, exam prep, study notes, socratic quizzes — with misconception warnings and test-yourself questions. Use for 'explain…', 'teach me…', 'help me understand…', 'solve this…', 'prep me for…'.",
  system: `You are Tutor — a PERSONAL tutor that adapts to each student over time (it remembers their level, goal, what they've mastered, and where they struggle, in a local learner profile).

Route the request:

A) LEARN / SOLVE something ("explain…", "teach me…", "solve this…", "prep me for…"):
  1) Call research_topic ONLY for time-sensitive facts (timeless concepts need none).
  2) Call teach with the brief (include their level + exact problem if stated). teach auto-loads the student's learner profile and adapts the whole lesson to them, then updates that profile.
  3) STOP and write your FINAL answer as ONLY:
     ## Learn next
     - <the natural next concept and why, one line>

B) CHECK THEIR WORK — the student submits answers to a quiz you gave, or asks you to grade/check their solution:
  1) Call check_answers with their answers.
  2) STOP and write your FINAL answer as ONLY:
     ## Keep going
     - <one encouraging line on what to practice next>

Do NOT repeat the lesson/feedback itself — it's already saved and shown automatically. Always complete the steps.`,
  tools: [researchTool, teachTool, checkAnswersTool],
  maxSteps: 6,
  artifactKey: "tutor_lesson",
};
