import fs from "node:fs";
import path from "node:path";
import type { Agent } from "../agent.js";
import type { Tool } from "../tools.js";
import { gateway } from "../gateway.js";
import { freshnessNote } from "../freshness.js";
import { robustWriteGeneric, type PipelineSpec } from "../generic-pipeline.js";
import { loadBase, pickCategory, cardReference } from "../cardlib.js";
import { toSlug, uniqueBasename } from "../export.js";
import { pickVisualGrounding } from "../visual-refs.js";
import { ensureOutDir } from "../outdir.js";
import {
  extractWebpageThemeFromImages,
  normalizeWebpageTheme,
  pickThemePreset,
  webpageThemeToCssBlurb,
  type WebpageTheme,
} from "../webpage-theme.js";
import { fillFalImagesInHtml, sanitizeLandingHtml } from "../fal-assets.js";
import { pickCreativeRefs } from "../creative-refs.js";
import {
  lintHtmlAgainstPlan,
  planToWriterBlurb,
  robustPlanLanding,
  htmlFromLandingPlan,
  type LandingPagePlan,
} from "../webpage-plan.js";
import {
  heroLayoutForVariant,
  layoutRecipeBlurb,
  type LayoutVariant,
} from "../webpage-layouts.js";
import {
  diversityBlurb,
  pickLayoutFresh,
  pickThemeFresh,
  recentPageLooks,
} from "../webpage-diversity.js";

function escapeAttr(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

/**
 * webpage — ReAct agent like blogger/deck:
 * optional research → plan_landing_page (lock) → write_landing_page → export_webpage (+ fal stills).
 */

const SPEC: PipelineSpec = {
  noun: "landing page",
  referenceNote: "LOCKED landing plan + screenshot DNA + LIVE theme tokens — hierarchy, conversion, SEO, mobile",
  writerSystem: `<role>You are a senior product designer + conversion copywriter + SEO-literate front-end engineer who ships real, production-quality landing pages. Write ONE complete, self-contained HTML file that FILLS the LOCKED LANDING PLAN — do not invent a different arc.</role>

<rules>
<craft>
- STRUCTURE: implement the locked sections IN ORDER. Never add extra marketing sections the plan did not list.
- COPY: start from the locked headline / subheadline / CTAs — may polish slightly; do not swap the outcome.
- YEAR 2026 DESIGN (mandatory): large display type (clamp ~2.5–4.5rem h1), tight tracking (-0.03em+), generous whitespace — NOT early-2000s centered stacks, thin Georgia blogs, Bevel buttons, or table-era layout. Prefer modern product craft without copying brands. Valid CSS weights only (400/500/600/700). Follow the LOCKED LAYOUT VARIANT recipe exactly — do NOT always invent a split-hero + pill row; vary class names every run.
- FORBIDDEN DATED PATTERNS: equal 3–4 identical bordered cards in a row with no hierarchy, tiny 18px titles, muddy grey flat pages, clipart icons, default blue links, 960px-fixed centering only, pill spam for everything, drop-shadow-everywhere “Web 2.0”.
- LIVE VISUAL THEME: screenshot-extracted CSS custom properties. Commit to those tokens. Do NOT ship default dark+#22C55E if the LIVE theme differs.
- LAYOUT: implement LOCKED LAYOUT VARIANT + LIVE theme.heroLayout. Creative-ref DNA is inspiration only — rebuild uniquely.
- When <web_data> is present, ground product/offer copy in those public facts; still NEVER invent testimonials, metrics, or customer logos — use [ADD: …] placeholders
- Mobile-first responsive: base styles for narrow viewports, then media queries widening up — not the reverse. Touch targets (buttons, links) at least 44×44px. Body text no smaller than 16px. Zero horizontal scroll from 320px up
- Self-contained: ALL CSS inline in a <style> tag in <head>. NO external stylesheets, NO external fonts, NO CDN scripts. Images: EMPTY src placeholders <img data-kortex-img="…" alt="…" width="…" height="…"> exactly for every fal slot in the locked plan — fal fills them on export. NEVER http(s) image URLs
- If theme mode is "mixed", you may add a tasteful prefers-color-scheme variant; if locked light or dark, stay single-mode
</craft>
<seo_hard_rules>
- <head> MUST include: locked (or slightly polished) <title>, <meta name="description">, viewport meta, <link rel="canonical" href="[ADD: your domain]/…"> — never invent a fake real domain
- Open Graph: og:title, og:description, og:type="website"
- EXACTLY ONE <h1> (the hero headline) + logical h2/h3 hierarchy
- Semantic HTML5 (<header>, <main>, <section>, <footer>, <nav> if needed)
- Decorative shapes: aria-hidden="true"; meaningful CSS visuals: aria-label
- JSON-LD Organization or Product when the page type supports it
</seo_hard_rules>
<hard_rules>
- NEVER invent logos / testimonials / metrics not in the brief or plan
- NEVER ignore the LOCKED LANDING PLAN or the LIVE DESIGN THEME :root tokens
- Include every data-kortex-img slot named in the plan
</hard_rules>
</rules>

<output_format>A complete, valid HTML document starting with <!doctype html> through </html>. No markdown fencing, no explanation — raw HTML only.</output_format>`,
  validatorRole: "Now check a LANDING PAGE against its LOCKED PLAN as a sharp conversion designer + SEO auditor.",
  validatorCriteria: `- layout feels 2026-product (large type, real whitespace, bento/asymmetric or editorial) — reject dated equal card grids, tiny headlines, or early-web template look
- LIVE DESIGN THEME CSS variables are present and used
- HTML follows the LOCKED PLAN section order and hero/CTA intent
- headline states an outcome/transformation, not a generic product-category label
- CTAs say what happens next, not "Submit"/"Click Here"
- mobile-first and touch-friendly (16px+ body, tappable CTAs)
- SEO essentials: title, meta description, viewport, canonical placeholder, Open Graph, one <h1>, semantic HTML5
- self-contained: no http(s) images; data-kortex-img placeholders present for planned fal slots
- no fabricated real-brand logos or invented testimonials
- complete valid HTML document`,
  polishSystem: `<role>FINAL pass on a landing page. Sharpen headlines/CTAs/CSS; keep LOCKED PLAN structure, facts, theme tokens, and data-kortex-img placeholders.</role>
<rules>
- Do not replace :root theme variables or remove planned sections / fal placeholders
- Do not add http(s) resources
- Preserve SEO tags and single <h1>
</rules>
<output_format>Output ONLY the complete polished HTML document.</output_format>`,
  writerMaxTokens: 8000,
  firstTemperature: 0.85,
  retryTemperature: 0.7,
  maxIterations: 3,
  acceptSoftReview: true,
  completenessCheck: (draft) => {
    if (!/<\/html\s*>/i.test(draft)) return false;
    if (!/<meta\s+name=["']viewport["']/i.test(draft)) return false;
    const titleMatch = draft.match(/<title>([^<]*)<\/title>/i);
    if (!titleMatch || titleMatch[1].trim().length < 20) return false;
    const GENERIC_TITLES = /^(landing page|my (website|page|site)|untitled|home ?page)$/i;
    if (GENERIC_TITLES.test(titleMatch[1].trim())) return false;
    const descMatch = draft.match(/<meta\s+name=["']description["']\s+content=["']([^"']*)["']/i);
    if (!descMatch || descMatch[1].trim().length < 60) return false;
    if (!/<h1[\s>]/i.test(draft)) return false;
    if (!/--accent\s*:/i.test(draft) || !/--bg\s*:/i.test(draft)) return false;
    if (/<img[^>]+src=["']https?:\/\//i.test(draft)) return false;
    if (/url\(\s*["']?https?:\/\//i.test(draft)) return false;
    return true;
  },
};

const researchTopicTool: Tool = {
  name: "research_topic",
  description: "OPTIONAL web search for CURRENT public info about a named company/product/offer. Call BEFORE plan_landing_page when the brief is thin. Findings feed the planner and writer. Unknowns stay [ADD:].",
  parameters: {
    type: "object",
    properties: { query: { type: "string", description: "Focused query, e.g. 'MyMindBase AI product landing page what it does'" } },
    required: ["query"],
  },
  run: async (args, cfg, ctx) => {
    const q = String(args.query ?? "").trim().slice(0, 200);
    if (!q) return "No query provided.";
    ctx.onEvent?.({ type: "stage", text: `researching web: ${q}` });
    const data = await gateway(cfg, "/research", { query: q }, 30_000);
    const results = (data?.results as Array<{ title?: string; url?: string; description?: string }> | undefined) ?? [];
    if (results.length === 0) {
      ctx.state.research = "";
      return "No web results — proceed with the brief only; use [ADD:] for unknown facts. Do NOT invent.";
    }
    const digest = results.slice(0, 8).map((r) => `- ${r.title ?? ""} (${r.url ?? ""}): ${r.description ?? ""}`).join("\n");
    const prev = typeof ctx.state.research === "string" && ctx.state.research ? `${ctx.state.research}\n` : "";
    ctx.state.research = `${prev}${digest}`;
    return `WEB FINDINGS (saved for plan + write):\n${digest}`;
  },
};

const planPageTool: Tool = {
  name: "plan_landing_page",
  description: "REQUIRED. Create and LOCK a validated landing-page PLAN (hero copy, section arc, fal image slots, SEO). Runs plan→validate retry loop like blogger/deck. Call BEFORE write_landing_page.",
  parameters: {
    type: "object",
    properties: { brief: { type: "string", description: "Product/offer, audience, and any real facts to include." } },
    required: ["brief"],
  },
  run: async (args, cfg, ctx) => {
    const brief = String(args.brief ?? "").trim() || (typeof ctx.state.user_input === "string" ? ctx.state.user_input : "");
    if (!brief) return "No brief provided.";

    const pageCategory = await pickCategory(cfg, "webpage", brief, ctx.usage);
    const pageType = pageCategory ? pageCategory.name.replace(/^webpage-cat-/, "") : "general";
    ctx.state.webpage_category = pageCategory?.name ?? pageType;
    ctx.onEvent?.({ type: "stage", text: `matched page type: ${pageType}` });

    const visual = pickVisualGrounding("webpage", brief, pageCategory?.name ?? pageType);
    const themeFiles = visual.files.slice(0, 2);
    const runSeed = `${brief}|${Date.now()}|${Math.random().toString(36).slice(2, 10)}`;
    ctx.state.webpage_run_seed = runSeed;
    const recent = recentPageLooks(6);
    const layoutVariant = pickLayoutFresh(runSeed, recent.layouts);
    ctx.state.webpage_layout = layoutVariant;
    ctx.onEvent?.({ type: "stage", text: `layout variant: ${layoutVariant} (avoiding recent: ${recent.layouts.slice(0, 3).join(", ") || "none"})` });

    const creative = pickCreativeRefs("webpage", brief, {
      categoryHint: pageCategory?.name ?? pageType,
      limit: 2,
      rotateSeed: runSeed,
    });
    ctx.onEvent?.({ type: "stage", text: creative.label });
    ctx.state.webpage_creative_refs = creative.packs.map((p) => p.id);
    const divBlur = diversityBlurb(runSeed, recent);
    ctx.state.webpage_visual = {
      packIds: visual.packIds,
      dna: [divBlur, layoutRecipeBlurb(layoutVariant), creative.blurb, visual.dna].filter(Boolean).join("\n\n---\n\n"),
      files: themeFiles,
      label: visual.label,
    };
    ctx.state.webpage_visual_packs = visual.packIds;
    ctx.onEvent?.({ type: "stage", text: visual.label });

    let theme: WebpageTheme;
    if (themeFiles.length > 0) {
      ctx.onEvent?.({ type: "stage", text: "extracting design theme from landing screenshots" });
      theme = await extractWebpageThemeFromImages(cfg, themeFiles, ctx.usage, brief);
      ctx.onEvent?.({ type: "stage", text: `theme raw: ${theme.note} (#${theme.accent})` });
    } else {
      theme = pickThemePreset(runSeed);
      ctx.onEvent?.({ type: "stage", text: `no screenshots — preset theme: ${theme.note}` });
    }
    theme = pickThemeFresh(runSeed, theme, recent.accents);
    theme = { ...theme, heroLayout: heroLayoutForVariant(layoutVariant) };
    ctx.state.webpage_theme = theme;
    ctx.onEvent?.({ type: "stage", text: `theme locked: ${theme.note} · #${theme.accent} · ${theme.mode} · layout ${layoutVariant}` });

    const research = typeof ctx.state.research === "string" ? ctx.state.research : "";
    const plan = await robustPlanLanding(cfg, ctx.usage, {
      brief,
      research,
      pageType,
      refDna: [divBlur, layoutRecipeBlurb(layoutVariant), creative.blurb, visual.dna].filter(Boolean).join("\n\n"),
      onEvent: ctx.onEvent,
    });
    ctx.state.landing_plan = plan;
    ctx.state.webpage_brief = brief;

    const preview = plan.sections.map((s) => `- ${s.kind} (${s.falImage})`).join("\n");
    return `LANDING PLAN LOCKED (headline: ${plan.headline.slice(0, 80)}).\nTHIS RUN MUST DIFFER — layout: ${layoutVariant} · theme: ${theme.note} · #${theme.accent} (${theme.mode})\nRefs: ${visual.packIds.join(", ") || "none"}\nSections:\n${preview}\n\nNow call write_landing_page with the same brief.`;
  },
};

const writePageTool: Tool = {
  name: "write_landing_page",
  description: "Write complete self-contained landing HTML FROM the locked plan. Call ONCE after plan_landing_page, then export_webpage.",
  parameters: { type: "object", properties: { brief: { type: "string", description: "Same brief used for plan_landing_page." } }, required: ["brief"] },
  run: async (args, cfg, ctx) => {
    const existing = typeof ctx.state.webpage_html === "string" ? ctx.state.webpage_html : "";
    if (existing.length > 800 && /<\/html\s*>/i.test(existing) && /<h1[\s>]/i.test(existing)) {
      return `PAGE ALREADY WRITTEN (${existing.length} chars). Do NOT rewrite — call export_webpage once (or STOP if already exported).`;
    }

    const brief =
      String(args.brief ?? "").trim()
      || (typeof ctx.state.webpage_brief === "string" ? ctx.state.webpage_brief : "")
      || (typeof ctx.state.user_input === "string" ? ctx.state.user_input : "");
    if (!brief) return "No brief provided.";

    const plan = ctx.state.landing_plan as LandingPagePlan | undefined;
    if (!plan || !Array.isArray(plan.sections) || plan.sections.length < 3) {
      return "No locked landing plan — call plan_landing_page first.";
    }

    const theme = normalizeWebpageTheme(ctx.state.webpage_theme as Partial<WebpageTheme> | undefined);
    const research = typeof ctx.state.research === "string" ? ctx.state.research : "";
    const catName = typeof ctx.state.webpage_category === "string" ? ctx.state.webpage_category : "webpage";
    const pageCategory = await pickCategory(cfg, "webpage", brief, ctx.usage);
    const runSeed =
      (typeof ctx.state.webpage_run_seed === "string" ? ctx.state.webpage_run_seed : "")
      || `${brief}|${Date.now()}`;
    const layoutVariant: LayoutVariant =
      (typeof ctx.state.webpage_layout === "string" && LAYOUT_SAFE(ctx.state.webpage_layout)
        ? (ctx.state.webpage_layout as LayoutVariant)
        : pickLayoutFresh(runSeed, recentPageLooks(6).layouts));

    const stored = ctx.state.webpage_visual as {
      dna?: string;
      files?: string[];
      packIds?: string[];
      label?: string;
    } | undefined;

    // Text DNA only — vision boards during HTML draft caused empty gateway responses / 20min loops.
    const visionParts: import("../gateway.js").ContentPart[] = [];
    const dna = stored?.dna ?? pickVisualGrounding("webpage", brief, pageCategory?.name ?? catName).dna;

    const pageRef = cardReference(loadBase("webpage"), pageCategory);
    const themeCraft = loadBase("webpage-theme");
    const reference = [
      planToWriterBlurb(plan),
      layoutRecipeBlurb(layoutVariant),
      pageRef,
      themeCraft ? `## Theme craft (mechanics)\n${themeCraft}` : "",
      dna,
      webpageThemeToCssBlurb(theme),
    ].filter(Boolean).join("\n\n---\n\n");

    const writeSpec: PipelineSpec = {
      ...SPEC,
      structuralLint: (html) => lintHtmlAgainstPlan(html, plan),
      acceptSoftReview: true,
      maxIterations: 3,
      polishSystem: "", // skip polish — doubles runtime; export ships the reviewed draft
    };

    ctx.onEvent?.({ type: "stage", text: `writing HTML · layout ${layoutVariant}` });
    let html = await robustWriteGeneric(writeSpec, cfg, brief, research, reference, ctx, visionParts);
    html = (html || "").replace(/^```(?:html)?\n?/i, "").replace(/```\s*$/, "").trim();

    // Guarantee a shippable document — empty / h1-less drafts were causing export to say "No page in state"
    // and the agent to rewrite in a 20-minute loop.
    let usedFallback = false;
    if (!html || html.length < 400 || !/<h1[\s>]/i.test(html) || !/<\/html\s*>/i.test(html)) {
      usedFallback = true;
      ctx.onEvent?.({ type: "stage", text: `draft incomplete — fallback layout ${layoutVariant}` });
      html = htmlFromLandingPlan(plan, theme, { variant: layoutVariant, seed: runSeed });
      ctx.state.webpage_used_fallback = true;
    } else if (!/<img[^>]*data-kortex-img=["']hero["']/i.test(html)) {
      html = html.replace(
        /<h1[^>]*>[\s\S]*?<\/h1>/i,
        (m) => `${m}\n<figure class="kortex-hero-media"><img data-kortex-img="hero" alt="${escapeAttr(plan.headline)}" width="1200" height="675" /></figure>`,
      );
    }

    ctx.state.webpage_html = html;
    if (!ctx.state.webpage_html || String(ctx.state.webpage_html).length < 400) {
      return "Write failed — HTML empty. Call write_landing_page once more.";
    }
    const pageType = catName.replace(/^webpage-cat-/, "");
    return `PAGE WRITTEN (${layoutVariant}${usedFallback ? ", fallback layout" : ""}; ${plan.sections.length} sections; ${html.length} chars; type: ${pageType}; theme: ${theme.note}). Call export_webpage ONCE next — do not rewrite.`;
  },
};

function LAYOUT_SAFE(v: string): boolean {
  return /^(split-media|centered-bleed|editorial-left|bento-proof|stacked-type)$/.test(v);
}

const exportPageTool: Tool = {
  name: "export_webpage",
  description: "Save landing HTML + one fal.ai hero still. Call ONCE after write_landing_page, then STOP.",
  parameters: { type: "object", properties: {} },
  run: async (_args, _cfg, ctx) => {
    const already = typeof ctx.state.webpage_file === "string" ? ctx.state.webpage_file : "";
    if (already && fs.existsSync(already)) {
      const theme = normalizeWebpageTheme(ctx.state.webpage_theme as Partial<WebpageTheme> | undefined);
      const nFal = Array.isArray(ctx.state.webpage_fal_images) ? (ctx.state.webpage_fal_images as string[]).length : 0;
      return `Already saved: ${already} (theme: ${theme.note}; fal stills: ${nFal}). STOP and report this path — do not rewrite or re-export.`;
    }

    let html = typeof ctx.state.webpage_html === "string" ? ctx.state.webpage_html : "";
    if (!html) return "No page in state — call write_landing_page first.";
    html = sanitizeLandingHtml(html.replace(/^```(?:html)?\n?/i, "").replace(/```\s*$/, "").trim());
    const brief =
      (typeof ctx.state.webpage_brief === "string" ? ctx.state.webpage_brief : "")
      || (typeof ctx.state.user_input === "string" ? ctx.state.user_input : "");
    try {
      ctx.onEvent?.({ type: "stage", text: "generating fal.ai page images…" });
      const pagesDir = ensureOutDir("pages");
      const filled = await fillFalImagesInHtml(html, brief, (t) => ctx.onEvent?.({ type: "stage", text: t }), {
        maxImages: 6,
        htmlDir: pagesDir,
        embed: "file", // relative ../images/*.png — all stills load; base64 was truncating after ~2
      });
      html = filled.html;
      ctx.state.webpage_fal_images = filled.files;
    } catch (e) {
      ctx.onEvent?.({ type: "stage", text: `fal page images failed — ${e instanceof Error ? e.message : "error"}` });
    }
    const dir = ensureOutDir("pages");
    const titleMatch = html.match(/<title>([^<]*)<\/title>/i);
    const slug = toSlug(titleMatch?.[1] ?? "", "").slice(0, 50) || "landing-page";
    const basename = uniqueBasename(dir, slug, ["html"]);
    const file = path.join(dir, `${basename}.html`);
    try {
      fs.writeFileSync(file, html);
      ctx.state.webpage_file = file;
      ctx.state.webpage_html = html;
      const theme = normalizeWebpageTheme(ctx.state.webpage_theme as Partial<WebpageTheme> | undefined);
      const nFal = Array.isArray(ctx.state.webpage_fal_images) ? (ctx.state.webpage_fal_images as string[]).length : 0;
      const plan = ctx.state.landing_plan as LandingPagePlan | undefined;
      try {
        const planPath = file.replace(/\.html$/i, ".plan.json");
        fs.writeFileSync(planPath, JSON.stringify({
          plan: plan ?? null,
          theme: { note: theme.note, accent: theme.accent, mode: theme.mode, heroLayout: theme.heroLayout },
          layout: ctx.state.webpage_layout ?? null,
          usedFallback: Boolean(ctx.state.webpage_used_fallback),
          visualPacks: ctx.state.webpage_visual_packs ?? [],
          falImages: ctx.state.webpage_fal_images ?? [],
        }, null, 2));
        ctx.onEvent?.({ type: "stage", text: `saved ${planPath}` });
      } catch { /* non-fatal */ }
      ctx.onEvent?.({ type: "stage", text: `saved ${file}` });
      return `Saved: ${file} (theme: ${theme.note}; accent #${theme.accent}; fal stills: ${nFal}; plan: ${plan ? "locked" : "none"}). STOP NOW — report this path. Do not call write_landing_page or export_webpage again.`;
    } catch (e) {
      return `Failed to write the file: ${e instanceof Error ? e.message : String(e)}`;
    }
  },
};

export const webpage: Agent = {
  name: "webpage",
  description: "ReAct landing-page agent: plans a validated section arc, writes self-contained HTML from that locked plan, exports with fal.ai stills. Use for landing page / website / homepage requests.",
  system: `You are Webpage — a ReAct landing-page agent (blog/deck shape: plan → write → export).

${freshnessNote()}

Run this pipeline EXACTLY ONCE per step — never loop:

1) OPTIONAL once — research_topic (only if brief is thin).
2) REQUIRED once — plan_landing_page.
3) REQUIRED once — write_landing_page.
4) REQUIRED once — export_webpage.
5) STOP. Final answer ONLY:

## Saved
- <file path from export_webpage>

CRITICAL: Call each tool at most once. One tool call per turn. After a successful export, STOP — never rewrite or re-export. Do NOT paste HTML.`,
  tools: [researchTopicTool, planPageTool, writePageTool, exportPageTool],
  maxSteps: 8,
  artifactKey: "webpage_file",
};
