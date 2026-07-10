#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import chalk from "chalk";
import { loadConfig, saveConfig } from "./config.js";
import { listAgents, getAgent } from "./agent.js";
import "./agents/index.js"; // registers all root agents
import { orchestrate } from "./orchestrator.js";
import type { AgentEvent } from "./types.js";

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
  kortex login <key>           save your gateway API key

Every agent is a ReAct agent: it reasons, calls tools, observes results, and repeats.
`);
}

const tty = (): boolean => !!process.stdout.isTTY;
const human = (n: number): string => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));

/** Live ReAct trace: reasoning, actions, observations, and pipeline stages. */
function onEvent(e: AgentEvent): void {
  if (e.type === "thought" && e.text) console.log(chalk.dim(`  🧠 ${e.text.trim().replace(/\s+/g, " ").slice(0, 240)}`));
  else if (e.type === "action") console.log(chalk.cyan(`  ⚡ ${e.tool}(${(e.args || "").replace(/\s+/g, " ").slice(0, 120)})`));
  else if (e.type === "stage" && e.text) console.log(chalk.yellow(`  » ${e.text.trim()}`));
  else if (e.type === "observation" && e.text) console.log(chalk.dim(`  👁  ${e.text.trim().replace(/\s+/g, " ").slice(0, 140)}…`));
}

async function main(): Promise<void> {
  if (cmd === "--help" || cmd === "-h" || cmd === "help") {
    usage();
    return;
  }
  // Bare `kortex` (no command, no task) falls through to interactive chat below.

  if (cmd === "login") {
    const key = args[1];
    if (!key) {
      console.error("Usage: kortex login <api-key>");
      process.exit(1);
    }
    console.log(chalk.green(`Saved → ${saveConfig(key)}`));
    return;
  }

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

  const result = await orchestrate(cfg, task, { agent: agentName, onEvent: tty() ? onEvent : undefined });
  if (!result) {
    console.error(chalk.red("Couldn't complete the task (gateway error). Try again."));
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
  console.log(chalk.dim(`Just type a task — the right agent picks it up and runs it. "agents" lists them · "exit" quits.\n`));

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, prompt: chalk.cyan("kortex › ") });
  const queue: string[] = [];
  let processing = false;
  let closed = false;
  let done!: () => void;
  const finished = new Promise<void>((resolve) => { done = resolve; });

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
      const result = await orchestrate(cfg, line, { onEvent });
      if (!result) {
        console.error(chalk.red("Couldn't complete that (gateway error). Try again."));
      } else {
        console.log("\n" + result.answer + "\n");
        const total = result.usage.inTok + result.usage.outTok;
        console.log(chalk.dim(`◆ agent: ${result.agent} · ${human(total)} tokens · ${result.usage.calls} calls\n`));
      }
    }
    processing = false;
    if (closed) { done(); return; }
    rl.prompt();
  };

  rl.on("line", (line) => { queue.push(line); void drain(); });
  rl.on("close", () => { closed = true; if (!processing) done(); });
  rl.prompt();

  await finished;
  console.log(chalk.dim("bye"));
  process.exit(0);
}

main().catch((err) => {
  console.error(chalk.red(err instanceof Error ? err.message : String(err)));
  process.exit(1);
});
