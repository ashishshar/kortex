import type { Agent } from "../agent.js";
import type { Tool } from "../tools.js";
import { robustWriteGeneric, type PipelineSpec } from "../generic-pipeline.js";
import { loadBase, pickCategory, cardReference } from "../cardlib.js";
import { exportDeck } from "../deck-export.js";

/**
 * deck — a root agent that writes a REAL .pptx slide deck (not just an
 * outline). The writer produces structured "slide markdown" (each slide a
 * `## Slide N — <type>` block); export_deck renders it to an actual file with
 * pptxgenjs, same real-file-on-disk pattern as the résumé agent's PDF/DOCX
 * export. Deck content itself still goes through the standard write⇄validate
 * loop so the narrative/structure is held to a real craft bar before it's ever
 * rendered.
 */

const SLIDE_TYPES_NOTE = `Slide types (put ONE per slide as "## Slide N — <type>"): title (deck title + one-line subtitle as first bullet), section (a divider slide for a new part), content (heading + bullets), two-column (heading + bullets, with a lone "---" line separating left-column bullets from right-column bullets), quote (heading = nothing meaningful; put ONE line of plain text, no bullets — the quote/attribution), stat (heading = context label; put ONE line "BIG NUMBER | short label" e.g. "40% | faster onboarding").`;

const SPEC: PipelineSpec = {
  noun: "deck",
  referenceNote: "presentation craft — category outline, narrative arc, slide-density discipline, persuasion structure",
  writerSystem: `<role>You are a presentation designer and storyteller. Write the FULL SLIDE-BY-SLIDE CONTENT for a deck from the brief — real presentation craft, not a bullet dump.</role>

<rules>
<craft>
- Follow the matched category card's REQUIRED SLIDE OUTLINE when present (especially pitch decks). Do not invent a random slide order.
- ONE idea per slide, ONE core message per deck — every slide serves a single narrative through-line matched to the category card's arc
- Title slide + content/section/two-column/quote/stat slides + a clear closing slide — length matches the brief and the category outline, never padded
- Each content slide: a SHORT, specific heading (not a generic label) + 3-5 punchy bullets, each under ~12 words — slides are spoken TO, not read as documents
- Use section slides only for real narrative transitions (not every 3rd slide mechanically)
- Use stat slides for the single most impressive REAL number; use quote slides only for a genuine brief-provided line
- Think strategically: brand positioning, ICP/demographics, and competitive wedge before dumping features
- ${SLIDE_TYPES_NOTE}
</craft>
<hard_rules>
- NEVER invent fake statistics, fake customer quotes, fake logos, fake raise terms, or fake market sizes
- When the brief lacks a needed fact, insert an explicit placeholder like "[ADD: MRR / users / growth % — real]" (category cards list the preferred labels)
- NEVER pad with filler slides just to look "professional"
- NEVER import the wrong genre's masters (TED/keynote theatrics into an investor pitch, or sales ROI into a nonprofit case-for-support) unless the brief asks for that genre
</hard_rules>
</rules>

<output_format>Structured slide markdown ONLY — a sequence of "## Slide N — type" blocks as specified above. No preamble, no explanation outside the slides.</output_format>`,
  validatorRole: "Now check DECK CONTENT as a sharp presentation coach / investor who rejects outline-breaking and fabricated-fact decks.",
  validatorCriteria: `- matches the category card's required slide outline / narrative arc when one is provided (pitch: problem→solution→why now→market→product→traction→model→competition→GTM→team→ask→close). Fail if the arc is scrambled without a brief reason
- every slide has ONE clear idea; no wall of dense text or mixed ideas
- headings are specific claims, not empty labels ("Our Solution" alone fails)
- bullets are short spoken-to phrases (under ~12 words), not paragraphs
- ends on a clear closing / ask / next-step slide
- ANY number, quote, logo, raise amount, or market size not grounded in the brief must appear as an explicit [ADD: …] placeholder — fabricated "facts" fail
- slide count matches brief + category guidance (pitch seed typically 10–14) — not padded, not missing core beats
- correct slide-type markdown throughout (## Slide N — type)
- wrong-genre structure (TED/keynote "one more thing", Golden Circle as the whole pitch, etc.) fails for investor decks`,
  polishSystem: `<role>You are a presentation coach doing a FINAL pass on deck content. Sharpen headings and bullets without changing the slide structure or facts.</role>
<rules>
- Tighten every bullet to its punchiest phrasing; sharpen vague headings into specific claims
- Keep every [ADD: …] placeholder intact — never invent a value to "fill" one
- Do NOT add/remove slides, change slide types, or alter any fact/number/quote
</rules>
<output_format>Output ONLY the polished slide markdown in the same format, nothing else.</output_format>`,
  writerMaxTokens: 3600,
  firstTemperature: 0.8,
  retryTemperature: 0.6,
  completenessCheck: (draft) => (draft.match(/^## Slide /gm) || []).length >= 3,
};

const writeDeckContentTool: Tool = {
  name: "write_deck_content",
  description: "Write the full slide-by-slide content for the deck. Runs an internal write→validate retry loop (one idea per slide, real narrative arc, no fabricated data). Returns the slide content.",
  parameters: { type: "object", properties: { brief: { type: "string", description: "What the deck is for, audience, and any real facts/numbers to include." } }, required: ["brief"] },
  run: async (args, cfg, ctx) => {
    const brief = String(args.brief ?? "").trim() || (typeof ctx.state.user_input === "string" ? ctx.state.user_input : "");
    if (!brief) return "No brief provided.";
    const category = await pickCategory(cfg, "deck", brief, ctx.usage);
    ctx.onEvent?.({ type: "stage", text: `matched deck type: ${category ? category.name.replace(/^deck-cat-/, "") : "general"}` });
    const reference = cardReference(loadBase("deck"), category);
    const content = await robustWriteGeneric(SPEC, cfg, brief, "", reference, ctx);
    ctx.state.deck_content = content;
    return `DECK CONTENT WRITTEN. It's saved to state — now call export_deck to render it into a real .pptx file.`;
  },
};

const exportDeckTool: Tool = {
  name: "export_deck",
  description: "Render the written deck content into REAL files on disk — a .pptx plus a matching .pdf (same design, no office software needed to view it). Call this AFTER write_deck_content. Returns the saved file paths.",
  parameters: { type: "object", properties: {} },
  run: async (_args, _cfg, ctx) => {
    const content = typeof ctx.state.deck_content === "string" ? ctx.state.deck_content : "";
    if (!content) return "No deck content in state — call write_deck_content first.";
    try {
      const paths = await exportDeck(content, "deck");
      ctx.state.deck_file = paths[0];
      ctx.state.deck_files = paths;
      for (const p of paths) ctx.onEvent?.({ type: "stage", text: `saved ${p}` });
      return `Saved: ${paths.join(", ")}. Report these paths to the user.`;
    } catch (e) {
      return `Failed to render the deck: ${e instanceof Error ? e.message : String(e)}`;
    }
  },
};

export const deck: Agent = {
  name: "deck",
  description: "Writes and exports a REAL slide deck as BOTH .pptx and a matching .pdf — pitch decks, sales decks, training/webinar decks, executive/board summaries, launch keynotes, conference talks, nonprofit decks. Produces actual downloadable files, not just an outline. Use for 'make me a deck/pitch deck/presentation about…', 'create slides for…'.",
  system: `You are Deck, an agent that writes and exports real presentation decks (.pptx + .pdf).

When the user gives you a deck brief:

1) Call write_deck_content with the brief (include real facts/numbers if given — never invent stats).
2) Call export_deck to render the real files (.pptx + .pdf).
3) Then STOP calling tools and write your FINAL answer, which must be ONLY:

## Saved
- <each file path returned by export_deck, one per line>

Do NOT repeat the slide content itself — the files are already saved. Always complete both steps.`,
  tools: [writeDeckContentTool, exportDeckTool],
  maxSteps: 5,
  artifactKey: "deck_content",
};
