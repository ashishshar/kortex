import fs from "node:fs";
import path from "node:path";
import type { Agent } from "../agent.js";
import type { Tool } from "../tools.js";
import { robustWriteGeneric, type PipelineSpec } from "../generic-pipeline.js";
import { loadBase, pickCategory, cardReference } from "../cardlib.js";
import { toSlug, uniqueBasename } from "../export.js";
import { falGenerateImage, downloadUrl, loadFalKey } from "../fal.js";
import { ensureOutDir } from "../outdir.js";
import { pickCreativeRefs } from "../creative-refs.js";
import { chat } from "../gateway.js";
import {
  imageTemplateIndex,
  getImageTemplate,
  keywordMatchImageTemplate,
  type ImageTemplate,
} from "../image-templates.js";

/**
 * image — art-direct prompt pack, then call fal.ai DIRECTLY (nano-banana-2)
 * and save the PNG under ~/Documents/kortex/images/. No Azure media storage.
 */

const SPEC: PipelineSpec = {
  noun: "image prompt pack",
  referenceNote: "image-prompt craft — shot language, lighting/composition vocabulary, failure modes",
  writerSystem: `<role>You are a senior art director who writes image-generation prompts that get the intended shot on the FIRST try. From the brief, produce an IMAGE PROMPT PACK.</role>

<rules>
<craft>
- MAIN PROMPT: one dense paragraph in the proven order — subject (specific, concrete) → setting/context → composition & camera (framing, angle, lens feel) → lighting (named quality: golden hour, softbox, hard rim…) → style/medium (photography type, illustration style, render engine feel) → mood/palette. Concrete nouns and named styles beat vague adjectives ("cluttered oak desk at golden hour" not "nice desk")
- ALTERNATES: 2 genuinely DIFFERENT creative directions (not rewordings) — e.g. a different composition, era, medium, or emotional angle on the same brief
- NEGATIVE PROMPT: what to exclude for THIS shot (artifacts, styles, objects that would ruin it) — specific, not a generic boilerplate dump
- NOTES: aspect ratio recommendation + 1-2 named style references (photographer/illustrator/film) that anchor the look
- Match the category card's genre mechanics (product shot vs illustration vs photoreal scene demand different vocabularies)
</craft>
<hard_rules>
- NEVER include real living people's names for photoreal generation, brand logos, or watermark/artist-mimicry instructions ("in the style of [living artist]" is out; broad movements/eras are fine)
- No meta-commentary or "here's your prompt" — just the pack
</hard_rules>
</rules>

<output_format note="EXACTLY this structure">
## Main prompt
<the prompt>

## Alternates
1. <alternate direction 1>
2. <alternate direction 2>

## Negative prompt
<what to exclude>

## Notes
- Aspect ratio: <ratio + why>
- Style anchors: <1-2 named references>
</output_format>`,
  validatorRole: "Now check an IMAGE PROMPT PACK as a demanding art director who has seen a thousand mushy AI images.",
  validatorCriteria: `- the main prompt follows subject → setting → composition/camera → lighting → style → mood order, with CONCRETE specifics (a named lighting quality, a real composition choice) — reject vague adjective soup
- it could ONLY produce this brief's image, not a hundred similar ones (swap test)
- the 2 alternates are genuinely different creative directions, not rewordings
- the negative prompt is specific to this shot, not generic boilerplate
- notes give an aspect ratio with a reason and 1-2 legitimate style anchors (no living-artist mimicry, no real people, no logos)
- exact section structure (## Main prompt / ## Alternates / ## Negative prompt / ## Notes)`,
  polishSystem: `<role>You are an art director doing a FINAL pass on an image prompt pack. Sharpen every vague word into a concrete visual choice.</role>
<rules>
- Replace weak adjectives with named, specific visual language; cut redundancy
- Do NOT change the creative direction, add people/logos/living-artist mimicry, or break the section structure
</rules>
<output_format>Output ONLY the polished pack, nothing else.</output_format>`,
  writerMaxTokens: 900,
};

const writePromptsTool: Tool = {
  name: "design_image_prompts",
  description: "Design the image prompt pack (main prompt + 2 alternates + negative prompt + notes) for the brief. Runs an internal write→validate retry loop. Returns the finished pack.",
  parameters: { type: "object", properties: { brief: { type: "string", description: "What image the user wants, incl. any style/usage hints." } }, required: ["brief"] },
  run: async (args, cfg, ctx) => {
    const brief = String(args.brief ?? "").trim() || (typeof ctx.state.user_input === "string" ? ctx.state.user_input : "");
    if (!brief) return "No brief provided.";
    const category = await pickCategory(cfg, "image", brief, ctx.usage);
    ctx.onEvent?.({ type: "stage", text: `matched image type: ${category ? category.name.replace(/^image-cat-/, "") : "general"}` });
    const creative = pickCreativeRefs("image", brief, {
      categoryHint: category?.name,
      limit: 2,
    });
    if (creative.packs.length) ctx.onEvent?.({ type: "stage", text: creative.label });
    const reference = [cardReference(loadBase("image"), category), creative.blurb].filter(Boolean).join("\n\n---\n\n");
    const pack = await robustWriteGeneric(SPEC, cfg, brief, "", reference, ctx);
    ctx.state.image_prompts = pack;
    return `PACK WRITTEN. It's saved and shown to the user automatically — now give ONE line of advice on which prompt to try first and what to tweak if the first render misses.\n\n${pack}`;
  },
};

/** Extract the "## Main prompt" section's body from the written pack. */
function extractMainPrompt(pack: string): string {
  const m = pack.match(/## Main prompt\s*\n([\s\S]*?)(?=\n## |$)/);
  return (m ? m[1] : pack).trim();
}

/** LLM picks the closest Orryn image-effect template; keyword fallback; null if
 * nothing fits (agent then designs from scratch). */
async function pickImageTemplate(cfg: import("../config.js").KortexConfig, brief: string, usage: import("../gateway.js").Usage): Promise<ImageTemplate | null> {
  try {
    const msg = await chat(cfg, {
      messages: [
        { role: "system", content: "You match a user's image request to the single closest template from a fixed list, or say NONE if none is a good fit. Reply with ONLY the template slug, or NONE." },
        { role: "user", content: `Templates:\n${imageTemplateIndex()}\n\nUser wants: ${brief.slice(0, 400)}\n\nClosest template slug (or NONE):` },
      ],
      maxTokens: 24,
      temperature: 0,
    }, usage);
    const raw = (typeof msg?.content === "string" ? msg.content : "").trim().toLowerCase().replace(/[^a-z0-9-]/g, "");
    if (raw && raw !== "none") {
      const hit = getImageTemplate(raw);
      if (hit) return hit;
    }
  } catch { /* fall through */ }
  return keywordMatchImageTemplate(brief);
}

/** Rewrite a template's SUBJECT/SCENE to the user's brief while keeping the
 * proven scaffold (ENGINE/ASPECT header, identity-lock block, lighting, camera,
 * hard locks, negative). If the effect wants a reference photo but the user gave
 * none, converts the identity-lock into a described subject + text-to-image. */
async function adaptImageTemplate(cfg: import("../config.js").KortexConfig, tpl: ImageTemplate, brief: string, hasRef: boolean, usage: import("../gateway.js").Usage): Promise<string> {
  const sys = `<role>You adapt a PROVEN image-effect template to a new subject/request. The template's structure is battle-tested — preserve it; only swap the specifics.</role>
<rules>
- KEEP the [ENGINE:]/[ASPECT:] header, the section labels, the camera/lens spec, lighting design, color palette, HARD LOCKS, and NEGATIVE block.
- REPLACE only the subject/scene/wardrobe/quote specifics so it depicts what the USER asked for.
- ${hasRef ? "The user attached a reference photo — KEEP the [REF_IMAGE — IDENTITY LOCK] block so their real face/identity is preserved." : "The user attached NO reference photo — rewrite the [REF_IMAGE — IDENTITY LOCK] block into a vivid full DESCRIPTION of the subject (so it works as text-to-image), and change [ENGINE: …/edit] to [ENGINE: fal-ai/nano-banana-2] (plain generation)."}
- Keep it roughly the SAME LENGTH as the template — do not pad. Fix the SEED line to "SEED: __RANDOM_SEED__".
- Never invent a real brand logo or a living celebrity's likeness unless the template is explicitly that effect and the user asked.
</rules>
<output_format>Output ONLY the adapted prompt — no preamble.</output_format>`;
  const user = `<template>\n${tpl.prompt}\n</template>\n\n<user_request>${brief.slice(0, 600)}</user_request>\n\nAdapt the template. Output ONLY the adapted prompt.`;
  const msg = await chat(cfg, { messages: [{ role: "system", content: sys }, { role: "user", content: user }], maxTokens: 1600, temperature: 0.5 }, usage);
  let out = (typeof msg?.content === "string" ? msg.content : "").trim();
  if (!/\[ENGINE:/i.test(out) || out.length < 300) out = tpl.prompt; // safety: fall back to the raw template
  return out;
}

const useImageTemplateTool: Tool = {
  name: "use_image_template",
  description: "Start from a PROVEN Orryn viral image-effect template (3D figurine, Ghibli portrait, saree/bridal, movie poster, Y2K party, landmark travel, couple/family, old-Hollywood, quote post…) and adapt it to the user's subject — the 'create from a template' path. Prefer this whenever the request fits a template effect. Many effects lock onto a REFERENCE PHOTO the user attached. Returns the adapted, ready-to-render prompt.",
  parameters: {
    type: "object",
    properties: {
      brief: { type: "string", description: "What the user wants (their subject + which effect/style)." },
    },
    required: ["brief"],
  },
  run: async (args, cfg, ctx) => {
    const brief = String(args.brief ?? "").trim() || (typeof ctx.state.user_input === "string" ? ctx.state.user_input : "");
    if (!brief) return "No brief provided.";
    const tpl = await pickImageTemplate(cfg, brief, ctx.usage);
    if (!tpl) return "No close template match — call design_image_prompts to craft a prompt from scratch instead.";
    ctx.onEvent?.({ type: "stage", text: `matched image template: ${tpl.title}` });
    const hasRef = Boolean(ctx.state.attached_image_dataurl);
    ctx.onEvent?.({ type: "stage", text: `adapting template${hasRef ? " (locked to your photo)" : " (no photo — text-to-image)"}…` });
    const prompt = await adaptImageTemplate(cfg, tpl, brief, hasRef, ctx.usage);
    ctx.state.image_prompts = `## Main prompt\n${prompt}`;
    ctx.state.image_aspect = tpl.aspect;
    ctx.state.image_template = tpl.slug;
    const note = tpl.refImages > 0 && !hasRef
      ? ` NOTE: this effect looks best locked to a real photo — the user can attach one (e.g. their face) to make it truly THEM; without it, it renders a described subject.`
      : "";
    return `TEMPLATE ADAPTED (${tpl.slug} · ${tpl.aspect}${hasRef ? " · identity-locked to attached photo" : ""}). Now call generate_image.${note}`;
  },
};

const generateImageTool: Tool = {
  name: "generate_image",
  description: "GENERATE a real image via fal.ai nano-banana-2 on THIS machine and save a .png under kortex/images/. Call AFTER design_image_prompts.",
  parameters: {
    type: "object",
    properties: {
      prompt: { type: "string", description: "Optional — a specific prompt to render (e.g. one of the alternates). Defaults to the main prompt from the pack." },
      quality: { type: "string", enum: ["fast", "quality", "max"], description: "Render quality. Default 'quality' (nano-banana-2 1K); 'max' = 2K." },
    },
  },
  run: async (args, _cfg, ctx) => {
    const pack = typeof ctx.state.image_prompts === "string" ? ctx.state.image_prompts : "";
    let prompt = String(args.prompt ?? "").trim() || extractMainPrompt(pack);
    if (!prompt) return "No prompt available — call use_image_template or design_image_prompts first.";
    // Template prompts are richer than a design-pack paragraph — keep more of them.
    if (prompt.length > 4000) prompt = `${prompt.slice(0, 3900).trim()}…`;
    const quality = (["fast", "quality", "max"].includes(String(args.quality)) ? String(args.quality) : "quality") as
      "fast" | "quality" | "max";
    // An attached photo → identity-lock edit (nano-banana-pro/edit); the template
    // path also carries its proven aspect ratio.
    const refUrl = typeof ctx.state.attached_image_dataurl === "string" ? ctx.state.attached_image_dataurl : "";
    const refImages = refUrl && /\[REF_IMAGE|IDENTITY LOCK|nano-banana-pro\/edit/i.test(prompt) ? [refUrl] : undefined;
    const aspectRatio = typeof ctx.state.image_aspect === "string" ? ctx.state.image_aspect : undefined;

    if (!loadFalKey()) {
      return "No FAL_KEY on this machine. Set the same key Orryn uses: export FAL_KEY=… or run `kortex fal-login <key>`. Images call fal.ai directly and save locally — Azure is not used for media.";
    }

    ctx.onEvent?.({ type: "stage", text: `calling fal.ai (${refImages ? "nano-banana-pro edit · identity-locked" : "nano-banana-2"} · ${quality})…` });
    let imageUrl: string;
    let model: string;
    try {
      const out = await falGenerateImage({ prompt, quality, aspectRatio, refImages });
      imageUrl = out.imageUrl;
      model = out.model;
    } catch (e) {
      return `fal.ai image failed: ${e instanceof Error ? e.message : String(e)}. Prompt pack is still available — fix FAL_KEY or retry.`;
    }

    try {
      ctx.onEvent?.({ type: "stage", text: "downloading image to local disk…" });
      const buf = await downloadUrl(imageUrl, 60_000);
      const dir = ensureOutDir("images");
      const brief = typeof ctx.state.user_input === "string" ? ctx.state.user_input : "";
      const slug = toSlug(brief.split(/\s+/).slice(0, 7).join(" "), "").slice(0, 50) || "image";
      const basename = uniqueBasename(dir, slug, ["png"]);
      const file = path.join(dir, `${basename}.png`);
      fs.writeFileSync(file, buf);
      ctx.state.image_file = file;
      ctx.onEvent?.({ type: "stage", text: `saved ${file}` });
      return `Saved: ${file} (model: ${model}, via fal.ai direct). Report this path to the user.`;
    } catch (e) {
      return `Couldn't download the fal image (${e instanceof Error ? e.message : String(e)}).`;
    }
  },
};

export const image: Agent = {
  name: "image",
  description: "Generates a REAL image file (not just a prompt) from a brief, using an art-directed prompt pack under the hood: a main prompt, 2 alternate creative directions, a negative prompt, and aspect-ratio/style notes. Use for 'generate an image of…', 'design a visual/thumbnail/product shot/logo concept', 'make me a picture of…', or any text-to-image request.",
  system: `You are Image, an agent that art-directs and GENERATES real images.

When the user describes an image they want:

1) Choose ONE prompt path:
   • use_image_template — PREFERRED when the request fits a proven viral effect (3D figurine, Ghibli/anime portrait, saree / bridal, 90s movie poster, Y2K party, landmark travel photo, couple/family portrait, old-Hollywood glamour, quote post…). Adapts a battle-tested template to the user's subject; if they attached a photo it locks their real identity.
   • design_image_prompts — only for a bespoke image no template fits. Crafts a prompt pack from scratch.
   Try use_image_template first; if it returns "No close template match", fall back to design_image_prompts.
2) Call generate_image — calls fal.ai from THIS machine and saves under ~/Documents/kortex/images/ (not Azure). It auto-uses the identity-edit model when the user attached a photo. Default quality "quality"; "max" for 2K.
3) Then STOP calling tools and write your FINAL answer, which must be ONLY:

## Saved
- <the file path returned by generate_image>

## Try next
- <one line: which alternate prompt to try if this render isn't quite right, and how>

Do NOT repeat the prompt pack itself — it's already saved and shown automatically. Always complete both tool calls. If FAL_KEY is missing, tell the user to run \`kortex fal-login <key>\` (same fal key as Orryn) — do NOT invent a fake file path.`,
  tools: [useImageTemplateTool, writePromptsTool, generateImageTool],
  maxSteps: 6,
  artifactKey: "image_prompts",
};
