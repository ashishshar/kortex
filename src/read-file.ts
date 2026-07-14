import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Read plain text out of a file the user points at — so an agent can ground on
 * an existing document (e.g. an old résumé) instead of a blank page. PDFs and
 * .docx are parsed via lazily-imported libraries (loaded only when such a file
 * is actually read); everything else is read as UTF-8.
 */

export function expandHome(p: string): string {
  return p.startsWith("~") ? path.join(os.homedir(), p.slice(1)) : p;
}

const DOC_EXT = "pdf|docx?|txt|md|markdown|rtf|json|text";
const IMAGE_EXT = "png|jpe?g|gif|webp";

/** Find a real, existing file path matching a given extension pattern (else null). */
function findPathByExt(text: string, extPattern: string): string | null {
  const t = text.trim();
  if (!t) return null;
  const whole = expandHome(t.replace(/^['"]|['"]$/g, ""));
  try {
    if (fs.existsSync(whole) && fs.statSync(whole).isFile() && new RegExp(`\\.(?:${extPattern})$`, "i").test(whole)) return whole;
  } catch { /* ignore */ }
  const m = t.match(new RegExp(`(~?[^\\s'"]*\\.(?:${extPattern}))`, "i"));
  if (m) { const e = expandHome(m[1]); try { if (fs.existsSync(e) && fs.statSync(e).isFile()) return e; } catch { /* ignore */ } }
  return null;
}

/** Find a real, existing DOCUMENT file path mentioned in a blob of text (else null). */
export function findFilePath(text: string): string | null {
  return findPathByExt(text, DOC_EXT);
}

/** Find a real, existing IMAGE file path mentioned in a blob of text (else null). */
export function findImagePath(text: string): string | null {
  return findPathByExt(text, IMAGE_EXT);
}

const MIME_BY_EXT: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp" };

/** Read a local image and base64-encode it as a data: URL a vision-capable model can see. */
export function readImageAsDataUrl(file: string): { ok: boolean; dataUrl: string; error?: string } {
  try {
    const ext = path.extname(file).toLowerCase();
    const mime = MIME_BY_EXT[ext];
    if (!mime) return { ok: false, dataUrl: "", error: `Unsupported image type: ${ext}` };
    const stat = fs.statSync(file);
    if (stat.size > 20 * 1024 * 1024) return { ok: false, dataUrl: "", error: "Image is over 20MB — too large to send." };
    const b64 = fs.readFileSync(file).toString("base64");
    return { ok: true, dataUrl: `data:${mime};base64,${b64}` };
  } catch (e) {
    return { ok: false, dataUrl: "", error: e instanceof Error ? e.message : String(e) };
  }
}

/** Extract text from a file: .pdf/.docx via parsers, otherwise raw UTF-8. */
export async function readTextFromFile(file: string): Promise<{ ok: boolean; text: string; error?: string }> {
  try {
    const ext = path.extname(file).toLowerCase();
    const buf = fs.readFileSync(file);
    if (ext === ".pdf") {
      const { PDFParse } = (await import("pdf-parse")) as any;
      const parser = new PDFParse({ data: buf });
      try {
        const d = await parser.getText();
        return { ok: true, text: String(d?.text ?? "").trim() };
      } finally {
        await parser.destroy?.();
      }
    }
    if (ext === ".docx") {
      const mod: any = await import("mammoth");
      const mammoth = mod.default ?? mod;
      const d = await mammoth.extractRawText({ buffer: buf });
      return { ok: true, text: String(d?.value ?? "").trim() };
    }
    if (ext === ".doc") return { ok: false, text: "", error: "Old .doc isn't supported — save it as .docx or .pdf, or paste the text." };
    return { ok: true, text: buf.toString("utf8").trim() };
  } catch (e) {
    return { ok: false, text: "", error: e instanceof Error ? e.message : String(e) };
  }
}
