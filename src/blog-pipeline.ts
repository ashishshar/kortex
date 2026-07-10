import type { KortexConfig } from "./config.js";
import { chat, type Usage } from "./gateway.js";
import type { AgentEvent } from "./types.js";
import { matchStyle, pickStyle, type BlogStyle } from "./library.js";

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

async function planOutline(cfg: KortexConfig, topic: string, style: BlogStyle, prev: { outline: string; fixes: string } | null, usage: Usage): Promise<string> {
  const system = `You are a technical content strategist. Produce a blog OUTLINE in Markdown that MATCHES the reference blogger style below — its section count, framing, and tone are the model to follow, not a fixed template.

The outline MUST contain, at minimum:
- A Title line
- A short intro description (1-2 lines)
- 4-6 main sections, each with 2-3 sub-bullets
- A Conclusion

Return ONLY the outline in Markdown — no commentary.

=== REFERENCE BLOGGER STYLE (match its shape and voice) ===
${style.body.slice(0, 4000)}`;
  const revision = prev
    ? `\n\nYOUR PREVIOUS OUTLINE (revise this to fix the gaps below — do NOT start over):\n${prev.outline}\n\nGAPS TO FIX:\n${prev.fixes}`
    : "";
  return complete(cfg, system, `TOPIC: ${topic}${revision}`, usage, 900, prev ? 0.5 : 0.8);
}

async function validateOutline(cfg: KortexConfig, outline: string, usage: Usage): Promise<ValidationResult> {
  const system = `Validate a blog OUTLINE. It passes if it has: a title, a short intro, 4-6 main sections, and a conclusion. (Structure is the hard requirement; if it also grossly ignores the intended blog shape, mention that too, but do not fail purely on subjective style.)
If it passes, respond EXACTLY "ok".
Otherwise respond "retry:" then list the specific missing/broken pieces, one per line. No other text.`;
  const out = await complete(cfg, system, outline, usage, 200, 0);
  return parseValidation(out);
}

export async function robustPlan(cfg: KortexConfig, topic: string, style: BlogStyle, ctx: { usage: Usage; onEvent?: (e: AgentEvent) => void }): Promise<string> {
  let outline = "";
  let fixes = "";
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    ctx.onEvent?.({ type: "stage", text: `planning outline — attempt ${i + 1}/${MAX_ITERATIONS} (style: ${style.name})` });
    outline = await planOutline(cfg, topic, style, i > 0 ? { outline, fixes } : null, ctx.usage);
    const v = await validateOutline(cfg, outline, ctx.usage);
    ctx.onEvent?.({ type: "stage", text: v.ok ? "outline check: ok" : `outline check: retry — ${fixes ? "" : ""}${v.fixes.replace(/\s+/g, " ").slice(0, 120)}` });
    if (v.ok) return outline; // early exit
    fixes = v.fixes;
  }
  ctx.onEvent?.({ type: "stage", text: "outline still imperfect after 3 tries — proceeding with the best version (graceful degrade)" });
  return outline;
}

// ── Stage 4+5+6: write → validate → loop ─────────────────────────────────────

async function writePost(cfg: KortexConfig, outline: string, style: BlogStyle, prev: { post: string; fixes: string } | null, usage: Usage): Promise<string> {
  const system = `Write a COMPLETE blog post in Markdown from the OUTLINE below, in the VOICE and craft of the reference blogger style.

Guidelines:
- Follow the outline's structure faithfully (use H2/H3 headings).
- Embody the reference style's voice, sentence rhythm, and diction.
- Explain both the "how" and the "why"; include concise examples or code snippets only where they genuinely help.
- Plain, human diction. Vary sentence length. Never use AI-tells: delve, leverage, cutting-edge, seamless, tapestry, "it's not just X, it's Y".
- Output ONLY the final article in Markdown — no fence around the whole post, no preamble, no notes.

=== REFERENCE BLOGGER STYLE (write in this voice) ===
${style.body.slice(0, 4000)}`;
  const revision = prev
    ? `\n\nYOUR PREVIOUS DRAFT (revise it to fix the issues below — keep what already works, do NOT start over):\n${prev.post.slice(0, 16000)}\n\nISSUES TO FIX:\n${prev.fixes}`
    : "";
  // 5000 tokens: enough headroom for a full post to reach its conclusion. At
  // 3500 the writer was truncated mid-ending, so the validator failed every
  // attempt on "unfinished conclusion" — burning all 3 retries on a token limit.
  return complete(cfg, system, `OUTLINE:\n${outline}${revision}`, usage, 5000, 0.8);
}

async function validatePost(cfg: KortexConfig, outline: string, post: string, usage: Usage): Promise<ValidationResult> {
  const system = `Check a blog POST against its OUTLINE. It passes if it has: an intro, clear sections matching the outline, a conclusion, and clear writing (no obvious padding, no unfinished thoughts, no AI-cliché diction).
If it passes, respond EXACTLY "ok".
Otherwise respond "retry:" then list the specific fixes, one per line. No other text.`;
  // Send the WHOLE post (up to ~24k chars = the writer's max output). Slicing it
  // shorter cut the conclusion off before the validator saw it, so it failed
  // every attempt on a phantom "missing conclusion" — the real reason the write
  // loop always ran all 3 iterations.
  const out = await complete(cfg, system, `OUTLINE:\n${outline}\n\nPOST:\n${post.slice(0, 24000)}`, usage, 220, 0);
  return parseValidation(out);
}

export async function robustWrite(cfg: KortexConfig, outline: string, style: BlogStyle, ctx: { usage: Usage; onEvent?: (e: AgentEvent) => void }): Promise<string> {
  let post = "";
  let fixes = "";
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    ctx.onEvent?.({ type: "stage", text: `writing draft — attempt ${i + 1}/${MAX_ITERATIONS}` });
    post = await writePost(cfg, outline, style, i > 0 ? { post, fixes } : null, ctx.usage);
    const v = await validatePost(cfg, outline, post, ctx.usage);
    ctx.onEvent?.({ type: "stage", text: v.ok ? "post check: ok" : `post check: retry — ${v.fixes.replace(/\s+/g, " ").slice(0, 120)}` });
    if (v.ok) return post; // early exit
    fixes = v.fixes;
  }
  ctx.onEvent?.({ type: "stage", text: "post still imperfect after 3 tries — proceeding with the best draft (graceful degrade)" });
  return post;
}

export { matchStyle, pickStyle };
