import type { Agent } from "../agent.js";
import type { Tool } from "../tools.js";
import { loadCvBase, pickCvCategory, cvReference } from "../cv-library.js";
import { robustPlanCv, robustWriteCv } from "../resume-pipeline.js";
import { exportToFile, requestedFormats, placeholderDensity, type FileFormat } from "../export.js";

/**
 * resume — a root agent that mirrors the blogger's flow for a CV/résumé, but as
 * its OWN separate pipeline: plan⇄validate → write⇄validate (never fabricate,
 * XYZ bullets, ATS), grounded in the CV reference library, ending in a step that
 * writes a REAL PDF/DOCX file. The raw user message is the candidate's experience
 * (read from state.user_input, set by the orchestrator).
 */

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
    const experience = typeof ctx.state.user_input === "string" ? ctx.state.user_input : "";
    if (!experience) return "No candidate experience found — the user needs to describe their background.";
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
    const experience = typeof ctx.state.user_input === "string" ? ctx.state.user_input : "";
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
    const written: string[] = [];
    for (const f of formats) {
      try {
        const p = await exportToFile(cv, f, "resume");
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
  system: `You are Resume, the orchestrator of a CV pipeline. The user's message is their real background/experience plus (usually) a target role. When they ask for a résumé/CV:

1) Call plan_cv with the target role — extract it from their message; if they didn't state one, infer the best-fit role from their experience.
2) Call write_cv to produce the full CV from that plan.
3) Call export_cv to save the CV as a real file (PDF/DOCX — honor any format they named).
4) Then STOP calling tools and write your FINAL answer, which must be ONLY a short confirmation: the file path(s) that were saved, and a one-line reminder to fill in any [ADD: …] placeholders before sending. Do NOT repeat the CV text — it is saved and shown to the user automatically.

The pipeline never invents facts about the candidate; anything missing becomes an [ADD: …] placeholder. Always complete all steps.`,
  tools: [planCvTool, writeCvTool, exportCvTool],
  maxSteps: 6,
  artifactKey: "cv_markdown",
};
