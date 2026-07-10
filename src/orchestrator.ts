import type { KortexConfig } from "./config.js";
import { chat, type Usage } from "./gateway.js";
import { runReactAgent } from "./react.js";
import { getAgent, listAgents, type Agent } from "./agent.js";
import "./agents/index.js"; // registers all root agents
import type { AgentEvent } from "./types.js";

/**
 * The orchestrator — the routing "cortex" over the agents. Routes a task to the
 * best-fit agent, then runs that agent's ReAct loop with a shared state object.
 * If an agent produced a large deliverable in state (e.g. `blog_post`), the
 * final output is assembled from state + the agent's final message — so a big
 * artifact is never re-emitted through the model.
 */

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

export async function orchestrate(
  cfg: KortexConfig,
  task: string,
  opts: { agent?: string; onEvent?: (e: AgentEvent) => void } = {},
): Promise<OrchestrateResult | null> {
  const usage: Usage = { inTok: 0, outTok: 0, calls: 0 };
  let agent: Agent | undefined;
  if (opts.agent) {
    agent = getAgent(opts.agent);
    if (!agent) return null;
  } else {
    agent = await routeToAgent(cfg, task, usage);
  }

  // Seed shared state with the raw request so agents (e.g. resume) can read the
  // user's material without the model re-passing it through a tool arg.
  const state: Record<string, unknown> = { user_input: task };
  const result = await runReactAgent({
    cfg,
    system: agent.system,
    tools: agent.tools,
    input: task,
    maxSteps: agent.maxSteps,
    onEvent: opts.onEvent,
    usage,
    state,
  });

  // Generic artifact handling — the agent DECLARES its artifact key; the
  // orchestrator never names a specific agent's internal state.
  const artifact = agent.artifactKey && typeof state[agent.artifactKey] === "string" ? (state[agent.artifactKey] as string) : "";

  // SALVAGE: if the loop failed on a LATE call but a big artifact was already
  // completed in state, return the artifact rather than losing the whole run.
  if (!result) {
    if (artifact) return { agent: agent.name, answer: artifact, usage };
    return null;
  }

  // Assemble the final output from the artifact plus the agent's short final
  // message (titles/hooks for blogger, the save-confirmation for resume) — the
  // big artifact is never re-emitted through the model.
  const answer = artifact ? `${artifact}\n\n---\n\n${result.answer}`.trim() : result.answer;
  return { agent: agent.name, answer, usage };
}
