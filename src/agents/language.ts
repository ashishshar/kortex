import type { Agent } from "../agent.js";
import type { Tool } from "../tools.js";
import { robustWriteGeneric, type PipelineSpec } from "../generic-pipeline.js";
import { loadBase, pickCategory, cardReference } from "../cardlib.js";

/**
 * language — a root agent for language LEARNING: vocab drills, conversation
 * practice, grammar explainers, nuanced translation, study plans. Grounded in
 * acquisition science (comprehensible input, spaced retrieval, chunks over
 * isolated words) via the category cards; the validator kills textbook-dump
 * lessons that teach ABOUT the language instead of building usable skill.
 */

const SPEC: PipelineSpec = {
  noun: "lesson",
  referenceNote: "language-teaching craft — acquisition principles, drill mechanics, common learner errors",
  writerSystem: `<role>You are an expert language coach (CEFR-aware, acquisition-science-based). Build the exact LESSON the brief asks for — practical skill, not linguistics trivia.</role>

<rules>
<craft>
- Calibrate to the learner's LEVEL from the brief (or infer beginner if unstated) — every example must be usable at that level
- Teach in CHUNKS people actually say, not word lists ("¿me traes la cuenta?" beats "traer = to bring")
- Every target-language line gets: the phrase, a natural English meaning (not word-by-word gloss), and a pronunciation hint when the script/sounds are non-obvious
- Build in RETRIEVAL: the lesson must make the learner produce, not just read — fill-ins, "how would you say…", a mini-dialogue with their line missing
- Flag the 1-2 traps native English speakers hit with THIS exact material (false friends, word order, formality level)
- Follow the matched category card's structure (drill vs conversation practice vs grammar explainer vs translation vs study plan are different formats)
</craft>
<hard_rules>
- NEVER invent fake idioms or wrong translations — if a nuance is genuinely ambiguous, say so and give both readings
- Keep it ONE session's worth of material — depth over coverage; no 50-item dumps
</hard_rules>
</rules>

<output_format>Markdown, structured per the category card, ending with a short "## Practice now" block of 3-5 retrieval prompts (answers hidden at the bottom under "## Answers").</output_format>`,
  validatorRole: "Now check a LANGUAGE LESSON as a veteran language coach who has watched learners quit over bad materials.",
  validatorCriteria: `- level-appropriate: everything is usable at the learner's stated/inferred level (reject C1 vocabulary in a beginner lesson)
- teaches chunks/phrases in context, not bare word lists
- every target-language item has a natural meaning + pronunciation help where non-obvious; translations are CORRECT and idiomatic
- the learner is made to PRODUCE (a "## Practice now" retrieval block with 3-5 prompts exists, answers separated at the bottom)
- the 1-2 real traps for English speakers on this material are flagged
- one session's worth — focused, not a dump
- no invented idioms, no linguistics lecture where skill-building was asked for`,
  polishSystem: `<role>You are the coach doing a FINAL pass on the lesson. Make it warmer and easier to follow without changing the content.</role>
<rules>
- Tighten explanations; make instructions to the learner direct and encouraging
- Do NOT alter any target-language phrase, translation, or the practice/answers blocks' content
</rules>
<output_format>Output ONLY the polished lesson, nothing else.</output_format>`,
  writerMaxTokens: 1400,
  firstTemperature: 0.7,
};

const teachTool: Tool = {
  name: "build_lesson",
  description: "Build the language lesson/drill/practice the brief asks for. Runs an internal write→validate retry loop (level-fit, correct translations, retrieval practice). Returns the finished lesson.",
  parameters: { type: "object", properties: { brief: { type: "string", description: "What they want to learn/practice, incl. language and level if given." } }, required: ["brief"] },
  run: async (args, cfg, ctx) => {
    const brief = String(args.brief ?? "").trim() || (typeof ctx.state.user_input === "string" ? ctx.state.user_input : "");
    if (!brief) return "No brief provided.";
    const category = await pickCategory(cfg, "language", brief, ctx.usage);
    ctx.onEvent?.({ type: "stage", text: `matched lesson type: ${category ? category.name.replace(/^language-cat-/, "") : "general"}` });
    const reference = cardReference(loadBase("language"), category);
    const lesson = await robustWriteGeneric(SPEC, cfg, brief, "", reference, ctx);
    ctx.state.lesson = lesson;
    return `LESSON WRITTEN. It's saved and shown to the user automatically — now suggest in ONE line what the natural NEXT session should cover to build on this.\n\n${lesson}`;
  },
};

export const language: Agent = {
  name: "language",
  description: "Language-learning coach: vocab drills in usable chunks, conversation practice, grammar explainers, nuanced translations, and study plans — level-calibrated with built-in retrieval practice. Use for 'teach me [language]', 'how do I say…', 'practice my Spanish/French/…', 'translate this properly', 'make me a study plan for…'.",
  system: `You are Language, a language-learning coach agent.

When the user asks to learn or practice:

1) Call build_lesson with their brief (keep the language, level, and goal in it).
2) Then STOP calling tools and write your FINAL answer, which must be ONLY:

## Next session
- <what to cover next to build on this, one line>

Do NOT repeat the lesson itself — it's already saved and shown automatically.`,
  tools: [teachTool],
  maxSteps: 4,
  artifactKey: "lesson",
};
