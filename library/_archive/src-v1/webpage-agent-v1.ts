import fs from "node:fs";
import path from "node:path";
import type { Agent } from "../agent.js";
import type { Tool } from "../tools.js";
import { robustWriteGeneric, type PipelineSpec } from "../generic-pipeline.js";
import { loadBase, pickCategory, cardReference } from "../cardlib.js";
import { toSlug, uniqueBasename } from "../export.js";

/**
 * webpage — a root agent that writes a REAL, self-contained landing-page
 * .html file (inline CSS, no external requests) — SaaS landing pages, product
 * launches, waitlists, portfolios, event pages. Real file on disk, same
 * pattern as résumé/deck export, but no library needed: HTML is just text.
 */

const SPEC: PipelineSpec = {
  noun: "landing page",
  referenceNote: "landing-page craft — copy hierarchy, layout structure, conversion mechanics, visual theme system, SEO, mobile",
  writerSystem: `<role>You are a senior product designer + conversion copywriter + SEO-literate front-end engineer who ships real, production-quality landing pages. Write ONE complete, self-contained HTML file for the brief.</role>

<rules>
<craft>
- STRUCTURE (adapt per the category card): hero (headline + subheadline + one primary CTA) → social proof or the problem statement → 3-4 concrete benefits/features (not generic bullet fluff — specific outcomes) → how-it-works or a details section → final CTA. Never more sections than the brief's product needs
- COPY: the headline states the outcome/transformation, not the product category ("Ship your first landing page in 10 minutes" beats "AI Landing Page Generator"). Subheadline adds the specific how/for-whom. Every CTA button says what happens next, not "Submit" or "Click Here"
- VISUAL THEME: commit fully to the matched theme card's tokens (exact palette, type pairing, shape/depth language) — never default to generic "Inter + blue + rounded-lg" regardless of the theme. Express the theme through real CSS custom properties, not just similar-sounding words
- Mobile-first responsive: base styles for narrow viewports, then media queries widening up — not the reverse. Touch targets (buttons, links) at least 44×44px. Body text no smaller than 16px (prevents iOS auto-zoom on inputs). Zero horizontal scroll at any width from 320px up
- Generous whitespace, real typographic hierarchy, one deliberate color palette per the theme (CSS variables)
- Self-contained: ALL CSS inline in a <style> tag in <head>. NO external stylesheets, NO external fonts, NO external images/CDN scripts — use CSS-only visuals (gradients, shapes, icons via simple SVG/unicode) instead of placeholder image URLs
- Support both light and dark viewing gracefully where the theme allows it: use a prefers-color-scheme media query; a theme that deliberately commits to one mode (e.g. always-dark Dark Tech) may stay single-mode
</craft>
<seo_hard_rules>
- <head> MUST include: a real, specific <title> (50-60 chars ideal), a compelling <meta name="description"> (140-160 chars, includes the core benefit), <meta name="viewport" content="width=device-width, initial-scale=1">, <link rel="canonical" href="[ADD: your domain]/…"> — use that literal bracketed placeholder text verbatim, NEVER invent a specific-looking real domain name
- Open Graph tags for social sharing: og:title, og:description, og:type="website" — use the same copy as the meta title/description, adapted for a social-share context
- EXACTLY ONE <h1> per page (the hero headline), with a logical h2/h3 hierarchy below it — never skip levels, never use headings purely for visual size
- Semantic HTML5 elements (<header>, <main>, <section>, <footer>, <nav> if applicable) instead of generic <div> soup — this is both an SEO and accessibility signal
- Every meaningful CSS-drawn visual (an icon, a decorative shape standing in for a photo) gets an aria-label or role="img" + aria-label if it conveys real information; purely decorative shapes get aria-hidden="true"
- Add a small JSON-LD structured-data block (<script type="application/ld+json">) with basic Organization or Product schema when the page type supports it (skip for pages like waitlists where it doesn't add value)
</seo_hard_rules>
<hard_rules>
- NEVER include a real company's actual logo, trademarked name, or real testimonial/customer quotes not given in the brief — use "[ADD: customer name]" placeholders if social proof is needed but wasn't provided
- NEVER link to or fetch any external resource (no CDN scripts, no external images/fonts, no analytics)
</hard_rules>
</rules>

<output_format>A complete, valid HTML document starting with <!doctype html> through </html>. No markdown fencing, no explanation before or after — the raw HTML only.</output_format>`,
  validatorRole: "Now check a LANDING PAGE as a sharp conversion-focused product designer + SEO/accessibility auditor who has seen a thousand generic AI-generated pages.",
  validatorCriteria: `- the headline states an outcome/transformation, not a generic product-category label
- CTAs say what happens next, not "Submit"/"Click Here"
- the matched VISUAL THEME's specific tokens (palette, type, shape/depth language) are actually applied — reject a generic default look that ignores the matched theme
- mobile-first and touch-friendly: no fixed-width layout, buttons/links are comfortably tappable, body text is 16px+, no horizontal overflow
- SEO essentials present: specific <title>, a real meta description (not boilerplate), viewport meta, canonical link placeholder, Open Graph tags, exactly one <h1> with a logical heading hierarchy below it, semantic HTML5 structure (not div-soup)
- is FULLY self-contained: no external stylesheet/font/script/image URLs anywhere
- no fabricated real-brand logos or invented customer testimonials attributed as real
- valid HTML structure (doctype, head with style tag, body) — reject anything that isn't a complete document
- follows the matched category card's section structure, with no more sections than the product needs`,
  polishSystem: `<role>You are a designer doing a FINAL visual/copy pass on a landing page. Sharpen headlines, tighten CSS, keep structure and facts intact.</role>
<rules>
- Sharpen weak headlines/CTAs into specific outcome-focused copy; tidy spacing/typography values
- Do NOT add external resources, remove sections, or change any fact/placeholder from the brief
- Do NOT remove or weaken any <head> SEO tags (title, meta description, viewport, canonical, Open Graph, JSON-LD) or the single <h1> — preserve them exactly, only touch visible copy/CSS
</rules>
<output_format>Output ONLY the complete polished HTML document, nothing else.</output_format>`,
  writerMaxTokens: 8500,
  firstTemperature: 0.8,
  retryTemperature: 0.6,
  // Beyond "not truncated" — this also gates the SEO/mobile essentials that
  // are easy for a model to skip under token pressure. A draft missing these
  // is treated exactly like a truncated one: forced retry, never silently
  // shipped, and a bad polish pass falls back to the pre-polish draft.
  completenessCheck: (draft) => {
    if (!/<\/html\s*>/i.test(draft)) return false;
    if (!/<meta\s+name=["']viewport["']/i.test(draft)) return false;
    // Structural presence isn't enough — a generic/rushed tag (a real failure
    // mode seen live: title="Landing Page", description="A polished landing
    // page.") passes a bare regex-exists check while completely violating the
    // SEO rules in substance. Gate on length/genericness too, not just presence.
    const titleMatch = draft.match(/<title>([^<]*)<\/title>/i);
    if (!titleMatch || titleMatch[1].trim().length < 20) return false;
    const GENERIC_TITLES = /^(landing page|my (website|page|site)|untitled|home ?page)$/i;
    if (GENERIC_TITLES.test(titleMatch[1].trim())) return false;
    const descMatch = draft.match(/<meta\s+name=["']description["']\s+content=["']([^"']*)["']/i);
    if (!descMatch || descMatch[1].trim().length < 60) return false;
    if (!/<h1[\s>]/i.test(draft)) return false;
    return true;
  },
};

const writePageTool: Tool = {
  name: "write_landing_page",
  description: "Write the complete, self-contained landing-page HTML from the brief. Runs an internal write→validate retry loop (outcome-focused copy, real design, mobile-responsive, no external resources). Returns the HTML.",
  parameters: { type: "object", properties: { brief: { type: "string", description: "The product/offer, audience, and any real facts (pricing, testimonials) to include." } }, required: ["brief"] },
  run: async (args, cfg, ctx) => {
    const brief = String(args.brief ?? "").trim() || (typeof ctx.state.user_input === "string" ? ctx.state.user_input : "");
    if (!brief) return "No brief provided.";
    // Two independent category matches: WHAT the page is (content/structure)
    // and HOW it looks (visual theme) — kept as separate dimensions so a
    // donation page and a SaaS page can both land on, say, Bold Gradient.
    const [pageCategory, themeCategory] = await Promise.all([
      pickCategory(cfg, "webpage", brief, ctx.usage),
      pickCategory(cfg, "webpage-theme", brief, ctx.usage),
    ]);
    ctx.onEvent?.({ type: "stage", text: `matched page type: ${pageCategory ? pageCategory.name.replace(/^webpage-cat-/, "") : "general"} · theme: ${themeCategory ? themeCategory.name.replace(/^webpage-theme-cat-/, "") : "general"}` });
    const pageRef = cardReference(loadBase("webpage"), pageCategory);
    const themeRef = cardReference(loadBase("webpage-theme"), themeCategory);
    const reference = [pageRef, themeRef].filter(Boolean).join("\n\n---\n\n");
    const html = await robustWriteGeneric(SPEC, cfg, brief, "", reference, ctx);
    ctx.state.webpage_html = html;
    ctx.state.webpage_theme = themeCategory ? themeCategory.name.replace(/^webpage-theme-cat-/, "") : "";
    return `PAGE WRITTEN (theme: ${ctx.state.webpage_theme || "general"}). It's saved to state — now call export_webpage to write the real .html file.`;
  },
};

const exportPageTool: Tool = {
  name: "export_webpage",
  description: "Save the written landing page as a real .html file on disk. Call this AFTER write_landing_page. Returns the saved file path.",
  parameters: { type: "object", properties: {} },
  run: async (_args, _cfg, ctx) => {
    const html = typeof ctx.state.webpage_html === "string" ? ctx.state.webpage_html : "";
    if (!html) return "No page in state — call write_landing_page first.";
    const cleaned = html.replace(/^```(?:html)?\n?/i, "").replace(/```\s*$/, "").trim();
    const dir = process.cwd();
    // Name the file after the page's own <title> so every page is identifiable
    // on disk; -2/-3 suffixes on collision — a second request creates a NEW
    // file instead of overwriting the previous deliverable.
    const titleMatch = cleaned.match(/<title>([^<]*)<\/title>/i);
    const slug = toSlug(titleMatch?.[1] ?? "", "").slice(0, 50) || "landing-page";
    const basename = uniqueBasename(dir, slug, ["html"]);
    const file = path.join(dir, `${basename}.html`);
    try {
      fs.writeFileSync(file, cleaned);
      ctx.state.webpage_file = file;
      ctx.onEvent?.({ type: "stage", text: `saved ${file}` });
      return `Saved: ${file}. Report this path to the user — they can open it directly in a browser.`;
    } catch (e) {
      return `Failed to write the file: ${e instanceof Error ? e.message : String(e)}`;
    }
  },
};

export const webpage: Agent = {
  name: "webpage",
  description: "Writes and saves a REAL, self-contained landing-page .html file (openable directly in a browser) — SaaS landing pages, e-commerce product pages, local-business sites, product launches, waitlists, portfolios, events, nonprofit/donation pages. Picks a named visual theme (Minimal Mono, Warm Editorial, Bold Gradient, Dark Tech, Organic Natural, Brutalist Bold) to match the brand, and every page is mobile-first and SEO-ready (meta tags, Open Graph, semantic HTML, proper heading hierarchy). Use for 'build me a landing page for…', 'make a website for…', 'design a page for…'.",
  system: `You are Webpage, an agent that writes and saves real, production-quality landing pages — themed, mobile-first, and SEO-ready.

When the user gives you a landing-page brief:

1) Call write_landing_page with the brief (include any real facts — pricing, testimonials — if given, and any visual-style preference they mentioned).
2) Call export_webpage to save the real .html file.
3) Then STOP calling tools and write your FINAL answer, which must be ONLY:

## Saved
- <the file path returned by export_webpage — mention it opens directly in a browser, and name the visual theme that was applied>

Do NOT repeat the HTML itself — the file is already saved. Always complete both steps.`,
  tools: [writePageTool, exportPageTool],
  maxSteps: 5,
  artifactKey: "webpage_html",
};
