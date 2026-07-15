/**
 * Direct fal.ai client for Kortex — images/videos generate on fal and save
 * LOCALLY under ~/Documents/kortex/{images,videos}. No Azure upload for media.
 *
 * Key resolution (first match):
 *   1. process.env.FAL_KEY or KORTEX_FAL_KEY
 *   2. ~/.kortex/config.json → "falKey"
 *   3. local divijstudio/Mindbase .env FAL_KEY (same machine as Orryn)
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const OWN_CONFIG = path.join(os.homedir(), ".kortex", "config.json");

const REALISM_CORE =
  "RAW photo, photorealistic, unretouched, shot on Canon EOS R5 85mm f/1.8 lens, ISO 400 film grain, natural soft light, shallow depth of field, Kodak Portra 400 color science, 8K UHD";

const VIDEO_REALISM =
  "photorealistic, natural fabric movement, realistic physics, 35mm film grain, natural lighting, Kodak Portra color science";

const NON_PHOTOREAL =
  /\b(anime|manga|cartoon|illustration|painting|sketch|3d render|cgi|pixar|ghibli|watercolor|pixel art)\b/i;

export function loadFalKey(): string | null {
  const env = (process.env.FAL_KEY || process.env.KORTEX_FAL_KEY || "").trim();
  if (env) return env;
  try {
    const j = JSON.parse(fs.readFileSync(OWN_CONFIG, "utf8")) as { falKey?: string };
    if (typeof j.falKey === "string" && j.falKey.trim()) return j.falKey.trim();
  } catch { /* none */ }
  // Same machine as Orryn/divijstudio — reuse local .env FAL_KEY without typing it twice.
  for (const envPath of [
    path.join(os.homedir(), "Documents", "GitHub", "divijstudio", ".env"),
    path.join(os.homedir(), "Documents", "GitHub", "Mindbase", ".env"),
  ]) {
    try {
      const raw = fs.readFileSync(envPath, "utf8");
      const m = raw.match(/^\s*FAL_KEY\s*=\s*(.+)\s*$/m);
      if (m) {
        const v = m[1].trim().replace(/^["']|["']$/g, "");
        if (v) return v;
      }
    } catch { /* skip */ }
  }
  return null;
}

export function saveFalKey(falKey: string): string {
  fs.mkdirSync(path.dirname(OWN_CONFIG), { recursive: true });
  let prev: Record<string, unknown> = {};
  try {
    prev = JSON.parse(fs.readFileSync(OWN_CONFIG, "utf8")) as Record<string, unknown>;
  } catch { /* fresh */ }
  fs.writeFileSync(OWN_CONFIG, JSON.stringify({ ...prev, falKey: falKey.trim() }, null, 2));
  return OWN_CONFIG;
}

function withImageRealism(prompt: string): string {
  if (NON_PHOTOREAL.test(prompt)) return prompt;
  return `${REALISM_CORE}, ${prompt}`;
}

function withVideoRealism(prompt: string): string {
  if (NON_PHOTOREAL.test(prompt)) return prompt;
  return `${VIDEO_REALISM}, ${prompt}`;
}

async function falRun(
  modelId: string,
  input: Record<string, unknown>,
  falKey: string,
  timeoutMs: number,
): Promise<Record<string, unknown>> {
  const res = await fetch(`https://fal.run/${modelId}`, {
    method: "POST",
    headers: {
      Authorization: `Key ${falKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  let body: Record<string, unknown> = {};
  try {
    body = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error(`fal ${modelId} returned non-JSON (${res.status}): ${text.slice(0, 200)}`);
  }
  if (!res.ok) {
    const detail =
      typeof body.detail === "string"
        ? body.detail
        : typeof (body as { error?: string }).error === "string"
          ? (body as { error: string }).error
          : text.slice(0, 300);
    throw new Error(`fal ${modelId} HTTP ${res.status}: ${detail}`);
  }
  return body;
}

function pickImageUrl(data: Record<string, unknown>): string | null {
  const images = data.images as Array<{ url?: string }> | undefined;
  if (Array.isArray(images) && images[0]?.url) return images[0].url;
  if (typeof data.image === "object" && data.image && typeof (data.image as { url?: string }).url === "string") {
    return (data.image as { url: string }).url;
  }
  return null;
}

function pickVideoUrl(data: Record<string, unknown>): string | null {
  const video = data.video as { url?: string } | undefined;
  if (video?.url) return video.url;
  if (typeof data.video_url === "string") return data.video_url;
  return null;
}

export async function falGenerateImage(opts: {
  prompt: string;
  quality?: "fast" | "quality" | "max";
  aspectRatio?: string;
  /** Reference photo URLs / data-URIs — when present, runs the nano-banana-pro
   * EDIT model so identity-lock templates (3D figurine of ME, etc.) preserve the
   * real person from the reference instead of inventing a generic face. */
  refImages?: string[];
}): Promise<{ imageUrl: string; model: string }> {
  const falKey = loadFalKey();
  if (!falKey) {
    throw new Error(
      "No FAL_KEY. Set FAL_KEY in the environment, or run: kortex fal-login <your-fal-key> (same key Orryn uses).",
    );
  }
  const quality = opts.quality ?? "quality";
  const refs = (opts.refImages ?? []).filter(Boolean).slice(0, 4);
  const resolution = quality === "max" ? "2K" : "1K";
  const aspect_ratio = opts.aspectRatio || "1:1";
  // With reference images → edit model (identity lock); without → text-to-image.
  const model = refs.length ? "fal-ai/nano-banana-pro/edit" : "fal-ai/nano-banana-2";
  const input: Record<string, unknown> = {
    prompt: withImageRealism(opts.prompt).slice(0, 4000),
    aspect_ratio,
    num_images: 1,
    output_format: "png",
    resolution,
  };
  if (refs.length) input.image_urls = refs;
  const data = await falRun(model, input, falKey, 120_000);
  const imageUrl = pickImageUrl(data);
  if (!imageUrl) throw new Error(`fal ${model} returned no image URL`);
  return { imageUrl, model };
}

export async function falGenerateVideo(opts: {
  prompt: string;
  imageUrl?: string;
  quality?: "fast" | "quality" | "max";
  duration?: string;
  aspectRatio?: string;
  generateAudio?: boolean;
}): Promise<{ videoUrl: string; model: string }> {
  const falKey = loadFalKey();
  if (!falKey) {
    throw new Error(
      "No FAL_KEY. Set FAL_KEY in the environment, or run: kortex fal-login <your-fal-key> (same key Orryn uses).",
    );
  }
  const tier = opts.quality ?? "quality";
  const hasImage = Boolean(opts.imageUrl);
  const useFast = tier === "fast";
  const model = hasImage
    ? useFast
      ? "bytedance/seedance-2.0/fast/image-to-video"
      : "bytedance/seedance-2.0/image-to-video"
    : useFast
      ? "bytedance/seedance-2.0/fast/text-to-video"
      : "bytedance/seedance-2.0/text-to-video";

  const duration = opts.duration && /^(auto|[4-9]|1[0-5])$/.test(opts.duration) ? opts.duration : "8";
  const resolution = tier === "max" ? "1080p" : "720p";
  const aspect_ratio = opts.aspectRatio || "16:9";

  const input: Record<string, unknown> = {
    // Seedance 2.0 accepts long, richly-structured prompts (Orryn's studio
    // templates run ~2700+ chars on the same models) — cap generously so
    // template-quality prompts aren't clipped mid-structure.
    prompt: withVideoRealism(opts.prompt).slice(0, 5000),
    resolution,
    duration,
    aspect_ratio,
    generate_audio: opts.generateAudio !== false,
  };
  if (hasImage) {
    input.image_url = opts.imageUrl;
    input.image_urls = [opts.imageUrl];
  }

  const data = await falRun(model, input, falKey, 280_000);
  const videoUrl = pickVideoUrl(data);
  if (!videoUrl) throw new Error("fal Seedance 2.0 returned no video URL");
  return { videoUrl, model };
}

/** Download a remote media URL to a Buffer. */
export async function downloadUrl(url: string, timeoutMs = 120_000): Promise<Buffer> {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`download failed HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}
