import type { KortexConfig } from "./config.js";
import { chat, type Usage } from "./gateway.js";
import { runReactAgent, type ReactEvent } from "./react.js";
import { getAgent, listAgents, type Agent } from "./registry.js";

/**
 * The orchestrator — the "kortex" (routing cortex) over the agents. For now it
 * routes a task to the single best-fit agent via a cheap classification call,
 * then runs that agent's ReAct loop. As the system grows this is where
 * multi-agent plans (sequential / parallel / delegation) will live.
 */

/** Pick the best-fit agent for a task. One agent → use it. Otherwise a cheap
 * classification call; falls back to the first agent if routing is unclear. */
export async function routeToAgent(cfg: KortexConfig, task: string, usage: Usage): Promise<Agent> {
  const agents = listAgents();
  if (agents.length <= 1) return agents[0];
  const menu = agents.map((a) => `- ${a.name}: ${a.description}`).join("\n");
  const msg = await chat(
    cfg,
    {
      messages: [
        { role: "system", content: `Route the user's request to the single best-fit agent. Reply with ONLY the agent's name, nothing else.\n\nAGENTS:\n${menu}` },
        { role: "user", content: task },
      ],
      maxTokens: 10,
      temperature: 0,
    },
    usage,
  );
  const pick = typeof msg?.content === "string" ? msg.content.trim().toLowerCase() : "";
  return agents.find((a) => pick.includes(a.name)) ?? agents[0];
}

export interface OrchestrateResult {
  agent: string;
  answer: string;
  usage: Usage;
}

/** Run a task: route to an agent (or use a named one), then run it as a ReAct agent. */
export async function orchestrate(
  cfg: KortexConfig,
  task: string,
  opts: { agent?: string; onEvent?: (e: ReactEvent) => void } = {},
): Promise<OrchestrateResult | null> {
  const usage: Usage = { inTok: 0, outTok: 0, calls: 0 };
  let agent: Agent | undefined;
  if (opts.agent) {
    agent = getAgent(opts.agent);
    if (!agent) return null;
  } else {
    agent = await routeToAgent(cfg, task, usage);
  }
  const result = await runReactAgent({
    cfg,
    system: agent.system,
    tools: agent.tools,
    input: task,
    maxSteps: agent.maxSteps,
    onEvent: opts.onEvent,
    usage,
  });
  if (!result) return null;
  return { agent: agent.name, answer: result.answer, usage };
}
