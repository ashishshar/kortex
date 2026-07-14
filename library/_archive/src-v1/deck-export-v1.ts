import path from "node:path";
import fs from "node:fs";
import PptxGenJSImport from "pptxgenjs";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { toSlug, uniqueBasename, pdfSafe } from "./export.js";
// pptxgenjs's .d.ts uses an older UMD `export as namespace` shape that TS's
// NodeNext resolution can't unwrap to a constructable type — cast once here;
// the runtime default export IS the class (verified against dist/pptxgen.es.js).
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
}

/**
 * Turn a structured "slide markdown" deliverable into a real .pptx file.
 * The writer produces slides delimited by `## Slide N — <type>` headers; this
 * module parses that shape and renders each slide type with a single clean,
 * consistent theme (kortex is text-only — no custom art direction per deck —
 * but typography/color/spacing are deliberate, not default pptxgenjs styling).
 *
 * Slide types: title | content | two-column | quote | stat | section.
 */

export interface Slide {
  type: "title" | "content" | "two-column" | "quote" | "stat" | "section";
  heading: string;
  bullets: string[];
  /** For two-column: bullets before the first "---" line go left, after go right. */
  rightBullets?: string[];
  /** For quote: the quoted line + attribution. For stat: the big number + label. */
  sub?: string;
}

/** Parse the writer's `## Slide N — type\nheading line\n- bullet\n...` format. */
export function parseSlideMarkdown(md: string): Slide[] {
  const blocks = md.split(/\n(?=## Slide )/).map((b) => b.trim()).filter(Boolean);
  const slides: Slide[] = [];
  for (const block of blocks) {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    const header = lines.shift() ?? "";
    const typeMatch = header.match(/—\s*(\S+)/);
    const rawType = (typeMatch?.[1] ?? "content").toLowerCase();
    const type: Slide["type"] = (["title", "content", "two-column", "quote", "stat", "section"] as const).includes(rawType as Slide["type"])
      ? (rawType as Slide["type"])
      : "content";
    const heading = lines.shift()?.replace(/^#+\s*/, "") ?? "";
    const bulletsAll = lines.filter((l) => l.startsWith("-") || l.startsWith("*")).map((l) => l.replace(/^[-*]\s*/, ""));
    const nonBullets = lines.filter((l) => !l.startsWith("-") && !l.startsWith("*"));
    if (type === "two-column") {
      const left: string[] = [];
      const right: string[] = [];
      let side: "l" | "r" = "l";
      for (const l of lines) {
        if (l === "---") { side = "r"; continue; }
        if (l.startsWith("-") || l.startsWith("*")) (side === "l" ? left : right).push(l.replace(/^[-*]\s*/, ""));
      }
      slides.push({ type, heading, bullets: left, rightBullets: right });
    } else if (type === "quote" || type === "stat") {
      slides.push({ type, heading, bullets: [], sub: nonBullets.join(" ").trim() });
    } else {
      slides.push({ type, heading, bullets: bulletsAll });
    }
  }
  return slides;
}

const INK = "1A1C20";
const MUTED = "6B6F78";
const ACCENT = "2E5E8F";
const LINE = "E2E0DA";
const PAPER = "F7F6F3";

function renderSlide(pptx: Presentation, s: Slide): void {
  const slide = pptx.addSlide();
  slide.background = { color: s.type === "section" || s.type === "title" ? INK : "FFFFFF" };
  const lightText = s.type === "section" || s.type === "title";
  const fg = lightText ? "FFFFFF" : INK;
  const mutedFg = lightText ? "C9CCD3" : MUTED;

  if (s.type === "title") {
    slide.addText(s.heading, { x: 0.6, y: 2.3, w: 8.8, h: 1.6, fontSize: 40, bold: true, color: fg, fontFace: "Georgia" });
    if (s.bullets[0]) slide.addText(s.bullets[0], { x: 0.6, y: 3.6, w: 8.8, h: 0.8, fontSize: 18, color: mutedFg });
    slide.addShape(pptx.ShapeType.rect, { x: 0.6, y: 2.05, w: 1.2, h: 0.05, fill: { color: ACCENT } });
  } else if (s.type === "section") {
    slide.addText(s.heading, { x: 0.6, y: 2.6, w: 8.8, h: 1.4, fontSize: 32, bold: true, color: fg, fontFace: "Georgia" });
    slide.addShape(pptx.ShapeType.rect, { x: 0.6, y: 2.35, w: 1.2, h: 0.05, fill: { color: ACCENT } });
  } else if (s.type === "quote") {
    slide.addText(`“${s.sub ?? ""}”`, { x: 0.9, y: 1.8, w: 8.2, h: 2.6, fontSize: 26, italic: true, color: fg, fontFace: "Georgia", align: "center", valign: "middle" });
  } else if (s.type === "stat") {
    const [num, ...rest] = (s.sub ?? "").split("|").map((x) => x.trim());
    slide.addText(num ?? "", { x: 0.6, y: 1.6, w: 8.8, h: 2.0, fontSize: 64, bold: true, color: ACCENT, align: "center", fontFace: "Georgia" });
    slide.addText(rest.join(" ") || s.heading, { x: 0.6, y: 3.6, w: 8.8, h: 0.8, fontSize: 18, color: mutedFg, align: "center" });
  } else if (s.type === "two-column") {
    slide.addText(s.heading, { x: 0.5, y: 0.35, w: 9, h: 0.7, fontSize: 26, bold: true, color: fg, fontFace: "Georgia" });
    slide.addShape(pptx.ShapeType.line, { x: 0.5, y: 1.15, w: 9, h: 0, line: { color: LINE, width: 1 } });
    slide.addText(s.bullets.map((b) => ({ text: b, options: { bullet: true, breakLine: true } })), { x: 0.5, y: 1.4, w: 4.2, h: 3.6, fontSize: 15, color: fg, valign: "top" });
    slide.addText((s.rightBullets ?? []).map((b) => ({ text: b, options: { bullet: true, breakLine: true } })), { x: 5.1, y: 1.4, w: 4.2, h: 3.6, fontSize: 15, color: fg, valign: "top" });
  } else {
    slide.addText(s.heading, { x: 0.5, y: 0.35, w: 9, h: 0.7, fontSize: 26, bold: true, color: fg, fontFace: "Georgia" });
    slide.addShape(pptx.ShapeType.line, { x: 0.5, y: 1.15, w: 9, h: 0, line: { color: LINE, width: 1 } });
    slide.addText(s.bullets.map((b) => ({ text: b, options: { bullet: true, breakLine: true } })), { x: 0.5, y: 1.4, w: 9, h: 3.6, fontSize: 16, color: fg, valign: "top" });
  }
}

// ── PDF rendering (same theme as the pptx, one page per slide) ──────────────
// Self-contained via pdf-lib: no LibreOffice/office binary needed on the
// user's machine, which is why we render the PDF from the parsed slides
// directly instead of converting the .pptx.

const PAGE_W = 720; // 10in × 72pt
const PAGE_H = 405; // 5.625in — 16:9
const C_INK = rgb(0x1a / 255, 0x1c / 255, 0x20 / 255);
const C_MUTED = rgb(0x6b / 255, 0x6f / 255, 0x78 / 255);
const C_MUTED_LIGHT = rgb(0xc9 / 255, 0xcc / 255, 0xd3 / 255);
const C_ACCENT = rgb(0x2e / 255, 0x5e / 255, 0x8f / 255);
const C_LINE = rgb(0xe2 / 255, 0xe0 / 255, 0xda / 255);
const C_WHITE = rgb(1, 1, 1);

async function renderDeckPdf(slides: Slide[], file: string): Promise<void> {
  const doc = await PDFDocument.create();
  const serifBold = await doc.embedFont(StandardFonts.TimesRomanBold);
  const serifItalic = await doc.embedFont(StandardFonts.TimesRomanItalic);
  const sans = await doc.embedFont(StandardFonts.Helvetica);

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
    const dark = s.type === "title" || s.type === "section";
    page.drawRectangle({ x: 0, y: 0, width: PAGE_W, height: PAGE_H, color: dark ? C_INK : C_WHITE });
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
      page.drawRectangle({ x: margin, y: PAGE_H / 2 + size + 18, width: 86, height: 4, color: C_ACCENT });
      const after = drawLines(wrap(s.heading, serifBold, size, maxW), serifBold, size, margin, PAGE_H / 2 + size + 6);
      if (s.bullets[0]) drawLines(wrap(s.bullets[0], sans, 13, maxW), sans, 13, margin, after - 4, mutedFg);
    } else if (s.type === "quote") {
      const lines = wrap(`"${s.sub ?? ""}"`, serifItalic, 20, maxW - 60);
      const blockH = lines.length * 26;
      drawLines(lines, serifItalic, 20, margin + 30, PAGE_H / 2 + blockH / 2);
    } else if (s.type === "stat") {
      const [num, ...rest] = (s.sub ?? "").split("|").map((x) => x.trim());
      const numText = pdfSafe(num ?? "");
      const numW = serifBold.widthOfTextAtSize(numText, 54);
      page.drawText(numText, { x: (PAGE_W - numW) / 2, y: PAGE_H / 2 + 10, size: 54, font: serifBold, color: C_ACCENT });
      const label = pdfSafe(rest.join(" ") || s.heading);
      const labelW = sans.widthOfTextAtSize(label, 14);
      page.drawText(label, { x: (PAGE_W - labelW) / 2, y: PAGE_H / 2 - 30, size: 14, font: sans, color: mutedFg });
    } else {
      // content / two-column: heading + hairline + bullets.
      const after = drawLines(wrap(s.heading, serifBold, 20, maxW), serifBold, 20, margin, PAGE_H - 34);
      page.drawRectangle({ x: margin, y: after - 6, width: maxW, height: 1, color: C_LINE });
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
  }
  fs.writeFileSync(file, await doc.save());
}

/**
 * Render slide markdown to BOTH a real .pptx and a matching .pdf (same theme,
 * one PDF page per slide — no office software needed to view or share it).
 * The filename is derived from the deck's OWN title slide so every deck is
 * identifiable on disk, and collisions get -2/-3 suffixes — a second request
 * always creates NEW files rather than overwriting the previous deliverable.
 * `fallbackName` is used only when no usable title heading exists.
 * Returns the written paths (pptx first).
 */
export async function exportDeck(slideMarkdown: string, fallbackName: string, dir = process.cwd()): Promise<string[]> {
  const slides = parseSlideMarkdown(slideMarkdown);
  const titleHeading = slides.find((s) => s.type === "title")?.heading || slides[0]?.heading || "";
  const slug = toSlug(titleHeading, "").slice(0, 50) || toSlug(fallbackName, "deck");
  const base = slug.endsWith("deck") ? slug : `${slug}-deck`;
  const basename = uniqueBasename(dir, base.replace(/^-+/, ""), ["pptx", "pdf"]);

  const pptxFile = path.join(dir, `${basename}.pptx`);
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: "KORTEX_16x9", width: 10, height: 5.63 });
  pptx.layout = "KORTEX_16x9";
  for (const s of slides) renderSlide(pptx, s);
  await pptx.writeFile({ fileName: pptxFile });

  const pdfFile = path.join(dir, `${basename}.pdf`);
  const written = [pptxFile];
  try {
    await renderDeckPdf(slides, pdfFile);
    written.push(pdfFile);
  } catch {
    // The PDF is a companion copy — never fail the whole export over it.
  }
  return written;
}
