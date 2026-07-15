import type { KortexConfig } from "./config.js";
import { chat, type ContentPart, type Usage } from "./gateway.js";
import type { AgentEvent } from "./types.js";
import { ANTI_GENERIC } from "./sharpen.js";
import { withProfile } from "./profile.js";

/**
 * Configurable short-form pipeline FACTORY behind the newer agents (image /
 * brainstorm / language / tutor / deck / webpage). Same robust shape the
 * hand-written pipelines proved out: write⇄validate loop (default ≤3, up to 5
 * when a spec sets maxIterations — early-exit on "ok", feed fixes back,
 * graceful degrade) + a final polish/human pass.
 *
 * Visual refs (v2): optional image ContentParts are attached to the WRITER
 * user message so vision models can remix real layout boards — not just text
 * keypoints. Validators stay text-only (cheaper; structure checked via DNA in
 * the text reference).
 */

const DEFAULT_MAX_ITERATIONS = 3;
const ABSOLUTE_MAX_ITERATIONS = 5;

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
  /**
   * Write⇄validate attempts before shipping best draft (default 3, max 5).
   * Deck uses 5 so SITE_SHOT / layout lint can recover without hard-failing.
   */
  maxIterations?: number;
  /**
   * Deterministic cleanup after each writer attempt (before validate/lint).
   * e.g. deck normalizes bare [[SITE_SHOT]] lines into bullets.
   */
  normalizeDraft?: (draft: string) => string;
  /**
   * If hard checks pass (completeness + structuralLint) but the LLM coach still
   * says "retry", accept after softAcceptAfter attempts instead of burning the
   * full budget on subjective taste (hooks, voice, "more specific").
   * Default softAcceptAfter=1 → try once to fix, then accept.
   * Set softAcceptAfter=0 to accept the first structure-ok draft even if the
   * coach nags (best for long-form blog/essay where ANTI_GENERIC over-rejects).
   */
  acceptSoftReview?: boolean;
  /** Attempt index at which soft accept kicks in (0 = first try). Default 1. */
  softAcceptAfter?: number;
  /**
   * Skip the shared ANTI_GENERIC block (defaults to retry on "generic hook").
   * Use for outlines and long-form where that standard burns retries unfairly.
   */
  skipAntiGeneric?: boolean;
  completenessCheck?: (draft: string) => boolean;
  /** Return error string to force retry, or null if ok. Catches format failures the LLM validator misses. */
  structuralLint?: (draft: string) => string | null;
}

async function complete(
  cfg: KortexConfig,
  system: string,
  user: string | ContentPart[],
  usage: Usage,
  maxTokens: number,
  temperature: number,
): Promise<string> {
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
<reference_rules>Study and remix the reference's MECHANICS and VISUAL DNA. Example lines / brand marks are ILLUSTRATIVE — NEVER copy logos, trademarked phrases, or unique artwork verbatim. Build everything fresh from THIS brief. When LAYOUT BOARDS (images) are attached, match their composition density, hierarchy, and spacing — do not ignore them and fall back to a generic bullet wall.</reference_rules>`;
}

export async function robustWriteGeneric(
  spec: PipelineSpec,
  cfg: KortexConfig,
  brief: string,
  research: string,
  reference: string,
  ctx: { usage: Usage; onEvent?: (e: AgentEvent) => void; state?: Record<string, unknown> },
  /** Optional vision boards — attached on every writer attempt. */
  visualParts: ContentPart[] = [],
): Promise<string> {
  const profile = typeof ctx.state?.user_profile === "string" ? ctx.state.user_profile : "";
  const data = research ? `\n<web_data>${research.slice(0, 2500)}</web_data>` : "";
  const maxIterations = Math.min(
    ABSOLUTE_MAX_ITERATIONS,
    Math.max(1, spec.maxIterations ?? DEFAULT_MAX_ITERATIONS),
  );
  let out = "";
  let fixes = "";
  for (let i = 0; i < maxIterations; i++) {
    ctx.onEvent?.({ type: "stage", text: `drafting ${spec.noun} · attempt ${i + 1} of ${maxIterations}` });
    const revision = i > 0 ? `\n<revision>\n<previous_draft>${out}</previous_draft>\n<issues_to_fix>${fixes}</issues_to_fix>\n</revision>` : "";
    const userText = `<input>\n<brief>${brief}</brief>${data}\n</input>${revision}${
      visualParts.length
        ? `\n<vision_instruction>The ${visualParts.length} image(s) above/below are LAYOUT BOARDS for this deliverable. Remix their composition, hierarchy, whitespace, and section rhythm into your output. Do not describe the boards — USE them.</vision_instruction>`
        : ""
    }`;
    const userContent: string | ContentPart[] = visualParts.length
      ? [{ type: "text", text: "LAYOUT BOARDS (study composition before writing):" }, ...visualParts, { type: "text", text: userText }]
      : userText;
    const writerSys = withProfile(withReference(spec.writerSystem, reference, spec.referenceNote), profile);
    out = await complete(cfg, writerSys, userContent, ctx.usage, spec.writerMaxTokens, i > 0 ? (spec.retryTemperature ?? 0.6) : (spec.firstTemperature ?? 0.9));
    if (spec.normalizeDraft) out = spec.normalizeDraft(out);

    ctx.onEvent?.({ type: "stage", text: `reviewing ${spec.noun} · checking structure and quality` });
    const anti = spec.skipAntiGeneric ? "" : `${ANTI_GENERIC}\n\n`;
    const validatorSys = withReference(
      `${anti}<role>${spec.validatorRole}</role>\n\n<criteria>\n${spec.validatorCriteria}\n</criteria>\n\n<response_format>If it passes, respond EXACTLY "ok". Otherwise respond "retry:" then the specific fixes, one per line. No other text.</response_format>`,
      reference,
      spec.referenceNote,
    );
    const v = parseValidation(await complete(cfg, validatorSys, `<input>\n<draft>${out}</draft>\n</input>`, ctx.usage, spec.validatorMaxTokens ?? 220, 0));
    const complete_ = !spec.completenessCheck || spec.completenessCheck(out);
    const lintMsg = spec.structuralLint ? (spec.structuralLint(out) || "") : "";
    if (complete_ && !lintMsg) {
      if (v.ok) {
        ctx.onEvent?.({ type: "stage", text: `${spec.noun} passed review` });
        break;
      }
      // Hard structure is OK — don't burn remaining attempts on subjective coach taste.
      const softAfter = spec.softAcceptAfter ?? 1;
      if (spec.acceptSoftReview && i >= softAfter) {
        ctx.onEvent?.({ type: "stage", text: `${spec.noun} structure ok — accepting (coach soft feedback only)` });
        break;
      }
    }
    if (lintMsg) {
      fixes = lintMsg;
    } else {
      fixes = v.ok ? "Your last output failed a hard structural/content check (either cut off before finishing, OR a required element like a title/meta description was present but generic/rushed instead of real and specific). Write the COMPLETE document from the start, with every required element genuinely filled in — never fall back to a placeholder-quality version just to fit; cut elsewhere for length if needed, but never cut quality on the required elements." : v.fixes;
    }
    ctx.onEvent?.({ type: "stage", text: lintMsg ? `${spec.noun} needs layout fix · ${lintMsg.replace(/\s+/g, " ").slice(0, 90)}` : v.ok ? `${spec.noun} needs structural fix` : `${spec.noun} needs revision · ${v.fixes.replace(/\s+/g, " ").slice(0, 90)}` });
    if (i === maxIterations - 1) {
      ctx.onEvent?.({ type: "stage", text: `${spec.noun} still imperfect after ${maxIterations} tries — shipping best draft` });
    }
  }
  if (!spec.polishSystem) return out;
  ctx.onEvent?.({ type: "stage", text: `polish pass · sharpening the ${spec.noun}` });
  const polished = await complete(cfg, spec.polishSystem, `<input>\n<draft_to_polish>${out}</draft_to_polish>\n</input>`, ctx.usage, spec.writerMaxTokens, 0.7);
  if (!polished) return out;
  if (spec.completenessCheck && !spec.completenessCheck(polished)) {
    ctx.onEvent?.({ type: "stage", text: "polish pass was cut off — keeping the earlier draft" });
    return out;
  }
  if (spec.structuralLint) {
    const polishLint = spec.structuralLint(polished);
    if (polishLint) {
      ctx.onEvent?.({ type: "stage", text: `polish failed layout lint — keeping earlier draft` });
      return out;
    }
  }
  return polished;
}
