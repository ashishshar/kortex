import type { Agent } from "../agent.js";
import type { Tool } from "../tools.js";
import fs from "node:fs";
import { gateway } from "../gateway.js";
import { freshnessNote } from "../freshness.js";
import { robustWriteGeneric, type PipelineSpec } from "../generic-pipeline.js";
import { loadBase, pickCategory, cardReference } from "../cardlib.js";
import {
  exportDeck,
  filterQualitySiteShots,
  lintDeckDraft,
  lintSiteShotCoverage,
  normalizeDeckMarkdown,
} from "../deck-export.js";
import { pickVisualGrounding, imagesToContentParts } from "../visual-refs.js";
import { pickCreativeRefs } from "../creative-refs.js";
import {
  extractDeckThemeFromImages,
  normalizeDeckTheme,
  themeToDnaBlurb,
  type DeckTheme,
} from "../deck-theme.js";
import {
  lintDraftAgainstPlan,
  planToWriterBlurb,
  robustPlanDeck,
  type DeckPlan,
} from "../deck-plan.js";
import { ensureOutDir } from "../outdir.js";
import {
  injectFalMarkersIfNoVisuals,
  resolveFalImgsInDeckMarkdown,
} from "../fal-assets.js";
import {
  captureSiteUrl,
  discoverCompanySite,
  resolveShotsForDeckDraft,
  siteCatalogBlurb,
  type SiteDiscovery,
} from "../site-capture.js";

/**
 * deck — Planner + Writer (each with validator), then export.
 * research → discover → plan_deck (lock) → write_deck_content (from plan + refs + shots) → export.
 */

const SLIDE_TYPES_NOTE = `Slide types (ONE per "## Slide N — <type>"):
- title — cover/close: company + one positioning subtitle bullet
- section — rare divider
- content — assertion heading + 3-5 short bullets
- two-column — heading + left bullets, ---, right bullets
- quote — one plain quote line (no bullets)
- stat — one line "BIG NUMBER | short label"
- matrix — competition 2×2: exactly 4 bullets "Quadrant label: why"
- metrics — 2-3 bullets "SHORT | label". LEFT of | ≤12 chars; [ADD:] goes on the RIGHT
- steps — 3-5 short process steps
- split — story bullets --- then EXACTLY one dash bullet \`- [[SITE_SHOT:<page>]]\` OR \`- [[FAL_IMG:<slot>]]\` (real site page vs fal.ai still — follow LOCKED PLAN needsProof)
- photo-band — heading + 2–4 bullets + one dash bullet \`- [[SITE_SHOT:<page>]]\` OR \`- [[FAL_IMG:<slot>]]\`
Pick <page>/<slot> from the LOCKED PLAN needsProof — never invent a different proof.`;

const SPEC: PipelineSpec = {
  noun: "deck",
  referenceNote: "LOCKED deck plan + funded-deck visual DNA + company site catalog — write the plan, match screenshots to claims",
  writerSystem: `<role>You are a presentation designer AND storyteller. Write FULL slide-by-slide content that FILLS the LOCKED DECK PLAN — do not invent a different arc.</role>

<rules>
<craft>
- The LOCKED DECK PLAN is law: same beat order, slide types, and needsProof markers.
- Remixed funded-deck LAYOUT BOARDS (if attached) teach density/hierarchy — never copy their brands.
- ONE idea per slide. Headings are short ASSERTIONS. Bullets ≤ ~12 words.
- For needsProof site:X → that slide MUST be split/photo-band with dash bullet \`- [[SITE_SHOT:X]]\`.
- Ground claims in <web_data>. NEVER invent traction/raise/revenue — use [ADD: …].
- ${SLIDE_TYPES_NOTE}
</craft>
<hard_rules>
- NEVER invent fake statistics, quotes, logos, raise terms, or market sizes
- Missing facts → explicit [ADD: …]
- metrics/stat: LEFT of "|" ≤12 chars and must NOT contain [ADD:
- title slide: company name PLAIN TEXT (not a bullet)
- NEVER pad with filler slides outside the locked plan
- SITE_SHOT markers MUST be dash bullets: - [[SITE_SHOT:brands]]
</hard_rules>
</rules>

<output_format>Structured slide markdown ONLY — "## Slide N — type" blocks. No preamble.</output_format>`,
  validatorRole: "Now check DECK CONTENT as a sharp presentation coach who rejects drafts that ignore the LOCKED PLAN or mismatch site-shot markers.",
  validatorCriteria: `- follows the LOCKED DECK PLAN beat order and types (not a freestyle Sequoia clone)
- for every plan needsProof site:X, draft has - [[SITE_SHOT:X]] on the matching visual slide
- headings are specific claims; bullets short
- design/layout types fit claims (split/photo-band where plan asked)
- honest [ADD: …] for missing facts is OK; FAIL invented numbers/quotes
- ungrounded numbers → [ADD: …]
- FAIL metrics/stat where LEFT of "|" is long or contains [ADD:
- correct slide-type markdown`,
  polishSystem: `<role>FINAL pass. Sharpen headings/bullets; preserve structure, slide types, [[SITE_SHOT:…]] markers, and [ADD:] placeholders.</role>
<rules>
- Keep every [ADD: …] and [[SITE_SHOT:…]] intact
- Fix metrics LEFT-of-| overflow to "— | [ADD: …]"
- Do NOT add/remove slides or invent facts or change the locked plan order
</rules>
<output_format>Output ONLY the polished slide markdown.</output_format>`,
  writerMaxTokens: 3800,
  firstTemperature: 0.7,
  retryTemperature: 0.45,
  maxIterations: 5,
  normalizeDraft: normalizeDeckMarkdown,
  acceptSoftReview: true,
  completenessCheck: (draft) => (draft.match(/^## Slide /gm) || []).length >= 3,
  structuralLint: lintDeckDraft,
};

const researchTopicTool: Tool = {
  name: "research_topic",
  description: "OPTIONAL web search for CURRENT public info about the company/product/market. Findings feed plan_deck and write_deck_content. Do NOT invent — unknowns stay [ADD:].",
  parameters: {
    type: "object",
    properties: { query: { type: "string", description: "Focused query, e.g. 'MyMindBase AI company product what it does'" } },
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
    return `WEB FINDINGS (saved for planner + writer):\n${digest}`;
  },
};

const discoverSiteTool: Tool = {
  name: "discover_company_site",
  description: "REQUIRED for named-company pitch/presentation: find the public website and list labeled pages (hero/brands/avatars/about/…). Does NOT dump random screenshots yet — write_deck_content captures pages AFTER the locked plan. Call before plan_deck when possible.",
  parameters: {
    type: "object",
    properties: {
      company: { type: "string", description: "Company or product name" },
      url: { type: "string", description: "Optional known homepage URL" },
    },
  },
  run: async (args, cfg, ctx) => {
    const company = String(args.company ?? "").trim()
      || (typeof ctx.state.user_input === "string" ? ctx.state.user_input : "").slice(0, 120);
    const urlHint = String(args.url ?? "").trim();
    const research = typeof ctx.state.research === "string" ? ctx.state.research : "";
    const seed = [urlHint, research, company].filter(Boolean).join("\n");
    try {
      const discovery = await discoverCompanySite(
        cfg,
        company || "company",
        seed,
        (t) => ctx.onEvent?.({ type: "stage", text: t }),
      );
      if (!discovery) {
        ctx.state.site_discovery = null;
        return "No website found — plan without site proofs; product slides may use [ADD: product screenshot].";
      }
      ctx.state.site_discovery = discovery;
      ctx.state.site_url = discovery.homeUrl;
      ctx.state.site_shots = [];
      const blurb = siteCatalogBlurb(discovery);
      const prev = typeof ctx.state.research === "string" && ctx.state.research ? `${ctx.state.research}\n\n` : "";
      ctx.state.research = `${prev}${blurb}`;
      return `Site mapped: ${discovery.homeUrl} (${discovery.pages.length} pages). Call plan_deck next — planner assigns needsProof site:<page>. Screenshots capture AFTER write.\n${discovery.pages.map((p) => `- ${p.pageKey}: ${p.url}`).join("\n")}`;
    } catch (e) {
      ctx.state.site_discovery = null;
      return `Site discovery failed (${e instanceof Error ? e.message : String(e)}) — continue without site images.`;
    }
  },
};

const planDeckTool: Tool = {
  name: "plan_deck",
  description: "PLANNER: build a validated per-company DeckPlan (thesis + slide list with needsProof) grounded on funded-deck ref DNA + site catalog. Locks the plan. Call AFTER discover_company_site for named companies, BEFORE write_deck_content.",
  parameters: {
    type: "object",
    properties: {
      brief: { type: "string", description: "What the deck is for, audience, and any real facts/numbers." },
    },
    required: ["brief"],
  },
  run: async (args, cfg, ctx) => {
    const brief = String(args.brief ?? "").trim() || (typeof ctx.state.user_input === "string" ? ctx.state.user_input : "");
    if (!brief) return "No brief provided.";

    const category = await pickCategory(cfg, "deck", brief, ctx.usage);
    const catName = category?.name ?? "";
    ctx.state.deck_category = catName;
    ctx.onEvent?.({ type: "stage", text: `matched deck type: ${catName ? catName.replace(/^deck-cat-/, "") : "general"}` });

    const research = typeof ctx.state.research === "string" ? ctx.state.research : "";
    let discovery = (ctx.state.site_discovery as SiteDiscovery | null | undefined) ?? null;
    const isPitchy = /pitch|presentation|deck|investor|seed|series/i.test(`${catName} ${brief}`);
    const named = /\b(my|our|for|company|startup|product)\b/i.test(brief) || /[A-Z][a-zA-Z0-9]+/.test(brief);

    if (isPitchy && named && !discovery) {
      ctx.onEvent?.({ type: "stage", text: "mapping company website pages (before planning)" });
      try {
        discovery = await discoverCompanySite(cfg, brief.slice(0, 120), research, (t) => ctx.onEvent?.({ type: "stage", text: t }));
        if (discovery) {
          ctx.state.site_discovery = discovery;
          ctx.state.site_url = discovery.homeUrl;
        }
      } catch { /* non-fatal */ }
    }

    // Pick best visual-ref pack ONCE — shared with writer
    const visual = pickVisualGrounding("deck", brief, catName);
    const creative = pickCreativeRefs("deck", brief, { categoryHint: catName, limit: 3 });
    ctx.onEvent?.({ type: "stage", text: creative.label });
    ctx.state.deck_visual = {
      packIds: visual.packIds,
      dna: [creative.blurb, visual.dna].filter(Boolean).join("\n\n---\n\n"),
      files: visual.files,
      allFiles: visual.allFiles,
      label: visual.label,
    };
    ctx.state.deck_visual_packs = visual.packIds;
    ctx.state.deck_creative_refs = creative.packs.map((p) => p.id);
    ctx.onEvent?.({ type: "stage", text: visual.label });

    const catalogKeys = discovery?.pages.map((p) => p.pageKey) ?? [];
    const catalog = discovery ? siteCatalogBlurb(discovery) : "";

    const plan = await robustPlanDeck(cfg, ctx.usage, {
      brief,
      research,
      siteCatalog: catalog,
      catalogKeys,
      refDna: [creative.blurb, visual.dna].filter(Boolean).join("\n\n"),
      onEvent: (e) => ctx.onEvent?.(e),
    });

    ctx.state.deck_plan = plan;
    ctx.onEvent?.({
      type: "stage",
      text: `plan locked · ${plan.slides.length} slides · ${visual.packIds.join("+") || "no-refs"}`,
    });

    const preview = plan.slides
      .map((s, i) => `${i + 1}. ${s.type} · ${s.claim.slice(0, 60)}${s.needsProof !== "none" ? ` [${s.needsProof}]` : ""}`)
      .join("\n");
    return `DECK PLAN LOCKED (thesis: ${plan.thesis.slice(0, 120)}).\nRefs: ${visual.packIds.join(", ") || "none"}.\n${preview}\n\nNow call write_deck_content with the same brief.`;
  },
};

const writeDeckContentTool: Tool = {
  name: "write_deck_content",
  description: "WRITER: fill the LOCKED deck plan with slide markdown (validated), brand theme, then capture only matching company site pages. Call AFTER plan_deck.",
  parameters: {
    type: "object",
    properties: { brief: { type: "string", description: "Same brief used for plan_deck." } },
    required: ["brief"],
  },
  run: async (args, cfg, ctx) => {
    const brief = String(args.brief ?? "").trim() || (typeof ctx.state.user_input === "string" ? ctx.state.user_input : "");
    if (!brief) return "No brief provided.";

    const plan = ctx.state.deck_plan as DeckPlan | undefined;
    if (!plan || !Array.isArray(plan.slides) || plan.slides.length < 3) {
      return "No locked deck plan — call plan_deck first.";
    }

    const discovery = (ctx.state.site_discovery as SiteDiscovery | null | undefined) ?? null;
    const research = typeof ctx.state.research === "string" ? ctx.state.research : "";
    const catName = typeof ctx.state.deck_category === "string" ? ctx.state.deck_category : "";

    // Reuse visual pack locked at plan time (or re-pick if missing)
    let visualPackIds: string[] = Array.isArray(ctx.state.deck_visual_packs)
      ? (ctx.state.deck_visual_packs as string[])
      : [];
    let visualDna = "";
    let visualFiles: string[] = [];
    let visualAllFiles: string[] = [];
    let visualParts = imagesToContentParts([]);

    const stored = ctx.state.deck_visual as {
      dna?: string;
      files?: string[];
      allFiles?: string[];
      packIds?: string[];
      label?: string;
    } | undefined;

    if (stored?.files?.length || stored?.dna) {
      visualDna = stored.dna ?? "";
      visualFiles = (stored.files ?? []).filter((f) => fs.existsSync(f));
      visualAllFiles = (stored.allFiles ?? visualFiles).filter((f) => fs.existsSync(f));
      visualPackIds = stored.packIds ?? visualPackIds;
      visualParts = imagesToContentParts(visualFiles);
      if (stored.label) ctx.onEvent?.({ type: "stage", text: stored.label });
    } else {
      const visual = pickVisualGrounding("deck", brief, catName);
      visualDna = visual.dna;
      visualFiles = visual.files;
      visualAllFiles = visual.allFiles;
      visualPackIds = visual.packIds;
      visualParts = visual.parts;
      ctx.state.deck_visual_packs = visual.packIds;
      ctx.onEvent?.({ type: "stage", text: visual.label });
    }

    const siteMd = discovery?.markdown ?? "";
    const brandFiles: string[] = [];
    if (discovery?.homeUrl) {
      ctx.onEvent?.({ type: "stage", text: "capturing brand hero for design direction" });
      try {
        const hero = await captureSiteUrl(cfg, discovery.homeUrl, {
          label: brief.slice(0, 40),
          band: "hero",
          pageKey: "hero",
        });
        if (hero?.localPath) brandFiles.push(hero.localPath);
      } catch { /* non-fatal */ }
    }

    let theme: DeckTheme;
    const themePool = visualAllFiles.length ? visualAllFiles : visualFiles;
    ctx.onEvent?.({ type: "stage", text: brandFiles.length ? "extracting brand-led design theme" : "extracting design theme from boards" });
    try {
      theme = await extractDeckThemeFromImages(cfg, themePool, ctx.usage, {
        briefHint: brief,
        siteHint: siteMd.slice(0, 800),
        brandFiles,
        onEvent: (e) => ctx.onEvent?.(e),
      });
      ctx.onEvent?.({ type: "stage", text: `theme: ${theme.coverComposition}/${theme.background} · #${theme.accent}` });
    } catch (e) {
      theme = normalizeDeckTheme(null);
      ctx.onEvent?.({ type: "stage", text: `theme extract failed — fallback (${e instanceof Error ? e.message : "error"})` });
    }
    ctx.state.deck_theme = theme;

    const catCard = await pickCategory(cfg, "deck", brief, ctx.usage);

    const catalog = discovery ? siteCatalogBlurb(discovery) : "";
    const siteNote = catalog
      ? `${catalog}\n\nMarkers must match the LOCKED PLAN needsProof.`
      : "";

    const writeSpec = {
      ...SPEC,
      structuralLint: (md: string) => {
        const n = normalizeDeckMarkdown(md);
        return (
          lintDeckDraft(n)
          || lintDraftAgainstPlan(n, plan)
          || (discovery ? lintSiteShotCoverage(n, 0, { minWant: 2 }) : null)
        );
      },
    };

    const textRef = [
      planToWriterBlurb(plan),
      cardReference(loadBase("deck"), catCard),
      visualDna,
      themeToDnaBlurb(theme),
      siteNote,
    ].filter(Boolean).join("\n\n---\n\n");
    const webData = [
      research,
      discovery?.markdown ? `SITE COPY:\n${discovery.markdown.slice(0, 1200)}` : "",
    ].filter(Boolean).join("\n\n");

    ctx.onEvent?.({ type: "stage", text: "writing slide story from locked plan" });
    let content = normalizeDeckMarkdown(
      await robustWriteGeneric(writeSpec, cfg, brief, webData, textRef, ctx, visualParts),
    );

    if (discovery) {
      ctx.onEvent?.({ type: "stage", text: "capturing site pages that match the slides" });
      try {
        const resolved = await resolveShotsForDeckDraft(
          cfg,
          discovery,
          content,
          brief.slice(0, 40),
          (t) => ctx.onEvent?.({ type: "stage", text: t }),
        );
        content = normalizeDeckMarkdown(resolved.draft);
        const paths = filterQualitySiteShots(resolved.captures.map((c) => c.localPath));
        ctx.state.site_shots = paths;
        ctx.state.site_shot_meta = resolved.captures.map((c) => ({ pageKey: c.pageKey, url: c.url, path: c.localPath }));
        if (paths.length) {
          try {
            theme = await extractDeckThemeFromImages(cfg, themePool, ctx.usage, {
              briefHint: brief,
              siteHint: siteMd.slice(0, 800),
              brandFiles: [...brandFiles, ...paths].slice(0, 4),
            });
            ctx.state.deck_theme = theme;
            ctx.onEvent?.({ type: "stage", text: `theme refreshed from product shots · #${theme.accent}` });
          } catch { /* keep prior */ }
        }
      } catch (e) {
        ctx.onEvent?.({ type: "stage", text: `slide-matched capture failed — ${e instanceof Error ? e.message : "error"}` });
        ctx.state.site_shots = [];
      }
    }

    // fal.ai stills for [[FAL_IMG:…]] (and auto-inject when no site/fal visuals)
    content = injectFalMarkersIfNoVisuals(normalizeDeckMarkdown(content));
    try {
      const fal = await resolveFalImgsInDeckMarkdown(content, brief, (t) => ctx.onEvent?.({ type: "stage", text: t }));
      content = normalizeDeckMarkdown(fal.md);
      ctx.state.fal_shots = fal.files;
    } catch (e) {
      ctx.onEvent?.({ type: "stage", text: `fal deck images failed — ${e instanceof Error ? e.message : "error"}` });
      ctx.state.fal_shots = [];
    }

    ctx.state.deck_content = content;
    ctx.state.deck_visual_packs = visualPackIds;
    const nShots = Array.isArray(ctx.state.site_shots) ? (ctx.state.site_shots as string[]).length : 0;
    const nFal = Array.isArray(ctx.state.fal_shots) ? (ctx.state.fal_shots as string[]).length : 0;
    ctx.onEvent?.({ type: "stage", text: "write ok" });
    return `DECK CONTENT WRITTEN (plan: ${plan.slides.length} slides; refs: ${visualPackIds.join(", ") || "none"}; matched site shots: ${nShots}; fal stills: ${nFal}; theme: ${theme.note}). Now call export_deck.`;
  },
};

const exportDeckTool: Tool = {
  name: "export_deck",
  description: "Render deck content into REAL .pptx + .pdf with theme + slide-matched site screenshots + .plan.json. Call AFTER write_deck_content.",
  parameters: { type: "object", properties: {} },
  run: async (_args, _cfg, ctx) => {
    const content = typeof ctx.state.deck_content === "string" ? ctx.state.deck_content : "";
    if (!content) return "No deck content in state — call write_deck_content first.";
    const theme = normalizeDeckTheme(ctx.state.deck_theme as Partial<DeckTheme> | undefined);
    const siteShots = filterQualitySiteShots(
      (Array.isArray(ctx.state.site_shots) ? ctx.state.site_shots : [])
        .filter((p): p is string => typeof p === "string" && fs.existsSync(p)),
    );
    const plan = ctx.state.deck_plan as DeckPlan | undefined;
    try {
      const dir = ensureOutDir("decks");
      ctx.onEvent?.({ type: "stage", text: `painting pptx · ${theme.layoutFamily} · #${theme.accent}${siteShots.length ? ` · ${siteShots.length} matched shot(s)` : ""} → ${dir}` });
      const paths = await exportDeck(content, "deck", dir, theme, siteShots);
      try {
        const themePath = paths[0].replace(/\.pptx$/i, ".theme.json");
        fs.writeFileSync(themePath, JSON.stringify({
          ...theme,
          siteShots,
          siteUrl: ctx.state.site_url ?? null,
          siteShotMeta: ctx.state.site_shot_meta ?? null,
          visualPacks: ctx.state.deck_visual_packs ?? null,
        }, null, 2));
        paths.push(themePath);
      } catch { /* non-fatal */ }
      try {
        const planPath = paths[0].replace(/\.pptx$/i, ".plan.json");
        fs.writeFileSync(planPath, JSON.stringify({
          plan: plan ?? null,
          visualPacks: ctx.state.deck_visual_packs ?? [],
          siteUrl: ctx.state.site_url ?? null,
          siteShotMeta: ctx.state.site_shot_meta ?? null,
          theme: {
            directionId: theme.directionId,
            layoutFamily: theme.layoutFamily,
            accent: theme.accent,
            note: theme.note,
          },
        }, null, 2));
        paths.push(planPath);
      } catch { /* non-fatal */ }
      ctx.state.deck_file = paths[0];
      ctx.state.deck_files = paths;
      for (const p of paths) ctx.onEvent?.({ type: "stage", text: `saved ${p}` });
      return `Saved: ${paths.join(", ")} (theme: ${theme.note}; accent #${theme.accent}; matched site shots: ${siteShots.length}; fal stills: ${Array.isArray(ctx.state.fal_shots) ? (ctx.state.fal_shots as string[]).length : 0}; refs: ${(ctx.state.deck_visual_packs as string[] | undefined)?.join(", ") || "none"}). Report these paths to the user.`;
    } catch (e) {
      return `Failed to render the deck: ${e instanceof Error ? e.message : String(e)}`;
    }
  },
};

export const deck: Agent = {
  name: "deck",
  description: "Writes and exports REAL slide decks as .pptx + .pdf. Plans a per-company arc (validated), writes from that locked plan with funded-deck refs + matched company screenshots.",
  system: `You are Deck — you plan, write, and export presentation decks (.pptx + .pdf).

${freshnessNote()}

Pipeline (like blogger — do not skip plan_deck):
1) OPTIONAL — research_topic for a named company (1–2 queries).
2) REQUIRED for named companies — discover_company_site (maps pages; no random screenshots yet).
3) REQUIRED — plan_deck — builds and LOCKS a per-company plan grounded on funded-deck refs + site catalog.
4) REQUIRED — write_deck_content — fills the locked plan, brand theme, site screenshots when available, fal.ai stills for fal visual slides.
5) REQUIRED — export_deck.
6) STOP and answer ONLY:

## Saved
- <each file path from export_deck>

Do NOT paste slide content. If the brief is empty AND research was empty, ask for minimum facts — otherwise proceed.`,
  tools: [researchTopicTool, discoverSiteTool, planDeckTool, writeDeckContentTool, exportDeckTool],
  maxSteps: 12,
  artifactKey: "deck_content",
};
