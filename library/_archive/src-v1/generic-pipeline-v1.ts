import type { KortexConfig } from "./config.js";
import { chat, type Usage } from "./gateway.js";
import type { AgentEvent } from "./types.js";
import { ANTI_GENERIC } from "./sharpen.js";
import { withProfile } from "./profile.js";

/**
 * Configurable short-form pipeline FACTORY behind the newer agents (image /
 * brainstorm / language / tutor). Same robust shape the hand-written pipelines
 * proved out: write⇄validate loop (≤3, early-exit on "ok", feed fixes back,
 * graceful degrade) + a final polish/human pass. Each agent supplies its own
 * XML-tagged writer/validator/polish prompts via a PipelineSpec — the loop
 * mechanics stay identical and battle-tested.
 *
 * This is deliberately a NEW module: the 8 original pipelines stay untouched.
 */

const MAX_ITERATIONS = 3;

export interface PipelineSpec {
  /** Display noun for stage events, e.g. "idea pack". */
  noun: string;
  /** <role>+<rules>+<output_format> system prompt for the writer. */
  writerSystem: string;
  /** <criteria> body for the validator (ANTI_GENERIC is prepended automatically). */
  validatorCriteria: string;
  /** Role line for the validator, e.g. "Now check an IDEA PACK as a sharp facilitator." */
  validatorRole: string;
  /** Full system prompt for the final polish/human pass ("" to skip the pass). */
  polishSystem: string;
  /** Note describing what the reference card teaches (for <reference note="…">). */
  referenceNote: string;
  writerMaxTokens: number;
  validatorMaxTokens?: number;
  firstTemperature?: number;
  retryTemperature?: number;
  /** Optional hard structural check (e.g. "does this HTML have a closing tag")
   * for formats where a truncated draft isn't just imperfect, it's unusable.
   * Unlike the LLM validator (which can rate a complete-but-mediocre draft as
   * fine), this catches token-limit truncation specifically: if the writer's
   * draft fails it, retries push for more room; if the polish pass's output
   * fails it, the polish output is discarded and the pre-polish draft ships
   * instead — a truncated "polished" version is worse than an unpolished
   * complete one. */
  completenessCheck?: (draft: string) => boolean;
}

async function complete(cfg: KortexConfig, system: string, user: string, usage: Usage, maxTokens: number, temperature: number): Promise<string> {
  const msg = await chat(cfg, { messages: [{ role: "system", content: system }, { role: "user", content: user }], maxTokens, temperature }, usage);
  return typeof msg?.content === "string" ? msg.content.trim() : "";
}

interface ValidationResult { ok: boolean; fixes: string }
function parseValidation(text: string): ValidationResult {
  const t = text.trim();
  if (/^\s*ok\b/i.test(t)) return { ok: true, fixes: "" };
  return { ok: false, fixes: t.replace(/^\s*retry[:\s-]*/i, "").trim() || "unspecified issues" };
}

function withReference(system: string, reference: string, note: string): string {
  if (!reference) return system;
  return `${system}

<context><reference note="${note}">${reference}</reference></context>
<reference_rules>Study and remix the reference's MECHANICS. Its example lines are ILLUSTRATIVE PATTERNS, NEVER lines to reuse verbatim — build everything fresh from THIS brief. Hold the output to the reference's standard, not generic defaults.</reference_rules>`;
}

export async function robustWriteGeneric(
  spec: PipelineSpec,
  cfg: KortexConfig,
  brief: string,
  research: string,
  reference: string,
  ctx: { usage: Usage; onEvent?: (e: AgentEvent) => void; state?: Record<string, unknown> },
): Promise<string> {
  const profile = typeof ctx.state?.user_profile === "string" ? ctx.state.user_profile : "";
  const data = research ? `\n<web_data>${research.slice(0, 2500)}</web_data>` : "";
  let out = "";
  let fixes = "";
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    ctx.onEvent?.({ type: "stage", text: `writing ${spec.noun} — attempt ${i + 1}/${MAX_ITERATIONS}` });
    const revision = i > 0 ? `\n<revision>\n<previous_draft>${out}</previous_draft>\n<issues_to_fix>${fixes}</issues_to_fix>\n</revision>` : "";
    const user = `<input>\n<brief>${brief}</brief>${data}\n</input>${revision}`;
    const writerSys = withProfile(withReference(spec.writerSystem, reference, spec.referenceNote), profile);
    out = await complete(cfg, writerSys, user, ctx.usage, spec.writerMaxTokens, i > 0 ? (spec.retryTemperature ?? 0.6) : (spec.firstTemperature ?? 0.9));

    const validatorSys = withReference(
      `${ANTI_GENERIC}\n\n<role>${spec.validatorRole}</role>\n\n<criteria>\n${spec.validatorCriteria}\n</criteria>\n\n<response_format>If it passes, respond EXACTLY "ok". Otherwise respond "retry:" then the specific fixes, one per line. No other text.</response_format>`,
      reference,
      spec.referenceNote,
    );
    const v = parseValidation(await complete(cfg, validatorSys, `<input>\n<draft>${out}</draft>\n</input>`, ctx.usage, spec.validatorMaxTokens ?? 220, 0));
    // A truncated draft (hit writerMaxTokens mid-document) is worse than a
    // validator-flagged imperfect one — an incomplete HTML/slide document is
    // unusable, not just mediocre. Force a retry with an explicit instruction
    // rather than let graceful-degrade ship something structurally broken.
    const complete_ = !spec.completenessCheck || spec.completenessCheck(out);
    if (v.ok && complete_) break;
    fixes = v.ok ? "Your last output failed a hard structural/content check (either cut off before finishing, OR a required element like a title/meta description was present but generic/rushed instead of real and specific). Write the COMPLETE document from the start, with every required element genuinely filled in — never fall back to a placeholder-quality version just to fit; cut elsewhere for length if needed, but never cut quality on the required elements." : v.fixes;
    ctx.onEvent?.({ type: "stage", text: v.ok ? `${spec.noun} check: ok` : `${spec.noun} check: retry — ${v.fixes.replace(/\s+/g, " ").slice(0, 110)}` });
    if (i === MAX_ITERATIONS - 1) ctx.onEvent?.({ type: "stage", text: `${spec.noun} still imperfect after 3 tries — proceeding with the best draft (graceful degrade)` });
  }
  if (!spec.polishSystem) return out;
  ctx.onEvent?.({ type: "stage", text: "polish pass — final human-quality sweep" });
  const polished = await complete(cfg, spec.polishSystem, `<input>\n<draft_to_polish>${out}</draft_to_polish>\n</input>`, ctx.usage, spec.writerMaxTokens, 0.7);
  // Never let a truncated/empty polish pass replace a good pre-polish draft.
  if (!polished) return out;
  if (spec.completenessCheck && !spec.completenessCheck(polished)) {
    ctx.onEvent?.({ type: "stage", text: "polish pass was cut off — keeping the pre-polish draft instead" });
    return out;
  }
  return polished;
}
