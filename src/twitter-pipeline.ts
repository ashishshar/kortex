import type { KortexConfig } from "./config.js";
import { chat, type Usage } from "./gateway.js";
import type { AgentEvent } from "./types.js";
import { ANTI_GENERIC } from "./sharpen.js";
import { withProfile } from "./profile.js";

/**
 * The Twitter/X pipeline — SEPARATE from every other pipeline. An X post is a
 * single punchy tweet OR a thread, so (like LinkedIn/Instagram) there's no
 * outline stage: a robust write⇄validate loop (≤3, early-exit, feed fixes back,
 * graceful degrade). The 280-char-per-tweet limit is a HARD platform rule, so we
 * enforce it DETERMINISTICALLY (models miscount characters) before the LLM
 * quality check — a too-long tweet is auto-flagged for a targeted trim.
 */

const MAX_ITERATIONS = 3;
const TWEET_LIMIT = 280;

async function complete(cfg: KortexConfig, system: string, user: string, usage: Usage, maxTokens: number, temperature = 0.85): Promise<string> {
  const msg = await chat(cfg, { messages: [{ role: "system", content: system }, { role: "user", content: user }], maxTokens, temperature }, usage);
  return typeof msg?.content === "string" ? msg.content.trim() : "";
}

/** Split a post into individual tweets: blank-line-separated segments (a single
 * tweet is just one segment). Used only for the deterministic length check. */
export function splitTweets(post: string): string[] {
  return post.split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean);
}

/** Deterministic 280-char guard: returns targeted fixes for any over-limit tweet. */
function lengthFixes(post: string): string {
  const tweets = splitTweets(post);
  const over = tweets
    .map((t, i) => ({ i: i + 1, len: [...t].length }))
    .filter((t) => t.len > TWEET_LIMIT);
  if (over.length === 0) return "";
  const label = tweets.length > 1 ? "Tweet" : "The tweet";
  return over.map((t) => `${label} ${tweets.length > 1 ? t.i + " " : ""}is ${t.len} chars — over the ${TWEET_LIMIT} limit; cut it to ${TWEET_LIMIT} or fewer without losing the point.`).join("\n");
}

interface ValidationResult { ok: boolean; fixes: string }
function parseValidation(text: string): ValidationResult {
  const t = text.trim();
  if (/^\s*ok\b/i.test(t)) return { ok: true, fixes: "" };
  return { ok: false, fixes: t.replace(/^\s*retry[:\s-]*/i, "").trim() || "unspecified issues" };
}

const WRITER_SYSTEM = `<role>You are an expert Twitter/X writer. Write ONE X post that earns engagement.</role>

<rules>
- FORMAT: if the idea fits one punchy tweet, write a SINGLE tweet. If it genuinely needs more, write a THREAD as numbered tweets (1/, 2/, …), each separated by a BLANK LINE
- HARD LIMIT: every individual tweet must be 280 characters or fewer. Count carefully
- HOOK: the opening words must stop the scroll — a sharp claim, a surprising fact, a strong opinion, or a crisp question. No throat-clearing
- VOICE: punchy, conversational, opinionated, human. Cut every filler word. Short sentences hit harder
- ONE clear idea (per tweet). No vague inspiration
- HASHTAGS: 0-2 at most, and only if they truly add reach — X culture dislikes hashtag spam. Usually zero
- EMOJI: sparing, only when they add something
- NEVER corporate buzzwords or AI-tells (delve, leverage, "in today's fast-paced world", "thrilled to announce", "game-changer", "it's not just X, it's Y")
- If web_data is provided, use the real facts in your own words
</rules>

<output_format>Output ONLY the tweet (or the thread, tweets separated by blank lines) — no preamble, no quote marks around it, no explanation.</output_format>`;

/** Ground a prompt on the researched reference — MECHANICS to remix, never copy. */
function withReference(system: string, reference: string): string {
  if (!reference) return system;
  return `${system}

<context><reference note="real, best-in-class X/Twitter craft — hook shapes, tweet-type mechanics, the 280 rule, banned phrases">${reference}</reference></context>
<reference_rules>Study and remix reference's MECHANICS; the example lines are ILLUSTRATIVE PATTERNS, never lines to send — build everything from THIS brief. Hold it to the reference's standard, not generic timeline defaults.</reference_rules>`;
}

async function writeTwitter(cfg: KortexConfig, topic: string, research: string, reference: string, profile: string, prev: { post: string; fixes: string } | null, usage: Usage): Promise<string> {
  const data = research ? `\n<web_data>${research.slice(0, 2500)}</web_data>` : "";
  const revision = prev ? `\n<revision>\n<previous_draft>${prev.post}</previous_draft>\n<issues_to_fix>${prev.fixes}</issues_to_fix>\n</revision>` : "";
  const user = `<input>\n<topic>${topic}</topic>${data}\n</input>${revision}`;
  return complete(cfg, withProfile(withReference(WRITER_SYSTEM, reference), profile), user, usage, 700, prev ? 0.6 : 0.9);
}

async function validateTwitter(cfg: KortexConfig, post: string, reference: string, usage: Usage): Promise<ValidationResult> {
  const system = `${ANTI_GENERIC}

<role>Now check an X (Twitter) post as a sharp social editor, against the researched reference's standards. Assume each tweet's length is already within limit.</role>

<criteria>
- the opening words are a genuine scroll-stopping hook that could ONLY be about this topic (not throat-clearing, not a generic line that fits a thousand posts)
- it uses the reference's mechanics for this tweet type (not its verbatim lines)
- it's punchy and filler-free — every word earns its place, no filler tweets
- each tweet carries ONE clear, SPECIFIC idea (a thread flows logically and each tweet pulls to the next)
- hashtags are minimal (0-2, usually zero) and there's no hashtag spam
- emoji are sparing
- it ends with a specific reply-inviting CTA (not a vague "thoughts?")
- it avoids corporate buzzwords and AI-cliché phrasing
</criteria>

<response_format>If it passes, respond EXACTLY "ok". Otherwise respond "retry:" then SHARPENING fixes — quote the generic/AI/filler line and say how to make it more specific/bolder/more human. Never ask for it to be safer. One per line.</response_format>`;
  return parseValidation(await complete(cfg, withReference(system, reference), `<input>\n<post>${post}</post>\n</input>`, usage, 220, 0));
}

/** Final human pass — reads like a real person tweeted it, not an AI. Re-checks
 * the 280 limit after: if the pass broke it, keep the validated draft. */
async function humanizeTwitter(cfg: KortexConfig, post: string, usage: Usage): Promise<string> {
  const system = `<role>You are a real person about to hit "post" on X. Rewrite this so it unmistakably reads like YOU tweeted it, not an AI.</role>

<rules>
- Keep the hook, the ONE-idea-per-tweet structure, thread breaks (blank line between tweets), and the reply CTA
- HARD LIMIT: every tweet stays at or under 280 characters. Count carefully
- Punchy, plain, opinionated. Cut filler. Short sentences. Read it aloud — if you wouldn't say it, rewrite it
- Strip AI-tells ("delve", "leverage", "game-changer", "in today's fast-paced world", "it's not just X, it's Y", em-dash overload)
- Keep every specific detail; don't soften. A little natural imperfection is good
</rules>

<output_format>Output ONLY the tweet/thread, nothing else.</output_format>`;
  const out = await complete(cfg, system, `<input>\n<post_to_humanize>${post}</post_to_humanize>\n</input>`, usage, 700, 0.8);
  if (!out) return post;
  // Safety: if the human pass pushed any tweet over 280, keep the validated draft.
  return lengthFixes(out) ? post : out;
}

export async function robustWriteTwitter(cfg: KortexConfig, topic: string, research: string, reference: string, ctx: { usage: Usage; onEvent?: (e: AgentEvent) => void; state?: Record<string, unknown> }): Promise<string> {
  const profile = typeof ctx.state?.user_profile === "string" ? ctx.state.user_profile : "";
  let post = "";
  let fixes = "";
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    ctx.onEvent?.({ type: "stage", text: `writing X post — attempt ${i + 1}/${MAX_ITERATIONS}` });
    post = await writeTwitter(cfg, topic, research, reference, profile, i > 0 ? { post, fixes } : null, ctx.usage);

    // HARD rule first (deterministic): any tweet over 280 chars → targeted trim, no LLM call needed.
    const lenFix = lengthFixes(post);
    if (lenFix) {
      ctx.onEvent?.({ type: "stage", text: `length check: retry — ${lenFix.replace(/\s+/g, " ").slice(0, 110)}` });
      fixes = lenFix;
      continue;
    }

    const v = await validateTwitter(cfg, post, reference, ctx.usage);
    ctx.onEvent?.({ type: "stage", text: v.ok ? "post check: ok (within 280)" : `post check: retry — ${v.fixes.replace(/\s+/g, " ").slice(0, 110)}` });
    if (v.ok) break;
    fixes = v.fixes;
    if (i === MAX_ITERATIONS - 1) ctx.onEvent?.({ type: "stage", text: "X post still imperfect after 3 tries — proceeding with the best draft (graceful degrade)" });
  }
  ctx.onEvent?.({ type: "stage", text: "human pass — making it sound like a real person, not AI" });
  return humanizeTwitter(cfg, post, ctx.usage);
}
