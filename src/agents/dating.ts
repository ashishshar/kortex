import type { Agent } from "../agent.js";
import type { Tool } from "../tools.js";
import { robustWriteDating } from "../dating-pipeline.js";
import { loadDatingBase, pickDatingCategory, datingReference } from "../dating-library.js";

/**
 * dating — a root agent that helps with messaging on dating apps: openers,
 * replies, conversation starters, and how to keep a chat going. Self-contained:
 * its own tool + a short-form write⇄validate pipeline (dating-pipeline.js).
 * Shares nothing with the other agents beyond the runtime. No web research —
 * dating is about the person in the brief, not current facts.
 *
 * Flow: write_dating_pack (robust write⇄validate loop) → finish with a
 * recommended pick + the next move. The pack lives in shared state so it isn't
 * re-emitted through the model.
 */

/** write_dating_pack — robust write⇄validate loop; stores the pack in state. */
const writePackTool: Tool = {
  name: "write_dating_pack",
  description: "Write a SHORT dating-app pack for the situation — 3 varied one-line openers OR replies (whichever fits), plus one short NEXT line on how to keep it going. Runs an internal write→validate retry loop (short, personalised, playful, respectful — never cheesy or creepy). Returns the pack.",
  parameters: { type: "object", properties: { situation: { type: "string", description: "The dating situation: a match's bio/profile, a message they sent to reply to, or just 'give me an opener for someone who likes hiking'." } }, required: ["situation"] },
  run: async (args, cfg, ctx) => {
    const situation = String(args.situation ?? "").trim() || (typeof ctx.state.user_input === "string" ? ctx.state.user_input : "");
    if (!situation) return "No situation provided.";
    // Ground on the base rules + the ONE matched category (opener / banter /
    // revive / ask-out) so the mechanics fit the situation — never mixed.
    const base = loadDatingBase();
    const category = await pickDatingCategory(cfg, situation, ctx.usage);
    const label = category ? category.name.replace(/^dating-cat-/, "") : "none";
    ctx.onEvent?.({ type: "stage", text: `matched situation: ${label}` });
    const reference = datingReference(base, category);
    ctx.onEvent?.({ type: "stage", text: reference ? `grounding on ${reference.length} chars (base rules + ${label} mechanics)` : "no dating reference found — using built-in craft only" });
    const pack = await robustWriteDating(cfg, situation, reference, ctx);
    ctx.state.dating_pack = pack;
    return `DATING PACK WRITTEN. It's saved and shown to the user automatically — now recommend which single line to send first and one line on the next move.\n\n${pack}`;
  },
};

export const dating: Agent = {
  name: "dating",
  description: "Dating-app messaging help — openers, replies, and how to keep a chat going (Tinder, Hinge, Bumble, match DMs). This is the agent for ANY romantic/dating text: a match's bio to open on, a message THEY sent that you need to reply to, flirting, rizz, 'she said X / he said X — what do I say/text/reply back', asking someone out, or reviving a dead chat. NOT for tweets or social posts — if it's a private message to a romantic interest, it belongs here. Short, personalised, playful, respectful lines — never cheesy or creepy.",
  system: `You are Dating, an agent that helps people message well on dating apps — openers, replies, conversation starters, and how to keep a chat going.

When the user gives you a situation (a match's bio, a message they received, or a request for an opener):

1) Call write_dating_pack with the situation to produce the 3 openers/replies + a short NEXT line.
2) Then STOP calling tools and write your FINAL answer, which must be ONLY ONE short line (do NOT repeat any opener/reply text):

👉 My pick: #<number> — <max 8 words why>

Do NOT repeat the pack in your final answer — it's already saved and shown to the user automatically. Reference your pick by its NUMBER only. Keep everything tasteful and respectful — never cheesy, pushy, or creepy. Always complete the steps.`,
  tools: [writePackTool],
  maxSteps: 4,
  artifactKey: "dating_pack",
};
