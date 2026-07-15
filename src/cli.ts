#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import chalk from "chalk";
import { loadConfig, saveConfig, clearConfig, hasBundledKey } from "./config.js";
import { listAgents, getAgent } from "./agent.js";
import "./agents/index.js"; // registers all root agents
import { orchestrate } from "./orchestrator.js";
import { loadHistory, saveHistory, clearHistory } from "./memory.js";
import { loadProfile, clearProfile, profilePath, rememberFact, foldIntoProfile } from "./profile.js";
import { loadLearner, clearLearner, learnerPath } from "./learner.js";
import { validateKey } from "./tg-keys.js";
import { ensureOutDir, resolveOutDir, saveOutDir } from "./outdir.js";
import { loadFalKey, saveFalKey } from "./fal.js";
import type { AgentEvent, ConversationTurn } from "./types.js";
import type { KortexConfig } from "./config.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8")) as { version: string };

const args = process.argv.slice(2);
const cmd = args[0];

function usage(): void {
  console.log(`
${chalk.bold("kortex")} v${pkg.version} — a system of ReAct agents

  kortex                       open an interactive agent session — just talk to it
  kortex "<task>"              one-shot: route to the best agent, run it, exit
  kortex run <agent> "<task>"  run a specific agent by name
  kortex agents                list the available agents
  kortex out                   show the folder where every deliverable is saved
  kortex out <path>            set that folder (saved in ~/.kortex/config.json)
  kortex telegram              run the Telegram bot (needs TELEGRAM_BOT_TOKEN)
  kortex login <key>           save your Mindbase/gateway key (asked on first run)
  kortex fal-login <key>       save fal.ai key for images/videos (same as Orryn FAL_KEY)
  kortex logout                clear the saved gateway key
  kortex profile               show what kortex has learned about you (local file)
  kortex profile reset         forget it all
  kortex learner               show your student model — the tutor's memory of your level, goals & progress
  kortex learner reset         forget the student model
  kortex remember "<fact>"     teach it a fact directly (e.g. your product, your voice)

Every agent is a ReAct agent: it reasons, calls tools, observes results, and repeats.
Images/videos call fal.ai from THIS machine and save locally (not Azure).
All files (decks, pages, resumes, images, videos) go to: ${resolveOutDir()}
Override with KORTEX_OUT or:  kortex out ~/Desktop/kortex
`);
}

const tty = (): boolean => !!process.stdout.isTTY;
const human = (n: number): string => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));

/** When a run fails, probe the key so the message says WHY — a bad/unauthorized
 * key (the #1 cause) tells the user to re-login instead of a vague "gateway
 * error". Falls back to a transient message if the key itself is fine. */
async function explainFailure(cfg: KortexConfig): Promise<string> {
  const status = await validateKey(cfg.apiKey, cfg.baseUrl);
  // If a built-in key exists but a SAVED key is the one failing, the fix is to
  // clear the saved key (not to log in again) — so it falls back to the built-in one.
  const savedKeyOverriding = hasBundledKey() && cfg.source !== "bundled";
  const badKeyFix = savedKeyOverriding
    ? "You have a saved key that isn't working. Run:  kortex logout   to use the built-in key."
    : "Get a valid key, then run:  kortex login <key>";
  switch (status) {
    case "invalid": return `Your API key is invalid or unauthorized. ${badKeyFix}`;
    case "nocredit": return "This key is out of credits or is being rate-limited. Try again later.";
    case "unreachable": return "Can't reach the service right now — check your connection and try again in a moment.";
    default: return "Something went wrong on that request — please try again.";
  }
}

/** First-run access prompt — same idea as pasting an API key into Claude Code
 * or the ChatGPT CLI on first launch: ask right inside the session, save it,
 * and continue. Non-interactive (piped/non-TTY) sessions can't be prompted, so
 * they fall back to the explicit `kortex key` / env-var instructions instead. */
async function ensureKey(): Promise<boolean> {
  if (loadConfig()) return true; // already have a key — a bad one is re-prompted at run time

  if (!process.stdin.isTTY) {
    console.error(chalk.red("kortex needs a key to run."));
    console.error(`Set it with: ${chalk.bold("kortex login <key>")}  (or the ${chalk.bold("KORTEX_API_KEY")} env var)`);
    return false;
  }

  console.log(chalk.bold("\n🔐 Welcome to kortex — paste your key to start.\n"));
  const ok = await askForKeyInline();
  if (!ok) console.error(chalk.red("Too many tries. Run kortex again when you have a valid key."));
  return ok;
}

/** Ask for a key right in the terminal, validate it live, and keep asking until
 * it works (up to 5 tries). Used on first run AND any time a key needs
 * (re)entering — so a wrong key is never a dead end. Saves on success. */
async function askForKeyInline(): Promise<boolean> {
  const readline = await import("node:readline");
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const ask = (q: string): Promise<string> => new Promise((resolve) => rl.question(q, resolve));
  try {
    for (let attempt = 0; attempt < 5; attempt++) {
      const key = (await ask(chalk.cyan("key › "))).trim();
      if (!key) continue;
      process.stdout.write(chalk.dim("checking… "));
      const status = await validateKey(key);
      if (status === "valid") { saveConfig(key); console.log(chalk.green("✓ saved — you're all set.\n")); return true; }
      if (status === "nocredit") { saveConfig(key); console.log(chalk.yellow("saved — but this key is out of credits.\n")); return true; }
      if (status === "unreachable") { console.log(chalk.yellow("couldn't reach the service — check your connection, then try again.\n")); continue; }
      console.log(chalk.red("that key didn't work — try again.\n"));
    }
    return false;
  } finally {
    rl.close();
  }
}

/** Full ReAct trace (reasoning, actions, observations, stages) — for debugging
 * only, shown when KORTEX_TRACE is set. End users never see this. */
function verboseEvent(e: AgentEvent): void {
  if (e.type === "thought" && e.text) console.log(chalk.dim(`  🧠 ${e.text.trim().replace(/\s+/g, " ").slice(0, 240)}`));
  else if (e.type === "action") console.log(chalk.cyan(`  ⚡ ${e.tool}(${(e.args || "").replace(/\s+/g, " ").slice(0, 120)})`));
  else if (e.type === "stage" && e.text) console.log(chalk.yellow(`  » ${e.text.trim()}`));
  else if (e.type === "observation" && e.text) console.log(chalk.dim(`  👁  ${e.text.trim().replace(/\s+/g, " ").slice(0, 140)}…`));
}

const TRACE = !!process.env.KORTEX_TRACE;
const SPINNER = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

/** A live status line — spinner + a short phrase that updates in place, plus
 * sticky ✓ breadcrumbs when the agent moves to a new step so the user can see
 * progress (and know it's not stuck on one silent loader word). */
function createLoader() {
  let i = 0;
  let label = "starting up";
  let sticky: string | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  const maxLen = Math.max(40, Math.min(78, (process.stdout.columns || 80) - 6));
  const clip = (s: string): string => {
    const t = s.replace(/\s+/g, " ").trim();
    return t.length <= maxLen ? t : `${t.slice(0, maxLen - 1)}…`;
  };
  const clearLine = (): void => { process.stdout.write("\r\x1b[2K"); };
  const render = (): void => {
    process.stdout.write(`\r${chalk.cyan(SPINNER[i = (i + 1) % SPINNER.length])} ${chalk.dim(clip(label) + "…")}  `);
  };
  return {
    start(): void {
      if (!timer) { render(); timer = setInterval(render, 80); }
    },
    /** Soft status update (same step, more detail) — spinner text only. */
    status(s: string): void {
      label = s || label;
    },
    /** New discrete step — print the previous one as a sticky ✓, then spin on this. */
    step(s: string): void {
      const next = clip(s);
      if (!next) return;
      if (sticky && sticky !== next) {
        if (timer) { clearInterval(timer); timer = null; }
        clearLine();
        console.log(`${chalk.green("  ✓")} ${chalk.dim(sticky)}`);
      }
      sticky = next;
      label = next;
      this.start();
    },
    stop(): void {
      if (timer) { clearInterval(timer); timer = null; }
      clearLine();
      if (sticky) {
        console.log(`${chalk.green("  ✓")} ${chalk.dim(sticky)}`);
        sticky = null;
      }
    },
    /** Clear the spinner without printing a ✓ — used while interviewing the user. */
    pause(): void {
      if (timer) { clearInterval(timer); timer = null; }
      clearLine();
    },
    resume(): void {
      this.start();
    },
  };
}

/** Map a ReAct event to a human status phrase (not a single cryptic word). */
function loaderStatus(e: AgentEvent): { mode: "step" | "status"; text: string } | null {
  if (e.type === "action") {
    const t = e.tool || "";
    const map: Record<string, string> = {
      research_topic: "searching the web for company / market facts",
      discover_company_site: "mapping company website pages",
      capture_company_site: "finding website + capturing product screenshots",
      write_deck_content: "writing slide content (structure + visuals)",
      export_deck: "rendering .pptx and .pdf files",
      write_landing_page: "writing landing-page HTML (theme + layout)",
      export_webpage: "saving the .html file to disk",
      plan_blog: "planning the blog outline",
      write_blog: "writing the blog post",
      design_image_prompts: "designing the image prompt pack",
      generate_image: "generating the image file",
      design_video_prompts: "designing the video prompt pack",
      generate_video: "generating the video file (Seedance)",
    };
    if (map[t]) return { mode: "step", text: map[t] };
    if (t === "plan_landing_page") return { mode: "step", text: "planning the landing page (locked plan)" };
    if (t.startsWith("plan")) return { mode: "step", text: "planning the deliverable" };
    if (t.startsWith("research")) return { mode: "step", text: "researching on the web" };
    if (t.startsWith("export") || t.startsWith("save")) return { mode: "step", text: "saving output files" };
    if (t.startsWith("write") || t.startsWith("design")) return { mode: "step", text: `running ${t.replace(/_/g, " ")}` };
    return { mode: "status", text: `working · ${t.replace(/_/g, " ")}` };
  }
  if (e.type === "stage" && e.text) {
    const raw = e.text.trim();
    // Make common stage strings a bit more readable; otherwise show as-is.
    if (/^drafting (.+?) · attempt (\d+) of (\d+)/i.test(raw)) {
      return { mode: "status", text: raw };
    }
    if (/^reviewing /i.test(raw) || /passed review/i.test(raw) || /needs (layout|revision|structural)/i.test(raw)) {
      return { mode: "status", text: raw };
    }
    if (/^writing (\w[\w ]*) — attempt (\d+)\/(\d+)/i.test(raw)) {
      const m = raw.match(/^writing (.+?) — attempt (\d+)\/(\d+)/i)!;
      return { mode: "status", text: `drafting ${m[1]} · attempt ${m[2]} of ${m[3]}` };
    }
    if (/lint:\s*retry/i.test(raw)) return { mode: "status", text: `fixing layout issues · ${raw.replace(/^.*?retry\s*[—:-]\s*/i, "").slice(0, 50)}` };
    if (/check:\s*retry/i.test(raw)) return { mode: "status", text: `revising after review · ${raw.replace(/^.*?retry\s*[—:-]\s*/i, "").slice(0, 50)}` };
    if (/check:\s*ok/i.test(raw)) return { mode: "status", text: "draft passed review — polishing next" };
    if (/polish/i.test(raw)) return { mode: "status", text: "polish pass — sharpening headings and bullets" };
    if (/researching web/i.test(raw)) return { mode: "step", text: raw };
    if (/matched deck type/i.test(raw)) return { mode: "step", text: raw };
    if (/matched page type/i.test(raw)) return { mode: "step", text: raw };
    if (/^layout variant/i.test(raw)) return { mode: "step", text: raw };
    if (/theme locked|theme raw|^theme:/i.test(raw)) return { mode: "step", text: raw };
    if (/visual refs/i.test(raw)) return { mode: "step", text: `loading design boards · ${raw}` };
    if (/extracting design theme/i.test(raw)) return { mode: "step", text: raw };
    if (/painting pptx/i.test(raw)) return { mode: "step", text: raw };
    if (/capturing site|capturing product|finding website|site shot|auto-capturing/i.test(raw)) return { mode: "step", text: raw };
    if (/using \d+ web findings/i.test(raw)) return { mode: "step", text: raw };
    if (/^saved /i.test(raw)) return { mode: "step", text: raw };
    if (/graceful degrade/i.test(raw)) return { mode: "status", text: "still refining — shipping best draft so far" };
    return { mode: "status", text: raw };
  }
  if (e.type === "thought" && e.text) {
    // Brief human-readable thought — don't dump essays into the spinner.
    const t = e.text.trim().replace(/\s+/g, " ");
    if (t.length < 8) return null;
    return { mode: "status", text: t.slice(0, 70) };
  }
  return null;
}

function bindLoader(loader: ReturnType<typeof createLoader>): (e: AgentEvent) => void {
  return (e: AgentEvent) => {
    const s = loaderStatus(e);
    if (!s) return;
    if (s.mode === "step") loader.step(s.text);
    else loader.status(s.text);
  };
}

async function main(): Promise<void> {
  if (cmd === "--help" || cmd === "-h" || cmd === "help") {
    usage();
    return;
  }

  // Key commands + Telegram — all handled BEFORE the key gate so they work even
  // when no key is set yet (a fresh `kortex login`, or `kortex logout` to clear
  // a bad key, must not trigger the first-run prompt first).
  if (cmd === "login") {
    const key = args[1];
    if (!key) {
      console.error("Usage: kortex login <key>");
      process.exit(1);
    }
    console.log(chalk.green(`Saved → ${saveConfig(key)}`));
    process.stdout.write(chalk.dim("verifying key… "));
    const status = await validateKey(key);
    if (status === "valid") console.log(chalk.green("✓ works — you're all set."));
    else if (status === "invalid") console.log(chalk.red("✗ the service rejected this key (invalid or unauthorized). Double-check it."));
    else if (status === "nocredit") console.log(chalk.yellow("• key accepted, but the account is out of credits or rate-limited."));
    else console.log(chalk.yellow("• couldn't verify right now (service unreachable) — it may still work later."));
    return;
  }

  // `key` is a friendly alias for `login`.
  if (cmd === "key") {
    const key = args[1];
    if (!key) { console.error("Usage: kortex key <key>"); process.exit(1); }
    console.log(chalk.green(`Saved → ${saveConfig(key)}`));
    process.stdout.write(chalk.dim("verifying key… "));
    const status = await validateKey(key);
    console.log(status === "valid" ? chalk.green("✓ works — you're all set.") : status === "nocredit" ? chalk.yellow("• saved, but out of credits.") : chalk.red("✗ that key didn't work — check it."));
    return;
  }

  if (cmd === "logout") {
    clearConfig();
    console.log(chalk.green("Logged out — your saved key was removed. Run kortex to enter a new one."));
    return;
  }

  // fal.ai key for direct image/video generation (never goes through Azure).
  if (cmd === "fal-login" || cmd === "fal") {
    const falKey = args[1];
    if (!falKey) {
      const existing = loadFalKey();
      if (existing) {
        console.log(chalk.green(`FAL_KEY already set (${existing.slice(0, 8)}…). Override with: kortex fal-login <key>`));
        return;
      }
      console.error("Usage: kortex fal-login <your-fal-key>");
      console.error(chalk.dim("Same key as Orryn / divijstudio .env FAL_KEY — used only for local fal.ai image & video calls."));
      process.exit(1);
    }
    console.log(chalk.green(`Saved fal key → ${saveFalKey(falKey)}`));
    console.log(chalk.dim("Images & videos now call fal.ai from this machine and save under kortex/images|videos."));
    return;
  }

  // Profile — transparent local memory (view / reset / teach). Lives ONLY on
  // this machine; users can also just edit the file directly.
  if (cmd === "profile") {
    if ((args[1] || "").toLowerCase() === "reset") {
      clearProfile();
      console.log(chalk.green("Profile forgotten — kortex starts fresh with you."));
      return;
    }
    const p = loadProfile();
    if (!p) console.log(chalk.dim(`No profile yet — kortex learns as you use it, or teach it directly:  kortex remember "I run a SaaS for dentists"\n(file: ${profilePath()})`));
    else console.log(`${chalk.dim(`(local file: ${profilePath()} — edit freely, "kortex profile reset" to forget)`)}\n\n${p}`);
    return;
  }

  if (cmd === "learner") {
    if ((args[1] || "").toLowerCase() === "reset") {
      clearLearner();
      console.log(chalk.green("Learner profile forgotten — the tutor starts fresh with you."));
      return;
    }
    const l = loadLearner();
    if (!l) console.log(chalk.dim(`No learner profile yet — the tutor builds one as you learn (your level, goals, mastered vs weak concepts).\n(file: ${learnerPath()})`));
    else console.log(`${chalk.dim(`(your student model — local file: ${learnerPath()} — edit freely, "kortex learner reset" to forget)`)}\n\n${l}`);
    return;
  }

  if (cmd === "remember") {
    const fact = args.slice(1).join(" ").trim();
    if (!fact) { console.error('Usage: kortex remember "<fact about you / your product / your voice>"'); process.exit(1); }
    rememberFact(fact);
    console.log(chalk.green("Got it — saved to your local profile. It'll shape everything kortex writes for you."));
    return;
  }

  // Shared deliverable folder — every agent file lands here (not cwd / git repo).
  if (cmd === "out" || cmd === "outdir" || cmd === "output") {
    const next = args.slice(1).join(" ").trim();
    if (next) {
      const dir = saveOutDir(next);
      console.log(chalk.green(`✓ files will save to ${dir}`));
    } else {
      const dir = ensureOutDir();
      console.log(chalk.bold(dir));
      console.log(chalk.dim("subfolders: decks/  pages/  resumes/  images/  videos/"));
      console.log(chalk.dim("override: kortex out <path>  ·  or set KORTEX_OUT"));
    }
    return;
  }

  // Telegram bot front-end — same agents, driven by Telegram messages.
  if (cmd === "telegram") {
    const { startTelegramBot } = await import("./telegram.js");
    await startTelegramBot();
    return;
  }

  // Key gate — asked inline (paste the key right here), like a first-run API-key
  // prompt in Claude Code / the ChatGPT CLI. Re-enterable any time via the
  // `login` / `logout` commands or the on-failure re-prompt, so a wrong key is
  // never a dead end.
  if (!(await ensureKey())) {
    process.exit(1);
  }
  // Bare `kortex` (no command, no task) falls through to interactive chat below.

  if (cmd === "agents") {
    const list = listAgents();
    console.log(chalk.bold(`\nAgents (${list.length}):\n`));
    for (const a of list) console.log(`  ${chalk.bold(a.name)}${chalk.dim(` — ${a.description}`)}`);
    console.log();
    return;
  }

  const cfg = loadConfig();
  if (!cfg) {
    console.error(chalk.red("No API key found."));
    console.error(`Run: ${chalk.bold("kortex login <your-key>")}`);
    process.exit(1);
  }

  // Bare `kortex` → interactive agent session (like wryt/nexel): just talk to it.
  if (args.length === 0) {
    await repl(cfg);
    return;
  }

  let agentName: string | undefined;
  let task: string;
  if (cmd === "run") {
    agentName = args[1];
    task = args.slice(2).join(" ").trim();
    if (!agentName || !getAgent(agentName)) {
      console.error(chalk.red(`Unknown agent "${agentName ?? ""}". See: kortex agents`));
      process.exit(1);
    }
  } else {
    task = args.join(" ").trim();
  }
  if (!task) {
    usage();
    return;
  }

  const loader = !TRACE && tty() ? createLoader() : null;
  loader?.start();
  let result;
  try {
    result = await orchestrate(cfg, task, {
      agent: agentName,
      onEvent: TRACE ? verboseEvent : (loader ? bindLoader(loader) : undefined),
      profile: loadProfile(),
    });
  } finally {
    loader?.stop();
  }
  if (!result) {
    console.error(chalk.red(await explainFailure(cfg)));
    process.exit(1);
  }
  console.log("\n" + result.answer + "\n");
  const total = result.usage.inTok + result.usage.outTok;
  console.log(chalk.dim(`◆ agent: ${result.agent} · ${human(total)} tokens · ${result.usage.calls} calls`));
}

/** Interactive agent session — bare `kortex`. Type a task, the right agent runs
 * it (with a live ReAct trace), and the session keeps going. Like wryt/nexel. */
async function repl(cfg: NonNullable<ReturnType<typeof loadConfig>>): Promise<void> {
  const readline = await import("node:readline");
  console.log(chalk.dim(`kortex v${pkg.version} · a system of ReAct agents`));
  console.log(chalk.dim(`Just type a task — the right agent picks it up and runs it. Memory is kept on your machine, so follow-ups like "make it shorter" work — even after you restart.`));
  console.log(chalk.dim(`Files save to: ${ensureOutDir()}`));
  console.log(chalk.dim(`"agents" lists them · "out" shows the folder · "reset" clears memory · "login <key>" / "fal-login <key>" · "exit" quits.\n`));

  let activeCfg: KortexConfig | null = cfg; // mutable — `login`/`logout` swap it mid-session
  const MAIN_PROMPT = chalk.cyan("kortex › ");
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, prompt: MAIN_PROMPT });
  const queue: string[] = [];
  const history: ConversationTurn[] = loadHistory(); // session memory, persisted locally (~/.kortex/session.json)
  if (history.length) console.log(chalk.dim(`(resumed — ${history.length} earlier turn${history.length === 1 ? "" : "s"} in memory; "reset" to start fresh)\n`));
  let processing = false;
  let closed = false;
  let done!: () => void;
  const finished = new Promise<void>((resolve) => { done = resolve; });

  // The input channel a tool uses to interview the user (ctx.ask). While an
  // ask is pending, `line` events feed the answer instead of the task queue.
  // Multi-line answers (e.g. a pasted résumé, which itself contains blank lines)
  // end on TWO consecutive blank lines or a lone "END"/"." — not a single blank.
  let asking: { multiline: boolean; lines: string[]; lastBlank: boolean; resolve: (v: string) => void } | null = null;
  const ask = (prompt: string, opts?: { multiline?: boolean }): Promise<string> => {
    const multiline = opts?.multiline ?? false;
    process.stdout.write(chalk.magenta(`\n${prompt}\n`));
    if (multiline) process.stdout.write(chalk.dim("(paste your text; when done, press Enter on an empty line twice — or type END)\n"));
    rl.setPrompt(chalk.magenta("… "));
    rl.prompt();
    return new Promise<string>((resolve) => { asking = { multiline, lines: [], lastBlank: false, resolve }; });
  };
  const finishAsk = (value: string): void => {
    const a = asking!;
    asking = null;
    rl.setPrompt(MAIN_PROMPT);
    a.resolve(value);
  };

  const drain = async (): Promise<void> => {
    if (processing) return;
    processing = true;
    while (queue.length > 0) {
      const line = queue.shift()!.trim();
      if (!line) continue;
      const low = line.toLowerCase();
      if (low === "exit" || low === "quit" || low === "q") { closed = true; break; }
      if (low === "agents") {
        for (const a of listAgents()) console.log(`  ${chalk.bold(a.name)}${chalk.dim(` — ${a.description}`)}`);
        console.log();
        continue;
      }
      if (low === "reset" || low === "clear" || low === "new") {
        history.length = 0;
        clearHistory();
        console.log(chalk.dim("memory cleared — starting fresh.\n"));
        continue;
      }
      if (low === "out" || low === "outdir" || low === "output") {
        console.log(chalk.bold(ensureOutDir()));
        console.log(chalk.dim("subfolders: decks/  pages/  resumes/  images/  videos/\n"));
        continue;
      }
      if (low.startsWith("out ") || low.startsWith("outdir ") || low.startsWith("output ")) {
        const p = line.slice(line.indexOf(" ") + 1).trim();
        if (!p) { console.log(chalk.dim("usage: out <path>\n")); continue; }
        console.log(chalk.green(`✓ files will save to ${saveOutDir(p)}\n`));
        continue;
      }
      // Set/replace the key right here in the chat: `login <key>` (or `key <key>`).
      if (low.startsWith("login ") || low.startsWith("key ")) {
        const k = line.slice(line.indexOf(" ") + 1).trim();
        if (!k) { console.log(chalk.dim("type your key on the same line:  login <key>\n")); continue; }
        saveConfig(k);
        process.stdout.write(chalk.dim("checking… "));
        const st = await validateKey(k);
        if (st === "valid") { activeCfg = loadConfig(); console.log(chalk.green("✓ key saved — you're all set.\n")); }
        else if (st === "nocredit") { activeCfg = loadConfig(); console.log(chalk.yellow("saved — but this key is out of credits.\n")); }
        else if (st === "unreachable") { console.log(chalk.yellow("couldn't reach the service — try again in a moment.\n")); }
        else { console.log(chalk.red("that key didn't work — try again:  login <key>\n")); }
        continue;
      }
      if (low === "login" || low === "key") { console.log(chalk.dim("type your key on the same line:  login <key>\n")); continue; }
      if (low === "logout") {
        clearConfig();
        activeCfg = loadConfig();
        console.log(chalk.dim(activeCfg ? "saved key removed.\n" : "key removed — type  login <key>  to add one.\n"));
        continue;
      }
      if (!activeCfg) { console.error(chalk.red("No key set — type:  login <key>\n")); continue; }
      const loader = TRACE ? null : createLoader();
      loader?.start();
      // Pause the spinner while a tool interviews the user, then resume — so the
      // question prompt isn't clobbered by the loader line.
      const askWithLoader = async (prompt: string, o?: { multiline?: boolean }): Promise<string> => {
        loader?.pause();
        const answer = await ask(prompt, o);
        loader?.resume();
        return answer;
      };
      let result;
      try {
        result = await orchestrate(activeCfg, line, {
          onEvent: TRACE ? verboseEvent : (loader ? bindLoader(loader) : undefined),
          ask: askWithLoader,
          history,
          profile: loadProfile(), // re-read each turn so silent folds are picked up
        });
      } finally {
        loader?.stop();
      }
      if (!result) {
        console.error(chalk.red(await explainFailure(activeCfg)));
        console.error(chalk.dim("   set a working key right here — type:  login <your-key>\n"));
      } else {
        console.log("\n" + result.answer + "\n");
        const total = result.usage.inTok + result.usage.outTok;
        console.log(chalk.dim(`◆ agent: ${result.agent} · ${human(total)} tokens · ${result.usage.calls} calls\n`));
        const turn = { user: line, answer: result.answer, agent: result.agent };
        history.push(turn);
        saveHistory(history);
        // Silent learning: fold this turn into the local profile (best-effort,
        // fire-and-forget — never blocks the prompt, never fails the session).
        void foldIntoProfile(activeCfg, turn, undefined, result.usage).catch(() => {});
      }
    }
    processing = false;
    if (closed) { done(); return; }
    rl.prompt();
  };

  rl.on("line", (line) => {
    if (asking) {
      const blank = line.trim() === "";
      if (!asking.multiline) { finishAsk(line.trim()); return; }
      if (/^(END|\.)$/i.test(line.trim()) || (blank && asking.lastBlank)) {
        finishAsk(asking.lines.join("\n").replace(/\n+$/g, "").trim());
        return;
      }
      asking.lines.push(line);
      asking.lastBlank = blank;
      rl.prompt();
      return;
    }
    queue.push(line);
    void drain();
  });
  rl.on("close", () => {
    if (asking) finishAsk(asking.lines.join("\n").trim()); // Ctrl-D ends a pending ask
    closed = true;
    if (!processing) done();
  });
  rl.prompt();

  await finished;
  console.log(chalk.dim("bye"));
  process.exit(0);
}

main().catch((err) => {
  console.error(chalk.red(err instanceof Error ? err.message : String(err)));
  process.exit(1);
});
