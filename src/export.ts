import fs from "node:fs";
import path from "node:path";
import { Document, Packer, Paragraph, TextRun, HeadingLevel } from "docx";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

/**
 * Turn a generated Markdown deliverable (a résumé, a report…) into a real file
 * the user can actually send: a .docx (editable, ATS-friendly) or a clean .pdf.
 * We parse a regular Markdown shape (`# title`, `## section`, `- bullet`,
 * `**bold**`, plain lines) — not a full Markdown engine.
 */

export type FileFormat = "pdf" | "docx";

/** Split a line into bold / regular runs on `**…**`. */
function splitRuns(text: string): { text: string; bold: boolean }[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g).filter((p) => p.length > 0);
  return parts.map((p) => (/^\*\*[^*]+\*\*$/.test(p) ? { text: p.slice(2, -2), bold: true } : { text: p, bold: false }));
}

interface Line {
  kind: "h1" | "h2" | "h3" | "bullet" | "text" | "blank";
  text: string;
}
function parseLines(md: string): Line[] {
  return md.split("\n").map((raw) => {
    const l = raw.replace(/\s+$/g, "");
    if (!l.trim()) return { kind: "blank", text: "" };
    if (/^#\s+/.test(l)) return { kind: "h1", text: l.replace(/^#\s+/, "") };
    if (/^##\s+/.test(l)) return { kind: "h2", text: l.replace(/^##\s+/, "") };
    if (/^###\s+/.test(l)) return { kind: "h3", text: l.replace(/^###\s+/, "") };
    if (/^\s*[-*]\s+/.test(l)) return { kind: "bullet", text: l.replace(/^\s*[-*]\s+/, "") };
    return { kind: "text", text: l };
  });
}

async function writeDocx(md: string, file: string): Promise<void> {
  const lines = parseLines(md);
  const paras: Paragraph[] = [];
  for (const ln of lines) {
    if (ln.kind === "blank") { paras.push(new Paragraph({ text: "" })); continue; }
    const runs = splitRuns(ln.text).map((r) => new TextRun({ text: r.text, bold: r.bold || ln.kind === "h1" || ln.kind === "h2" || ln.kind === "h3" }));
    if (ln.kind === "h1") paras.push(new Paragraph({ heading: HeadingLevel.TITLE, children: runs }));
    else if (ln.kind === "h2") paras.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: runs }));
    else if (ln.kind === "h3") paras.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: runs }));
    else if (ln.kind === "bullet") paras.push(new Paragraph({ bullet: { level: 0 }, children: runs }));
    else paras.push(new Paragraph({ children: runs }));
  }
  const doc = new Document({ sections: [{ children: paras }] });
  fs.writeFileSync(file, await Packer.toBuffer(doc));
}

/** Map characters the standard Helvetica (WinAnsi) font can't encode to safe
 * ASCII, and strip anything else outside Latin-1 — otherwise pdf-lib throws
 * (e.g. on "→" in "before→after", smart quotes, em dashes, exotic bullets). */
export function pdfSafe(s: string): string {
  return s
    .replace(/[‘’‚‛]/g, "'")
    .replace(/[“”„]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/[→↦➡]/g, "->")
    .replace(/←/g, "<-")
    .replace(/[•●▪‣⁃]/g, "-")
    .replace(/[^\x09\x0A\x0D\x20-\xFF]/g, ""); // strip remaining non-Latin-1
}

async function writePdf(md: string, file: string): Promise<void> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const pageW = 612, pageH = 792, margin = 54;
  const maxW = pageW - margin * 2;
  let page = doc.addPage([pageW, pageH]);
  let y = pageH - margin;

  const ensureSpace = (needed: number) => {
    if (y - needed < margin) { page = doc.addPage([pageW, pageH]); y = pageH - margin; }
  };
  const wrap = (text: string, f: typeof font, size: number, indent: number): string[] => {
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let cur = "";
    for (const w of words) {
      const trial = cur ? `${cur} ${w}` : w;
      if (f.widthOfTextAtSize(trial, size) > maxW - indent && cur) { lines.push(cur); cur = w; }
      else cur = trial;
    }
    if (cur) lines.push(cur);
    return lines.length ? lines : [""];
  };
  const draw = (text: string, size: number, f: typeof font, indent = 0, gap = 3) => {
    const stripped = pdfSafe(text.replace(/\*\*/g, ""));
    for (const wl of wrap(stripped, f, size, indent)) {
      ensureSpace(size + gap);
      page.drawText(wl, { x: margin + indent, y: y - size, size, font: f, color: rgb(0.1, 0.1, 0.1) });
      y -= size + gap;
    }
  };

  for (const ln of parseLines(md)) {
    if (ln.kind === "blank") { y -= 5; continue; }
    if (ln.kind === "h1") { y -= 4; draw(ln.text, 18, bold, 0, 5); y -= 3; }
    else if (ln.kind === "h2") { y -= 6; draw(ln.text, 13, bold, 0, 4); }
    else if (ln.kind === "h3") { draw(ln.text, 11, bold, 0, 3); }
    else if (ln.kind === "bullet") { ensureSpace(11); page.drawText("-", { x: margin, y: y - 10, size: 10, font, color: rgb(0.1, 0.1, 0.1) }); draw(ln.text, 10, font, 14); }
    else draw(ln.text, 10, font, 0);
  }
  fs.writeFileSync(file, await doc.save());
}

/**
 * Turn arbitrary text (a title, a name) into a safe filename slug. */
export function toSlug(text: string, fallback = "document"): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || fallback;
}

/**
 * Resolve a basename that does not collide with ANY of the given extensions in
 * `dir` — "sam-lee-resume", else "sam-lee-resume-2", "-3"… Checking all
 * extensions JOINTLY keeps multi-format deliverables (a résumé's .pdf + .docx)
 * on one shared basename instead of drifting apart across re-runs. This is why
 * every export creates a NEW file per request instead of overwriting the last
 * one — a user asking twice gets two deliverables, like browser downloads.
 */
export function uniqueBasename(dir: string, slug: string, exts: string[]): string {
  const collides = (base: string) => exts.some((e) => fs.existsSync(path.join(dir, `${base}.${e}`)));
  if (!collides(slug)) return slug;
  for (let n = 2; n < 1000; n++) {
    if (!collides(`${slug}-${n}`)) return `${slug}-${n}`;
  }
  return `${slug}-${Date.now()}`; // practically unreachable
}

/**
 * Write `text` as `format` to `<dir>/<basename>.<ext>`. The caller is expected
 * to have resolved a unique basename (uniqueBasename) so nothing is ever
 * overwritten; this function writes exactly the path it is given.
 */
export async function exportToFile(text: string, format: FileFormat, basename: string, dir: string): Promise<string> {
  const file = path.join(dir, `${toSlug(basename)}.${format}`);
  if (format === "docx") await writeDocx(text, file);
  else await writePdf(text, file);
  return file;
}

/** Which formats the request asked for; defaults to BOTH, negation-aware. */
export function requestedFormats(task: string): FileFormat[] {
  const t = task.toLowerCase();
  const NEG = (w: string) => new RegExp(`\\b(don'?t|do not|no|not|without|skip)\\s+(need\\s+|want\\s+)?(the\\s+)?${w}\\b`).test(t);
  const negPdf = NEG("pdf");
  const negDocx = NEG("docx?") || NEG("word");
  const wantsPdf = /\bpdf\b/.test(t) && !negPdf;
  const wantsDocx = /\b(docx?|word|ms ?word|google ?docs?)\b/.test(t) && !negDocx;
  if (wantsPdf && !wantsDocx) return ["pdf"];
  if (wantsDocx && !wantsPdf) return ["docx"];
  const out: FileFormat[] = [];
  if (!negPdf) out.push("pdf");
  if (!negDocx) out.push("docx");
  return out;
}

/** True if the CV draft is mostly unfilled [ADD: …] placeholders. */
export function placeholderDensity(text: string): number {
  const lines = text.split("\n").filter((l) => l.trim().length > 0);
  if (lines.length === 0) return 0;
  return lines.filter((l) => /\[ADD:/i.test(l)).length / lines.length;
}
