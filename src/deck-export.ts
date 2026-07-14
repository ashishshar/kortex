import path from "node:path";
import fs from "node:fs";
import PptxGenJSImport from "pptxgenjs";
import { PDFDocument, StandardFonts, rgb, type RGB, pushGraphicsState, popGraphicsState, moveTo, lineTo, closePath, clip, endPath } from "pdf-lib";
import { toSlug, uniqueBasename, pdfSafe } from "./export.js";
import { FALLBACK_THEME, type DeckTheme } from "./deck-theme.js";
import { inferRoleFromPath, isUsableSiteShot, type SiteShotRole } from "./site-capture.js";

const PptxGenJS = PptxGenJSImport as unknown as new () => Presentation;
interface Presentation {
  defineLayout(opts: { name: string; width: number; height: number }): void;
  layout: string;
  ShapeType: Record<string, string>;
  addSlide(): PptxSlide;
  writeFile(opts: { fileName: string }): Promise<unknown>;
}
interface PptxSlide {
  background: { color: string };
  addText(text: unknown, opts: Record<string, unknown>): PptxSlide;
  addShape(type: string, opts: Record<string, unknown>): PptxSlide;
  addImage(opts: Record<string, unknown>): PptxSlide;
}

/**
 * Slide markdown → .pptx + .pdf.
 * Layouts: matrix | metrics | steps | split (+ title/content/two-column/quote/stat/section).
 * Colors/fonts come from DeckTheme (vision-extracted from screenshot refs) — not a fixed skin.
 */

export type SlideType =
  | "title" | "content" | "two-column" | "quote" | "stat" | "section"
  | "matrix" | "metrics" | "steps" | "split" | "photo-band";

export interface Slide {
  type: SlideType;
  heading: string;
  bullets: string[];
  rightBullets?: string[];
  sub?: string;
  /** Local image path for product/site screenshot (filled on export). */
  imagePath?: string;
  /** Which side the split bleed sits on (odd indices → left). */
  imageSide?: "left" | "right";
  /** Original [[SITE_SHOT:N]] index (for alternating layout). */
  shotIndex?: number;
}

const SLIDE_TYPES: SlideType[] = [
  "title", "content", "two-column", "quote", "stat", "section",
  "matrix", "metrics", "steps", "split", "photo-band",
];

/** Numeric [[SITE_SHOT:0]], semantic [[SITE_SHOT:brands]], fal [[FAL_IMG:slot]], or [[LOCAL_IMG:/abs/path]]. */
const SITE_SHOT_RE = /^\[\[SITE_SHOT(?::([a-zA-Z0-9_-]+))?\]\]$/i;
const FAL_IMG_MARKER_RE = /^\[\[FAL_IMG(?::([a-zA-Z0-9_-]+))?\]\]$/i;
const LOCAL_IMG_RE = /^\[\[LOCAL_IMG:(.+)\]\]$/i;

function takeSiteShotMarker(text: string): { imagePath: string; shotIndex?: number; shotKey?: string } | null {
  const raw = text.trim();
  const local = raw.match(LOCAL_IMG_RE);
  if (local) {
    const p = local[1].trim();
    if (p) return { imagePath: p };
  }
  const fal = raw.match(FAL_IMG_MARKER_RE);
  if (fal) {
    const slot = (fal[1] ?? "visual").toLowerCase();
    return { imagePath: `fal:${slot}` };
  }
  const shot = raw.match(SITE_SHOT_RE);
  if (!shot) return null;
  const token = (shot[1] ?? "0").toLowerCase();
  if (/^\d+$/.test(token)) {
    const shotIndex = Number(token) || 0;
    return { imagePath: `site:${shotIndex}`, shotIndex };
  }
  return { imagePath: `site:${token}`, shotKey: token };
}

/**
 * Writers often emit bare `[[SITE_SHOT:…]]` (no leading "- ").
 * Normalize to a bullet so parse + export actually bind the PNG.
 */
export function normalizeDeckMarkdown(md: string): string {
  return md
    .split("\n")
    .map((line) => {
      const t = line.trim();
      if (SITE_SHOT_RE.test(t) || FAL_IMG_MARKER_RE.test(t) || LOCAL_IMG_RE.test(t)) return `- ${t}`;
      return line;
    })
    .join("\n");
}

/** Parse `## Slide N — type\nheading\n- bullets…` (optional `---` splitter for two-column/split). */
export function parseSlideMarkdown(md: string): Slide[] {
  const blocks = normalizeDeckMarkdown(md).split(/\n(?=## Slide )/).map((b) => b.trim()).filter(Boolean);
  const slides: Slide[] = [];
  for (const block of blocks) {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    const header = lines.shift() ?? "";
    const typeMatch = header.match(/—\s*(\S+)/);
    const rawType = (typeMatch?.[1] ?? "content").toLowerCase();
    const type: SlideType = SLIDE_TYPES.includes(rawType as SlideType) ? (rawType as SlideType) : "content";
    const heading = lines.shift()?.replace(/^#+\s*/, "") ?? "";
    const bulletsAll = lines.filter((l) => l.startsWith("-") || l.startsWith("*")).map((l) => l.replace(/^[-*]\s*/, ""));
    const nonBullets = lines.filter((l) => !l.startsWith("-") && !l.startsWith("*") && l !== "---");

    if (type === "two-column" || type === "split") {
      const left: string[] = [];
      const right: string[] = [];
      let side: "l" | "r" = "l";
      let imagePath: string | undefined;
      let shotIndex: number | undefined;
      for (const l of lines) {
        if (l === "---") { side = "r"; continue; }
        const bare = takeSiteShotMarker(l.replace(/^[-*]\s*/, ""));
        if (bare && type === "split") {
          imagePath = bare.imagePath;
          shotIndex = bare.shotIndex;
          continue;
        }
        if (l.startsWith("-") || l.startsWith("*")) {
          (side === "l" ? left : right).push(l.replace(/^[-*]\s*/, ""));
        }
      }
      slides.push({
        type,
        heading,
        bullets: left,
        rightBullets: right.length ? right : undefined,
        imagePath,
        shotIndex,
        imageSide: shotIndex !== undefined && shotIndex % 2 === 1 ? "left" : "right",
      });
    } else if (type === "photo-band") {
      const bullets: string[] = [];
      let imagePath: string | undefined;
      let shotIndex: number | undefined;
      for (const l of lines) {
        const marker = takeSiteShotMarker(l.replace(/^[-*]\s*/, ""));
        if (marker) {
          imagePath = marker.imagePath;
          shotIndex = marker.shotIndex;
          continue;
        }
        if (l.startsWith("-") || l.startsWith("*")) bullets.push(l.replace(/^[-*]\s*/, ""));
      }
      slides.push({ type, heading, bullets, imagePath, shotIndex });
    } else if (type === "quote" || type === "stat") {
      slides.push({ type, heading, bullets: [], sub: nonBullets.join(" ").trim() || bulletsAll[0] || "" });
    } else {
      // content / title / etc. — allow a SITE_SHOT marker as bottom strip (close beat)
      const bullets: string[] = [];
      let imagePath: string | undefined;
      let shotIndex: number | undefined;
      for (const l of lines) {
        const marker = takeSiteShotMarker(l.replace(/^[-*]\s*/, ""));
        if (marker && (type === "content" || type === "title")) {
          imagePath = marker.imagePath;
          shotIndex = marker.shotIndex;
          continue;
        }
        if (l.startsWith("-") || l.startsWith("*")) bullets.push(l.replace(/^[-*]\s*/, ""));
      }
      slides.push({ type, heading, bullets, imagePath, shotIndex });
    }
  }
  return slides;
}

/**
 * Hard lint for deck markdown — catches metrics/stat overflow that paints as
 * illegible overlapping/"white" text. Returns an error string or null.
 *
 * metrics/stat big-number slot (left of "|") must stay SHORT (≤12 chars).
 * Put long [ADD: …] phrases in the LABEL (right of "|"), e.g.
 *   — | [ADD: MRR — real]
 * not:
 *   [ADD: MRR / users / growth % — real] | current traction
 */
export function lintDeckDraft(md: string): string | null {
  const slides = parseSlideMarkdown(md);
  for (const s of slides) {
    if (s.type === "metrics") {
      if (s.bullets.length < 2 || s.bullets.length > 3) {
        return `metrics slide "${s.heading.slice(0, 40)}" must have 2–3 bullets in "SHORT | label" form.`;
      }
      for (const b of s.bullets) {
        if (!b.includes("|")) {
          return `metrics bullet must be "SHORT | label" (got "${b.slice(0, 60)}"). Put long [ADD:] text on the RIGHT of |.`;
        }
        const left = b.split("|")[0].trim();
        if (left.length > 12) {
          return `metrics NUMBER slot too long (${left.length} chars): "${left}". Use ≤12 chars left of | (e.g. "—" or "TBD") and put "[ADD: …]" in the label on the right. Long placeholders at 36pt overflow as illegible overlapping text.`;
        }
        if (/\[ADD:/i.test(left)) {
          return `metrics NUMBER slot cannot contain [ADD:]. Use "— | [ADD: …]" or "TBD | [ADD: …]" instead of "${b.slice(0, 70)}".`;
        }
      }
    }
    if (s.type === "stat") {
      const raw = (s.sub || "").trim();
      const left = raw.includes("|") ? raw.split("|")[0].trim() : raw;
      if (left.length > 14 || /\[ADD:/i.test(left)) {
        return `stat slide big-number must be short (≤14 chars) and must not put [ADD:] in the number. Use "— | [ADD: …]" form. Got "${raw.slice(0, 70)}".`;
      }
    }
    if (s.type === "title") {
      const h = s.heading.replace(/^#+\s*/, "").replace(/^[-*]\s*/, "").trim();
      if (!h || h.startsWith("-")) {
        return `title slide heading must be plain company/name text on the first line after "## Slide N — title", not a bullet.`;
      }
    }
  }
  return null;
}

/**
 * Require 1–3 well-matched [[SITE_SHOT:N]] markers (quality over stuffing).
 * Never force 4–5 when that would paste FAQ/footer junk.
 */
/**
 * During write (before capture), siteShotCount may be 0 but catalog exists —
 * pass expectMarkers=true via minWant. After resolve, pass real capture count.
 */
export function lintSiteShotCoverage(md: string, siteShotCount: number, opts?: { minWant?: number }): string | null {
  const minWant = opts?.minWant ?? (siteShotCount < 1 ? 0 : Math.min(2, siteShotCount));
  if (minWant < 1) return null;
  if (!/\[\[SITE_SHOT(?::[a-zA-Z0-9_-]+)?\]\]/i.test(md)) {
    return `At least one split/photo-band slide must use a dash-bullet [[SITE_SHOT:…]] matched to the slide topic (e.g. - [[SITE_SHOT:brands]]).`;
  }
  const markers = [...md.matchAll(/\[\[SITE_SHOT(?::([a-zA-Z0-9_-]+))?\]\]/gi)];
  const keys = new Set(markers.map((m) => (m[1] ?? "0").toLowerCase()));
  const want = Math.max(minWant, Math.min(3, siteShotCount > 0 ? siteShotCount : minWant));
  if (keys.size < Math.min(want, 2)) {
    return `Need at least 2 DISTINCT [[SITE_SHOT:…]] markers on DIFFERENT slides (found ${keys.size}). Pick by meaning: hero / brands / avatars / product / about — not random indices.`;
  }
  return null;
}

/** Filter tiny/blank/footer-band files before embed. */
export function filterQualitySiteShots(paths: string[]): string[] {
  return paths.filter((p) => {
    if (!p || !fs.existsSync(p)) return false;
    if (!isUsableSiteShot(p)) return false;
    const base = path.basename(p).toLowerCase();
    // Legacy blind equal-slices (mid-cut / FAQ / footer) — never embed
    if (/section-[2-9]|faq|footer/.test(base)) return false;
    return true;
  }).slice(0, 4);
}

function preferredRoleForHeading(heading: string): SiteShotRole[] {
  const h = heading.toLowerCase();
  if (/\b(traction|backed|investor|about|customers?|proof)\b/.test(h)) return ["social", "product", "hero"];
  if (/\b(how|workflow|produce|features?|platform|experience)\b/.test(h)) return ["product", "hero", "social"];
  if (/\b(solution|product|what we|live on)\b/.test(h)) return ["hero", "product", "social"];
  if (/\b(gtm|go-?to-?market|revenue|model|pricing)\b/.test(h)) return ["product", "hero", "other"];
  return ["hero", "product", "social", "other"];
}

function pickUnusedShot(
  unused: string[],
  heading: string,
  allPaths: string[],
): string | undefined {
  if (!unused.length) return undefined;
  const prefs = preferredRoleForHeading(heading);
  for (const role of prefs) {
    const hit = unused.find((p) => inferRoleFromPath(p) === role);
    if (hit) return hit;
  }
  // Prefer lower index (hero/product first in pool)
  return unused.slice().sort((a, b) => allPaths.indexOf(a) - allPaths.indexOf(b))[0];
}

/** Normalize metrics/stat number slot so export never paints overflow garbage. */
export function sanitizeMetricValue(raw: string): { display: string; fontSize: number } {
  const t = raw.trim();
  if (!t) return { display: "—", fontSize: 40 };
  // Placeholders / long strings must NEVER paint at big-number size.
  if (/\[ADD:/i.test(t) || t.length > 12) return { display: "—", fontSize: 40 };
  if (t.length <= 8) return { display: t, fontSize: 36 };
  return { display: t, fontSize: 28 };
}

/** Fix metrics/stat bullets in-memory before paint — belt after writer+lint. */
function sanitizeSlideForExport(s: Slide): Slide {
  if (s.type === "metrics") {
    const bullets = s.bullets.map((b) => {
      if (!b.includes("|")) return `— | ${b}`;
      const [left, ...rest] = b.split("|");
      const right = rest.join("|").trim();
      const L = left.trim();
      if (/\[ADD:/i.test(L) || L.length > 12) {
        const moved = right ? `${right} · ${L}` : L;
        return `— | ${moved}`;
      }
      return b;
    });
    return { ...s, bullets };
  }
  if (s.type === "stat") {
    const raw = (s.sub || "").trim();
    if (!raw) return s;
    if (!raw.includes("|")) {
      if (/\[ADD:/i.test(raw) || raw.length > 14) return { ...s, sub: `— | ${raw}` };
      return s;
    }
    const [left, ...rest] = raw.split("|");
    const right = rest.join("|").trim();
    const L = left.trim();
    if (/\[ADD:/i.test(L) || L.length > 14) {
      return { ...s, sub: `— | ${right ? `${right} · ${L}` : L}` };
    }
  }
  if (s.type === "title") {
    const h = s.heading.replace(/^#+\s*/, "").replace(/^[-*]\s*/, "").trim();
    return { ...s, heading: h || s.heading };
  }
  return s;
}

function bulletItems(items: string[]) {
  return items.map((b) => ({ text: b, options: { bullet: true, breakLine: true } }));
}

function hexToRgbColor(hex: string): RGB {
  const h = hex.replace(/^#/, "");
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  return rgb(r, g, b);
}

/** Light matrix cell fills derived from theme (still distinct quadrants). */
function matrixFills(t: DeckTheme): string[] {
  return [t.paper, t.soft, "FFF7ED", "ECFDF5"];
}

function drawHeaderRule(slide: PptxSlide, pptx: Presentation, t: DeckTheme, y = 0.9): void {
  if (t.ruleStyle === "none") return;
  if (t.ruleStyle === "full") {
    slide.addShape(pptx.ShapeType.rect, { x: 0.5, y, w: 9.0, h: 0.03, fill: { color: t.accent } });
    return;
  }
  slide.addShape(pptx.ShapeType.rect, { x: 0.5, y, w: 1.1, h: 0.05, fill: { color: t.accent } });
}

function renderTitleSlide(pptx: Presentation, slide: PptxSlide, s: Slide, t: DeckTheme, fg: string, mutedFg: string): void {
  const sans = t.fontSans;
  const serif = t.fontSerif;
  const headFace = t.layoutFamily === "editorial-serif" ? serif : sans;
  const align = t.titleAlign;

  if (t.layoutFamily === "full-bleed-band") {
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 0.45, h: 5.63, fill: { color: t.accent } });
    slide.addText(s.heading, {
      x: 0.85, y: 2.0, w: 8.4, h: 1.6, fontSize: 40, bold: true, color: fg, fontFace: headFace, align, margin: 0,
    });
    if (s.bullets[0]) {
      slide.addText(s.bullets[0], { x: 0.85, y: 3.75, w: 8.0, h: 0.7, fontSize: 18, color: mutedFg, fontFace: sans, align });
    }
    return;
  }

  if (t.layoutFamily === "editorial-serif") {
    slide.addText(s.heading, {
      x: 0.8, y: 1.9, w: 8.4, h: 1.8, fontSize: 42, bold: true, color: fg, fontFace: serif, align: "center", margin: 0,
    });
    slide.addShape(pptx.ShapeType.rect, { x: 4.2, y: 3.85, w: 1.6, h: 0.04, fill: { color: t.accent2 } });
    if (s.bullets[0]) {
      slide.addText(s.bullets[0], { x: 1.2, y: 4.1, w: 7.6, h: 0.7, fontSize: 16, color: mutedFg, fontFace: sans, align: "center" });
    }
    return;
  }

  if (t.layoutFamily === "brutal-blocks") {
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 4.85, w: 10, h: 0.78, fill: { color: t.accent } });
    slide.addText(s.heading, {
      x: 0.55, y: 1.7, w: 8.9, h: 1.8, fontSize: 44, bold: true, color: fg, fontFace: sans, align: "left", margin: 0,
    });
    if (s.bullets[0]) {
      slide.addText(s.bullets[0], { x: 0.55, y: 3.7, w: 8.5, h: 0.7, fontSize: 18, color: mutedFg, fontFace: sans });
    }
    return;
  }

  // classic-bar
  slide.addShape(pptx.ShapeType.rect, { x: 0.55, y: 1.85, w: 1.15, h: 0.06, fill: { color: t.accent2 } });
  slide.addText(s.heading, {
    x: 0.55, y: 2.15, w: 8.9, h: 1.5, fontSize: 40, bold: true, color: fg, fontFace: headFace, align, margin: 0,
  });
  if (s.bullets[0]) {
    slide.addText(s.bullets[0], { x: 0.55, y: 3.7, w: 8.5, h: 0.7, fontSize: 18, color: mutedFg, fontFace: sans, align });
  }
}

function renderMetrics(pptx: Presentation, slide: PptxSlide, s: Slide, t: DeckTheme): void {
  const sans = t.fontSans;
  const items = s.bullets.slice(0, 3);
  const n = Math.max(items.length, 1);
  const gap = 0.25;
  const totalW = 9.0;
  const cardW = (totalW - gap * (n - 1)) / n;
  const radius = t.cardRadius;

  items.forEach((b, i) => {
    const parts = b.split("|").map((x) => x.trim());
    const rawNum = parts[0] || "";
    const label = parts.slice(1).join(" ").trim() || s.heading;
    const { display, fontSize } = sanitizeMetricValue(rawNum);
    const x = 0.5 + i * (cardW + gap);

    if (t.metricsStyle === "naked") {
      slide.addText(display, {
        x, y: 1.7, w: cardW, h: 1.4, fontSize: fontSize + 4, bold: true, color: t.accent, align: "center", fontFace: sans, margin: 0,
      });
      slide.addShape(pptx.ShapeType.rect, { x: x + cardW / 2 - 0.4, y: 3.25, w: 0.8, h: 0.04, fill: { color: t.line } });
      slide.addText(label, {
        x: x + 0.1, y: 3.45, w: cardW - 0.2, h: 1.0, fontSize: 13, color: t.muted, align: "center", fontFace: sans,
      });
      return;
    }

    if (t.metricsStyle === "plates") {
      slide.addShape(pptx.ShapeType.rect, {
        x, y: 1.4, w: cardW, h: 3.2, fill: { color: i === 0 ? t.ink : t.paper },
      });
      const numColor = i === 0 ? t.white : t.accent;
      const labColor = i === 0 ? t.mutedLight : t.muted;
      slide.addText(display, {
        x: x + 0.15, y: 1.9, w: cardW - 0.3, h: 1.3, fontSize, bold: true, color: numColor, align: "center", valign: "middle", fontFace: sans, margin: 0,
      });
      slide.addText(label, {
        x: x + 0.15, y: 3.35, w: cardW - 0.3, h: 0.95, fontSize: 12, color: labColor, align: "center", valign: "top", fontFace: sans,
      });
      return;
    }

    // cards (default)
    slide.addShape(pptx.ShapeType.roundRect, {
      x, y: 1.4, w: cardW, h: 3.2,
      fill: { color: i === 1 ? t.ink : t.paper },
      rectRadius: radius,
    });
    const numColor = i === 1 ? t.white : t.accent;
    const labColor = i === 1 ? t.mutedLight : t.muted;
    slide.addText(display, {
      x: x + 0.15, y: 1.9, w: cardW - 0.3, h: 1.3, fontSize, bold: true, color: numColor, align: "center", valign: "middle", fontFace: sans, margin: 0,
    });
    slide.addText(label, {
      x: x + 0.15, y: 3.35, w: cardW - 0.3, h: 0.95, fontSize: 12, color: labColor, align: "center", valign: "top", fontFace: sans,
    });
  });
}

function renderSlide(pptx: Presentation, s: Slide, t: DeckTheme): void {
  const slide = pptx.addSlide();
  const darkCover = t.coverStyle === "dark-field";
  const dark = s.type === "section" || (s.type === "title" && darkCover);
  slide.background = { color: dark ? t.darkBg : (t.layoutFamily === "editorial-serif" && !dark ? t.paper : t.white) };
  const fg = dark ? t.white : t.ink;
  const mutedFg = dark ? t.mutedLight : t.muted;
  const sans = t.fontSans;
  const serif = t.fontSerif;
  const headFace = t.layoutFamily === "editorial-serif" ? serif : sans;
  const contentX = t.layoutFamily === "full-bleed-band" ? 0.75 : 0.5;
  const contentW = t.layoutFamily === "full-bleed-band" ? 8.7 : 9.0;

  if (t.layoutFamily === "full-bleed-band" && !dark) {
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 0.28, h: 5.63, fill: { color: t.accent } });
  }

  if (s.type === "title") {
    renderTitleSlide(pptx, slide, s, t, fg, mutedFg);
    return;
  }
  if (s.type === "section") {
    if (t.layoutFamily === "brutal-blocks") {
      slide.addShape(pptx.ShapeType.rect, { x: 0, y: 2.2, w: 10, h: 1.4, fill: { color: t.accent } });
      slide.addText(s.heading, { x: 0.55, y: 2.45, w: 8.9, h: 1.0, fontSize: 30, bold: true, color: t.white, fontFace: sans });
    } else {
      drawHeaderRule(slide, pptx, t, 2.35);
      slide.addText(s.heading, { x: contentX, y: 2.55, w: contentW, h: 1.3, fontSize: 32, bold: true, color: fg, fontFace: headFace, align: t.titleAlign });
    }
    return;
  }
  if (s.type === "quote") {
    slide.addText(`“${s.sub ?? ""}”`, { x: 0.9, y: 1.6, w: 8.2, h: 2.4, fontSize: 26, italic: true, color: fg, fontFace: serif, align: "center", valign: "middle" });
    return;
  }
  if (s.type === "stat") {
    const [num, ...rest] = (s.sub ?? "").split("|").map((x) => x.trim());
    slide.addText(num ?? "", { x: 0.5, y: 1.5, w: 9, h: 1.8, fontSize: 64, bold: true, color: t.accent, align: "center", fontFace: headFace });
    slide.addText(rest.join(" ") || s.heading, { x: 0.5, y: 3.5, w: 9, h: 0.7, fontSize: 18, color: mutedFg, align: "center", fontFace: sans });
    return;
  }

  // Product/site shot: FULL-BLEED split — alternate left/right by shot index.
  if (s.type === "split" && s.imagePath && fs.existsSync(s.imagePath)) {
    const imageLeft = s.imageSide === "left" || (s.shotIndex !== undefined && s.shotIndex % 2 === 1);
    const textX = imageLeft ? 5.4 : 0.45;
    const imgX = imageLeft ? 0 : 5.15;
    slide.addText(s.heading, {
      x: textX, y: 0.4, w: 4.45, h: 1.15, fontSize: 22, bold: true, color: fg, fontFace: headFace, margin: 0, valign: "top",
    });
    slide.addText(bulletItems(s.bullets), {
      x: textX, y: 1.7, w: 4.45, h: 3.4, fontSize: 15, color: fg, fontFace: sans, valign: "top",
    });
    slide.addShape(pptx.ShapeType.rect, { x: imgX, y: 0, w: 4.85, h: 5.63, fill: { color: t.paper } });
    try {
      slide.addImage({
        path: s.imagePath,
        x: imgX, y: 0, w: 4.85, h: 5.63,
        sizing: { type: "contain", w: 4.85, h: 5.63 },
      });
    } catch {
      slide.addText("[site screenshot]", {
        x: imgX + 0.25, y: 2.5, w: 4.4, h: 0.5, fontSize: 14, color: t.muted, align: "center", fontFace: sans,
      });
    }
    return;
  }

  // photo-band: text on top, full-width site shot bottom (~42%)
  if (s.type === "photo-band") {
    slide.addText(s.heading, {
      x: contentX, y: 0.28, w: contentW, h: 0.55, fontSize: 24, bold: true, color: fg, fontFace: headFace, margin: 0,
    });
    drawHeaderRule(slide, pptx, t, 0.9);
    slide.addText(bulletItems(s.bullets.slice(0, 4)), {
      x: contentX, y: 1.1, w: contentW, h: 1.9, fontSize: 15, color: fg, fontFace: sans, valign: "top",
    });
    const bandY = 3.25;
    const bandH = 2.38;
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: bandY, w: 10, h: bandH, fill: { color: t.paper } });
    if (s.imagePath && fs.existsSync(s.imagePath)) {
      try {
        slide.addImage({
          path: s.imagePath,
          x: 0, y: bandY, w: 10, h: bandH,
          sizing: { type: "contain", w: 10, h: bandH },
        });
      } catch {
        slide.addShape(pptx.ShapeType.rect, { x: 0, y: bandY, w: 10, h: bandH, fill: { color: t.paper } });
      }
    } else {
      slide.addShape(pptx.ShapeType.rect, { x: 0, y: bandY, w: 10, h: bandH, fill: { color: t.paper } });
      slide.addText("[ADD: site screenshot]", {
        x: 0.5, y: bandY + 1.0, w: 9, h: 0.4, fontSize: 14, color: t.muted, align: "center", fontFace: sans,
      });
    }
    return;
  }

  // Shared header for structured layouts
  slide.addText(s.heading, {
    x: contentX, y: 0.28, w: contentW, h: 0.55, fontSize: t.layoutFamily === "brutal-blocks" ? 26 : 24,
    bold: true, color: fg, fontFace: headFace, margin: 0, align: t.titleAlign,
  });
  drawHeaderRule(slide, pptx, t, 0.9);

  if (s.type === "matrix") {
    const cells = [...s.bullets, "", "", "", ""].slice(0, 4);
    const positions = [
      [contentX, 1.2], [contentX + 4.6, 1.2],
      [contentX, 3.25], [contentX + 4.6, 3.25],
    ] as const;
    const fills = matrixFills(t);
    const radius = t.cardRadius;
    cells.forEach((text, i) => {
      const [x, y] = positions[i];
      if (radius <= 0.01) {
        slide.addShape(pptx.ShapeType.rect, { x, y, w: 4.4, h: 1.85, fill: { color: fills[i] } });
      } else {
        slide.addShape(pptx.ShapeType.roundRect, { x, y, w: 4.4, h: 1.85, fill: { color: fills[i] }, rectRadius: radius });
      }
      const [label, ...rest] = text.split(":");
      slide.addText(label?.trim() || `Quadrant ${i + 1}`, {
        x: x + 0.2, y: y + 0.25, w: 4.0, h: 0.4, fontSize: 14, bold: true, color: t.ink, fontFace: sans,
      });
      slide.addText(rest.join(":").trim() || text, {
        x: x + 0.2, y: y + 0.7, w: 4.0, h: 0.9, fontSize: 13, color: t.muted, fontFace: sans,
      });
    });
    return;
  }

  if (s.type === "metrics") {
    renderMetrics(pptx, slide, s, t);
    return;
  }

  if (s.type === "steps") {
    const items = s.bullets.slice(0, 5);
    const n = Math.max(items.length, 1);
    const cardW = Math.min(1.7, (contentW - 0.2 * (n - 1)) / n);
    items.forEach((b, i) => {
      const x = contentX + i * (cardW + 0.2);
      if (t.layoutFamily === "brutal-blocks") {
        slide.addShape(pptx.ShapeType.rect, {
          x: x + cardW / 2 - 0.22, y: 1.35, w: 0.44, h: 0.44, fill: { color: t.accent },
        });
      } else {
        slide.addShape(pptx.ShapeType.ellipse, {
          x: x + cardW / 2 - 0.22, y: 1.35, w: 0.44, h: 0.44, fill: { color: t.accent },
        });
      }
      slide.addText(String(i + 1), {
        x: x + cardW / 2 - 0.22, y: 1.4, w: 0.44, h: 0.36, fontSize: 14, bold: true, color: t.white, align: "center", fontFace: sans,
      });
      if (i < items.length - 1) {
        slide.addShape(pptx.ShapeType.rect, {
          x: x + cardW - 0.05, y: 1.54, w: 0.3, h: 0.04, fill: { color: t.line },
        });
      }
      slide.addText(b, {
        x, y: 2.1, w: cardW, h: 2.6, fontSize: 13, color: t.ink, align: "center", fontFace: sans, valign: "top",
      });
    });
    return;
  }

  if (s.type === "split") {
    // Placeholder only (image splits handled earlier, before shared header).
    const left = s.bullets;
    const right = s.rightBullets?.length ? s.rightBullets : [];
    slide.addText(bulletItems(left), {
      x: contentX, y: 1.2, w: 4.1, h: 3.8, fontSize: 15, color: fg, fontFace: sans, valign: "top",
    });
    const rx = contentX + 4.4;
    if (t.cardRadius <= 0.01) {
      slide.addShape(pptx.ShapeType.rect, { x: rx, y: 1.2, w: 4.4, h: 3.6, fill: { color: t.paper } });
      slide.addShape(pptx.ShapeType.rect, {
        x: rx + 0.3, y: 1.55, w: 3.8, h: 2.5, fill: { color: t.white }, line: { color: t.line, width: 1.25 },
      });
    } else {
      slide.addShape(pptx.ShapeType.roundRect, {
        x: rx, y: 1.2, w: 4.4, h: 3.6, fill: { color: t.paper }, rectRadius: t.cardRadius,
      });
      slide.addShape(pptx.ShapeType.roundRect, {
        x: rx + 0.3, y: 1.55, w: 3.8, h: 2.5, fill: { color: t.white }, line: { color: t.line, width: 1.25 },
        rectRadius: Math.max(0.04, t.cardRadius - 0.04),
      });
    }
    slide.addText((right.length ? right : ["[ADD: product screenshot / visual]"]).join(" · "), {
      x: rx + 0.4, y: 4.2, w: 3.6, h: 0.45, fontSize: 12, color: t.muted, align: "center", fontFace: sans,
    });
    return;
  }

  if (s.type === "two-column") {
    slide.addText(bulletItems(s.bullets), { x: contentX, y: 1.2, w: 4.1, h: 3.8, fontSize: 15, color: fg, fontFace: sans, valign: "top" });
    slide.addText(bulletItems(s.rightBullets ?? []), { x: contentX + 4.5, y: 1.2, w: 4.1, h: 3.8, fontSize: 15, color: fg, fontFace: sans, valign: "top" });
    return;
  }

  // content default — optional bottom site strip (close / brand beat)
  const hasStrip = !!(s.imagePath && fs.existsSync(s.imagePath));
  slide.addText(bulletItems(s.bullets), {
    x: contentX, y: 1.2, w: contentW, h: hasStrip ? 2.2 : 3.8, fontSize: 16, color: fg, fontFace: sans, valign: "top",
  });
  if (hasStrip) {
    try {
      slide.addImage({
        path: s.imagePath,
        x: 0, y: 3.55, w: 10, h: 2.08,
        sizing: { type: "contain", w: 10, h: 2.08 },
      });
    } catch { /* ignore */ }
  }
}

// ── PDF companion (mirrors pptx theme at a simpler fidelity) ───────────────
const PAGE_W = 720;
const PAGE_H = 405;

async function renderDeckPdf(slides: Slide[], file: string, t: DeckTheme): Promise<void> {
  const doc = await PDFDocument.create();
  const serifBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const serifItalic = await doc.embedFont(StandardFonts.TimesRomanItalic);
  const sans = await doc.embedFont(StandardFonts.Helvetica);

  const C_INK = hexToRgbColor(t.ink);
  const C_MUTED = hexToRgbColor(t.muted);
  const C_MUTED_LIGHT = hexToRgbColor(t.mutedLight);
  const C_ACCENT = hexToRgbColor(t.accent);
  const C_ACCENT2 = hexToRgbColor(t.accent2);
  const C_PAPER = hexToRgbColor(t.paper);
  const C_WHITE = hexToRgbColor(t.white);
  const C_DARK = hexToRgbColor(t.darkBg);

  const wrap = (text: string, f: typeof sans, size: number, maxW: number): string[] => {
    const words = pdfSafe(text).split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let cur = "";
    for (const w of words) {
      const trial = cur ? `${cur} ${w}` : w;
      if (f.widthOfTextAtSize(trial, size) > maxW && cur) { lines.push(cur); cur = w; }
      else cur = trial;
    }
    if (cur) lines.push(cur);
    return lines.length ? lines : [""];
  };

  for (const s of slides) {
    const page = doc.addPage([PAGE_W, PAGE_H]);
    const darkCover = t.coverStyle === "dark-field";
    const dark = s.type === "section" || (s.type === "title" && darkCover);
    page.drawRectangle({ x: 0, y: 0, width: PAGE_W, height: PAGE_H, color: dark ? C_DARK : C_WHITE });
    const fg = dark ? C_WHITE : C_INK;
    const mutedFg = dark ? C_MUTED_LIGHT : C_MUTED;
    const margin = 44;
    const maxW = PAGE_W - margin * 2;

    const drawLines = (lines: string[], f: typeof sans, size: number, x: number, startY: number, color = fg, gap = 6): number => {
      let y = startY;
      for (const l of lines) {
        page.drawText(l, { x, y: y - size, size, font: f, color });
        y -= size + gap;
      }
      return y;
    };

    if (s.type === "title" || s.type === "section") {
      const size = s.type === "title" ? 32 : 26;
      page.drawRectangle({ x: margin, y: PAGE_H / 2 + size + 18, width: 86, height: 4, color: s.type === "title" ? C_ACCENT2 : C_ACCENT });
      const after = drawLines(wrap(s.heading, serifBold, size, maxW), serifBold, size, margin, PAGE_H / 2 + size + 6);
      if (s.bullets[0]) drawLines(wrap(s.bullets[0], sans, 13, maxW), sans, 13, margin, after - 4, mutedFg);
      continue;
    }
    if (s.type === "quote") {
      const lines = wrap(`"${s.sub ?? ""}"`, serifItalic, 20, maxW - 60);
      const blockH = lines.length * 26;
      drawLines(lines, serifItalic, 20, margin + 30, PAGE_H / 2 + blockH / 2);
      continue;
    }
    if (s.type === "stat") {
      const [num, ...rest] = (s.sub ?? "").split("|").map((x) => x.trim());
      const numText = pdfSafe(num ?? "");
      const numW = serifBold.widthOfTextAtSize(numText, 54);
      page.drawText(numText, { x: (PAGE_W - numW) / 2, y: PAGE_H / 2 + 10, size: 54, font: serifBold, color: C_ACCENT });
      const label = pdfSafe(rest.join(" ") || s.heading);
      const labelW = sans.widthOfTextAtSize(label, 14);
      page.drawText(label, { x: (PAGE_W - labelW) / 2, y: PAGE_H / 2 - 30, size: 14, font: sans, color: mutedFg });
      continue;
    }

    // Site-shot split: text + full-bleed PNG (before shared heading). Alternates side.
    if (s.type === "split" && s.imagePath && fs.existsSync(s.imagePath)) {
      const imageLeft = s.imageSide === "left" || (s.shotIndex !== undefined && s.shotIndex % 2 === 1);
      const leftW = PAGE_W * 0.48;
      const textX = imageLeft ? leftW + 16 : 28;
      const textMax = leftW - 40;
      let y = PAGE_H - 36;
      y = drawLines(wrap(s.heading, serifBold, 18, textMax), serifBold, 18, textX, y, fg) - 8;
      for (const b of s.bullets) {
        page.drawText("-", { x: textX, y: y - 12, size: 12, font: sans, color: fg });
        y = drawLines(wrap(b, sans, 12, textMax - 14), sans, 12, textX + 14, y, fg, 4) - 4;
      }
      const imgBox = imageLeft
        ? { x: 0, y: 0, width: leftW, height: PAGE_H }
        : { x: leftW, y: 0, width: PAGE_W - leftW, height: PAGE_H };
      try {
        const bytes = fs.readFileSync(s.imagePath);
        let img;
        try {
          img = await doc.embedPng(bytes);
        } catch {
          img = await doc.embedJpg(bytes);
        }
        page.drawRectangle({ x: imgBox.x, y: imgBox.y, width: imgBox.width, height: imgBox.height, color: C_PAPER });
        const scale = Math.min(imgBox.width / img.width, imgBox.height / img.height);
        const iw = img.width * scale;
        const ih = img.height * scale;
        page.drawImage(img, {
          x: imgBox.x + (imgBox.width - iw) / 2,
          y: imgBox.y + (imgBox.height - ih) / 2,
          width: iw,
          height: ih,
        });
      } catch {
        page.drawRectangle({ x: imgBox.x, y: imgBox.y, width: imgBox.width, height: imgBox.height, color: C_PAPER });
      }
      continue;
    }

    // photo-band PDF
    if (s.type === "photo-band") {
      let y = PAGE_H - 28;
      y = drawLines(wrap(s.heading, serifBold, 18, maxW), serifBold, 18, margin, y, fg);
      page.drawRectangle({ x: margin, y: y - 4, width: 72, height: 3, color: C_ACCENT });
      y -= 20;
      for (const b of s.bullets.slice(0, 4)) {
        page.drawText("-", { x: margin, y: y - 12, size: 12, font: sans, color: fg });
        y = drawLines(wrap(b, sans, 12, maxW - 14), sans, 12, margin + 14, y, fg, 4) - 4;
      }
      const bandH = PAGE_H * 0.42;
      if (s.imagePath && fs.existsSync(s.imagePath)) {
        try {
          const bytes = fs.readFileSync(s.imagePath);
          let img;
          try { img = await doc.embedPng(bytes); } catch { img = await doc.embedJpg(bytes); }
          page.drawRectangle({ x: 0, y: 0, width: PAGE_W, height: bandH, color: C_PAPER });
          const scale = Math.min(PAGE_W / img.width, bandH / img.height);
          const iw = img.width * scale;
          const ih = img.height * scale;
          page.drawImage(img, {
            x: (PAGE_W - iw) / 2,
            y: (bandH - ih) / 2,
            width: iw,
            height: ih,
          });
        } catch {
          page.drawRectangle({ x: 0, y: 0, width: PAGE_W, height: bandH, color: C_PAPER });
        }
      } else {
        page.drawRectangle({ x: 0, y: 0, width: PAGE_W, height: bandH, color: C_PAPER });
      }
      continue;
    }

    // heading + accent
    const after = drawLines(wrap(s.heading, serifBold, 18, maxW), serifBold, 18, margin, PAGE_H - 28);
    page.drawRectangle({ x: margin, y: after - 4, width: 72, height: 3, color: C_ACCENT });

    if (s.type === "metrics") {
      const items = s.bullets.slice(0, 3);
      const n = Math.max(items.length, 1);
      const cardW = (maxW - 12 * (n - 1)) / n;
      items.forEach((b, i) => {
        const parts = b.split("|").map((x) => x.trim());
        const { display } = sanitizeMetricValue(parts[0] || "");
        const label = parts.slice(1).join(" ").trim() || "";
        const x = margin + i * (cardW + 12);
        page.drawRectangle({ x, y: 70, width: cardW, height: 200, color: i === 1 ? C_INK : C_PAPER });
        const col = i === 1 ? C_WHITE : C_ACCENT;
        const size = display.length > 8 ? 22 : 28;
        const nw = serifBold.widthOfTextAtSize(pdfSafe(display), size);
        page.drawText(pdfSafe(display), { x: x + Math.max(4, (cardW - nw) / 2), y: 180, size, font: serifBold, color: col });
        drawLines(wrap(label, sans, 10, cardW - 16), sans, 10, x + 8, 155, i === 1 ? C_MUTED_LIGHT : C_MUTED);
      });
      continue;
    }

    if (s.type === "matrix") {
      const cells = [...s.bullets, "", "", "", ""].slice(0, 4);
      const coords = [[margin, 200], [margin + maxW / 2 + 6, 200], [margin, 70], [margin + maxW / 2 + 6, 70]];
      cells.forEach((text, i) => {
        const [x, y] = coords[i];
        page.drawRectangle({ x, y, width: maxW / 2 - 8, height: 110, color: C_PAPER });
        drawLines(wrap(text || `Q${i + 1}`, sans, 11, maxW / 2 - 24), sans, 11, x + 10, y + 95, C_INK);
      });
      continue;
    }

    if (s.type === "steps") {
      const items = s.bullets.slice(0, 5);
      const n = Math.max(items.length, 1);
      const cardW = maxW / n;
      items.forEach((b, i) => {
        const x = margin + i * cardW;
        page.drawCircle({ x: x + cardW / 2, y: 260, size: 12, color: C_ACCENT });
        drawLines(wrap(b, sans, 11, cardW - 12), sans, 11, x + 6, 230, C_INK);
      });
      continue;
    }

    if (s.type === "split") {
      const colW = (maxW - 24) / 2;
      let y = after - 24;
      for (const b of s.bullets) {
        page.drawText("-", { x: margin, y: y - 12, size: 12, font: sans, color: fg });
        y = drawLines(wrap(b, sans, 12, colW - 14), sans, 12, margin + 14, y, fg, 4) - 4;
      }
      page.drawRectangle({ x: margin + colW + 24, y: 60, width: colW, height: after - 90, color: C_PAPER });
      const label = pdfSafe((s.rightBullets ?? ["[ADD: visual]"]).join(" · "));
      drawLines(wrap(label, sans, 11, colW - 20), sans, 11, margin + colW + 36, after - 40, C_MUTED);
      continue;
    }

    // content / two-column
    const drawBullets = (bullets: string[], x: number, colW: number, startY: number) => {
      let y = startY;
      for (const b of bullets) {
        page.drawText("-", { x, y: y - 12, size: 12, font: sans, color: fg });
        y = drawLines(wrap(b, sans, 12, colW - 14), sans, 12, x + 14, y, fg, 4) - 4;
      }
    };
    if (s.type === "two-column") {
      const colW = (maxW - 24) / 2;
      drawBullets(s.bullets, margin, colW, after - 22);
      drawBullets(s.rightBullets ?? [], margin + colW + 24, colW, after - 22);
    } else {
      drawBullets(s.bullets, margin, maxW, after - 22);
    }
  }
  fs.writeFileSync(file, await doc.save());
}

/**
 * Attach captured company-site PNGs onto slides that carry [[SITE_SHOT]] markers.
 * Honors split / photo-band / content / title markers; auto-fills early splits last.
 */
export function bindSiteShots(slides: Slide[], sitePaths: string[]): Slide[] {
  if (!sitePaths.length) return slides;
  let autoIdx = 0;
  return slides.map((s) => {
    const canTake =
      s.type === "split" || s.type === "photo-band" || s.type === "content" || s.type === "title";
    if (!canTake) return s;
    if (s.imagePath?.startsWith("site:")) {
      const n = Number(s.imagePath.slice(5)) || 0;
      const p = sitePaths[n] || sitePaths[0];
      return p
        ? {
          ...s,
          imagePath: p,
          shotIndex: s.shotIndex ?? n,
          imageSide: s.imageSide ?? ((s.shotIndex ?? n) % 2 === 1 ? "left" : "right"),
        }
        : { ...s, imagePath: undefined };
    }
    if (s.imagePath && fs.existsSync(s.imagePath)) return s;
    if (s.type === "split" && autoIdx < sitePaths.length) {
      const n = autoIdx++;
      const p = sitePaths[n];
      return {
        ...s,
        imagePath: p,
        shotIndex: n,
        imageSide: n % 2 === 1 ? "left" : "right",
      };
    }
    return s;
  });
}

const PHOTO_BEAT_RE =
  /\b(solution|product|how it works|how we|why now|go-?to-?market|gtm|traction|close|experience|workflow|platform|features?)\b/i;

function scorePhotoCandidate(s: Slide, idx: number, total: number): number {
  if (s.type === "matrix" || s.type === "metrics" || s.type === "stat" || s.type === "quote") return -100;
  if (s.imagePath && (s.imagePath.startsWith("/") || fs.existsSync(s.imagePath))) return -50;
  if (s.type === "title" && idx === 0) return -20; // cover stays clean
  let score = 0;
  if (PHOTO_BEAT_RE.test(s.heading)) score += 40;
  if (s.type === "content") score += 10;
  if (s.type === "steps") score += 8;
  if (s.type === "split" || s.type === "photo-band") score += 25;
  if (s.type === "title" && idx === total - 1) score += 15; // closing title
  if (idx >= total - 2 && s.type === "content") score += 8;
  return score;
}

/**
 * Guarantee ~2–3 contextual site visuals (not 5 random bands).
 * Semantic match: hero→product/solution, product→how-it-works, social→traction.
 */
export function ensureSiteShotCoverage(slides: Slide[], sitePaths: string[]): Slide[] {
  const paths = filterQualitySiteShots(sitePaths);
  if (!paths.length) return slides;
  const target = Math.min(3, paths.length);
  const out = slides.map((s) => ({ ...s }));
  const used = new Set<string>();
  for (const s of out) {
    if (s.imagePath && fs.existsSync(s.imagePath) && isUsableSiteShot(s.imagePath)) used.add(s.imagePath);
    else if (s.imagePath && (!fs.existsSync(s.imagePath) || !isUsableSiteShot(s.imagePath))) {
      s.imagePath = undefined;
      s.shotIndex = undefined;
    }
  }
  let unused = paths.filter((p) => !used.has(p));
  if (used.size >= target || unused.length === 0) return out;

  const ranked = out
    .map((s, i) => ({ i, score: scorePhotoCandidate(s, i, out.length) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  let placed = used.size;
  for (const { i } of ranked) {
    if (placed >= target || unused.length === 0) break;
    const s = out[i];
    if (s.imagePath && fs.existsSync(s.imagePath)) continue;
    if (s.type === "title" && i === out.length - 1) continue;
    const pathImg = pickUnusedShot(unused, s.heading, paths);
    if (!pathImg) break;
    unused = unused.filter((p) => p !== pathImg);
    const shotIndex = paths.indexOf(pathImg);
    const n = shotIndex >= 0 ? shotIndex : placed;
    const preferBand = /why now|how|gtm|go-?to-?market|traction|workflow|produce/i.test(s.heading) || placed >= 2;
    if (preferBand && s.type !== "split") {
      out[i] = {
        ...s,
        type: "photo-band",
        imagePath: pathImg,
        shotIndex: n,
        bullets: s.bullets.slice(0, 4),
      };
    } else {
      out[i] = {
        ...s,
        type: "split",
        imagePath: pathImg,
        shotIndex: n,
        imageSide: n % 2 === 1 ? "left" : "right",
        bullets: s.bullets.slice(0, 5),
      };
    }
    placed++;
  }

  while (placed < Math.min(2, paths.length) && unused.length) {
    const pathImg = unused.shift()!;
    const n = paths.indexOf(pathImg);
    const insertAt = Math.min(5 + placed, out.length);
    out.splice(insertAt, 0, {
      type: "split",
      heading: "The product experience is live on the site",
      bullets: ["Homepage and product surface", "Captured from the public website"],
      imagePath: pathImg,
      shotIndex: n >= 0 ? n : placed,
      imageSide: "right",
    });
    placed++;
  }
  return out;
}

/**
 * Render slide markdown to BOTH a real .pptx and a matching .pdf.
 * Collisions get -2/-3 suffixes — never overwrite a prior deliverable.
 * `theme` comes from screenshot vision (extractDeckThemeFromImages); falls back if omitted.
 * `siteImagePaths` — local company-site PNGs embedded across product/solution/etc. slides.
 */
export async function exportDeck(
  slideMarkdown: string,
  fallbackName: string,
  dir: string,
  theme: DeckTheme = FALLBACK_THEME,
  siteImagePaths: string[] = [],
): Promise<string[]> {
  const paths = filterQualitySiteShots(siteImagePaths);
  let slides = parseSlideMarkdown(slideMarkdown).map(sanitizeSlideForExport);
  slides = bindSiteShots(slides, paths);
  slides = ensureSiteShotCoverage(slides, paths);

  const titleHeading = slides.find((s) => s.type === "title")?.heading || slides[0]?.heading || "";
  const slug = toSlug(titleHeading, "").slice(0, 50) || toSlug(fallbackName, "deck");
  const base = slug.endsWith("deck") ? slug : `${slug}-deck`;
  const basename = uniqueBasename(dir, base.replace(/^-+/, ""), ["pptx", "pdf"]);

  const pptxFile = path.join(dir, `${basename}.pptx`);
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: "KORTEX_16x9", width: 10, height: 5.63 });
  pptx.layout = "KORTEX_16x9";
  for (const s of slides) renderSlide(pptx, s, theme);
  await pptx.writeFile({ fileName: pptxFile });

  const pdfFile = path.join(dir, `${basename}.pdf`);
  const written = [pptxFile];
  try {
    await renderDeckPdf(slides, pdfFile, theme);
    written.push(pdfFile);
  } catch {
    // PDF is companion — never fail the whole export over it.
  }
  return written;
}
