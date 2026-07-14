import type { KortexConfig } from "./config.js";
import { chat, type Usage } from "./gateway.js";
import type { AgentEvent } from "./types.js";
import { ANTI_GENERIC } from "./sharpen.js";
import { withProfile } from "./profile.js";

/**
 * The tagline/description pipeline — SEPARATE from every other pipeline. From a
 * brief (a product, app, brand, or business) it produces a COPY PACK: several
 * distinct tagline options + a short (meta-length) description + a longer
 * elevator pitch. Short-form, so no outline stage — a robust write⇄validate loop
 * (≤3, early-exit, feed fixes back, graceful degrade) tuned for punchy,
 * cliché-free, benefit-led copy.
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

const WRITER_SYSTEM = `<role>You are an expert brand and product copywriter. From the brief produce a tight COPY PACK.</role>

<rules>
- TAGLINES: 6-8 DISTINCT options. Each short (ideally 2-7 words), memorable, and benefit- or emotion-driven. Vary the angle across the set — bold claim, playful, benefit-led, evocative, category-defining. No clichés ("take it to the next level", "unleash", "reimagine", "elevate", "your X, simplified"), no generic filler
- SHORT DESCRIPTION: ONE sharp sentence, roughly 120-160 characters (meta-description length) — what it is, who it's for, why it matters
- LONG DESCRIPTION: 2-3 sentences (an elevator pitch) — the value proposition and the real differentiator, concrete and specific
- VOICE: clear, confident, human. NEVER corporate buzzwords or AI-tells (leverage, seamless, cutting-edge, revolutionary, game-changer, world-class, "in today's fast-paced world")
- If web_data is provided, use the real facts in your own words
</rules>

<output_format note="output in EXACTLY this structure and nothing else">
## Taglines
- <tagline>
- <tagline>
(…6-8 total)

## Short description
<one sentence>

## Long description
<2-3 sentences>
</output_format>`;

function withReference(system: string, reference: string): string {
  if (!reference) return system;
  return `${system}

<context><reference note="voice, the swap test, failure modes, transferable techniques">${reference}</reference></context>
<reference_rules>Study and remix reference's MECHANICS. NEVER reuse its example lines verbatim; those are from other products/ads. Apply the swap test to every tagline (would a direct competitor's homepage carry this exact line? if yes, it's too generic — cut it). Avoid every "burned out" / AI-tell phrase it lists.</reference_rules>`;
}

async function writeTagline(cfg: KortexConfig, brief: string, research: string, reference: string, profile: string, prev: { pack: string; fixes: string } | null, usage: Usage): Promise<string> {
  const data = research ? `\n<web_data>${research.slice(0, 2500)}</web_data>` : "";
  const revision = prev ? `\n<revision>\n<previous_draft>${prev.pack}</previous_draft>\n<issues_to_fix>${prev.fixes}</issues_to_fix>\n</revision>` : "";
  const user = `<input>\n<brief>${brief}</brief>${data}\n</input>${revision}`;
  return complete(cfg, withProfile(withReference(WRITER_SYSTEM, reference), profile), user, usage, 700, prev ? 0.6 : 0.9);
}

async function validateTagline(cfg: KortexConfig, pack: string, reference: string, usage: Usage): Promise<ValidationResult> {
  const base = `${ANTI_GENERIC}

<role>Now check a COPY PACK (taglines + short description + long description) as the sharp 2-second prospect/brand judge described in the reference.</role>

<criteria>
- there are several (6-8) DISTINCT taglines, each short and memorable, varied in angle, with NO clichés or generic filler
- EVERY tagline passes the SWAP TEST (a direct competitor could NOT put it on their homepage unchanged) — reject any that describe the category instead of THIS product
- clarity beats cleverness — reject clever lines that hide what the product is
- no jargon inflation and none of the reference's "burned out" / AI-tell phrases
- the short description is ONE clear sentence around meta length (~120-160 chars) that says what it is / who it's for / why
- the long description is a concrete 2-3 sentence pitch with a REAL differentiator (not vague)
- it follows the exact section structure (## Taglines / ## Short description / ## Long description)
</criteria>

<response_format>If it passes, respond EXACTLY "ok". Otherwise respond "retry:" then the specific fixes, one per line. No other text.</response_format>`;
  const system = withReference(base, reference);
  return parseValidation(await complete(cfg, system, `<input>\n<pack>${pack}</pack>\n</input>`, usage, 220, 0));
}

/** Final polish — the tagline "human pass". Makes the lines punchier and more
 * human, strips any AI-flavoured cleverness, while keeping the swap-test bar and
 * the exact structure. Never invents product facts. */
async function polishTagline(cfg: KortexConfig, pack: string, usage: Usage): Promise<string> {
  const system = `<role>You are a sharp brand copywriter doing a FINAL pass on this copy pack. Make every line land like a human wrote it, not an AI.</role>

<rules>
- Cut clever-for-clever's-sake lines and AI-tells (elevate, unleash, reimagine, seamless, "your X, simplified", "take it to the next level"). Favour plain, concrete, confident phrasing
- Keep the taglines SHORT and punchy; each must still pass the swap test (a direct competitor couldn't use it unchanged)
- Do NOT invent product facts. Keep the EXACT structure (## Taglines / ## Short description / ## Long description) and the same number of taglines
</rules>

<output_format>Output ONLY the polished pack in the same structure, nothing else.</output_format>`;
  const out = await complete(cfg, system, `<input>\n<pack_to_polish>${pack}</pack_to_polish>\n</input>`, usage, 700, 0.7);
  return out || pack;
}

export async function robustWriteTagline(cfg: KortexConfig, brief: string, research: string, reference: string, ctx: { usage: Usage; onEvent?: (e: AgentEvent) => void; state?: Record<string, unknown> }): Promise<string> {
  const profile = typeof ctx.state?.user_profile === "string" ? ctx.state.user_profile : "";
  let pack = "";
  let fixes = "";
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    ctx.onEvent?.({ type: "stage", text: `writing copy pack — attempt ${i + 1}/${MAX_ITERATIONS}` });
    pack = await writeTagline(cfg, brief, research, reference, profile, i > 0 ? { pack, fixes } : null, ctx.usage);
    const v = await validateTagline(cfg, pack, reference, ctx.usage);
    ctx.onEvent?.({ type: "stage", text: v.ok ? "copy check: ok" : `copy check: retry — ${v.fixes.replace(/\s+/g, " ").slice(0, 110)}` });
    if (v.ok) break;
    fixes = v.fixes;
    if (i === MAX_ITERATIONS - 1) ctx.onEvent?.({ type: "stage", text: "copy still imperfect after 3 tries — proceeding with the best draft (graceful degrade)" });
  }
  ctx.onEvent?.({ type: "stage", text: "polish pass — making the lines land like a human wrote them" });
  return polishTagline(cfg, pack, ctx.usage);
}
