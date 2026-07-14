/**
 * Shared fal.ai stills for landing pages + decks.
 * Generate → save locally → embed (base64 in HTML, file path in PPTX).
 */

import fs from "node:fs";
import path from "node:path";
import { falGenerateImage, downloadUrl, loadFalKey } from "./fal.js";
import { toSlug, uniqueBasename } from "./export.js";
import { ensureOutDir } from "./outdir.js";
import { readImageAsDataUrl } from "./read-file.js";

export type FalQuality = "fast" | "quality" | "max";

export async function generateAndSaveLocalPng(opts: {
  prompt: string;
  slug: string;
  quality?: FalQuality;
  aspectRatio?: string;
  /** Subfolder under kortex out dir. Default images. */
  folder?: string;
}): Promise<{ file: string; model: string } | null> {
  if (!loadFalKey()) return null;
  const prompt = opts.prompt.trim().slice(0, 2200);
  if (!prompt) return null;
  const quality = opts.quality ?? "quality";
  const aspectRatio = opts.aspectRatio ?? "16:9";
  const out = await falGenerateImage({ prompt, quality, aspectRatio });
  const buf = await downloadUrl(out.imageUrl, 60_000);
  const dir = ensureOutDir(opts.folder ?? "images");
  const slug = toSlug(opts.slug, "").slice(0, 48) || "fal-asset";
  const basename = uniqueBasename(dir, slug, ["png"]);
  const file = path.join(dir, `${basename}.png`);
  fs.writeFileSync(file, buf);
  return { file, model: out.model };
}

/** Deck marker: [[FAL_IMG:slot]] or [[FAL_IMG]] */
export const FAL_IMG_RE = /\[\[FAL_IMG(?::([a-zA-Z0-9_-]+))?\]\]/gi;

/** HTML placeholder: <img data-kortex-img="slot" …> */
export const KORTEX_IMG_RE = /<img\b[^>]*\bdata-kortex-img=["']([a-zA-Z0-9_-]+)["'][^>]*>/gi;

export function listFalImgSlots(md: string): string[] {
  const slots: string[] = [];
  const seen = new Set<string>();
  for (const m of md.matchAll(FAL_IMG_RE)) {
    const slot = (m[1] || "visual").toLowerCase();
    if (seen.has(slot)) continue;
    seen.add(slot);
    slots.push(slot);
  }
  return slots;
}

/** Build a photoreal product/marketing still prompt from brief + slide claim. */
export function falPromptForDeckSlide(brief: string, slot: string, claim: string): string {
  const product = brief.slice(0, 280).replace(/\s+/g, " ").trim();
  const beat = claim.slice(0, 200).replace(/\s+/g, " ").trim() || slot;
  return (
    `Marketing photography for a pitch-deck slide about "${beat}". ` +
    `Product/context: ${product || "SaaS product"}. ` +
    `Clean modern composition suitable for a 16:9 presentation half-slide, ` +
    `no readable fake UI text, no logos, no watermarks, no celebrity faces.`
  );
}

export function falPromptForLandingSlot(brief: string, slot: string, alt?: string): string {
  const product = brief.slice(0, 320).replace(/\s+/g, " ").trim();
  const kind =
    slot === "hero"
      ? "wide hero banner"
      : slot.startsWith("feature")
        ? "feature section supporting still"
        : "landing-page supporting still";
  const hint = (alt || slot).slice(0, 160);
  return (
    `${kind} for a product landing page. Product: ${product || "modern software product"}. ` +
    `Scene idea: ${hint}. Photoreal, premium brand photography, no logos, ` +
    `no fake UI with readable gibberish text, no watermarks.`
  );
}

/**
 * Resolve [[FAL_IMG:slot]] in deck markdown → absolute paths via [[LOCAL_IMG:/abs/path]].
 * Skips quietly if no FAL_KEY.
 */
export async function resolveFalImgsInDeckMarkdown(
  md: string,
  brief: string,
  onStage?: (t: string) => void,
): Promise<{ md: string; files: string[] }> {
  const slots = listFalImgSlots(md);
  if (!slots.length) return { md, files: [] };
  if (!loadFalKey()) {
    onStage?.("fal images skipped — no FAL_KEY (kortex fal-login)");
    return { md: md.replace(FAL_IMG_RE, "").replace(/\n-\s*\n/g, "\n"), files: [] };
  }

  const files: string[] = [];
  let out = md;
  for (const slot of slots) {
    // Nearest slide heading / claim for this marker
    const idx = out.search(new RegExp(`\\[\\[FAL_IMG(?::${slot})?\\]\\]`, "i"));
    const window = idx >= 0 ? out.slice(Math.max(0, idx - 500), idx) : "";
    const heading = window.match(/## Slide[^\n]*\n([^\n]+)/i)?.[1]?.trim() ?? slot;
    const prompt = falPromptForDeckSlide(brief, slot, heading);
    onStage?.(`fal image for slide · ${slot}…`);
    try {
      const saved = await generateAndSaveLocalPng({
        prompt,
        slug: `deck-${slot}-${heading}`,
        aspectRatio: "16:9",
        quality: "quality",
        folder: "images",
      });
      if (!saved) continue;
      files.push(saved.file);
      out = out.replace(
        new RegExp(`\\[\\[FAL_IMG(?::${slot})?\\]\\]`, "gi"),
        `[[LOCAL_IMG:${saved.file}]]`,
      );
    } catch (e) {
      onStage?.(`fal ${slot} failed — ${e instanceof Error ? e.message : "error"}`);
      out = out.replace(new RegExp(`\\[\\[FAL_IMG(?::${slot})?\\]\\]`, "gi"), "");
    }
  }
  return { md: out, files };
}

/**
 * If deck has visual slides but zero site/fal markers and we have FAL_KEY,
 * inject up to 2 FAL_IMG markers on the first split/photo-band slides.
 */
export function injectFalMarkersIfNoVisuals(md: string, max = 2): string {
  if (/\[\[SITE_SHOT/i.test(md) || /\[\[FAL_IMG/i.test(md) || /\[\[LOCAL_IMG:/i.test(md)) {
    return md;
  }
  if (!loadFalKey()) return md;
  const blocks = md.split(/\n(?=## Slide )/);
  let injected = 0;
  const next = blocks.map((block) => {
    if (injected >= max) return block;
    if (!/—\s*(split|photo-band)\b/i.test(block)) return block;
    injected++;
    const slot = injected === 1 ? "product" : "vision";
    return `${block.trimEnd()}\n- [[FAL_IMG:${slot}]]\n`;
  });
  return next.join("\n");
}

/**
 * Fill <img data-kortex-img="slot"> with fal stills.
 * Default: relative file paths (../images/…) so large pages don't embed 3–6MB of
 * base64 (browsers often fail to decode past the first 1–2 data: images).
 * Pass embed: "data" only when you truly need a single self-contained file.
 */
export async function fillFalImagesInHtml(
  html: string,
  brief: string,
  onStage?: (t: string) => void,
  opts?: { maxImages?: number; htmlDir?: string; embed?: "file" | "data" },
): Promise<{ html: string; files: string[] }> {
  if (!loadFalKey()) {
    onStage?.("landing fal images skipped — no FAL_KEY");
    return { html, files: [] };
  }

  const maxImages = Math.min(Math.max(opts?.maxImages ?? 6, 1), 8);
  const embed = opts?.embed ?? (opts?.htmlDir ? "file" : "data");
  const htmlDir = opts?.htmlDir ? path.resolve(opts.htmlDir) : "";

  let page = html;
  const slots: string[] = [];
  const seen = new Set<string>();
  for (const m of page.matchAll(KORTEX_IMG_RE)) {
    const s = m[1].toLowerCase();
    if (seen.has(s)) continue;
    seen.add(s);
    slots.push(s);
  }

  if (slots.length === 0) {
    // Auto-inject a hero still so every page gets at least one real image.
    const inject =
      `<figure class="kortex-hero-media" style="margin:0 0 2rem;border-radius:var(--radius,12px);overflow:hidden">` +
      `<img data-kortex-img="hero" alt="Product visual" width="1200" height="675" style="display:block;width:100%;height:auto" />` +
      `</figure>`;
    if (/<main[^>]*>/i.test(page)) {
      page = page.replace(/<main[^>]*>/i, (m) => `${m}\n${inject}\n`);
    } else if (/<body[^>]*>/i.test(page)) {
      page = page.replace(/<body[^>]*>/i, (m) => `${m}\n${inject}\n`);
    } else {
      page = inject + page;
    }
    slots.push("hero");
  }

  // Prefer hero first, then feature1…N — fill every planned slot up to maxImages.
  slots.sort((a, b) => {
    const rank = (s: string) => {
      if (s === "hero") return 0;
      const m = /^feature(\d+)$/.exec(s);
      return m ? Number(m[1]) : 50;
    };
    return rank(a) - rank(b);
  });

  const files: string[] = [];
  for (const slot of slots.slice(0, maxImages)) {
    const tagMatch = page.match(
      new RegExp(`<img\\b[^>]*\\bdata-kortex-img=["']${slot}["'][^>]*>`, "i"),
    );
    const altMatch = tagMatch?.[0]?.match(/\balt=["']([^"']*)["']/i);
    const aspect = slot === "hero" ? "16:9" : "4:3";
    onStage?.(`fal landing image · ${slot} (${files.length + 1}/${Math.min(slots.length, maxImages)})…`);
    try {
      const saved = await generateAndSaveLocalPng({
        prompt: falPromptForLandingSlot(brief, slot, altMatch?.[1]),
        slug: `page-${slot}`,
        aspectRatio: aspect,
        quality: "quality",
        folder: "images",
      });
      if (!saved) continue;
      files.push(saved.file);

      let src = "";
      if (embed === "file" && htmlDir) {
        src = path.relative(htmlDir, saved.file).split(path.sep).join("/");
      } else {
        const data = readImageAsDataUrl(saved.file);
        if (!data.ok || !data.dataUrl) continue;
        src = data.dataUrl;
      }
      if (!src) continue;

      page = page.replace(
        new RegExp(`<img\\b([^>]*\\bdata-kortex-img=["']${slot}["'][^>]*)>`, "i"),
        (_full, attrs: string) => {
          const cleaned = String(attrs)
            .replace(/\bsrc=["'][^"']*["']/gi, "")
            .replace(/\bdata-kortex-img=["'][^"']*["']/gi, "")
            .replace(/\/\s*$/, "") // don't leave a stray "/" before data-kortex-src
            .trim();
          return `<img src="${src}" ${cleaned} data-kortex-src="fal" />`.replace(/\s+/g, " ");
        },
      );
    } catch (e) {
      onStage?.(`fal landing ${slot} failed — ${e instanceof Error ? e.message : "error"}`);
    }
  }
  // Remove leftover empty placeholders — browsers show a broken-image icon for <img> with no src.
  page = page.replace(/<img\b[^>]*\bdata-kortex-img=["'][^"']+["'][^>]*>/gi, "");
  page = page.replace(/<figure[^>]*>\s*<\/figure>/gi, "");
  return { html: sanitizeLandingHtml(page), files };
}

/**
 * Fix common LLM/pipeline CSS+HTML breakage before/after export.
 * - stray "/" before attributes on <img> (from self-closing attr capture)
 * - invalid font-weight 650 (not a valid CSS weight; use 600)
 * - overly tight display max-width 14ch on long webinar headlines
 */
export function sanitizeLandingHtml(html: string): string {
  let page = html;
  // <img … / data-kortex-src="fal" />  → attrs before slash
  page = page.replace(/<img\b([^>]*?)\s+\/\s+([a-zA-Z0-9:-]+=[^>]*)>/gi, (_m, before, after) => {
    return `<img ${String(before).trim()} ${String(after).trim()}>`.replace(/\s+/g, " ");
  });
  page = page.replace(/font-weight:\s*650\b/gi, "font-weight: 600");
  page = page.replace(/max-width:\s*14ch\b/gi, "max-width: 18ch");
  return page;
}
