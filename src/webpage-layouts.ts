/**
 * Layout variants for landing pages — used by writer recipe + fallback HTML.
 * Stops every run shipping the same split-hero / alternating-band skin.
 */

import type { WebpageTheme } from "./webpage-theme.js";

export const LAYOUT_VARIANTS = [
  "split-media",
  "centered-bleed",
  "editorial-left",
  "bento-proof",
  "stacked-type",
] as const;

export type LayoutVariant = (typeof LAYOUT_VARIANTS)[number];

/** Minimal plan shape (avoids circular import with webpage-plan). */
export interface LayoutPlan {
  audience: string;
  headline: string;
  subheadline: string;
  primaryCta: string;
  secondaryCta: string;
  seoTitle: string;
  seoDescription: string;
  sections: Array<{
    id: string;
    kind: string;
    purpose: string;
    keyCopy: string;
    falImage: string;
  }>;
}

/** Stable but run-sensitive hash → layout pick. */
export function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function pickLayoutVariant(seed: string): LayoutVariant {
  return LAYOUT_VARIANTS[hashSeed(seed) % LAYOUT_VARIANTS.length];
}

export function heroLayoutForVariant(v: LayoutVariant): WebpageTheme["heroLayout"] {
  if (v === "centered-bleed" || v === "stacked-type") return "centered";
  if (v === "editorial-left") return "editorial-left";
  return "split";
}

/** Short recipe for the LLM writer — not a full HTML dump. */
export function layoutRecipeBlurb(variant: LayoutVariant): string {
  const recipes: Record<LayoutVariant, string> = {
    "split-media":
      "LAYOUT RECIPE (must follow): Desktop hero = 2-col text LEFT + media RIGHT. Body = alternating text/media rows. CTA band solid accent or surface. Sharp modern SaaS.",
    "centered-bleed":
      "LAYOUT RECIPE (must follow): Hero = centered type, full-bleed media strip BELOW CTAs (not beside). Body = stacked editorial sections with max-width ~40rem for copy; media full-bleed between sections. Not a 2-col hero.",
    "editorial-left":
      "LAYOUT RECIPE (must follow): Hero = asymmetric ~2fr/1fr with huge left type and small media rail. Body = magazine: pull-quote, numbered list strip, one wide image. Type-led, not product-card grid.",
    "bento-proof":
      "LAYOUT RECIPE (must follow): Compact hero (type + CTA only). Next section = CSS bento grid (uneven cells: 1 large + 2–3 small) for benefits. Then a how/agenda list. Avoid symmetric 3-equal cards.",
    "stacked-type":
      "LAYOUT RECIPE (must follow): Type-first dark or light canvas. Huge h1, minimal chrome. Image only in 1–2 later bands. Sections as numbered chapters (01 / 02 / 03). Sparse — lots of negative space.",
  };
  return `## LOCKED LAYOUT VARIANT: ${variant}\n${recipes[variant]}\nDo NOT default to a generic split-hero + pill buttons if this recipe says otherwise. Invent fresh class names; do not reuse .hero-grid/.band/.split from other runs.`;
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
}

function rootCss(theme: WebpageTheme): string {
  return `:root {
  --bg: #${theme.bg}; --surface: #${theme.surface}; --ink: #${theme.ink}; --muted: #${theme.muted};
  --accent: #${theme.accent}; --accent-text: #${theme.accentText}; --hero-bg: #${theme.heroBg}; --hero-ink: #${theme.heroInk};
  --border: #${theme.border}; --radius: ${theme.radius};
  --font-display: ${theme.fontDisplay}; --font-body: ${theme.fontBody};
}`;
}

function shell(plan: LayoutPlan, theme: WebpageTheme, style: string, body: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(plan.seoTitle)}</title>
<meta name="description" content="${esc(plan.seoDescription)}" />
<link rel="canonical" href="[ADD: your domain]/…" />
<meta property="og:title" content="${esc(plan.seoTitle)}" />
<meta property="og:description" content="${esc(plan.seoDescription)}" />
<meta property="og:type" content="website" />
<style>
${rootCss(theme)}
* { box-sizing: border-box; }
body { margin: 0; font-family: var(--font-body); background: var(--bg); color: var(--ink);
  font-size: clamp(1rem, 0.95rem + 0.25vw, 1.125rem); line-height: 1.55; letter-spacing: -0.011em; }
img { max-width: 100%; height: auto; display: block; }
.wrap { width: min(100% - 2.5rem, 72rem); margin-inline: auto; }
.btn { display: inline-flex; align-items: center; justify-content: center; min-height: 3rem; padding: 0.85rem 1.35rem;
  background: var(--accent); color: var(--accent-text); border-radius: 999px; text-decoration: none; font-weight: 600; }
.btn-ghost { display: inline-flex; align-items: center; min-height: 3rem; padding: 0.85rem 1.15rem;
  border: 1px solid var(--border); border-radius: 999px; text-decoration: none; color: inherit; }
${style}
</style>
</head>
<body>
${body}
</body>
</html>`;
}

function heroImg(plan: LayoutPlan, fal: string | undefined): string {
  const slot = fal && fal !== "none" ? fal : "hero";
  return `<img data-kortex-img="${esc(slot)}" alt="${esc(plan.headline)}" width="1200" height="900" />`;
}

function sectionBlocks(
  rest: LayoutPlan["sections"],
  mode: "split" | "stack" | "bento" | "chapters",
): string {
  if (mode === "bento") {
    const cells = rest
      .filter((s) => s.kind !== "cta" && s.kind !== "footer")
      .slice(0, 5)
      .map((s, i) => {
        const big = i === 0 ? " cell-lg" : "";
        return `<article class="cell${big}" id="${esc(s.id)}">
  <p class="kicker">${esc(s.kind)}</p>
  <h2>${esc(s.purpose.slice(0, 72))}</h2>
  <p>${esc(s.keyCopy.slice(0, 220))}</p>
  ${s.falImage !== "none" ? `<img data-kortex-img="${esc(String(s.falImage))}" alt="" width="800" height="500" />` : ""}
</article>`;
      })
      .join("\n");
    const cta = rest.find((s) => s.kind === "cta" || s.kind === "footer");
    return `<section class="bento wrap">${cells}</section>
${cta ? `<section class="cta-band" id="${esc(cta.id)}"><div class="wrap"><h2>${esc(cta.purpose.slice(0, 80))}</h2><p>${esc(cta.keyCopy.slice(0, 200))}</p></div></section>` : ""}`;
  }

  if (mode === "chapters") {
    return rest
      .map((s, i) => {
        const n = String(i + 1).padStart(2, "0");
        const fal =
          s.falImage !== "none"
            ? `<figure class="chap-media"><img data-kortex-img="${esc(String(s.falImage))}" alt="" width="1200" height="675" /></figure>`
            : "";
        return `<section class="chapter" id="${esc(s.id)}">
  <div class="wrap">
    <p class="chap-num">${n}</p>
    <h2>${esc(s.purpose.slice(0, 90))}</h2>
    <p class="lede">${esc(s.keyCopy)}</p>
    ${fal}
  </div>
</section>`;
      })
      .join("\n");
  }

  return rest
    .map((s, i) => {
      const fal =
        s.falImage !== "none"
          ? `<figure class="shot"><img data-kortex-img="${esc(String(s.falImage))}" alt="${esc(s.purpose)}" width="1200" height="675" /></figure>`
          : mode === "split"
            ? `<div class="shot shot-empty" aria-hidden="true"></div>`
            : "";
      const flip = mode === "split" && i % 2 === 1 ? " flip" : "";
      return `<section class="band${flip}" id="${esc(s.id)}">
  <div class="wrap ${mode === "split" ? "split" : "stack"}">
    <div>
      <p class="kicker">${esc(s.kind)}</p>
      <h2>${esc(s.purpose.slice(0, 90))}</h2>
      <p class="lede">${esc(s.keyCopy)}</p>
    </div>
    ${fal}
  </div>
</section>`;
    })
    .join("\n");
  }

/** Deterministic multi-variant fallback — different layout each seed. */
export function htmlFromLandingPlanVariant(
  plan: LayoutPlan,
  theme: WebpageTheme,
  variant: LayoutVariant,
): string {
  const hero = plan.sections.find((s) => s.kind === "hero");
  const rest = plan.sections.filter((s) => s.kind !== "hero");
  const media = heroImg(plan, hero ? String(hero.falImage) : "hero");
  const sub = esc(plan.subheadline || hero?.keyCopy || "");
  const audience = esc(plan.audience.slice(0, 56));
  const cta = esc(plan.primaryCta);
  const cta2 = plan.secondaryCta
    ? `<a class="btn-ghost" href="#${esc(rest[0]?.id || "details")}">${esc(plan.secondaryCta)}</a>`
    : "";

  if (variant === "centered-bleed") {
    const style = `
.hero { background: var(--hero-bg); color: var(--hero-ink); text-align: center; padding: clamp(4.5rem, 14vh, 8rem) 1.25rem 2.5rem; }
.kicker { letter-spacing: 0.16em; text-transform: uppercase; font-size: 0.7rem; color: var(--muted); margin: 0 0 1rem; }
.hero h1 { font-family: var(--font-display); font-size: clamp(2.6rem, 6vw, 4.6rem); line-height: 1.02;
  letter-spacing: -0.05em; margin: 0 auto 1rem; max-width: 16ch; font-weight: 700; }
.sub { color: var(--muted); max-width: 34rem; margin: 0 auto 1.75rem; font-size: clamp(1.05rem, 1.5vw, 1.25rem); }
.cta-row { display: flex; flex-wrap: wrap; gap: 0.75rem; justify-content: center; }
.bleed { width: 100%; max-height: min(52vh, 28rem); overflow: hidden; border-top: 1px solid var(--border); border-bottom: 1px solid var(--border); }
.bleed img { width: 100%; height: min(52vh, 28rem); object-fit: cover; }
.band { padding: clamp(3rem, 7vw, 5rem) 0; border-bottom: 1px solid var(--border); }
.stack { max-width: 40rem; margin-inline: auto; text-align: center; }
.band h2 { font-family: var(--font-display); font-size: clamp(1.6rem, 3vw, 2.3rem); letter-spacing: -0.035em; margin: 0 0 0.75rem; }
.lede { color: var(--muted); margin: 0; }
.shot { margin: 1.5rem auto 0; max-width: 48rem; border-radius: var(--radius); overflow: hidden; border: 1px solid var(--border); }
.shot img { width: 100%; aspect-ratio: 16/9; object-fit: cover; }
.kicker { margin: 0 0 0.75rem; color: var(--muted); text-transform: uppercase; letter-spacing: 0.12em; font-size: 0.72rem; }
.footer { text-align: center; padding: 4rem 1.25rem; color: var(--muted); }`;
    const body = `<main>
<header class="hero">
  <p class="kicker">${audience}</p>
  <h1>${esc(plan.headline)}</h1>
  <p class="sub">${sub}</p>
  <div class="cta-row"><a class="btn" href="#register">${cta}</a>${cta2}</div>
</header>
<div class="bleed">${media}</div>
${sectionBlocks(rest, "stack")}
</main>
<footer class="footer" id="register"><a class="btn" href="#register">${cta}</a><p>${esc(plan.audience)}</p></footer>`;
    return shell(plan, theme, style, body);
  }

  if (variant === "editorial-left") {
    const style = `
.hero { background: var(--hero-bg); color: var(--hero-ink); padding: clamp(4rem, 10vh, 7rem) 0; }
.hero-grid { display: grid; gap: 2.5rem; align-items: end; }
@media (min-width: 900px) { .hero-grid { grid-template-columns: 1.4fr 0.7fr; gap: 3.5rem; } }
.kicker { text-transform: uppercase; letter-spacing: 0.18em; font-size: 0.68rem; color: var(--muted); margin: 0 0 1.25rem; }
.hero h1 { font-family: var(--font-display); font-size: clamp(2.8rem, 6.5vw, 5rem); line-height: 0.98;
  letter-spacing: -0.055em; margin: 0 0 1.2rem; max-width: 11ch; font-weight: 700; }
.sub { color: var(--muted); max-width: 28rem; margin: 0 0 1.75rem; font-size: 1.1rem; }
.cta-row { display: flex; flex-wrap: wrap; gap: 0.75rem; }
.rail { border-radius: calc(var(--radius) + 4px); overflow: hidden; border: 1px solid var(--border); aspect-ratio: 3/4; background: var(--surface); }
.rail img { width: 100%; height: 100%; object-fit: cover; }
.band { padding: clamp(3.5rem, 8vw, 5.5rem) 0; border-top: 1px solid var(--border); }
.split { display: grid; gap: 2rem; }
@media (min-width: 860px) { .split { grid-template-columns: 1.15fr 0.85fr; gap: 3rem; align-items: center; } .flip .split > :first-child { order: 2; } }
.band h2 { font-family: var(--font-display); font-size: clamp(1.8rem, 3.2vw, 2.6rem); letter-spacing: -0.04em; margin: 0 0 0.85rem; max-width: 14ch; }
.lede { color: var(--muted); margin: 0; max-width: 34rem; }
.shot { margin: 0; border-radius: var(--radius); overflow: hidden; border: 1px solid var(--border); }
.shot img { width: 100%; aspect-ratio: 4/3; object-fit: cover; }
.shot-empty { min-height: 12rem; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); }
.kicker { color: var(--muted); }
.footer { padding: 4rem 1.25rem; text-align: left; color: var(--muted); border-top: 1px solid var(--border); }`;
    const body = `<main>
<header class="hero"><div class="wrap hero-grid">
  <div>
    <p class="kicker">${audience}</p>
    <h1>${esc(plan.headline)}</h1>
    <p class="sub">${sub}</p>
    <div class="cta-row"><a class="btn" href="#register">${cta}</a>${cta2}</div>
  </div>
  <div class="rail">${media}</div>
</div></header>
${sectionBlocks(rest, "split")}
</main>
<footer class="footer wrap" id="register"><a class="btn" href="#register">${cta}</a><p>${esc(plan.audience)}</p></footer>`;
    return shell(plan, theme, style, body);
  }

  if (variant === "bento-proof") {
    const style = `
.hero { background: var(--hero-bg); color: var(--hero-ink); padding: clamp(3.5rem, 9vh, 6rem) 0 2rem; }
.hero-inner { display: grid; gap: 1.5rem; max-width: 44rem; }
.kicker { text-transform: uppercase; letter-spacing: 0.14em; font-size: 0.7rem; color: var(--muted); margin: 0 0 0.75rem; }
.hero h1 { font-family: var(--font-display); font-size: clamp(2.2rem, 4.8vw, 3.6rem); line-height: 1.05;
  letter-spacing: -0.04em; margin: 0 0 0.85rem; font-weight: 700; }
.sub { color: var(--muted); margin: 0 0 1.25rem; }
.cta-row { display: flex; flex-wrap: wrap; gap: 0.75rem; }
.hero-media { margin-top: 1.5rem; border-radius: var(--radius); overflow: hidden; border: 1px solid var(--border); max-width: 36rem; }
.hero-media img { width: 100%; aspect-ratio: 16/10; object-fit: cover; }
.bento { display: grid; gap: 1rem; padding: 2rem 0 3rem; grid-template-columns: 1fr; }
@media (min-width: 800px) {
  .bento { grid-template-columns: repeat(6, 1fr); grid-auto-rows: minmax(10rem, auto); }
  .cell { grid-column: span 2; }
  .cell-lg { grid-column: span 4; grid-row: span 2; }
}
.cell { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: 1.35rem; }
.cell h2 { font-family: var(--font-display); font-size: 1.35rem; letter-spacing: -0.03em; margin: 0 0 0.5rem; }
.cell p { color: var(--muted); margin: 0; font-size: 0.95rem; }
.cell img { margin-top: 1rem; border-radius: calc(var(--radius) - 6px); width: 100%; aspect-ratio: 16/10; object-fit: cover; }
.kicker { margin: 0 0 0.5rem; }
.cta-band { background: var(--surface); border-top: 1px solid var(--border); padding: 3.5rem 0; text-align: center; }
.cta-band h2 { font-family: var(--font-display); font-size: clamp(1.6rem, 3vw, 2.2rem); margin: 0 0 0.75rem; }
.footer { text-align: center; padding: 3rem 1rem; color: var(--muted); }`;
    const body = `<main>
<header class="hero"><div class="wrap hero-inner">
  <div>
    <p class="kicker">${audience}</p>
    <h1>${esc(plan.headline)}</h1>
    <p class="sub">${sub}</p>
    <div class="cta-row"><a class="btn" href="#register">${cta}</a>${cta2}</div>
  </div>
  <div class="hero-media">${media}</div>
</div></header>
${sectionBlocks(rest, "bento")}
</main>
<footer class="footer" id="register"><a class="btn" href="#register">${cta}</a></footer>`;
    return shell(plan, theme, style, body);
  }

  if (variant === "stacked-type") {
    const style = `
.hero { background: var(--hero-bg); color: var(--hero-ink); min-height: 78vh; display: grid; align-items: center; padding: 5rem 0 3rem; }
.kicker { letter-spacing: 0.2em; text-transform: uppercase; font-size: 0.65rem; color: var(--muted); margin: 0 0 1.5rem; }
.hero h1 { font-family: var(--font-display); font-size: clamp(3rem, 7vw, 5.5rem); line-height: 0.96;
  letter-spacing: -0.055em; margin: 0 0 1.5rem; max-width: 12ch; font-weight: 700; }
.sub { color: var(--muted); max-width: 32rem; margin: 0 0 2rem; font-size: 1.15rem; }
.cta-row { display: flex; flex-wrap: wrap; gap: 0.75rem; }
.chapter { padding: clamp(3.5rem, 9vw, 6rem) 0; border-top: 1px solid var(--border); }
.chap-num { font-family: var(--font-display); font-size: 0.85rem; letter-spacing: 0.2em; color: var(--accent); margin: 0 0 1rem; }
.chapter h2 { font-family: var(--font-display); font-size: clamp(1.8rem, 3.5vw, 2.8rem); letter-spacing: -0.04em;
  margin: 0 0 1rem; max-width: 16ch; line-height: 1.05; }
.lede { color: var(--muted); max-width: 38rem; margin: 0; }
.chap-media { margin-top: 2rem; max-width: 42rem; border-radius: var(--radius); overflow: hidden; border: 1px solid var(--border); }
.chap-media img { width: 100%; aspect-ratio: 16/10; object-fit: cover; }
.footer { padding: 5rem 1.25rem; border-top: 1px solid var(--border); color: var(--muted); }`;
    const body = `<main>
<header class="hero"><div class="wrap">
  <p class="kicker">${audience}</p>
  <h1>${esc(plan.headline)}</h1>
  <p class="sub">${sub}</p>
  <div class="cta-row"><a class="btn" href="#register">${cta}</a>${cta2}</div>
</div></header>
${sectionBlocks(rest, "chapters")}
</main>
<footer class="footer wrap" id="register"><a class="btn" href="#register">${cta}</a><p>${esc(plan.audience)}</p></footer>`;
    return shell(plan, theme, style, body);
  }

  // split-media (default)
  const style = `
.hero { background: var(--hero-bg); color: var(--hero-ink); min-height: min(92vh, 54rem);
  display: grid; align-items: center; padding: clamp(4rem, 10vh, 7rem) 0; }
.hero-grid { display: grid; gap: clamp(2rem, 5vw, 4rem); align-items: center; }
@media (min-width: 900px) { .hero-grid { grid-template-columns: 1.05fr 0.95fr; } }
.kicker { text-transform: uppercase; letter-spacing: 0.14em; font-size: 0.72rem; color: var(--muted); margin: 0 0 1rem; }
.hero h1 { font-family: var(--font-display); font-size: clamp(2.4rem, 5.2vw, 4.25rem); line-height: 1.02;
  letter-spacing: -0.045em; margin: 0 0 1.1rem; max-width: 18ch; font-weight: 700; }
.sub { color: var(--muted); max-width: 34rem; margin: 0 0 1.75rem; font-size: clamp(1.05rem, 1.4vw, 1.25rem); }
.cta-row { display: flex; flex-wrap: wrap; gap: 0.75rem; }
.hero-media { border-radius: var(--radius); overflow: hidden; border: 1px solid var(--border); background: var(--surface); aspect-ratio: 4 / 3; }
.hero-media img { width: 100%; height: 100%; object-fit: cover; }
.band { padding: clamp(3.5rem, 8vw, 5.5rem) 0; border-top: 1px solid var(--border); }
.split { display: grid; gap: 2rem; align-items: center; }
@media (min-width: 860px) {
  .split { grid-template-columns: 1fr 1fr; gap: 3rem; }
  .flip .split > :first-child { order: 2; }
}
.band h2 { font-family: var(--font-display); font-size: clamp(1.7rem, 3vw, 2.4rem); letter-spacing: -0.035em;
  margin: 0 0 0.85rem; line-height: 1.1; max-width: 18ch; }
.lede { color: var(--muted); margin: 0; max-width: 36rem; }
.shot { margin: 0; border-radius: calc(var(--radius) - 4px); overflow: hidden; border: 1px solid var(--border); background: var(--surface); }
.shot img { width: 100%; aspect-ratio: 16 / 10; object-fit: cover; }
.shot-empty { min-height: 12rem; border-radius: calc(var(--radius) - 4px); background: var(--surface); border: 1px solid var(--border); }
.footer { text-align: center; padding: 4rem 1.25rem 5rem; color: var(--muted); border-top: 1px solid var(--border); }`;
  const body = `<main>
<header class="hero"><div class="wrap hero-grid">
  <div>
    <p class="kicker">${audience}</p>
    <h1>${esc(plan.headline)}</h1>
    <p class="sub">${sub}</p>
    <div class="cta-row"><a class="btn" href="#register">${cta}</a>${cta2}</div>
  </div>
  <div class="hero-media">${media}</div>
</div></header>
${sectionBlocks(rest, "split")}
</main>
<footer class="footer" id="register"><a class="btn" href="#register">${cta}</a><p>${esc(plan.audience)}</p></footer>`;
  return shell(plan, theme, style, body);
}
