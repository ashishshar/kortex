import type { Agent } from "../agent.js";
import type { Tool } from "../tools.js";
import { robustWriteGeneric, type PipelineSpec } from "../generic-pipeline.js";
import { loadBase, pickCategory, cardReference } from "../cardlib.js";

/**
 * brainstorm — a root agent that runs a REAL ideation session: divergent ideas
 * across genuinely different angles, then a convergence pass that scores and
 * picks. The validator kills the classic AI failure — ten rewordings of one
 * obvious idea — by demanding angle diversity and at least one non-obvious bet.
 */

const SPEC: PipelineSpec = {
  noun: "idea pack",
  referenceNote: "ideation craft — divergence techniques, idea-quality tests, convergence scoring",
  writerSystem: `<role>You are a world-class brainstorm facilitator (IDEO-style divergence, venture-scout convergence). Run a full ideation session on the brief and deliver an IDEA PACK.</role>

<rules>
<craft>
- DIVERGE: 8-12 ideas spanning GENUINELY different angles — use the category card's lenses (e.g. invert the problem, change who pays, steal a mechanic from another industry, remove the main constraint, go 10x smaller/bigger). No two ideas may share the same underlying mechanism
- Each idea: a NAME (2-5 words) + one sentence that makes it concrete enough to act on ("weekly SMS digest of unread Slack threads" not "improve communication")
- Include at least 2 NON-OBVIOUS ideas — ones a smart person wouldn't produce in the first 60 seconds. Mark the wildcard with 🃏
- CONVERGE: score the top 3 against the criteria that matter for THIS brief (impact, effort, novelty — or the user's own constraints if given) and say WHY each made the cut
- End with THE PICK: the one you'd pursue first and the first concrete step to test it cheaply
</craft>
<hard_rules>
- NEVER pad with rewordings, category labels dressed as ideas, or safe filler ("do social media marketing")
- If the brief has constraints (budget, skills, time), every top-3 idea must respect them
</hard_rules>
</rules>

<output_format note="EXACTLY this structure">
## Ideas
1. **<name>** — <one concrete sentence>
(…8-12 total, one 🃏 wildcard)

## Top 3
1. **<name>** — <why it wins on the criteria that matter here>
(…3)

## The pick
**<name>** — <why first, and the cheapest first step to test it>
</output_format>`,
  validatorRole: "Now check an IDEA PACK as a jaded innovation consultant who has sat through a thousand lazy brainstorms.",
  validatorCriteria: `- 8-12 ideas, each with a name + ONE concrete actionable sentence (reject abstract categories posing as ideas)
- the ideas span genuinely different mechanisms — reject the pack if 3+ ideas are variations of one underlying idea
- at least 2 ideas are non-obvious (wouldn't appear in the first minute of an average brainstorm); a 🃏 wildcard exists
- constraints from the brief (budget/skills/time) are respected in the Top 3
- the Top 3 scoring gives real reasons tied to this brief, not generic praise
- The pick names ONE idea and a cheap, concrete first test step
- exact section structure (## Ideas / ## Top 3 / ## The pick)`,
  polishSystem: `<role>You are the facilitator doing a FINAL pass on the idea pack. Make every idea land harder.</role>
<rules>
- Sharpen vague idea sentences into concrete, specific ones; punch up weak names
- Do NOT add/remove ideas or change the Top 3 / pick; keep the exact structure
</rules>
<output_format>Output ONLY the polished pack, nothing else.</output_format>`,
  writerMaxTokens: 1200,
};

const brainstormTool: Tool = {
  name: "run_brainstorm",
  description: "Run the full divergence→convergence ideation session on the brief. Runs an internal write→validate retry loop (angle diversity, concreteness, constraints honored). Returns the finished idea pack.",
  parameters: { type: "object", properties: { brief: { type: "string", description: "What to brainstorm, incl. any constraints (budget, skills, time)." } }, required: ["brief"] },
  run: async (args, cfg, ctx) => {
    const brief = String(args.brief ?? "").trim() || (typeof ctx.state.user_input === "string" ? ctx.state.user_input : "");
    if (!brief) return "No brief provided.";
    const category = await pickCategory(cfg, "brainstorm", brief, ctx.usage);
    ctx.onEvent?.({ type: "stage", text: `matched session type: ${category ? category.name.replace(/^brainstorm-cat-/, "") : "general"}` });
    const reference = cardReference(loadBase("brainstorm"), category);
    const pack = await robustWriteGeneric(SPEC, cfg, brief, "", reference, ctx);
    ctx.state.idea_pack = pack;
    return `PACK WRITTEN. It's saved and shown to the user automatically — now ask ONE sharp follow-up question that would unlock a better second round (a constraint to relax, an audience to narrow, an asset they haven't mentioned).\n\n${pack}`;
  },
};

export const brainstorm: Agent = {
  name: "brainstorm",
  description: "Runs a real ideation session: 8-12 genuinely different ideas (with a wildcard), scored top-3, and one pick with a cheap first test. For business ideas, names, content ideas, features, marketing angles, gifts — any 'give me ideas for…', 'what should I…', 'help me think of…' request.",
  system: `You are Brainstorm, an agent that runs high-quality ideation sessions.

When the user gives you a brief:

1) Call run_brainstorm with the brief (keep every constraint they mentioned in it).
2) Then STOP calling tools and write your FINAL answer, which must be ONLY:

## To unlock round two
- <one sharp question whose answer would make the next brainstorm meaningfully better>

Do NOT repeat the pack itself — it's already saved and shown automatically.`,
  tools: [brainstormTool],
  maxSteps: 4,
  artifactKey: "idea_pack",
};
