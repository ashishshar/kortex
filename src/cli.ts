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

  kortex "<task>"              route the task to the best agent and run it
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
  if (!cmd || cmd === "--help" || cmd === "-h" || cmd === "help") {
    usage();
    return;
  }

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

main().catch((err) => {
  console.error(chalk.red(err instanceof Error ? err.message : String(err)));
  process.exit(1);
});
