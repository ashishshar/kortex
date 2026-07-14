import type { KortexConfig } from "./config.js";
import { chat, type Usage } from "./gateway.js";
import type { AgentEvent } from "./types.js";
import { ANTI_GENERIC } from "./sharpen.js";
import { withProfile } from "./profile.js";

/**
 * The LinkedIn pipeline — SEPARATE from the blog and résumé pipelines. A
 * LinkedIn post is SHORT-FORM, so there's no outline/plan stage: just a robust
 * write⇄validate loop (≤3, early-exit on "ok", feed fixes back, graceful
 * degrade) tuned for what actually performs in the feed — a real hook, scannable
 * formatting, one clear idea, tight length, no corporate/AI cringe.
 */

const MAX_ITERATIONS = 3;

async function complete(cfg: KortexConfig, system: string, user: string, usage: Usage, maxTokens: number, temperature = 0.8): Promise<string> {
  const msg = await chat(cfg, { messages: [{ role: "system", content: system }, { role: "user", content: user }], maxTokens, temperature }, usage);
  return typeof msg?.content === "string" ? msg.content.trim() : "";
}

interface ValidationResult { ok: boolean; fixes: string }
function parseValidation(text: string): ValidationResult {
  const t = text.trim();
  if (/^\s*ok\b/i.test(t)) return { ok: true, fixes: "" };
  return { ok: false, fixes: t.replace(/^\s*retry[:\s-]*/i, "").trim() || "unspecified issues" };
}

const WRITER_SYSTEM = `<role>You are an expert LinkedIn writer. Write ONE LinkedIn post that people actually stop scrolling for.</role>

<rules>
- HOOK: the first line must earn the "…see more" click — specific, surprising, a bold claim, or a sharp observation. Never open with "I'm excited/thrilled to share" or throat-clearing
- FORMAT FOR THE FEED: short lines and short paragraphs (1-3 lines each), generous whitespace, scannable. No walls of text
- ONE clear idea, story, or lesson with a concrete takeaway — not vague inspiration
- LENGTH: tight — roughly 100-250 words. Every line earns its place
- VOICE: human, direct, a little personality. NEVER corporate buzzwords or AI-tells (delve, leverage, synergy, "in today's fast-paced world", "thrilled to announce", "game-changer", "it's not just X, it's Y")
- End with a light engagement prompt — a genuine question or invitation, not a hard sell
- 0-3 relevant hashtags maximum, only if they fit naturally. No hashtag spam
- If web_data is provided, use the real facts in your own words (never copy phrasing)
</rules>

<output_format>Output ONLY the post text — no preamble, no explanation, no "here's your post".</output_format>`;

/** Ground a prompt on the researched reference — MECHANICS to remix, never copy. */
function withReference(system: string, reference: string): string {
  if (!reference) return system;
  return `${system}

<context><reference note="real, best-in-class LinkedIn craft — hook shapes, post-type mechanics, banned phrases">${reference}</reference></context>
<reference_rules>Study and remix reference's MECHANICS; the example lines are ILLUSTRATIVE PATTERNS, never lines to send — build everything from THIS brief. Hold it to the reference's standard, not generic feed defaults.</reference_rules>`;
}

async function writeLinkedin(cfg: KortexConfig, topic: string, research: string, reference: string, profile: string, prev: { post: string; fixes: string } | null, usage: Usage): Promise<string> {
  const data = research ? `\n<web_data>${research.slice(0, 2500)}</web_data>` : "";
  const revision = prev ? `\n<revision>\n<previous_draft>${prev.post}</previous_draft>\n<issues_to_fix>${prev.fixes}</issues_to_fix>\n</revision>` : "";
  const user = `<input>\n<topic>${topic}</topic>${data}\n</input>${revision}`;
  return complete(cfg, withProfile(withReference(WRITER_SYSTEM, reference), profile), user, usage, 700, prev ? 0.6 : 0.85);
}

async function validateLinkedin(cfg: KortexConfig, post: string, reference: string, usage: Usage): Promise<ValidationResult> {
  const system = `${ANTI_GENERIC}

<role>Now check a LinkedIn POST as a scroll-happy feed reader + a sharp editor, against the researched reference's standards.</role>

<criteria>
- the FIRST line is a genuine scroll-stopping hook that could ONLY be about this topic (not "excited to share"/throat-clearing, not a generic line that fits a thousand posts)
- it uses the reference's mechanics for this post type (not its verbatim lines)
- it's formatted for the feed (short lines, whitespace, scannable — no wall of text)
- it delivers ONE clear idea/story with a real, SPECIFIC takeaway
- it's a tight length (~100-250 words, not padded)
- it avoids corporate buzzwords and AI-cliché phrasing
- it ends with a light, genuine engagement prompt
</criteria>

<response_format>If it passes, respond EXACTLY "ok". Otherwise respond "retry:" then SHARPENING fixes — quote the generic/AI line and say how to make it more specific/bolder/more human. Never ask for it to be safer. One per line.</response_format>`;
  return parseValidation(await complete(cfg, withReference(system, reference), `<input>\n<post>${post}</post>\n</input>`, usage, 220, 0));
}

/** Final human pass — reads like a real person posted it, not an AI. */
async function humanizeLinkedin(cfg: KortexConfig, post: string, usage: Usage): Promise<string> {
  const system = `<role>You are a real person about to hit "post". Rewrite this so it unmistakably reads like YOU wrote it, not an AI.</role>

<rules>
- Keep the hook, the one idea, the scannable feed formatting, and the closing prompt
- Natural voice: contractions, short lines, a real opinion. Read it aloud — if you wouldn't say it, rewrite it
- Strip AI-tells and corporate filler ("I'm thrilled to share", "delve", "leverage", "in today's fast-paced world", "it's not just X, it's Y", em-dash overload)
- Keep every specific detail; don't soften or generalise. A little natural imperfection is good
</rules>

<output_format>Output ONLY the post text, nothing else.</output_format>`;
  const out = await complete(cfg, system, `<input>\n<post_to_humanize>${post}</post_to_humanize>\n</input>`, usage, 700, 0.75);
  return out || post;
}

export async function robustWriteLinkedin(cfg: KortexConfig, topic: string, research: string, reference: string, ctx: { usage: Usage; onEvent?: (e: AgentEvent) => void; state?: Record<string, unknown> }): Promise<string> {
  const profile = typeof ctx.state?.user_profile === "string" ? ctx.state.user_profile : "";
  let post = "";
  let fixes = "";
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    ctx.onEvent?.({ type: "stage", text: `writing LinkedIn post — attempt ${i + 1}/${MAX_ITERATIONS}` });
    post = await writeLinkedin(cfg, topic, research, reference, profile, i > 0 ? { post, fixes } : null, ctx.usage);
    const v = await validateLinkedin(cfg, post, reference, ctx.usage);
    ctx.onEvent?.({ type: "stage", text: v.ok ? "post check: ok" : `post check: retry — ${v.fixes.replace(/\s+/g, " ").slice(0, 110)}` });
    if (v.ok) break;
    fixes = v.fixes;
    if (i === MAX_ITERATIONS - 1) ctx.onEvent?.({ type: "stage", text: "post still imperfect after 3 tries — proceeding with the best draft (graceful degrade)" });
  }
  ctx.onEvent?.({ type: "stage", text: "human pass — making it sound like a real person, not AI" });
  return humanizeLinkedin(cfg, post, ctx.usage);
}
