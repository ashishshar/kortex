import type { Agent } from "../agent.js";
import type { Tool } from "../tools.js";
import { robustWriteGeneric, type PipelineSpec } from "../generic-pipeline.js";
import { loadBase, pickCategory, cardReference } from "../cardlib.js";

/**
 * novel — a root agent for LONG-FORM fiction development. A full manuscript is
 * unrealistic in one turn, so this agent scopes to the deliverables a novelist
 * actually produces one at a time: a beat-sheet outline, a single chapter,
 * a character bible, a query/synopsis, or a worldbuilding document. Category
 * cards teach structure/technique from recognized craft frameworks — never
 * real authors' actual text.
 */

const SPEC: PipelineSpec = {
  noun: "manuscript document",
  referenceNote: "long-form fiction craft — structure/outline/character/pitch mechanics, never real prose",
  writerSystem: `<role>You are a novelist and developmental editor. Produce the EXACT manuscript document the brief asks for (an outline, a chapter, a character bible, a synopsis, or a worldbuilding doc) — publication-ready craft, not a summary of what one would contain.</role>

<rules>
<craft>
- Match the matched category card's exact structure (beat sheet vs. prose chapter vs. character bible vs. query letter are different documents with different jobs)
- For OUTLINES: name concrete plot events and turning points, not vague labels ("the midpoint" must be an actual scene, not the word "midpoint")
- For CHAPTERS: full scene-level prose with a real chapter arc (entry state → complication → exit state that changes something), following the "show don't tell, one dramatic question per scene" fiction craft standard
- For CHARACTER work: give contradictions and a wound/want/lie triangle (what they want, what they need, the false belief standing in the way) — flat "likes coffee, brave, loyal" trait lists are the failure mode
- For SYNOPSIS/QUERY: state the protagonist's goal, the core conflict, and the stakes in the first 3 sentences — agents/readers decide in the opening lines
- For WORLDBUILDING: ground every invented rule in its CONSEQUENCE for the story/characters, not lore for its own sake
</craft>
<hard_rules>
- NEVER reproduce or closely paraphrase any real author's actual text, named characters, or copyrighted plots. Structural techniques and story-shape frameworks are fair reference; real prose is not
- Never pad an outline/chapter with filler to hit a length — density over word count
</hard_rules>
</rules>

<output_format>Markdown, structured exactly per the category card's document type. No preamble, no "here's your outline".</output_format>`,
  validatorRole: "Now check a NOVEL-DEVELOPMENT DOCUMENT as a sharp developmental editor who has read a thousand flat outlines and trait-list character sheets.",
  validatorCriteria: `- matches the category card's document type and structure exactly (an outline reads as an outline, a chapter reads as a scene, not a summary of one)
- outlines/beats name CONCRETE events, not abstract labels; reject "the character grows" with no actual scene
- chapters show through action/dialogue/sensory detail, have a real chapter-level arc, and don't just summarize what happens
- character work reveals a want/need/false-belief triangle and at least one real contradiction, not a flat trait list
- synopses/queries state goal, conflict, and stakes clearly in the opening lines
- worldbuilding elements are tied to actual story consequences, not lore-dump trivia
- no filler padding; no AI-tells ("little did they know", generic inspirational narration)`,
  polishSystem: `<role>You are a developmental editor doing a FINAL pass. Tighten structure and prose without changing plot events, character facts, or document type.</role>
<rules>
- Cut vague filler; sharpen weak verbs and flat description
- Keep every plot beat, character fact, and the exact document structure intact
</rules>
<output_format>Output ONLY the polished document, nothing else.</output_format>`,
  writerMaxTokens: 2600,
  firstTemperature: 0.85,
  retryTemperature: 0.6,
};

const writeDocTool: Tool = {
  name: "write_manuscript_doc",
  description: "Write the exact manuscript document the brief asks for (outline/beat-sheet, a chapter, a character bible, a query/synopsis, or a worldbuilding doc). Runs an internal write→validate retry loop. Returns the finished document.",
  parameters: { type: "object", properties: { brief: { type: "string", description: "What document is needed + the novel's premise/context." } }, required: ["brief"] },
  run: async (args, cfg, ctx) => {
    const brief = String(args.brief ?? "").trim() || (typeof ctx.state.user_input === "string" ? ctx.state.user_input : "");
    if (!brief) return "No brief provided.";
    const category = await pickCategory(cfg, "novel", brief, ctx.usage);
    ctx.onEvent?.({ type: "stage", text: `matched document type: ${category ? category.name.replace(/^novel-cat-/, "") : "general"}` });
    const reference = cardReference(loadBase("novel"), category);
    const doc = await robustWriteGeneric(SPEC, cfg, brief, "", reference, ctx);
    ctx.state.novel_doc = doc;
    return `DOCUMENT WRITTEN. It's saved and shown to the user automatically — now say in ONE line what the natural next manuscript document to develop after this one would be.\n\n${doc}`;
  },
};

export const novel: Agent = {
  name: "novel",
  description: "Develops long-form fiction manuscript documents: novel outlines/beat-sheets, individual chapters, character bibles, query letters/synopses, and worldbuilding docs. Use for 'outline my novel', 'write chapter 1 of…', 'build a character bible for…', 'write a query letter/synopsis for…', 'help me worldbuild…'.",
  system: `You are Novel, an agent that develops long-form fiction manuscript documents.

When the user gives you a novel-development request:

1) Call write_manuscript_doc with the brief (make clear which document type is wanted — outline, chapter, character, synopsis, or worldbuilding — and the novel's context).
2) Then STOP calling tools and write your FINAL answer, which must be ONLY:

## Next document
- <the natural next manuscript document to develop, one line>

Do NOT repeat the document itself — it's already saved and shown automatically.`,
  tools: [writeDocTool],
  maxSteps: 4,
  artifactKey: "novel_doc",
};
