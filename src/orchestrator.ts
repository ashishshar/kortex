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

  const state: Record<string, unknown> = {};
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
  if (!result) return null;

  // If the agent produced a large artifact in state, assemble the final output
  // from it plus the agent's final message (titles/hooks) — don't re-emit it.
  const post = typeof state.blog_post === "string" ? state.blog_post : "";
  const answer = post ? `${post}\n\n---\n\n${result.answer}`.trim() : result.answer;
  return { agent: agent.name, answer, usage };
}
