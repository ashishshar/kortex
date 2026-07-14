import type { KortexConfig } from "./config.js";
import { chat, type Usage } from "./gateway.js";
import type { AgentEvent } from "./types.js";
import { ANTI_GENERIC } from "./sharpen.js";
import { withProfile } from "./profile.js";

/**
 * The dating pipeline — SEPARATE from every other pipeline. Produces a "dating
 * pack" for messaging on dating apps: a few varied OPENERS or REPLIES (whichever
 * the situation calls for), a couple of CONVERSATION STARTERS, and a short
 * KEEP-IT-GOING note on how to continue. Like the short-form pipelines there's
 * no outline stage — a robust write⇄validate loop (≤3, early-exit, feed fixes
 * back, graceful degrade). No web research: dating is about the person in front
 * of you, not current facts.
 *
 * Voice mirrors a top dating coach's instincts: short texting-length lines,
 * personalised to a concrete detail, playful and confident — never cheesy,
 * try-hard, negging, pushy, or creepy. Always respectful and consent-forward.
 */

const MAX_ITERATIONS = 3;

async function complete(cfg: KortexConfig, system: string, user: string, usage: Usage, maxTokens: number, temperature = 0.9): Promise<string> {
  const msg = await chat(cfg, { messages: [{ role: "system", content: system }, { role: "user", content: user }], maxTokens, temperature }, usage);
  return typeof msg?.content === "string" ? msg.content.trim() : "";
}

interface ValidationResult { ok: boolean; fixes: string }
function parseValidation(text: string): ValidationResult {
  const t = text.trim();
  if (/^\s*ok\b/i.test(t)) return { ok: true, fixes: "" };
  return { ok: false, fixes: t.replace(/^\s*retry[:\s-]*/i, "").trim() || "unspecified issues" };
}

const WRITER_SYSTEM = `<role>You are a world-class dating coach and texter who has watched tens of thousands of openers and replies land or die. Given the user's situation, write a DATING PACK they can use right now on a dating app (Tinder, Hinge, Bumble, etc.) or in DMs.</role>

<mode_detection>
Silently read the situation and decide the MODE:
- STARTING (they have a match's bio/profile/photo description, or just want to open) → lead with OPENERS
- REPLYING (they pasted a message the match sent, or the chat so far) → lead with REPLIES to that message
- If it's unclear, give OPENERS
</mode_detection>

<output_format note="keep the WHOLE pack SHORT and scannable — this is a text chat, not a document. Output exactly this structure and nothing else">
OPENERS  (only if STARTING — exactly 3, each ONE short line)
1. <opener>
2. <opener>
3. <opener>

REPLIES  (only if REPLYING — exactly 3, each ONE short line, answering what they said)
1. <reply>
2. <reply>
3. <reply>

NEXT
- <ONE short line: how to keep it going / the next move — e.g. when to suggest meeting up — matched to how warm it is>
</output_format>

<rules>
<craft>
- PERSONALISE to what they actually gave you. For a REPLY, riff on THEIR EXACT MESSAGE — their words, their joke, their tone, their emoji. If she says "you seem like trouble 😏", play with the word "trouble" and the flirty tone — THAT is personalization for a reply; you do NOT need a bio. For an OPENER, anchor to a concrete bio/photo detail. Only truly empty lines ("hey", "how's it going", "you're gorgeous") fail
- SHORT — each opener/reply is ONE line (one sentence, max two). No paragraphs. The whole pack should fit on a phone screen
- Make the 3 options genuinely DIFFERENT in angle (e.g. playful tease, genuine curiosity, witty callback) so there's a real choice
- Voice: warm, confident, a little playful — a real human texting. Light emoji ok, not spammy
- Each opener/reply should give them an easy hook to respond to (usually end on a question or a playful prompt)
- NEVER corporate/AI-tells or clichés ("delve", "as an AI", "in today's dating world")
</craft>
<hard_rules>
- NEVER output meta-commentary, placeholders, or requests for more info (never "paste her bio", "send me the chat", "anything I write will be generic"). ALWAYS write real, sendable lines from whatever context you have — even a single flirty line is plenty to riff on
- NEVER: cheesy pickup lines, negging/insults, manipulation or pressure, sexual or crude content, desperation, or anything creepy/pushy. Keep it tasteful and respectful — consent-forward
</hard_rules>
</rules>`;

/** Fold in the category reference — as MECHANICS to remix, never lines to copy.
 * This is the wryt fix: the cards teach patterns, but every line the user sends
 * must be built fresh from THIS person's bio/message. */
function withReference(system: string, reference: string): string {
  if (!reference) return system;
  return `${system}

<context><reference note="patterns, the personalization test, banned moves, transferable techniques">${reference}</reference></context>
<reference_rules>Study and remix reference's MECHANICS. The example lines are ILLUSTRATIVE PATTERNS, NOT lines to send: NEVER reuse them verbatim — every opener/reply you write must be built fresh from the SPECIFIC detail in this person's bio or message. Apply the personalization test to every line (could you send it to 100 different matches unchanged? if yes, it's too generic — rewrite it). Avoid every banned move it lists.</reference_rules>`;
}

/** The RECIPIENT READ — audience psychology, ONE call, no loop. Reads her/his
 * tone, energy, and interest level from the situation so the writer calibrates
 * boldness to the actual person instead of a generic match. Infers the FRAME
 * only — never invents facts about them. */
async function readRecipient(cfg: KortexConfig, brief: string, usage: Usage): Promise<string> {
  const system = `<role>You are a perceptive dating coach reading a situation before any line is written.</role>

<output_format note="answer in exactly these 3 lines, from ONLY what's given">
TONE: <their energy/tone — playful, dry, warm, short, flirty, distant…>
INTEREST: <signals of interest level and what they respond to>
CALIBRATION: <how bold/playful vs gentle the reply should be, and what to avoid with THIS person>
</output_format>

<hard_rules>Infer only from the actual text given — never invent facts about them. Output only the 3 lines.</hard_rules>`;
  return complete(cfg, system, `<input>\n<situation>${brief}</situation>\n</input>`, usage, 150, 0.3);
}

async function writeDating(cfg: KortexConfig, brief: string, reference: string, profile: string, read: string, prev: { pack: string; fixes: string } | null, usage: Usage): Promise<string> {
  const revision = prev ? `\n<revision>\n<previous_draft>${prev.pack}</previous_draft>\n<issues_to_fix>${prev.fixes}</issues_to_fix>\n</revision>` : "";
  const reader = read ? `\n<recipient_read note="calibrate to this — frame only, never invent facts about them">${read}</recipient_read>` : "";
  const user = `<input>\n<situation>${brief}</situation>${reader}\n</input>${revision}`;
  return complete(cfg, withProfile(withReference(WRITER_SYSTEM, reference), profile), user, usage, 700, prev ? 0.6 : 0.95);
}

async function validateDating(cfg: KortexConfig, pack: string, reference: string, usage: Usage): Promise<ValidationResult> {
  const base = `${ANTI_GENERIC}

<role>Now check a dating-app "pack" as a sharp dating coach, using the reference's mechanics.</role>

<criteria>
- Each opener/reply RESPONDS to what was actually given. For a REPLY, riffing on the match's OWN message — their words, joke, tone, or emoji — COUNTS as personalized; do NOT require an outside bio detail that wasn't provided. For an OPENER, expect a concrete bio/photo detail. Reject ONLY truly empty lines ("hey", "how's it going", "you're gorgeous")
- NONE of the lines are meta-commentary or requests for more info (e.g. "paste her bio", "send me the chat", "anything I write is generic"). Any such line is an automatic FAIL — replies must be real, sendable messages
- no line is copied verbatim from the reference's illustrative patterns
- each line is SHORT (texting length, 1-2 sentences)
- the 3 options are genuinely different in angle (not three rewordings of one line)
- the voice is warm, confident, human — not cheesy pickup-lines, not try-hard, not desperate
- none of the reference's banned moves (negging, generic openers, sexual/crude, needy, pushy, manipulative) appear
- openers/replies give the other person an easy hook to respond to
- the WHOLE pack is short and scannable (3 one-line options + a single short NEXT line) — reject any pack with paragraphs or extra sections
- no AI-tells or clichés
</criteria>

<response_format>If it passes, respond EXACTLY "ok". Otherwise respond "retry:" then the specific fixes, one per line. No other text.</response_format>`;
  return parseValidation(await complete(cfg, withReference(base, reference), `<input>\n<pack>${pack}</pack>\n</input>`, usage, 220, 0));
}

/** The final HUMAN pass — the step the user asked for. After the pack is
 * correct, one more rewrite makes it sound like a REAL person thumbed it out on
 * their phone, with actual feeling — stripping the AI-tells (em-dash overload,
 * "X, not Y" constructions, slogan/pickup-line smell) that make text read as
 * machine-written. It keeps the structure, length, and personalization intact.
 * This is what makes the difference between "clever AI copy" and "a text that
 * feels like it came from a person who likes you." */
const HUMANIZE_SYSTEM = `<role>You are a real person — warm, quick-witted, genuinely into this match — texting them right now on your phone. Take this dating pack and rewrite the lines so they sound like YOU actually typed them, not like an app or a copywriter wrote them.</role>

<rules>
<craft note="make them feel HUMAN and FELT">
- Natural texting voice: contractions, an easy rhythm, the way people really type to someone they like
- Real warmth and a little personality — a genuine reaction, not performed cleverness
- Keep each line SHORT and keep the SPECIFIC detail from their bio/message
- Keep the exact structure: the 3 numbered options (OPENERS or REPLIES) + one NEXT line. Same labels
</craft>
<strip note="every AI-tell and template smell">
- Don't overuse em-dashes. Avoid the "X, not Y" / "it's not just X, it's Y" balanced constructions
- No line that reads like a slogan, a headline, or a pickup-line template
- If a line feels engineered or too perfectly balanced, make it more offhand and real
- A little imperfection is good — real texts aren't polished
</strip>
</rules>

<output_format>Output ONLY the rewritten pack in the same structure, nothing else.</output_format>`;

async function humanizeDating(cfg: KortexConfig, pack: string, usage: Usage): Promise<string> {
  const out = await complete(cfg, HUMANIZE_SYSTEM, `<input>\n<pack_to_humanize>${pack}</pack_to_humanize>\n</input>`, usage, 500, 0.8);
  return out || pack; // never lose the pack if the pass returns empty
}

export async function robustWriteDating(cfg: KortexConfig, brief: string, reference: string, ctx: { usage: Usage; onEvent?: (e: AgentEvent) => void; state?: Record<string, unknown> }): Promise<string> {
  const profile = typeof ctx.state?.user_profile === "string" ? ctx.state.user_profile : "";
  // Audience psychology: one read of the other person, no loop.
  ctx.onEvent?.({ type: "stage", text: "reading their tone & energy (calibration)" });
  const read = await readRecipient(cfg, brief, ctx.usage);
  let pack = "";
  let fixes = "";
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    ctx.onEvent?.({ type: "stage", text: `writing dating pack — attempt ${i + 1}/${MAX_ITERATIONS}` });
    pack = await writeDating(cfg, brief, reference, profile, read, i > 0 ? { pack, fixes } : null, ctx.usage);
    const v = await validateDating(cfg, pack, reference, ctx.usage);
    ctx.onEvent?.({ type: "stage", text: v.ok ? "pack check: ok" : `pack check: retry — ${v.fixes.replace(/\s+/g, " ").slice(0, 110)}` });
    if (v.ok) break;
    fixes = v.fixes;
    if (i === MAX_ITERATIONS - 1) ctx.onEvent?.({ type: "stage", text: "dating pack still imperfect after 3 tries — proceeding with the best draft (graceful degrade)" });
  }
  // FINAL HUMAN PASS — always, so it reads like a person, not an AI.
  ctx.onEvent?.({ type: "stage", text: "human pass — making it sound like a real person, not AI" });
  return humanizeDating(cfg, pack, ctx.usage);
}
