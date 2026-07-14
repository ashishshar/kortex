import type { KortexConfig } from "./config.js";
import { chat, type Usage } from "./gateway.js";
import type { AgentEvent } from "./types.js";
import { ANTI_GENERIC } from "./sharpen.js";
import { withProfile } from "./profile.js";

/**
 * The Instagram pipeline — SEPARATE from every other pipeline. An Instagram
 * caption is visual-first and short-form, so (like LinkedIn) there's no outline
 * stage: a robust write⇄validate loop (≤3, early-exit on "ok", feed fixes back,
 * graceful degrade) tuned for what works on IG — a hook that lands inside the
 * ~125-char "…more" fold, tasteful emoji, scannable line breaks, one clear CTA
 * (save/share/tag/comment), and a curated hashtag block. No hashtag walls, no
 * corporate/AI cringe.
 */

const MAX_ITERATIONS = 3;

async function complete(cfg: KortexConfig, system: string, user: string, usage: Usage, maxTokens: number, temperature = 0.85): Promise<string> {
  const msg = await chat(cfg, { messages: [{ role: "system", content: system }, { role: "user", content: user }], maxTokens, temperature }, usage);
  return typeof msg?.content === "string" ? msg.content.trim() : "";
}

interface ValidationResult { ok: boolean; fixes: string }
function parseValidation(text: string): ValidationResult {
  const t = text.trim();
  if (/^\s*ok\b/i.test(t)) return { ok: true, fixes: "" };
  return { ok: false, fixes: t.replace(/^\s*retry[:\s-]*/i, "").trim() || "unspecified issues" };
}

const WRITER_SYSTEM = `<role>You are an expert Instagram caption writer. Write ONE Instagram caption that stops the scroll.</role>

<rules>
- HOOK: the FIRST line must land inside the ~125 characters Instagram shows before "…more" — make it specific, surprising, or emotionally sticky so people tap to expand. No "Happy to share…" throat-clearing
- EMOJI: use a few, tastefully, to add warmth and break up text — not one after every word, and never as a substitute for a real point
- FORMAT: short lines and line breaks for scannability (Instagram is mobile-first). No dense paragraph blocks
- ONE clear idea, story, or feeling with a takeaway — not vague inspiration
- LENGTH: punchy — roughly 50-150 words in the body. Every line earns its place
- CTA: end the body with ONE clear call to action — save it, share it, tag someone, comment, or "link in bio" (only if relevant)
- HASHTAGS: finish with a curated block of 5-15 RELEVANT, specific hashtags (mix niche + broader). No 30-tag walls, no generic spam like #love #instagood #photooftheday
- VOICE: authentic, conversational, human. NEVER corporate buzzwords or AI-tells (delve, leverage, "in today's fast-paced world", "thrilled to announce", "game-changer")
- If web_data is provided, use the real facts in your own words
</rules>

<output_format>Output ONLY the caption text followed by the hashtag block — no preamble, no explanation, no "here's your caption".</output_format>`;

/** Ground a prompt on the researched reference — MECHANICS to remix, never copy. */
function withReference(system: string, reference: string): string {
  if (!reference) return system;
  return `${system}

<context><reference note="real, best-in-class Instagram craft — hook shapes, caption-type mechanics, CTA rules, banned phrases">${reference}</reference></context>
<reference_rules>Study and remix reference's MECHANICS; the example lines are ILLUSTRATIVE PATTERNS, never lines to send — build everything from THIS brief. Hold it to the reference's standard, not generic caption defaults.</reference_rules>`;
}

async function writeInstagram(cfg: KortexConfig, topic: string, research: string, reference: string, profile: string, prev: { post: string; fixes: string } | null, usage: Usage): Promise<string> {
  const data = research ? `\n<web_data>${research.slice(0, 2500)}</web_data>` : "";
  const revision = prev ? `\n<revision>\n<previous_draft>${prev.post}</previous_draft>\n<issues_to_fix>${prev.fixes}</issues_to_fix>\n</revision>` : "";
  const user = `<input>\n<topic>${topic}</topic>${data}\n</input>${revision}`;
  return complete(cfg, withProfile(withReference(WRITER_SYSTEM, reference), profile), user, usage, 700, prev ? 0.65 : 0.9);
}

async function validateInstagram(cfg: KortexConfig, post: string, reference: string, usage: Usage): Promise<ValidationResult> {
  const system = `${ANTI_GENERIC}

<role>Now check an INSTAGRAM CAPTION as a scroll-happy mobile reader + a sharp social editor, against the researched reference's standards.</role>

<criteria>
- the FIRST line is a genuine hook that works inside ~125 characters and could ONLY be about this topic (not "happy to share"/throat-clearing, not a generic line)
- it uses the reference's mechanics for this caption type (not its verbatim lines)
- emoji are used tastefully (present, not spammy, not absent-and-flat)
- it's scannable (short lines / line breaks, not a dense block)
- it delivers ONE clear idea/story/feeling with a real, SPECIFIC takeaway
- it's a tight length (~50-180 words body)
- it ends with ONE SPECIFIC CTA (not a vague "let me know your thoughts")
- it finishes with a curated hashtag block of ~5-15 relevant, specific tags (NOT a 30-tag wall, NOT generic spam)
- it avoids corporate buzzwords and AI-cliché phrasing
</criteria>

<response_format>If it passes, respond EXACTLY "ok". Otherwise respond "retry:" then SHARPENING fixes — quote the generic/AI line and say how to make it more specific/bolder/more human. Never ask for it to be safer. One per line.</response_format>`;
  return parseValidation(await complete(cfg, withReference(system, reference), `<input>\n<caption>${post}</caption>\n</input>`, usage, 220, 0));
}

/** Final human pass — reads like a real person's caption, not an AI. */
async function humanizeInstagram(cfg: KortexConfig, post: string, usage: Usage): Promise<string> {
  const system = `<role>You are a real person captioning your own post. Rewrite it so it unmistakably reads like YOU wrote it, not an AI.</role>

<rules>
- Keep the hook (inside ~125 chars), the value, the scannable format, the ONE specific CTA, and the hashtag block
- Natural voice: contractions, real feeling, an easy rhythm. Read it aloud — if you wouldn't say it, rewrite it
- Strip AI-tells and corporate filler ("happy/thrilled to share", "delve", "leverage", "in today's fast-paced world", "it's not just X, it's Y")
- Keep every specific detail; don't soften. A little natural imperfection is good. Emoji tasteful, not spammy
</rules>

<output_format>Output ONLY the caption + hashtag block, nothing else.</output_format>`;
  const out = await complete(cfg, system, `<input>\n<caption_to_humanize>${post}</caption_to_humanize>\n</input>`, usage, 700, 0.8);
  return out || post;
}

export async function robustWriteInstagram(cfg: KortexConfig, topic: string, research: string, reference: string, ctx: { usage: Usage; onEvent?: (e: AgentEvent) => void; state?: Record<string, unknown> }): Promise<string> {
  const profile = typeof ctx.state?.user_profile === "string" ? ctx.state.user_profile : "";
  let post = "";
  let fixes = "";
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    ctx.onEvent?.({ type: "stage", text: `writing Instagram caption — attempt ${i + 1}/${MAX_ITERATIONS}` });
    post = await writeInstagram(cfg, topic, research, reference, profile, i > 0 ? { post, fixes } : null, ctx.usage);
    const v = await validateInstagram(cfg, post, reference, ctx.usage);
    ctx.onEvent?.({ type: "stage", text: v.ok ? "caption check: ok" : `caption check: retry — ${v.fixes.replace(/\s+/g, " ").slice(0, 110)}` });
    if (v.ok) break;
    fixes = v.fixes;
    if (i === MAX_ITERATIONS - 1) ctx.onEvent?.({ type: "stage", text: "caption still imperfect after 3 tries — proceeding with the best draft (graceful degrade)" });
  }
  ctx.onEvent?.({ type: "stage", text: "human pass — making it sound like a real person, not AI" });
  return humanizeInstagram(cfg, post, ctx.usage);
}
