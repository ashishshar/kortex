import type { Agent } from "../agent.js";
import type { Tool } from "../tools.js";
import { loadCvBase, pickCvCategory, cvReference } from "../cv-library.js";
import { robustPlanCv, robustWriteCv } from "../resume-pipeline.js";
import { exportToFile, requestedFormats, placeholderDensity, toSlug, uniqueBasename, type FileFormat } from "../export.js";
import { findFilePath, readTextFromFile } from "../read-file.js";
import { ensureOutDir } from "../outdir.js";

/**
 * resume — a root agent that mirrors the blogger's flow for a CV/résumé, but as
 * its OWN separate pipeline: gather_background → plan⇄validate → write⇄validate
 * (never fabricate, XYZ bullets, ATS), grounded in the CV reference library,
 * ending in a step that writes a REAL PDF/DOCX file.
 *
 * The FLOW is unchanged; gather_background is a front door that fills
 * `state.source_material` with the candidate's REAL details — from an existing
 * résumé file, pasted résumé text, or a short interview — so the plan/write
 * steps build from facts instead of a page of [ADD:] placeholders.
 */

/** The candidate's real material: gathered background if we have it, else the raw request. */
function experienceFrom(state: Record<string, unknown>): string {
  const src = typeof state.source_material === "string" ? state.source_material.trim() : "";
  if (src) return src;
  return typeof state.user_input === "string" ? state.user_input : "";
}

/** gather_background — collect real details BEFORE planning (file / paste / interview). */
const gatherTool: Tool = {
  name: "gather_background",
  description: "Collect the candidate's REAL background BEFORE planning — from an existing résumé file, pasted résumé text, or a short interview. Call this FIRST, before plan_cv. Without it the CV is mostly [ADD:] placeholders.",
  parameters: { type: "object", properties: {}, required: [] },
  run: async (_args, _cfg, ctx) => {
    const input = typeof ctx.state.user_input === "string" ? ctx.state.user_input : "";
    let material = "";

    // 1) A file path already in the request? ("make me a resume from ~/old.pdf")
    const pathInInput = findFilePath(input);
    if (pathInInput) {
      const r = await readTextFromFile(pathInInput);
      if (r.ok && r.text) { material = r.text; ctx.onEvent?.({ type: "stage", text: `read résumé: ${pathInInput} (${r.text.length} chars)` }); }
      else if (r.error) ctx.onEvent?.({ type: "stage", text: `couldn't read ${pathInInput}: ${r.error}` });
    }

    // 2) Interview — only in an interactive session (ctx.ask present).
    if (!material && ctx.ask) {
      const first = (await ctx.ask("Do you have an existing résumé? Paste its text below, or give a file path (e.g. ~/resume.pdf). Or type 'no' to answer a few quick questions instead.", { multiline: true })).trim();
      if (first && first.toLowerCase() !== "no") {
        const p = findFilePath(first);
        if (p) {
          const r = await readTextFromFile(p);
          if (r.ok && r.text) { material = r.text; ctx.onEvent?.({ type: "stage", text: `read résumé: ${p} (${r.text.length} chars)` }); }
          else if (r.error) ctx.onEvent?.({ type: "stage", text: `couldn't read ${p}: ${r.error}` });
        }
        if (!material) material = first; // treat the pasted text as their résumé
      }
      if (!material) {
        const questions: [string, string][] = [
          ["Name", "Your full name?"],
          ["Contact", "Contact line — city, email, phone, LinkedIn/GitHub (one line)?"],
          ["Target role", "Target role / job title you're applying for?"],
          ["Tech stack", "Core tech stack — languages, frameworks, cloud, databases?"],
          ["Achievements", "1–3 concrete achievements, with numbers where you can (scale, %, impact)?"],
          ["Education", "Highest degree — field, school, year (or 'skip')?"],
        ];
        const parts: string[] = [];
        for (const [label, q] of questions) {
          const ans = (await ctx.ask(q)).trim();
          if (ans && ans.toLowerCase() !== "skip") parts.push(`${label}: ${ans}`);
        }
        material = parts.join("\n");
      }
    }

    const combined = [input, material].filter(Boolean).join("\n\n").trim();
    ctx.state.source_material = combined;
    if (!material) return "No extra background available (non-interactive session or none provided). Proceeding from the original request — expect [ADD:] placeholders where details are missing. Now call plan_cv.";
    return `Background gathered (${combined.length} chars of real material). Now call plan_cv.`;
  },
};

/** plan_cv — robust plan⇄validate loop; stores the plan + reference in state. */
const planCvTool: Tool = {
  name: "plan_cv",
  description: "Create a validated, tailored CV PLAN for a target role from the candidate's experience. Runs an internal plan→validate retry loop. Call this FIRST. Returns the plan.",
  parameters: {
    type: "object",
    properties: { role: { type: "string", description: "The target role (extract it from the user's message; if unstated, infer the best-fit role from their experience)." } },
    required: ["role"],
  },
  run: async (args, cfg, ctx) => {
    const role = String(args.role ?? "").trim() || "(infer the best-fit target role from the experience)";
    const experience = experienceFrom(ctx.state);
    if (!experience) return "No candidate experience found — call gather_background first, or the user needs to describe their background.";
    const category = await pickCvCategory(cfg, role, ctx.usage);
    ctx.onEvent?.({ type: "stage", text: `matched CV category: ${category.name}` });
    const reference = cvReference(loadCvBase(), category);
    const plan = await robustPlanCv(cfg, role, experience, reference, ctx);
    ctx.state.cv_plan = plan;
    ctx.state.cv_role = role;
    ctx.state.cv_reference = reference;
    return `CV PLAN READY (category: ${category.name}). Now call write_cv.\n\n${plan}`;
  },
};

/** write_cv — robust write⇄validate loop from the stored plan; stores the CV. */
const writeCvTool: Tool = {
  name: "write_cv",
  description: "Write the full CV from the plan created by plan_cv. Runs an internal write→validate retry loop (XYZ bullets, ATS-clean, never fabricates). Call this AFTER plan_cv. Returns the CV.",
  parameters: { type: "object", properties: {}, required: [] },
  run: async (_args, cfg, ctx) => {
    const plan = typeof ctx.state.cv_plan === "string" ? ctx.state.cv_plan : "";
    if (!plan) return "No plan in state — call plan_cv first.";
    const role = typeof ctx.state.cv_role === "string" ? ctx.state.cv_role : "";
    const reference = typeof ctx.state.cv_reference === "string" ? ctx.state.cv_reference : "";
    const experience = experienceFrom(ctx.state);
    const cv = await robustWriteCv(cfg, plan, role, experience, reference, ctx);
    ctx.state.cv_markdown = cv;
    return `CV WRITTEN (${cv.split(/\s+/).length} words). The CV is saved to state and shown to the user automatically. Now call export_cv to write the file(s).`;
  },
};

/** export_cv — turn the written CV into real PDF/DOCX file(s) on disk. */
const exportCvTool: Tool = {
  name: "export_cv",
  description: "Save the written CV as real file(s) — PDF and/or DOCX — on disk. Call this AFTER write_cv. Returns the saved file path(s).",
  parameters: {
    type: "object",
    properties: { format: { type: "string", enum: ["pdf", "docx", "both"], description: "Which file format(s) to write. Default: honor what the user asked for, else both." } },
    required: [],
  },
  run: async (args, cfg, ctx) => {
    const cv = typeof ctx.state.cv_markdown === "string" ? ctx.state.cv_markdown : "";
    if (!cv) return "No CV in state — call write_cv first.";
    const userInput = typeof ctx.state.user_input === "string" ? ctx.state.user_input : "";
    let formats: FileFormat[];
    const arg = String(args.format ?? "").toLowerCase();
    if (arg === "pdf") formats = ["pdf"];
    else if (arg === "docx") formats = ["docx"];
    else if (arg === "both") formats = ["pdf", "docx"];
    else formats = requestedFormats(userInput); // honor "as pdf" / "don't need docx"; defaults to both
    const density = placeholderDensity(cv);
    // Name the file after the candidate (the CV's `# Name` heading) so every
    // deliverable is identifiable on disk; resolve collisions across BOTH
    // formats jointly so a re-run creates sam-lee-resume-2.{pdf,docx} instead
    // of overwriting the first pair.
    const nameMatch = cv.match(/^#\s+(.+)$/m);
    const nameSlug = nameMatch && !/\[ADD:/i.test(nameMatch[1]) ? toSlug(nameMatch[1], "") : "";
    const dir = ensureOutDir("resumes");
    const basename = uniqueBasename(dir, nameSlug ? `${nameSlug}-resume` : "resume", formats);
    const written: string[] = [];
    for (const f of formats) {
      try {
        const p = await exportToFile(cv, f, basename, dir);
        written.push(p);
        ctx.onEvent?.({ type: "stage", text: `saved ${p}` });
      } catch (e) {
        ctx.onEvent?.({ type: "stage", text: `couldn't write ${f}: ${e instanceof Error ? e.message : String(e)}` });
      }
    }
    ctx.state.cv_files = written;
    if (written.length === 0) return "Failed to write any files.";
    const warn = density > 0.4 ? ` NOTE: the draft is ~${Math.round(density * 100)}% unfilled [ADD:] placeholders — likely too little real info was given.` : "";
    return `Saved: ${written.join(", ")}.${warn} Report these paths to the user and remind them to fill any [ADD: …] placeholders before sending.`;
  },
};

export const resume: Agent = {
  name: "resume",
  description: "Builds a complete, ATS-friendly CV / résumé from the user's experience and a target role — plans it, writes it (XYZ bullets, never fabricating), and saves it as a real PDF/DOCX file. Use for any 'make me a resume/CV' request.",
  system: `You are Resume, the orchestrator of a CV pipeline. When the user asks for a résumé/CV:

1) Call gather_background FIRST — it collects the candidate's real details (from an existing résumé, pasted text, or a short interview). NEVER skip it; without it the CV is mostly empty placeholders.
2) Call plan_cv with the target role — use the one they stated, otherwise infer the best-fit role from the gathered background.
3) Call write_cv to produce the full CV from that plan.
4) Call export_cv to save the CV as a real file (PDF/DOCX — honor any format they named).
5) Then STOP calling tools and write your FINAL answer, which must be ONLY a short confirmation: the file path(s) that were saved, and a one-line reminder to fill in any remaining [ADD: …] placeholders before sending. Do NOT repeat the CV text — it is saved and shown to the user automatically.

The pipeline never invents facts about the candidate; anything still missing becomes an [ADD: …] placeholder. Always complete every step in order.`,
  tools: [gatherTool, planCvTool, writeCvTool, exportCvTool],
  maxSteps: 8,
  artifactKey: "cv_markdown",
};
