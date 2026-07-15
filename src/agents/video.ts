import fs from "node:fs";
import path from "node:path";
import type { Agent } from "../agent.js";
import type { Tool } from "../tools.js";
import { robustWriteGeneric, type PipelineSpec } from "../generic-pipeline.js";
import { loadBase, pickCategory, cardReference } from "../cardlib.js";
import { toSlug, uniqueBasename } from "../export.js";
import { falGenerateVideo, downloadUrl, loadFalKey } from "../fal.js";
import { ensureOutDir } from "../outdir.js";
import { freshnessNote } from "../freshness.js";
import { pickCreativeRefs } from "../creative-refs.js";
import { chat } from "../gateway.js";
import {
  videoTemplateIndex,
  getVideoTemplate,
  keywordMatchVideoTemplate,
  type VideoTemplate,
} from "../video-templates.js";

/**
 * video — art-direct Seedance 2.0 prompt, call fal.ai DIRECTLY, save .mp4
 * under ~/Documents/kortex/videos/. Same fal key/models as Orryn — no Azure media store.
 */

const SPEC: PipelineSpec = {
  noun: "video prompt pack",
  referenceNote: "short-video craft for Seedance — one continuous shot, camera + physics",
  writerSystem: `<role>You are a commercial director who writes Seedance-ready video prompts that land on the FIRST try.</role>

<rules>
<craft>
- MAIN PROMPT: one continuous SHOT — subject + action → setting → camera move → lighting → mood. Concrete physics (foot contact, fabric, weight). Put spoken lines in "double quotes" if audio/lipsync is wanted.
- ALTERNATES: 2 different camera or action directions (not rewordings)
- NOTES: aspect (9:16|16:9|1:1) + duration seconds (4–15) + whether a still image should drive image-to-video
- Prefer photoreal documentary / handheld / golden-hour language over "AI cinematic epic" spam
</craft>
<hard_rules>
- No living celebrity likeness, no logos to forge
- One location / one beat — no multi-scene montages
</hard_rules>
</rules>

<output_format>
## Main prompt
<the prompt>

## Alternates
1. <dir 1>
2. <dir 2>

## Notes
- Aspect ratio: <9:16|16:9|1:1 + why>
- Duration: <4-15>s
- Image-to-video: <yes + what still / no>
</output_format>`,
  validatorRole: "Check a VIDEO PROMPT PACK as a director allergic to vague AI slideshow energy.",
  validatorCriteria: `- main prompt is ONE continuous shot with a clear physical action and camera move
- swap-test specific to this brief
- alternates are genuinely different
- notes include aspect + duration in 4–15s
- no celebrity likeness / logo forgery`,
  polishSystem: `<role>FINAL pass — sharpen verbs and camera language; keep structure.</role>
<rules>Do not add scene cuts or celebrity names.</rules>
<output_format>Output ONLY the polished pack.</output_format>`,
  writerMaxTokens: 900,
};

function extractMainPrompt(pack: string): string {
  const m = pack.match(/## Main prompt\s*\n([\s\S]*?)(?=\n## |$)/);
  return (m ? m[1] : pack).trim();
}

function extractAspect(pack: string): string {
  const m = pack.match(/Aspect ratio:\s*([^\n]+)/i);
  const raw = (m?.[1] || "").toLowerCase();
  if (raw.includes("9:16") || raw.includes("vertical") || raw.includes("reel")) return "9:16";
  if (raw.includes("1:1") || raw.includes("square")) return "1:1";
  return "16:9";
}

function extractDuration(pack: string): string {
  const m = pack.match(/Duration:\s*(\d{1,2})/i);
  const n = m ? Number(m[1]) : 8;
  if (n >= 4 && n <= 15) return String(n);
  return "8";
}

const designVideoPromptsTool: Tool = {
  name: "design_video_prompts",
  description: "Design the Seedance video prompt pack (main + 2 alternates + notes). Call first.",
  parameters: {
    type: "object",
    properties: { brief: { type: "string", description: "What video the user wants, including style/platform hints." } },
    required: ["brief"],
  },
  run: async (args, cfg, ctx) => {
    const brief = String(args.brief ?? "").trim() || (typeof ctx.state.user_input === "string" ? ctx.state.user_input : "");
    if (!brief) return "No brief provided.";
    const category = await pickCategory(cfg, "video", brief, ctx.usage);
    ctx.onEvent?.({ type: "stage", text: `matched video type: ${category ? category.name.replace(/^video-cat-/, "") : "general"}` });
    const creative = pickCreativeRefs("video", brief, {
      categoryHint: category?.name,
      limit: 2,
    });
    if (creative.packs.length) ctx.onEvent?.({ type: "stage", text: creative.label });
    const reference = [cardReference(loadBase("video"), category), creative.blurb].filter(Boolean).join("\n\n---\n\n");
    const pack = await robustWriteGeneric(SPEC, cfg, brief, "", reference, ctx);
    ctx.state.video_prompts = pack;
    return `PACK WRITTEN. Now call generate_video.\n\n${pack}`;
  },
};

/** LLM picks the closest Orryn template for the brief; keyword fallback; null if
 * nothing fits (agent then designs from scratch instead). */
async function pickVideoTemplate(cfg: import("../config.js").KortexConfig, brief: string, usage: import("../gateway.js").Usage): Promise<VideoTemplate | null> {
  try {
    const msg = await chat(cfg, {
      messages: [
        { role: "system", content: "You match a user's video request to the single closest template from a fixed list, or say NONE if none is a good fit. Reply with ONLY the template slug, or NONE." },
        { role: "user", content: `Templates:\n${videoTemplateIndex()}\n\nUser wants: ${brief.slice(0, 400)}\n\nClosest template slug (or NONE):` },
      ],
      maxTokens: 24,
      temperature: 0,
    }, usage);
    const raw = (typeof msg?.content === "string" ? msg.content : "").trim().toLowerCase().replace(/[^a-z0-9-]/g, "");
    if (raw && raw !== "none") {
      const hit = getVideoTemplate(raw);
      if (hit) return hit;
    }
  } catch { /* fall through to keyword */ }
  return keywordMatchVideoTemplate(brief);
}

/** Rewrite a template's SUBJECT/PRODUCT/SCENE to the user's brief while keeping
 * the proven scaffold (ENGINE, optics, cut structure, physics, lighting, audio).
 * If it's a reference-to-video template but the user gave no still, converts the
 * @Image references into fully-described subjects and switches to text-to-video. */
async function adaptTemplate(cfg: import("../config.js").KortexConfig, tpl: VideoTemplate, brief: string, hasImage: boolean, usage: import("../gateway.js").Usage): Promise<string> {
  const sys = `<role>You adapt a PROVEN Seedance video-prompt template to a new subject. The template's structure is battle-tested — preserve it exactly; only swap the specifics.</role>
<rules>
- KEEP every structural element and label of the template: the [ENGINE:]/[ASPECT:]/[DURATION:] header, the section order, the per-cut/per-timestamp beats, the optics/camera/physics/lighting/audio blocks, POSITIVE LOCKS, and the SEED line.
- REPLACE only the subject/product/scene/wardrobe specifics so it depicts what the USER asked for. Keep the same shot count, pacing, and energy.
- ${hasImage ? "The user attached a still — keep the @Image reference(s) so their real subject/product drives identity." : "The user did NOT attach a still — rewrite every @Image reference into a vivid, fully-described subject in the prose, and change the [ENGINE: …/reference-to-video] to the matching …/text-to-video engine."}
- Keep the adapted prompt roughly the SAME LENGTH and density as the template — do NOT expand sections or add new ones. Concise and complete beats long-winded (the renderer has a length limit; an over-long prompt gets its ending cut off).
- Never invent real brand logos or a living celebrity's likeness.
</rules>
<output_format>Output ONLY the adapted Seedance prompt — no preamble, no explanation.</output_format>`;
  const user = `<template>\n${tpl.prompt}\n</template>\n\n<user_request>${brief.slice(0, 600)}</user_request>\n\nAdapt the template to the user request. Output ONLY the adapted prompt.`;
  const first = await chat(cfg, { messages: [{ role: "system", content: sys }, { role: "user", content: user }], maxTokens: 1600, temperature: 0.5 }, usage);
  let out = (typeof first?.content === "string" ? first.content : "").trim();
  // Light validation — must keep the engine header and be substantial. One retry.
  if (!/\[ENGINE:/i.test(out) || out.length < 400) {
    const retry = await chat(cfg, {
      messages: [
        { role: "system", content: sys },
        { role: "user", content: `${user}\n\nYour previous output was incomplete — it must start with the [ENGINE: …] header and keep the full section structure. Try again, output ONLY the adapted prompt.` },
      ],
      maxTokens: 1600, temperature: 0.4,
    }, usage);
    const retryOut = (typeof retry?.content === "string" ? retry.content : "").trim();
    if (/\[ENGINE:/i.test(retryOut) && retryOut.length >= 400) out = retryOut;
  }
  return out || tpl.prompt;
}

const useVideoTemplateTool: Tool = {
  name: "use_video_template",
  description: "Start from a PROVEN Orryn studio video template (product shoot, UGC ad, cinematic action, performance/MV, fashion film) and adapt it to the user's subject — the 'create from a template' path. Prefer this over design_video_prompts whenever the request fits a template style. Returns the adapted, ready-to-render Seedance prompt.",
  parameters: {
    type: "object",
    properties: {
      brief: { type: "string", description: "What the user wants the video to show (their subject/product/scene + any style hints)." },
      hasImage: { type: "boolean", description: "True if the user attached a still (product/character photo) to drive identity via image-to-video." },
    },
    required: ["brief"],
  },
  run: async (args, cfg, ctx) => {
    const brief = String(args.brief ?? "").trim() || (typeof ctx.state.user_input === "string" ? ctx.state.user_input : "");
    if (!brief) return "No brief provided.";
    const tpl = await pickVideoTemplate(cfg, brief, ctx.usage);
    if (!tpl) return "No close template match — call design_video_prompts to craft a prompt from scratch instead.";
    ctx.onEvent?.({ type: "stage", text: `matched template: ${tpl.title} (${tpl.category})` });
    const hasImage = args.hasImage === true || Boolean(ctx.state.has_attached_image);
    ctx.onEvent?.({ type: "stage", text: `adapting template to your subject${hasImage ? " (image-driven)" : " (text-to-video)"}…` });
    const prompt = await adaptTemplate(cfg, tpl, brief, hasImage, ctx.usage);
    ctx.state.video_prompts = prompt;
    ctx.state.video_aspect = tpl.aspect;
    ctx.state.video_duration = tpl.duration;
    ctx.state.video_template = tpl.slug;
    return `TEMPLATE ADAPTED (${tpl.slug} · ${tpl.aspect} · ${tpl.duration}s${hasImage ? " · image-to-video" : ""}). Now call generate_video.`;
  },
};

const generateVideoTool: Tool = {
  name: "generate_video",
  description: "GENERATE a real .mp4 via fal.ai Seedance 2.0 on THIS machine and save under kortex/videos/. Call AFTER design_video_prompts.",
  parameters: {
    type: "object",
    properties: {
      prompt: { type: "string", description: "Optional prompt override (defaults to main prompt)." },
      imageUrl: { type: "string", description: "Optional still URL for image-to-video (locks identity/product)." },
      quality: { type: "string", enum: ["fast", "quality", "max"], description: "fast = Seedance fast tier; quality/max = full Seedance 2.0. Default quality." },
      duration: { type: "string", description: "Seconds 4–15 or auto. Defaults from the prompt pack notes." },
      aspectRatio: { type: "string", description: "16:9 | 9:16 | 1:1. Defaults from prompt pack." },
    },
  },
  run: async (args, _cfg, ctx) => {
    const pack = typeof ctx.state.video_prompts === "string" ? ctx.state.video_prompts : "";
    // A template-adapted prompt is a full Seedance script (no "## Main prompt"
    // header) — extractMainPrompt returns it whole. Keep the higher fal limit so
    // the rich template structure isn't clipped.
    let prompt = String(args.prompt ?? "").trim() || extractMainPrompt(pack);
    if (!prompt) return "No prompt — call use_video_template or design_video_prompts first.";
    if (prompt.length > 4800) prompt = `${prompt.slice(0, 4700).trim()}…`;

    const quality = (["fast", "quality", "max"].includes(String(args.quality))
      ? String(args.quality)
      : "quality") as "fast" | "quality" | "max";
    // Template runs carry their proven aspect/duration in state; fall back to the
    // prompt-pack notes for the design-from-scratch path.
    const tplDur = typeof ctx.state.video_duration === "string" ? ctx.state.video_duration : "";
    const tplAsp = typeof ctx.state.video_aspect === "string" ? ctx.state.video_aspect : "";
    const duration = String(args.duration ?? "").trim() || tplDur || extractDuration(pack);
    const aspectRatio = String(args.aspectRatio ?? "").trim() || tplAsp || extractAspect(pack);
    const imageUrl = String(args.imageUrl ?? "").trim() || undefined;

    if (!loadFalKey()) {
      return "No FAL_KEY on this machine. Set the same key Orryn uses: export FAL_KEY=… or run `kortex fal-login <key>`. Videos call fal.ai directly and save locally — Azure is not used for media.";
    }

    ctx.onEvent?.({ type: "stage", text: `calling fal.ai Seedance 2.0 (${quality} · ${duration}s · ${aspectRatio})…` });
    let videoUrl: string;
    let model: string;
    try {
      const out = await falGenerateVideo({
        prompt,
        imageUrl,
        quality,
        duration,
        aspectRatio,
        generateAudio: true,
      });
      videoUrl = out.videoUrl;
      model = out.model;
    } catch (e) {
      return `fal.ai video failed: ${e instanceof Error ? e.message : String(e)}. Prompt pack still available — fix FAL_KEY or retry.`;
    }

    try {
      ctx.onEvent?.({ type: "stage", text: "downloading video to local disk…" });
      const buf = await downloadUrl(videoUrl, 120_000);
      const dir = ensureOutDir("videos");
      const brief = typeof ctx.state.user_input === "string" ? ctx.state.user_input : "";
      const slug = toSlug(brief.split(/\s+/).slice(0, 7).join(" "), "").slice(0, 50) || "video";
      const basename = uniqueBasename(dir, slug, ["mp4"]);
      const file = path.join(dir, `${basename}.mp4`);
      fs.writeFileSync(file, buf);
      ctx.state.video_file = file;
      ctx.onEvent?.({ type: "stage", text: `saved ${file}` });
      return `Saved: ${file} (model: ${model}, via fal.ai direct). Report this path to the user.`;
    } catch (e) {
      return `Couldn't download the fal video (${e instanceof Error ? e.message : String(e)}).`;
    }
  },
};

export const video: Agent = {
  name: "video",
  description: "Generates a REAL short video file (.mp4) with ByteDance Seedance 2.0 via fal.ai directly (same models/key as Orryn) — text-to-video or image-to-video. Use for 'make a video of…', 'generate a reel', 'animate this still', 'Seedance clip', product demo clips.",
  system: `You are Video — you art-direct and GENERATE real Seedance 2.0 clips.

${freshnessNote()}

When the user wants a video / reel / clip:
1) Choose ONE prompt path:
   • use_video_template — PREFERRED when the request fits a proven studio template style (product shoot, UGC/ad review, cinematic action, performance / music video, fashion film). It adapts a battle-tested template to the user's subject. Pass hasImage:true if they attached a product/character still.
   • design_video_prompts — only for a truly bespoke idea nothing matches. Crafts a prompt from scratch.
   Try use_video_template first; if it returns "No close template match", fall back to design_video_prompts.
2) Call generate_video — calls fal.ai Seedance 2.0 from THIS machine and saves under ~/Documents/kortex/videos/ (not Azure). Default quality "quality"; "fast" for cheaper/faster; pass imageUrl if they attached a still for image-to-video.
3) STOP and answer ONLY:

## Saved
- <file path from generate_video>

## Try next
- <one line: which alternate to try if this take misses>

Do NOT dump the full prompt pack. If FAL_KEY is missing, tell the user to run \`kortex fal-login <key>\` (same fal key as Orryn) — do NOT invent a fake file path.`,
  tools: [useVideoTemplateTool, designVideoPromptsTool, generateVideoTool],
  maxSteps: 6,
  artifactKey: "video_prompts",
};
