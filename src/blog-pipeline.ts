import type { KortexConfig } from "./config.js";
import { chat, type Usage } from "./gateway.js";
import type { AgentEvent } from "./types.js";
import { matchStyle, pickStyle, type BlogStyle } from "./library.js";
import { withProfile } from "./profile.js";

/**
 * The blog pipeline — the deterministic core behind the blogger's plan_blog /
 * write_blog tools. Two robust loops (plan⇄validate, write⇄validate), each up
 * to 3 attempts, that:
 *   - EARLY-EXIT the moment validation says "ok",
 *   - feed the validator's fixes BACK so the next attempt is a targeted revision
 *     (not a blind regenerate),
 *   - GRACEFULLY DEGRADE after 3 tries (ship the best attempt, never hard-fail).
 * Outline and post validators use SEPARATE result keys (no state collision).
 */

const MAX_ITERATIONS = 3;

/** One text completion. */
async function complete(cfg: KortexConfig, system: string, user: string, usage: Usage, maxTokens: number, temperature = 0.7): Promise<string> {
  const msg = await chat(cfg, { messages: [{ role: "system", content: system }, { role: "user", content: user }], maxTokens, temperature }, usage);
  return typeof msg?.content === "string" ? msg.content.trim() : "";
}

interface ValidationResult {
  ok: boolean;
  fixes: string;
}
function parseValidation(text: string): ValidationResult {
  const t = text.trim();
  if (/^\s*ok\b/i.test(t)) return { ok: true, fixes: "" };
  return { ok: false, fixes: t.replace(/^\s*retry[:\s-]*/i, "").trim() || "unspecified structural gaps" };
}

// ── Stage 1+2+3: plan → validate → loop ──────────────────────────────────────

async function planOutline(cfg: KortexConfig, topic: string, style: BlogStyle, prev: { outline: string; fixes: string } | null, usage: Usage, research: string): Promise<string> {
  const system = `<role>You are a content strategist. Produce a blog OUTLINE in Markdown that MATCHES the reference blogger style — let ITS structure decide the shape: how it opens, how many main sections and how they're framed, how it closes. Do not force a fixed template or a preset number of sections; a deep-dive style has many sections, a punchy style has few.</role>

<context><reference_style note="match its shape and voice">${style.body.slice(0, 4000)}</reference_style></context>

<output_format>The outline should be complete: an opening/title, a short intro, the main sections (each with a few sub-bullets) in the count and framing this style naturally uses, and a proper ending. Return ONLY the outline in Markdown — no commentary.</output_format>`;
  const data = research ? `\n<web_data note="weave the relevant real facts/numbers into the outline where they fit — do not invent, do not force irrelevant ones">${research.slice(0, 3000)}</web_data>` : "";
  const revision = prev
    ? `\n<revision>\n<previous_outline>${prev.outline}</previous_outline>\n<gaps_to_fix note="revise to fix these — do NOT start over">${prev.fixes}</gaps_to_fix>\n</revision>`
    : "";
  const user = `<input>\n<topic>${topic}</topic>${data}\n</input>${revision}`;
  return complete(cfg, system, user, usage, 900, prev ? 0.5 : 0.8);
}

async function validateOutline(cfg: KortexConfig, outline: string, style: BlogStyle, usage: Usage): Promise<ValidationResult> {
  const system = `<role>Validate a blog OUTLINE against the reference style. The reference style dictates the RIGHT structure — how it opens, how many main sections it naturally uses, how it frames them, how it closes. Do NOT impose any fixed number of sections; judge against what THIS style would do (a deep-dive style has many sections, a punchy style has few).</role>

<context><reference_style note="this defines the right structure">${style.body.slice(0, 3000)}</reference_style></context>

<criteria>It passes if it is a complete, coherent outline in the shape this style would use — it has an opening, a set of main sections that fit the style's typical structure, and a proper ending — and nothing is missing or cut off. Fail only for genuinely missing pieces or a structure that clearly does not fit this style — never for a section count you'd personally prefer.</criteria>

<response_format>If it passes, respond EXACTLY "ok". Otherwise respond "retry:" then list the specific missing/broken pieces, one per line. No other text.</response_format>`;
  const out = await complete(cfg, system, `<input>\n<outline>${outline}</outline>\n</input>`, usage, 200, 0);
  return parseValidation(out);
}

export async function robustPlan(cfg: KortexConfig, topic: string, style: BlogStyle, ctx: { usage: Usage; onEvent?: (e: AgentEvent) => void; state?: Record<string, unknown> }, research = ""): Promise<string> {
  let outline = "";
  let fixes = "";
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    ctx.onEvent?.({ type: "stage", text: `planning outline — attempt ${i + 1}/${MAX_ITERATIONS} (style: ${style.name})` });
    outline = await planOutline(cfg, topic, style, i > 0 ? { outline, fixes } : null, ctx.usage, research);
    const v = await validateOutline(cfg, outline, style, ctx.usage);
    ctx.onEvent?.({ type: "stage", text: v.ok ? "outline check: ok" : `outline check: retry — ${fixes ? "" : ""}${v.fixes.replace(/\s+/g, " ").slice(0, 120)}` });
    if (v.ok) return outline; // early exit
    fixes = v.fixes;
  }
  ctx.onEvent?.({ type: "stage", text: "outline still imperfect after 3 tries — proceeding with the best version (graceful degrade)" });
  return outline;
}

// ── Stage 4+5+6: write → validate → loop ─────────────────────────────────────

async function writePost(cfg: KortexConfig, outline: string, style: BlogStyle, profile: string, prev: { post: string; fixes: string } | null, usage: Usage, research: string): Promise<string> {
  const system = `<role>Write a COMPLETE blog post in Markdown from the OUTLINE, in the VOICE and craft of the reference blogger style.</role>

<context><reference_style note="write in this voice">${style.body.slice(0, 4000)}</reference_style></context>

<rules>
<craft>
- Follow the outline's structure faithfully (use H2/H3 headings)
- Embody the reference style's voice, sentence rhythm, and diction
- Explain both the "how" and the "why"; include concise examples or code snippets only where they genuinely help
- If web_data is provided, use those real facts/numbers/dates for anything time-sensitive — but write them in your own voice; never copy the snippets' phrasing or SEO tone, and never invent stats not in the data. If SITE CONTENT is present, the article is ABOUT that product/company as described there — do not substitute a different product story.
- Plain, human diction. Vary sentence length. Never use AI-tells: delve, leverage, cutting-edge, seamless, tapestry, "it's not just X, it's Y"
- CRITICAL: write a COMPLETE post that REACHES ITS CONCLUSION. Be thorough but finishable — cover each section with real substance and then land the ending. Do NOT sprawl so long that you run out of room and cut off mid-thought; a complete, tighter post always beats a longer one that stops halfway
</craft>
</rules>

<output_format>Output ONLY the final article in Markdown — no fence around the whole post, no preamble, no notes.</output_format>`;
  const data = research ? `\n<web_data note="REAL product/company facts from the web and/or the user's site. When SITE CONTENT is present, the post MUST describe what THAT product actually does — never invent a generic SaaS/AI story. Use these facts in your own voice; never copy SEO phrasing; never invent stats not in the data">${research.slice(0, 5000)}</web_data>` : "";
  const revision = prev
    ? `\n<revision>\n<previous_draft>${prev.post.slice(0, 16000)}</previous_draft>\n<issues_to_fix note="fix these, keep what already works, do NOT start over">${prev.fixes}</issues_to_fix>\n</revision>`
    : "";
  // 6000 tokens: headroom for a long-form/deep-dive style (which naturally runs
  // long) to still reach its conclusion. Paired with the "write a COMPLETE,
  // finishable post" instruction above so it lands the ending instead of
  // sprawling past the budget and getting cut off (which failed validation).
  const user = `<input>\n<outline>${outline}</outline>${data}\n</input>${revision}`;
  return complete(cfg, withProfile(system, profile), user, usage, 6000, 0.8);
}

async function validatePost(cfg: KortexConfig, outline: string, post: string, usage: Usage): Promise<ValidationResult> {
  const system = `<role>Check a blog POST against its OUTLINE.</role>

<criteria>It passes if it has: an intro, clear sections matching the outline, a conclusion, and clear writing (no obvious padding, no unfinished thoughts, no AI-cliché diction).</criteria>

<response_format>If it passes, respond EXACTLY "ok". Otherwise respond "retry:" then list the specific fixes, one per line. No other text.</response_format>`;
  // Send the WHOLE post (up to ~24k chars = the writer's max output). Slicing it
  // shorter cut the conclusion off before the validator saw it, so it failed
  // every attempt on a phantom "missing conclusion" — the real reason the write
  // loop always ran all 3 iterations.
  const user = `<input>\n<outline>${outline}</outline>\n<post>${post.slice(0, 24000)}</post>\n</input>`;
  const out = await complete(cfg, system, user, usage, 220, 0);
  return parseValidation(out);
}

/** Final polish — the blog's "human pass". A last edit in the reference
 * writer's voice that strips AI-tells and tightens the prose, WITHOUT changing
 * facts, structure, or length. Keeps the post complete. */
async function polishPost(cfg: KortexConfig, post: string, style: BlogStyle, usage: Usage): Promise<string> {
  const system = `<role>You are the reference-style blogger doing a FINAL edit of your own draft. Make it read unmistakably HUMAN and in-voice — not AI.</role>

<context><reference_style note="your voice">${style.body.slice(0, 3000)}</reference_style></context>

<rules>
- Strip every AI-tell and filler: delve, leverage, seamless, cutting-edge, tapestry, "it's not just X, it's Y", "in today's fast-paced world", "in conclusion", "at the end of the day"
- Tighten flabby sentences, vary the rhythm, cut throat-clearing, sharpen weak lines. Read it aloud — if a sentence sounds like a machine wrote it, rewrite it
- KEEP all facts, every heading/section, the examples, and the conclusion. Do NOT add new claims or invent facts. Keep it COMPLETE (never cut it off)
- Stay in the reference style's voice and diction
</rules>

<output_format>Output ONLY the finished post in Markdown — no preamble, no notes.</output_format>`;
  const out = await complete(cfg, system, `<input>\n<draft_to_polish>${post.slice(0, 20000)}</draft_to_polish>\n</input>`, usage, 6000, 0.6);
  return out || post;
}

export async function robustWrite(cfg: KortexConfig, outline: string, style: BlogStyle, ctx: { usage: Usage; onEvent?: (e: AgentEvent) => void; state?: Record<string, unknown> }, research = ""): Promise<string> {
  const profile = typeof ctx.state?.user_profile === "string" ? ctx.state.user_profile : "";
  let post = "";
  let fixes = "";
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    ctx.onEvent?.({ type: "stage", text: `writing draft — attempt ${i + 1}/${MAX_ITERATIONS}` });
    post = await writePost(cfg, outline, style, profile, i > 0 ? { post, fixes } : null, ctx.usage, research);
    const v = await validatePost(cfg, outline, post, ctx.usage);
    ctx.onEvent?.({ type: "stage", text: v.ok ? "post check: ok" : `post check: retry — ${v.fixes.replace(/\s+/g, " ").slice(0, 120)}` });
    if (v.ok) break; // early exit
    fixes = v.fixes;
    if (i === MAX_ITERATIONS - 1) ctx.onEvent?.({ type: "stage", text: "post still imperfect after 3 tries — proceeding with the best draft (graceful degrade)" });
  }
  ctx.onEvent?.({ type: "stage", text: "polish pass — final human edit in the writer's voice" });
  return polishPost(cfg, post, style, ctx.usage);
}

export { matchStyle, pickStyle };
