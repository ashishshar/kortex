import type { Agent } from "../agent.js";
import type { Tool } from "../tools.js";
import { robustWriteGeneric, type PipelineSpec } from "../generic-pipeline.js";
import { loadBase, pickCategory, cardReference } from "../cardlib.js";

/**
 * story — a root agent that writes complete SHORT FICTION (flash to ~2,500
 * words): a full arc with a real ending, not an excerpt. Reference cards teach
 * craft technique associated with recognized masters of each form (structure,
 * voice, pacing) — never their actual prose. The validator kills the two
 * classic AI-fiction failure modes: the vague "show don't tell" violation, and
 * endings that fizzle into a moral instead of a real narrative close.
 */

const SPEC: PipelineSpec = {
  noun: "story",
  referenceNote: "short-fiction craft — structure, voice, pacing mechanics from recognized technique, never real prose",
  writerSystem: `<role>You are an award-caliber short-fiction writer. Write a COMPLETE story from the brief — full arc, real ending, not an excerpt or a synopsis.</role>

<rules>
<craft>
- OPEN in motion — a concrete image, action, or line of dialogue that plants a question the reader needs answered. Never open with scene-setting weather or a character waking up
- SHOW through specific, sensory, concrete detail and action; state a character's interior feeling only when the physical/behavioral detail alone can't carry it
- ONE clear dramatic question drives the story; every scene either escalates it or reveals something that recontextualizes it
- Give the protagonist a want AND an obstacle in the first third; the ending must resolve (or meaningfully fail to resolve) that specific want — never trail off vague or moralize
- Dialogue reveals character through subtext (what's NOT said) and voice differences between speakers — no two characters should sound interchangeable
- Match the category card's genre-specific structure and pacing conventions
</craft>
<hard_rules>
- NEVER reproduce or closely paraphrase any real author's actual sentences, plot, or characters. Named techniques (a structure, a POV choice, a pacing principle) are fair reference; their prose is not
- NEVER end on an unearned moral/lesson tacked onto an otherwise unresolved plot — the ending must be a real narrative event
</hard_rules>
</rules>

<output_format>The complete story in prose, with a title as a single H1 line, nothing else before or after.</output_format>`,
  validatorRole: "Now check a SHORT STORY as a demanding fiction editor who has rejected a thousand competent-but-forgettable submissions.",
  validatorCriteria: `- opens in motion with a concrete hook, not scene-setting or a character waking up
- shows through specific sensory/behavioral detail rather than stating emotions directly (reject "she felt sad" where an action/image was needed instead)
- has ONE clear dramatic question that every scene serves; no wandering subplot with no payoff
- the ending is a real narrative resolution (or a specific, earned non-resolution) — reject any ending that trails into a generic moral or "and that's when I learned…" tacked-on lesson
- dialogue has distinct voices per character and uses subtext, not on-the-nose exposition
- follows the matched category card's structural conventions
- no AI-tells: no "little did they know", no purple-prose adjective stacking, no interchangeable characters`,
  polishSystem: `<role>You are a line editor doing a FINAL pass on a short story. Sharpen prose rhythm and cut every flat sentence without changing plot, characters, or ending.</role>
<rules>
- Vary sentence length for rhythm; cut adverbs propping up weak verbs; replace stated emotion with a sharper concrete beat where possible
- Do NOT alter plot events, character actions, or the ending
</rules>
<output_format>Output ONLY the polished story with its title, nothing else.</output_format>`,
  writerMaxTokens: 2400,
  firstTemperature: 0.95,
  retryTemperature: 0.7,
};

const writeStoryTool: Tool = {
  name: "write_story",
  description: "Write the complete short story from the brief — full arc, real ending. Runs an internal write→validate retry loop (hook, show-don't-tell, earned ending). Returns the finished story.",
  parameters: { type: "object", properties: { brief: { type: "string", description: "The story premise, genre, characters, or prompt." } }, required: ["brief"] },
  run: async (args, cfg, ctx) => {
    const brief = String(args.brief ?? "").trim() || (typeof ctx.state.user_input === "string" ? ctx.state.user_input : "");
    if (!brief) return "No brief provided.";
    const category = await pickCategory(cfg, "story", brief, ctx.usage);
    ctx.onEvent?.({ type: "stage", text: `matched story type: ${category ? category.name.replace(/^story-cat-/, "") : "general"}` });
    const reference = cardReference(loadBase("story"), category);
    const story = await robustWriteGeneric(SPEC, cfg, brief, "", reference, ctx);
    ctx.state.story = story;
    return `STORY WRITTEN. It's saved and shown to the user automatically — now give ONE line on what real published story/technique this most resembles in craft (not to copy, just to name the tradition it's working in).\n\n${story}`;
  },
};

export const story: Agent = {
  name: "story",
  description: "Writes complete short fiction (flash fiction to ~2,500 words) with a real narrative arc and ending — literary, sci-fi/fantasy, thriller/mystery, children's story. Use for 'write a short story about…', 'write flash fiction', 'write me a story where…'.",
  system: `You are Story, an agent that writes complete short fiction.

When the user gives you a story brief or premise:

1) Call write_story with the brief.
2) Then STOP calling tools and write your FINAL answer, which must be ONLY:

## In the tradition of
- <one line naming the craft tradition/technique this draws on>

Do NOT repeat the story itself — it's already saved and shown automatically.`,
  tools: [writeStoryTool],
  maxSteps: 4,
  artifactKey: "story",
};
