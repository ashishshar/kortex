import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import type { KortexConfig } from "./config.js";
import { gateway } from "./gateway.js";
import { ensureOutDir } from "./outdir.js";
import { toSlug, uniqueBasename } from "./export.js";

/**
 * Company-site screenshots for decks — WRITE-FIRST.
 *
 * 1) discoverCompanySite → homepage markdown + labeled page candidates (no flood of shots)
 * 2) writer picks semantic [[SITE_SHOT:brands]] etc. matching the slide claim
 * 3) resolveShotsForDeckDraft → capture ONLY pages that match those visual slides
 *
 * Never: blind homepage bands pasted by index onto unrelated beats.
 */

export type SiteShotRole = "hero" | "product" | "social" | "other";

/** Concrete page key used in [[SITE_SHOT:brands]] markers. */
export type SitePageKey =
  | "hero"
  | "brands"
  | "avatars"
  | "product"
  | "features"
  | "pricing"
  | "work"
  | "about"
  | "studio"
  | "solutions"
  | "page";

export interface SiteCapture {
  url: string;
  title: string;
  markdown: string;
  localPath: string;
  band: string;
  role: SiteShotRole;
  pageKey: SitePageKey;
}

export interface SitePageCandidate {
  pageKey: SitePageKey;
  url: string;
  /** Short hint for the writer (from path + nearby markdown). */
  hint: string;
}

export interface SiteDiscovery {
  homeUrl: string;
  title: string;
  markdown: string;
  pages: SitePageCandidate[];
}

const URL_RE = /https?:\/\/[^\s)\]>"']+/gi;
const MIN_BYTES = 40_000;
const JUNK_PATH_RE = /faq|contact|login|signin|signup|careers?|privacy|terms|cookie|newsletter|blog\/|docs?\//i;

const PAGE_KEY_RULES: Array<{ key: SitePageKey; re: RegExp; role: SiteShotRole }> = [
  { key: "brands", re: /brand/i, role: "product" },
  { key: "avatars", re: /avatar|expert|presence/i, role: "product" },
  { key: "product", re: /\/product|products?\b/i, role: "product" },
  { key: "features", re: /feature|platform/i, role: "product" },
  { key: "pricing", re: /pricing|plans?/i, role: "product" },
  { key: "work", re: /work|portfolio|case-stud|showcase/i, role: "product" },
  { key: "solutions", re: /solution|service/i, role: "product" },
  { key: "studio", re: /studio/i, role: "product" },
  { key: "about", re: /about|team|company|invest/i, role: "social" },
];

export function extractUrls(text: string): string[] {
  const found = text.match(URL_RE) ?? [];
  const cleaned = found.map((u) => u.replace(/[.,;:]+$/, ""));
  return [...new Set(cleaned)];
}

export function pickBestSiteUrl(candidates: string[], companyHint: string): string | null {
  if (candidates.length === 0) return null;
  const hint = companyHint.toLowerCase().replace(/[^a-z0-9]/g, "");
  const scored = candidates.map((raw) => {
    let u: URL;
    try { u = new URL(raw); } catch { return { raw, score: -100 }; }
    const host = u.hostname.replace(/^www\./, "").toLowerCase();
    let score = 0;
    if (host.includes(hint) && hint.length >= 3) score += 50;
    if (u.pathname === "/" || u.pathname === "") score += 20;
    if (/linkedin\.com|twitter\.com|x\.com|facebook\.com|youtube\.com|crunchbase\.com|wikipedia\.org|apps\.apple|play\.google/i.test(host)) score -= 40;
    if (/\.ai$|\.io$|\.com$|\.co$|\.app$/i.test(host)) score += 5;
    if (u.protocol === "https:") score += 2;
    return { raw: u.origin + (u.pathname === "/" ? "" : u.pathname.replace(/\/$/, "")), score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0].score > -50 ? scored[0].raw : null;
}

async function downloadImage(url: string, dest: string): Promise<boolean> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
    if (!res.ok) return false;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 2_000) return false;
    fs.writeFileSync(dest, buf);
    return true;
  } catch {
    return false;
  }
}

function sipsSize(file: string): { w: number; h: number } | null {
  const r = spawnSync("sips", ["-g", "pixelWidth", "-g", "pixelHeight", file], { encoding: "utf8" });
  if (r.status !== 0) return null;
  const w = Number((r.stdout.match(/pixelWidth:\s*(\d+)/) || [])[1]);
  const h = Number((r.stdout.match(/pixelHeight:\s*(\d+)/) || [])[1]);
  if (!w || !h) return null;
  return { w, h };
}

export function isUsableSiteShot(file: string): boolean {
  try {
    const st = fs.statSync(file);
    if (st.size < MIN_BYTES) return false;
    const size = sipsSize(file);
    if (!size) return st.size >= MIN_BYTES;
    if (size.w < 600 || size.h < 400) return false;
    return true;
  } catch {
    return false;
  }
}

function sameHost(a: string, b: string): boolean {
  try {
    return new URL(a).hostname.replace(/^www\./, "") === new URL(b).hostname.replace(/^www\./, "");
  } catch {
    return false;
  }
}

function normalizeUrl(u: string): string {
  try {
    const parsed = new URL(u);
    parsed.hash = "";
    return parsed.origin + parsed.pathname.replace(/\/$/, "") || parsed.origin;
  } catch {
    return u.replace(/\/$/, "");
  }
}

export function roleFromBand(band: string): SiteShotRole {
  const b = band.toLowerCase();
  if (/hero|home|cover|landing/.test(b)) return "hero";
  if (/about|customer|invest|team|press|backed|social/.test(b)) return "social";
  if (/product|feature|brand|avatar|work|portfolio|pricing|solution|service|studio|platform|demo/.test(b)) return "product";
  return "other";
}

export function inferRoleFromPath(filePath: string): SiteShotRole {
  const base = path.basename(filePath).toLowerCase();
  if (/section-[2-9]|faq|footer/.test(base)) return "other";
  return roleFromBand(base);
}

function pageKeyFromPath(pathname: string): SitePageKey {
  const p = pathname.toLowerCase();
  for (const rule of PAGE_KEY_RULES) {
    if (rule.re.test(p)) return rule.key;
  }
  const seg = pathname.split("/").filter(Boolean)[0]?.toLowerCase().replace(/[^a-z0-9-]/g, "") || "";
  if (seg && ["brands", "avatars", "product", "features", "pricing", "work", "about", "studio", "solutions"].includes(seg)) {
    return seg as SitePageKey;
  }
  return "page";
}

function buildPageCatalog(homeUrl: string, markdown: string): SitePageCandidate[] {
  const home = normalizeUrl(homeUrl);
  const pages: SitePageCandidate[] = [{
    pageKey: "hero",
    url: home,
    hint: "Homepage hero — positioning / overall product",
  }];
  const seen = new Set<string>([home]);
  const links = extractUrls(markdown).filter((u) => sameHost(u, homeUrl));

  for (const raw of links) {
    const norm = normalizeUrl(raw);
    if (seen.has(norm)) continue;
    let pathname = "/";
    try { pathname = new URL(raw).pathname; } catch { continue; }
    if (JUNK_PATH_RE.test(pathname)) continue;
    const key = pageKeyFromPath(pathname);
    if (key === "page") continue;
    if (pages.some((p) => p.pageKey === key)) continue;
    seen.add(norm);
    pages.push({
      pageKey: key,
      url: norm,
      hint: `${key} page — use when the slide is about ${key}`,
    });
  }

  // Common suffixes if markdown missed them
  let origin = homeUrl;
  try { origin = new URL(homeUrl).origin; } catch { /* */ }
  for (const suf of ["/brands", "/avatars", "/product", "/features", "/pricing", "/work", "/about", "/solutions"]) {
    const key = pageKeyFromPath(suf);
    if (pages.some((p) => p.pageKey === key)) continue;
    const candidate = normalizeUrl(origin + suf);
    if (seen.has(candidate)) continue;
    pages.push({ pageKey: key, url: candidate, hint: `${key} page (likely path)` });
  }
  return pages.slice(0, 10);
}

/** Find site + page catalog. Does NOT screenshot a bunch of pages. */
export async function discoverCompanySite(
  cfg: KortexConfig,
  companyOrBrief: string,
  researchDigest = "",
  onStage?: (text: string) => void,
): Promise<SiteDiscovery | null> {
  const hint = companyOrBrief.trim().slice(0, 120);
  let url = pickBestSiteUrl(extractUrls(`${researchDigest}\n${hint}`), hint);

  if (!url) {
    onStage?.(`finding website for ${hint.slice(0, 40)}`);
    const data = await gateway(cfg, "/research", { query: `${hint} official website` }, 30_000);
    const results = (data?.results as Array<{ title?: string; url?: string }> | undefined) ?? [];
    url = pickBestSiteUrl(results.map((r) => r.url || "").filter(Boolean), hint);
    if (!url && results[0]?.url) url = results[0].url;
  }
  if (!url) return null;

  onStage?.(`reading site structure: ${url}`);
  const data = await gateway(cfg, "/research", { url }, 60_000);
  if (!data || data.__error) return null;
  const markdown = typeof data.markdown === "string" ? data.markdown : "";
  const title = typeof data.title === "string" ? data.title : "";
  const finalUrl = typeof data.url === "string" && data.url ? data.url : url;
  const pages = buildPageCatalog(finalUrl, markdown || researchDigest);

  return {
    homeUrl: finalUrl,
    title,
    markdown: markdown.slice(0, 4000),
    pages,
  };
}

export async function captureSiteUrl(
  cfg: KortexConfig,
  url: string,
  opts?: { fullPage?: boolean; label?: string; band?: string; pageKey?: SitePageKey },
): Promise<SiteCapture | null> {
  const data = await gateway(
    cfg,
    "/research",
    { url, screenshot: true, fullPage: opts?.fullPage === true },
    opts?.fullPage ? 120_000 : 90_000,
  );
  if (!data || data.__error) return null;
  const shotUrl = typeof data.screenshotUrl === "string" ? data.screenshotUrl : "";
  const title = typeof data.title === "string" ? data.title : "";
  const markdown = typeof data.markdown === "string" ? data.markdown : "";
  const finalUrl = typeof data.url === "string" && data.url ? data.url : url;
  if (!shotUrl) return null;

  const pageKey = opts?.pageKey || pageKeyFromPath(new URL(finalUrl).pathname || "/");
  const band = opts?.band || pageKey;
  const dir = ensureOutDir("site-shots");
  const slug = toSlug(opts?.label || title || finalUrl, "site").slice(0, 40) || "site";
  const base = uniqueBasename(dir, `${slug}-${band}`, ["png"]);
  const localPath = path.join(dir, `${base}.png`);
  const ok = await downloadImage(shotUrl, localPath);
  if (!ok || !isUsableSiteShot(localPath)) {
    try { fs.unlinkSync(localPath); } catch { /* */ }
    return null;
  }
  return {
    url: finalUrl,
    title,
    markdown: markdown.slice(0, 4000),
    localPath,
    band,
    role: pageKey === "hero" ? "hero" : roleFromBand(pageKey),
    pageKey: pageKey === "page" ? "product" : pageKey,
  };
}

/** Score how well a page key / hint matches slide copy. */
export function scorePageForSlide(slideText: string, page: SitePageCandidate): number {
  const t = slideText.toLowerCase();
  const key = page.pageKey;
  let score = 0;
  if (key === "hero" && /\b(solution|what we|position|studio|overall|platform)\b/.test(t)) score += 30;
  if (key === "brands" && /\b(brand|film|campaign|ad|marketing|commercial)\b/.test(t)) score += 50;
  if (key === "avatars" && /\b(avatar|expert|presence|founder|creator|tiktok|instagram|youtube)\b/.test(t)) score += 50;
  if (key === "product" && /\b(product|platform|workflow|how|deliver)\b/.test(t)) score += 35;
  if (key === "features" && /\b(feature|capability|how it works|workflow)\b/.test(t)) score += 40;
  if (key === "work" && /\b(work|portfolio|proof|example|case)\b/.test(t)) score += 40;
  if (key === "pricing" && /\b(price|pricing|model|revenue|acv|package)\b/.test(t)) score += 35;
  if (key === "about" && /\b(team|about|backed|investor|traction|company)\b/.test(t)) score += 40;
  if (key === "solutions" && /\b(solution|offer|engagement)\b/.test(t)) score += 35;
  if (key === "studio" && /\b(studio|production)\b/.test(t)) score += 25;
  // Prefer specific pages over hero when slide is specific
  if (key !== "hero" && score >= 35) score += 5;
  if (key === "hero" && score < 20) score += 5; // weak default
  return score;
}

const MARKER_RE = /\[\[SITE_SHOT(?::([a-zA-Z0-9_-]+))?\]\]/gi;

/** Named or numeric markers the writer used, in order of appearance. */
export function extractSiteShotMarkers(md: string): string[] {
  const out: string[] = [];
  for (const m of md.matchAll(MARKER_RE)) {
    const token = (m[1] ?? "0").toLowerCase();
    out.push(token);
  }
  return out;
}

/**
 * For each visual slide, pick the best matching site page from the catalog
 * (by slide heading+bullets AND any named marker), capture it, rewrite markers
 * to numeric [[SITE_SHOT:N]] in document order.
 */
export async function resolveShotsForDeckDraft(
  cfg: KortexConfig,
  discovery: SiteDiscovery,
  draftMd: string,
  companyLabel: string,
  onStage?: (text: string) => void,
): Promise<{ captures: SiteCapture[]; draft: string; researchExtra: string }> {
  const blocks = draftMd.split(/\n(?=## Slide )/).filter(Boolean);
  const captures: SiteCapture[] = [];
  const urlToCapture = new Map<string, SiteCapture>();
  const rewritten: string[] = [];
  let shotOrdinal = 0;

  for (const block of blocks) {
    const lines = block.split("\n");
    const header = lines.find((l) => /^## Slide /i.test(l.trim())) || "";
    const type = (header.match(/—\s*(\S+)/)?.[1] || "content").toLowerCase();
    const body = lines.join("\n");
    const hasMarker = MARKER_RE.test(body);
    MARKER_RE.lastIndex = 0;
    const isVisualType = type === "split" || type === "photo-band";

    if (!hasMarker && !isVisualType) {
      rewritten.push(block);
      continue;
    }

    // Prefer named marker if present
    const markers = extractSiteShotMarkers(body);
    const named = markers.find((m) => !/^\d+$/.test(m));
    const slideText = body.replace(/\[\[SITE_SHOT[^\]]*\]\]/gi, " ").slice(0, 500);

    let page: SitePageCandidate | undefined;
    if (named) {
      page = discovery.pages.find((p) => p.pageKey === named);
    }
    if (!page) {
      const usedUrls = new Set([...urlToCapture.keys()]);
      const ranked = discovery.pages
        .map((p) => {
          let score = scorePageForSlide(slideText, p);
          // Prefer a fresh page so adjacent splits don't all get the same hero shot
          if (usedUrls.has(normalizeUrl(p.url))) score -= 40;
          return { p, score };
        })
        .sort((a, b) => b.score - a.score);
      page = ranked[0]?.score > 0 ? ranked[0].p : discovery.pages.find((p) => !usedUrls.has(normalizeUrl(p.url))) || discovery.pages[0];
    }
    if (!page) {
      rewritten.push(block);
      continue;
    }

    // Already used this URL on an earlier slide → skip re-binding (leave no marker)
    // unless this slide explicitly named that page key.
    const pageUrl = normalizeUrl(page.url);
    if (urlToCapture.has(pageUrl) && !named) {
      let next = body.replace(MARKER_RE, "").replace(/\n---\n\s*$/m, "\n").replace(/\n{3,}/g, "\n\n");
      rewritten.push(next.trimEnd() || block);
      continue;
    }

    // Skip weak matches on non-marker content slides
    if (!hasMarker && !isVisualType) {
      rewritten.push(block);
      continue;
    }
    // Only auto-attach on split/photo-band when marker exists OR type is visual with marker
    if (!hasMarker && isVisualType) {
      // Writer forgot marker — still match if heading looks product-related
      if (scorePageForSlide(slideText, page) < 25) {
        rewritten.push(block);
        continue;
      }
    }

    let cap = urlToCapture.get(normalizeUrl(page.url));
    if (!cap) {
      onStage?.(`capturing for slide · ${page.pageKey}: ${page.url}`);
      const shot = await captureSiteUrl(cfg, page.url, {
        fullPage: false,
        label: `${companyLabel}-${page.pageKey}`,
        band: page.pageKey,
        pageKey: page.pageKey,
      });
      if (shot) {
        cap = shot;
        urlToCapture.set(normalizeUrl(page.url), shot);
        captures.push(shot);
        onStage?.(`site shot saved ${shot.localPath} (${page.pageKey})`);
      }
    }

    if (!cap) {
      // Capture failed — strip dangling markers so export doesn't map them all to shot 0
      const cleaned = body
        .replace(MARKER_RE, "")
        .replace(/\n---\n\s*$/m, "\n")
        .replace(/\n{3,}/g, "\n\n")
        .trimEnd();
      rewritten.push(cleaned || block);
      continue;
    }

    const idx = captures.indexOf(cap);
    const n = idx >= 0 ? idx : shotOrdinal;
    shotOrdinal = Math.max(shotOrdinal, n + 1);

    let next = body.replace(MARKER_RE, `[[SITE_SHOT:${n}]]`);
    // If visual type had no marker, append one
    if (!MARKER_RE.test(body) && isVisualType) {
      MARKER_RE.lastIndex = 0;
      if (type === "split" && !/\n---\n/.test(next)) {
        next = `${next.trimEnd()}\n---\n- [[SITE_SHOT:${n}]]\n`;
      } else if (type === "split") {
        next = next.replace(/\n---\n([\s\S]*)$/, `\n---\n- [[SITE_SHOT:${n}]]\n`);
      } else {
        next = `${next.trimEnd()}\n- [[SITE_SHOT:${n}]]\n`;
      }
    }
    MARKER_RE.lastIndex = 0;
    // Dedupe multiple identical markers in one slide to one
    let seenMarker = false;
    next = next
      .split("\n")
      .filter((line) => {
        if (/\[\[SITE_SHOT/i.test(line)) {
          if (seenMarker) return false;
          seenMarker = true;
        }
        return true;
      })
      .join("\n");

    rewritten.push(next.startsWith("## ") ? next : next);
  }

  // Re-join: blocks may have lost ## prefix handling — use rewritten as-is
  const draft = rewritten.join("\n").replace(/\n{3,}/g, "\n\n");
  const researchExtra = [
    `SITE ${discovery.homeUrl} — captured ${captures.length} slide-matched screenshot(s) AFTER writing the story.`,
    ...captures.map((c, i) => `- [[SITE_SHOT:${i}]] page=${c.pageKey} → ${c.localPath}`),
  ].join("\n");

  return { captures, draft, researchExtra };
}

/** Writer-facing catalog: which named markers map to which pages. */
export function siteCatalogBlurb(discovery: SiteDiscovery): string {
  const lines = discovery.pages.map((p) => `- [[SITE_SHOT:${p.pageKey}]] — ${p.hint} (${p.url})`);
  return `## Company website pages (pick by MEANING, not order)
Use 2–3 markers as DASH BULLETS on the slides they illustrate.
Match the slide claim to the page — e.g. brand-film slide → [[SITE_SHOT:brands]], avatar/presence slide → [[SITE_SHOT:avatars]], overall solution → [[SITE_SHOT:hero]].
NEVER paste a random page onto an unrelated beat. Format: - [[SITE_SHOT:brands]]

Available:
${lines.join("\n")}

Site copy (ground claims; do not invent traction):
${discovery.markdown.slice(0, 900)}`;
}

/**
 * Legacy helper: discover + capture a small default pool (hero + top pages).
 * Prefer discover → write → resolveShotsForDeckDraft in the deck agent.
 */
export async function findAndCaptureCompanySite(
  cfg: KortexConfig,
  companyOrBrief: string,
  researchDigest = "",
  onStage?: (text: string) => void,
): Promise<{ captures: SiteCapture[]; researchExtra: string; discovery: SiteDiscovery | null }> {
  const discovery = await discoverCompanySite(cfg, companyOrBrief, researchDigest, onStage);
  if (!discovery) return { captures: [], researchExtra: "", discovery: null };

  onStage?.(`capturing homepage hero: ${discovery.homeUrl}`);
  const hero = await captureSiteUrl(cfg, discovery.homeUrl, {
    fullPage: false,
    label: companyOrBrief.slice(0, 40),
    band: "hero",
    pageKey: "hero",
  });
  const captures = hero ? [hero] : [];
  const researchExtra = siteCatalogBlurb(discovery);
  return { captures, researchExtra, discovery };
}
