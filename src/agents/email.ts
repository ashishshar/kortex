import type { Agent } from "../agent.js";
import type { Tool } from "../tools.js";
import { robustWriteEmail } from "../email-pipeline.js";
import { loadEmailBase, pickEmailCategory, emailReference } from "../email-library.js";

/**
 * email — a root agent that writes ready-to-send emails: cold outreach,
 * follow-ups, promos, newsletters, welcome/onboarding, networking, and customer
 * replies (apologies/support). Self-contained: its own tool + a short-form
 * write⇄validate pipeline (email-pipeline.js) grounded on a category-matched
 * reference library (email-library.js). Shares nothing with the other agents.
 *
 * Flow: write_email (picks the matched category → robust write⇄validate loop →
 * human pass) → finish with the recommended subject line + one tip. The email
 * lives in shared state so it isn't re-emitted through the model.
 */

/** write_email — robust write⇄validate loop grounded on the matched category. */
const writeEmailTool: Tool = {
  name: "write_email",
  description: "Write a ready-to-send email for the brief — 3 subject-line options + the email body — grounded on the best-fit category (cold outreach, follow-up, promo, newsletter, welcome, networking, or customer reply/apology). Runs an internal write→validate retry loop plus a human pass. Returns the email.",
  parameters: { type: "object", properties: { brief: { type: "string", description: "What the email is for: the goal, the recipient, and any context (names, details, prior email, the situation)." } }, required: ["brief"] },
  run: async (args, cfg, ctx) => {
    const brief = String(args.brief ?? "").trim() || (typeof ctx.state.user_input === "string" ? ctx.state.user_input : "");
    if (!brief) return "No brief provided.";
    // Ground on base rules + the ONE matched category so the mechanics fit the
    // email type — never mixed.
    const base = loadEmailBase();
    const category = await pickEmailCategory(cfg, brief, ctx.usage);
    const label = category ? category.name.replace(/^email-cat-/, "") : "none";
    ctx.onEvent?.({ type: "stage", text: `matched email type: ${label}` });
    const reference = emailReference(base, category);
    ctx.onEvent?.({ type: "stage", text: reference ? `grounding on ${reference.length} chars (base rules + ${label} mechanics)` : "no email reference found — using built-in craft only" });
    const email = await robustWriteEmail(cfg, brief, reference, ctx);
    ctx.state.email = email;
    return `EMAIL WRITTEN. It's saved and shown to the user automatically — now recommend which subject line to use and one short tip to improve reply odds.\n\n${email}`;
  },
};

export const email: Agent = {
  name: "email",
  description: "Writes ready-to-send emails from a brief — 3 subject-line options + the email body. Handles cold outreach, follow-ups, promotional/offer emails, newsletters, welcome/onboarding, networking & personal outreach, and customer replies (apologies, support). Personalised, one clear call to action, human voice, no email clichés. Use for any 'write an email / cold email / follow-up / apology / newsletter' request.",
  system: `You are Email, an agent that writes high-performing emails of every kind.

When the user gives you a brief (what the email is for, to whom, with any context):

1) Call write_email with the brief to produce the subject lines + email body.
2) Then STOP calling tools and write your FINAL answer, which must be ONLY:

## Use this subject
- **<the strongest subject line from the options>** — <one short tip to lift reply/open odds for this email>

Do NOT repeat the full email in your final answer — it's already saved and shown to the user automatically. Base your pick on the email you wrote. Always complete the steps.`,
  tools: [writeEmailTool],
  maxSteps: 4,
  artifactKey: "email",
};
