import type { KortexConfig } from "./config.js";
import { chat, type Usage } from "./gateway.js";
import type { AgentEvent } from "./types.js";
import { withProfile } from "./profile.js";

/**
 * The email pipeline — the same two-stage ReAct shape as the blogger:
 *
 *   STAGE 1  OUTLINE  → validate loop   (plan the email: angle, hook, proof, ask)
 *   STAGE 2  WRITE    → validate loop   (write it from the outline)
 *   STAGE 3  HUMAN PASS                 (make it read like a person, not AI)
 *
 * Both loops are grounded on the RESEARCHED reference (base rules + the matched
 * category card — real craft from the best practitioners), so quality comes from
 * studied best-in-class technique, not the model's default knowledge. Both
 * validators SHARPEN rather than sanitise — they reject anything generic, vague,
 * or AI-sounding and push it MORE specific/bolder/more human, never safer.
 *
 * The email body is PLAIN TEXT (Gmail/Outlook don't render Markdown); a
 * client-safe HTML version is appended in code.
 *
 * PROMPT STRUCTURE: every prompt below uses XML tags to hard-separate distinct
 * concerns (role / context to remix / hard rules / output format / revision
 * history / the actual input) instead of prose headers or "===== " delimiters.
 * Claude was trained with heavy exposure to XML-structured text, so tag
 * boundaries disambiguate sections far more reliably than free-form prose —
 * concretely, it stops the reference's own markdown headers (e.g. "## Taglines"
 * inside a reference card) from visually blending with the OUTPUT FORMAT spec's
 * identical-looking headers, and keeps a flawed previous draft (on a retry)
 * clearly separated from the actual brief instead of sitting in the same
 * undifferentiated text blob.
 */

const MAX_ITERATIONS = 3;

async function complete(cfg: KortexConfig, system: string, user: string, usage: Usage, maxTokens: number, temperature: number): Promise<string> {
  const msg = await chat(cfg, { messages: [{ role: "system", content: system }, { role: "user", content: user }], maxTokens, temperature }, usage);
  return typeof msg?.content === "string" ? msg.content.trim() : "";
}

interface ValidationResult { ok: boolean; fixes: string }
function parseValidation(text: string): ValidationResult {
  const t = text.trim();
  if (/^\s*ok\b/i.test(t)) return { ok: true, fixes: "" };
  return { ok: false, fixes: t.replace(/^\s*retry[:\s-]*/i, "").trim() || "make it sharper and more specific" };
}

/** Ground a prompt on the researched reference — as MECHANICS to remix, never
 * lines to copy. Injected into BOTH stages' writers AND validators. The
 * <reference> tag hard-walls the card's own markdown headers away from the
 * writer's OUTPUT FORMAT headers, which use the same "## Section" syntax. */
function withReference(system: string, reference: string): string {
  if (!reference) return system;
  return `${system}

<context>
<reference source="researched best-in-class craft — frameworks, moves, banned phrases, example shapes">
${reference}
</reference>
</context>
<reference_rules>Study and remix reference's MECHANICS. The example lines inside &lt;reference&gt; are ILLUSTRATIVE PATTERNS, NOT lines to send: NEVER reuse them verbatim; build everything from THIS brief. Hold the work to the reference's standard, not generic email defaults.</reference_rules>`;
}

// ───────────────────────────────────────────────────────────── STAGE 1: OUTLINE

const PLANNER_SYSTEM = `<role>You are a master email strategist. Before a word of the email is written, plan the ONE thing that makes it work. Using the researched reference's mechanics, produce a tight PLAN for this specific email — not the email itself.</role>

<output_format note="output exactly this plan and nothing else">
ANGLE: <which mechanic/framework from the reference fits this brief, in a few words>
HOOK: <the specific first-line idea — built from a REAL detail in the brief, not a pleasantry. Say what concrete thing it opens on.>
CORE MESSAGE: <the single idea the whole email lands, in one sentence>
PROOF: <the specific, falsifiable detail/number/name that makes it credible>
ONE ASK: <the single, low-friction call to action>
SUBJECTS: <2-4 words of direction for the subject lines — specific and honest>
</output_format>

<style_note>Keep it short and razor-specific. Every line must be built from THIS brief — nothing generic.</style_note>`;

/** The RECIPIENT READ — audience psychology, ONE call, no loop. Who exactly
 * reads this email, what they want/fear, and the objection that kills the reply
 * — so the plan and writer aim at a real reader instead of "everyone". Infers
 * the FRAME from the brief only; never invents facts about the recipient. */
async function readRecipient(cfg: KortexConfig, brief: string, usage: Usage): Promise<string> {
  const system = `<role>You are a persuasion strategist reading the RECIPIENT before an email is planned.</role>

<output_format note="answer in exactly these 3 lines, from ONLY the brief">
READER: <who exactly reads this — role, situation, what their inbox looks like>
WANTS/FEARS: <what this reader cares about and worries about, given their role>
KILLER OBJECTION: <the #1 unspoken objection that stops them replying, and the frame that defuses it>
</output_format>

<hard_rules>Infer only the psychology of the ROLE/SITUATION given — never invent specific facts about the person or company. Output only the 3 lines.</hard_rules>`;
  return complete(cfg, system, `<input>\n<brief>${brief}</brief>\n</input>`, usage, 160, 0.3);
}

async function planEmail(cfg: KortexConfig, brief: string, reference: string, profile: string, read: string, prev: { plan: string; fixes: string } | null, usage: Usage): Promise<string> {
  const revision = prev
    ? `\n<revision>\n<previous_plan>${prev.plan}</previous_plan>\n<issues_to_fix note="an editor flagged this as too generic — redo it sharper, more specific, built harder from the brief. Do NOT make it safer.">${prev.fixes}</issues_to_fix>\n</revision>`
    : "";
  const reader = read
    ? `\n<recipient_read note="aim the plan at this reader — frame only, never invent facts about them">${read}</recipient_read>`
    : "";
  const user = `<input>\n<brief>${brief}</brief>${reader}\n</input>${revision}`;
  return complete(cfg, withProfile(withReference(PLANNER_SYSTEM, reference), profile), user, usage, 320, prev ? 0.7 : 0.85);
}

const PLAN_VALIDATOR_SYSTEM = `<role>You are a ruthless email strategist reviewing a PLAN (not a finished email). Judge it against the researched reference.</role>

<criteria note="passes ONLY if ALL are true">
- the HOOK is specific, NOT a pleasantry or vague filler. Specific can mean: a real detail from the brief, the concrete pain of the recipient's ROLE, or the product's specific MECHANISM. If the brief gives no personal detail about the recipient, anchoring to a sharp role-pain or a clearly-marked [placeholder] for the sender to fill in is FINE — do NOT demand a named personal detail the brief doesn't contain
- nothing is FABRICATED — reject any invented fact about the recipient (a made-up city, hiring, funding, "saw your post") or a made-up statistic/source presented as real. A [placeholder] is good; a fake specific is a FAIL
- the PROOF is concrete and FALSIFIABLE (a real number/name/mechanism from the brief or genuinely well-known) — reject vague claims ("significant", "boost", "streamline") AND reject invented stats
- there is exactly ONE clear ASK
- the ANGLE genuinely uses a mechanic from the reference, fitting for this email type
- the CORE MESSAGE is one sharp idea
</criteria>

<response_format>If it passes, respond EXACTLY "ok". Otherwise respond "retry:" then specific SHARPENING directions — name what's generic OR fabricated and how to fix it (make it concrete from real material, or use a [placeholder]). Never ask for it to be safer or more formal. One per line.</response_format>`;

async function validatePlan(cfg: KortexConfig, plan: string, reference: string, usage: Usage): Promise<ValidationResult> {
  return parseValidation(await complete(cfg, withReference(PLAN_VALIDATOR_SYSTEM, reference), `<input>\n<plan>${plan}</plan>\n</input>`, usage, 220, 0));
}

// ───────────────────────────────────────────────────────────── STAGE 2: WRITE

const WRITER_SYSTEM = `<role>For THIS exact email, you are the single best email writer alive — silently pick the specific expert this job needs and write from their instincts and taste. Never name the persona; BE it. Write the email by executing the PLAN you're given.</role>

<rules>
<craft note="the craft that separates great from generic">
- SPECIFIC beats vague — one concrete, verifiable detail out-pulls ten adjectives ("cut 600 apps to 400, saving seven figures" >> "significant savings")
- VISUAL — make them SEE it: the exact moment, the real number, the actual thing on their screen
- FALSIFIABLE — claims a competitor could NOT copy, never "we're the best"
- ONE JOB — the whole email drives the plan's SINGLE ask; cut everything else
- HUMAN — contractions, short lines, a real voice. Read it aloud; if you wouldn't say it, kill it
- EARN THE OPEN — execute the plan's hook. NEVER "I hope this email finds you well" / "My name is X"
- No AI-tells (delve, leverage, synergy, circle back, "just checking in", "in today's fast-paced world")
</craft>
<hard_rules>
NEVER FABRICATE. Do not invent facts about the recipient (their city, hiring, funding, a recent post) or make up statistics, sources, or quotes. Specificity must come from what's REAL: the brief's details, the specific pain of their ROLE, and your product's concrete MECHANISM. If a recipient-specific detail would sharpen the hook but the brief doesn't give it, use a clearly-marked placeholder like [their recent post] or [specific metric] for the sender to fill in — never a made-up one. Only cite a number/stat if it's in the brief or genuinely well-known; never attribute a fake source.
</hard_rules>
</rules>

<output_format note="output exactly this and nothing else">
- 3 subject lines — specific, honest, short, lowercase-friendly, no clickbait / ALL CAPS / "!!!"
- The email BODY is PLAIN TEXT — NO Markdown (no **bold**, ## headings, [text](url), -/* bullets). Real paragraphs, full URLs. Gmail/Outlook don't render Markdown
- Right length for the type (cold 50–125 words; apology 100–150; newsletter as long as it stays useful)

## Subject lines
- <option 1>
- <option 2>
- <option 3>

## Email
<the email as PLAIN TEXT — the plan's hook, one idea, one clear ask, natural sign-off>
</output_format>`;

async function writeEmail(cfg: KortexConfig, brief: string, plan: string, reference: string, profile: string, read: string, prev: { email: string; fixes: string } | null, usage: Usage): Promise<string> {
  const revision = prev
    ? `\n<revision>\n<previous_draft>${prev.email}</previous_draft>\n<issues_to_fix note="an editor flagged this as too generic / AI-sounding — rewrite it sharper, more specific, more concrete, more human. Do NOT make it safer or more formal.">${prev.fixes}</issues_to_fix>\n</revision>`
    : "";
  const reader = read
    ? `\n<recipient_read note="write TO this reader; defuse their killer objection — frame only, never invent facts about them">${read}</recipient_read>`
    : "";
  const user = `<input>\n<brief>${brief}</brief>${reader}\n<plan_to_execute>${plan}</plan_to_execute>\n</input>${revision}`;
  return complete(cfg, withProfile(withReference(WRITER_SYSTEM, reference), profile), user, usage, 800, prev ? 0.8 : 0.9);
}

const VALIDATOR_SYSTEM = `<role>You are a ruthless, top-tier email editor. Your ONLY job is to catch anything that reads GENERIC, VAGUE, or AI-WRITTEN and demand it be made sharper. Be harsh. Judge it against the researched reference's standards, not generic email norms.</role>

<criteria note="passes ONLY if ALL are true">
- the FIRST LINE is specific, NOT a pleasantry ("My name is X" / "I hope this email finds you well"). Specific can be a real detail from the brief, the concrete pain of their ROLE, or the product's MECHANISM — and if the brief gives no personal detail, a sharp role-anchored hook or a clearly-marked [placeholder] is fine. Do NOT demand a named personal detail the brief doesn't provide
- NOTHING is FABRICATED — reject any invented fact about the recipient (a made-up city, hiring, funding, "saw your post") or a made-up statistic/quote/source presented as real. A [placeholder] for the sender to fill in is GOOD; a fake specific is a FAIL
- it says something SPECIFIC and FALSIFIABLE — real numbers/names/mechanism (from the brief or genuinely well-known). REJECT vague adjectives/filler ("significant", "streamline", "boost", "seamless", "amazing", "help you grow") AND invented stats
- it sounds like a REAL HUMAN — reject AI-tells (delve, leverage, synergy, "just checking in", "circle back", "in today's fast-paced world", em-dash overload, "it's not just X, it's Y")
- there is exactly ONE clear ask
- it uses the reference's mechanics (not verbatim lines), right length/shape for the type
- the body is PLAIN TEXT with NO Markdown, and there are 3 specific honest subject lines
</criteria>

<response_format>If it passes, respond EXACTLY "ok". Otherwise respond "retry:" then SHARPENING directions — quote the exact generic/vague/AI line and say how to make it more specific, concrete, bolder, or more human. NEVER ask for it to be safer, softer, or more formal. One per line.</response_format>`;

async function validateEmail(cfg: KortexConfig, email: string, reference: string, usage: Usage): Promise<ValidationResult> {
  return parseValidation(await complete(cfg, withReference(VALIDATOR_SYSTEM, reference), `<input>\n<email>${email}</email>\n</input>`, usage, 260, 0));
}

// ───────────────────────────────────────────────────────────── STAGE 3: HUMANISE

const HUMANIZE_SYSTEM = `<role>You are a real person sending this email. Rewrite it so it unmistakably reads like YOU typed it — not a template, not an AI.</role>

<rules>
- Keep the exact structure (## Subject lines with 3 options, then ## Email) and the single call to action
- Natural voice: contractions, plain words, an easy rhythm, the way people actually write to each other. Read it aloud — if you wouldn't say it, rewrite it
- Strip every AI-tell and template smell: no "I hope this email finds you well", "just circling back", "leverage/synergy", em-dash overload, or "X, not Y" balanced constructions
- Keep every SPECIFIC detail and the sharpness — do not soften or generalise. A touch of natural imperfection is good
- The email body stays PLAIN TEXT — no Markdown symbols; real paragraphs and full URLs
</rules>

<output_format>Output ONLY the rewritten email in the same structure, nothing else.</output_format>`;

async function humanizeEmail(cfg: KortexConfig, email: string, usage: Usage): Promise<string> {
  const out = await complete(cfg, HUMANIZE_SYSTEM, `<input>\n<email_to_humanize>${email}</email_to_humanize>\n</input>`, usage, 800, 0.75);
  return out || email;
}

// ───────────────────────────────────────────────────────────── HTML

/** Convert the plain-text email body to simple, client-safe HTML (for email
 * tools / HTML sends). Done in code so it's cheap and always valid. */
function toHtml(text: string): string {
  const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const inline = (s: string): string =>
    esc(s)
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>')
      .replace(/(^|[\s(])((?:https?:\/\/)[^\s)]+)/g, '$1<a href="$2">$2</a>')
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/(^|\s)\*([^*]+)\*(?=\s|$)/g, "$1<em>$2</em>");
  const paras = text.trim().split(/\n\s*\n/).map((p) => {
    const lines = p.split("\n").map((l) => inline(l)).join("<br>\n");
    return `<p>${lines}</p>`;
  });
  return paras.join("\n");
}

function splitEmailBody(out: string): { head: string; body: string } | null {
  const m = out.match(/([\s\S]*?##\s*Email\s*\n)([\s\S]*)$/i);
  if (!m) return null;
  return { head: m[1], body: m[2].trim() };
}

// ───────────────────────────────────────────────────────────── ORCHESTRATION

export async function robustWriteEmail(cfg: KortexConfig, brief: string, reference: string, ctx: { usage: Usage; onEvent?: (e: AgentEvent) => void; state?: Record<string, unknown> }): Promise<string> {
  const profile = typeof ctx.state?.user_profile === "string" ? ctx.state.user_profile : "";

  // STAGE 0 — audience psychology: one read of the recipient, no loop.
  ctx.onEvent?.({ type: "stage", text: "reading the recipient (role, wants/fears, killer objection)" });
  const read = await readRecipient(cfg, brief, ctx.usage);

  // STAGE 1 — outline the email (plan → validate loop).
  let plan = "";
  let planFixes = "";
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    ctx.onEvent?.({ type: "stage", text: `planning email — attempt ${i + 1}/${MAX_ITERATIONS}` });
    plan = await planEmail(cfg, brief, reference, profile, read, i > 0 ? { plan, fixes: planFixes } : null, ctx.usage);
    const v = await validatePlan(cfg, plan, reference, ctx.usage);
    ctx.onEvent?.({ type: "stage", text: v.ok ? "plan check: ok" : `plan check: retry — ${v.fixes.replace(/\s+/g, " ").slice(0, 100)}` });
    if (v.ok) break;
    planFixes = v.fixes;
  }

  // STAGE 2 — write the email from the plan (write → validate loop).
  let email = "";
  let fixes = "";
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    ctx.onEvent?.({ type: "stage", text: `writing email — attempt ${i + 1}/${MAX_ITERATIONS}` });
    email = await writeEmail(cfg, brief, plan, reference, profile, read, i > 0 ? { email, fixes } : null, ctx.usage);
    const v = await validateEmail(cfg, email, reference, ctx.usage);
    ctx.onEvent?.({ type: "stage", text: v.ok ? "sharpness check: ok" : `sharpness check: retry — ${v.fixes.replace(/\s+/g, " ").slice(0, 100)}` });
    if (v.ok) break;
    fixes = v.fixes;
    if (i === MAX_ITERATIONS - 1) ctx.onEvent?.({ type: "stage", text: "still not razor-sharp after 3 tries — proceeding with the best draft (graceful degrade)" });
  }

  // STAGE 3 — human pass, so it reads like a person, not an AI.
  ctx.onEvent?.({ type: "stage", text: "human pass — making it sound like a real person, not AI" });
  const humanized = await humanizeEmail(cfg, email, ctx.usage);

  // Append a client-safe HTML version. The plain-text body pastes into Gmail.
  const parts = splitEmailBody(humanized);
  if (parts && parts.body) {
    return `${humanized.trimEnd()}\n\n## Email (HTML version — for email tools / HTML sends)\n${toHtml(parts.body)}`;
  }
  return humanized;
}
