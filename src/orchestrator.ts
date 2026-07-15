import type { KortexConfig } from "./config.js";
import { chat, type ContentPart, type Usage } from "./gateway.js";
import { runReactAgent } from "./react.js";
import { getAgent, listAgents, type Agent } from "./agent.js";
import "./agents/index.js"; // registers all root agents
import type { AgentEvent, ConversationTurn } from "./types.js";
import { findFilePath, findImagePath, readTextFromFile, readImageAsDataUrl } from "./read-file.js";

/**
 * The orchestrator — the routing "cortex" over the agents. Routes a task to the
 * best-fit agent, then runs that agent's ReAct loop with a shared state object.
 * If an agent produced a large deliverable in state (e.g. `blog_post`), the
 * final output is assembled from state + the agent's final message — so a big
 * artifact is never re-emitted through the model.
 */

export async function routeToAgent(cfg: KortexConfig, task: string, usage: Usage, history: ConversationTurn[] = []): Promise<Agent> {
  const agents = listAgents();
  if (agents.length <= 1) return agents[0];
  const menu = agents.map((a) => `- ${a.name}: ${a.description}`).join("\n");
  const recent = history.slice(-3);
  const ctxNote = recent.length
    ? `\n\nCONVERSATION SO FAR (most recent last), and which agent handled each:\n${recent.map((t) => `- [${t.agent}] ${t.user.replace(/\s+/g, " ").slice(0, 160)}`).join("\n")}\n\nStickiness rule: ONLY if the NEW request is a follow-up/refinement of the previous one (e.g. "make it shorter", "try another", "translate it") route it to the SAME agent that handled it. But if the NEW request is a DIFFERENT KIND of task — a different medium or intent (e.g. a private dating text vs a tweet, a résumé vs a caption, "what do I reply to my match" after a blog post) — IGNORE the history and route purely by the new request's own content. Judge the new request on its own words first.`
    : "";
  const msg = await chat(
    cfg,
    {
      messages: [
        { role: "system", content: `Route the user's request to the single best-fit agent. Reply with ONLY the agent's name, nothing else.\n\nAGENTS:\n${menu}${ctxNote}` },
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
  opts: { agent?: string; onEvent?: (e: AgentEvent) => void; ask?: (prompt: string, o?: { multiline?: boolean }) => Promise<string>; history?: ConversationTurn[]; profile?: string; userId?: string } = {},
): Promise<OrchestrateResult | null> {
  const usage: Usage = { inTok: 0, outTok: 0, calls: 0 };
  const history = opts.history ?? [];
  let agent: Agent | undefined;
  if (opts.agent) {
    agent = getAgent(opts.agent);
    if (!agent) return null;
  } else {
    agent = await routeToAgent(cfg, task, usage, history);
  }

  // Seed shared state with the raw request so agents (e.g. resume) can read the
  // user's material without the model re-passing it through a tool arg — and the
  // user PROFILE (loaded from their machine by the caller) so every pipeline can
  // write with the sender's real context and voice instead of stranger-copy.
  const state: Record<string, unknown> = { user_input: task, user_profile: opts.profile ?? "", user_id: opts.userId ?? "" };

  // Generic file/image ingestion — ANY agent, not just résumé. If the task
  // mentions a real local file, read it in automatically: a document's text is
  // folded into the task text; an image is attached as a real multimodal
  // content part so a vision-capable model actually SEES it (a caption/design
  // review/product-shot request can reference a real screenshot or photo).
  let reactInput: string | ContentPart[] = task;
  const imagePath = findImagePath(task);
  if (imagePath) {
    const img = readImageAsDataUrl(imagePath);
    if (img.ok) {
      opts.onEvent?.({ type: "stage", text: `attached image: ${imagePath}` });
      reactInput = [{ type: "text", text: task }, { type: "image_url", image_url: { url: img.dataUrl } }];
      // Expose the attached photo so generation tools (e.g. image-template
      // identity edits) can use it as a real reference, not just vision context.
      state.attached_image_path = imagePath;
      state.attached_image_dataurl = img.dataUrl;
    } else if (img.error) {
      opts.onEvent?.({ type: "stage", text: `couldn't read image ${imagePath}: ${img.error}` });
    }
  } else {
    const filePath = findFilePath(task);
    if (filePath) {
      const f = await readTextFromFile(filePath);
      if (f.ok && f.text) {
        opts.onEvent?.({ type: "stage", text: `attached file: ${filePath} (${f.text.length} chars)` });
        const withFile = `${task}\n\n<attached_file path="${filePath}">\n${f.text.slice(0, 12000)}\n</attached_file>`;
        reactInput = withFile;
        state.user_input = withFile; // keep state.user_input in sync for tools that read it directly
      } else if (f.error) {
        opts.onEvent?.({ type: "stage", text: `couldn't read ${filePath}: ${f.error}` });
      }
    }
  }

  const result = await runReactAgent({
    cfg,
    system: agent.system,
    tools: agent.tools,
    input: reactInput,
    maxSteps: agent.maxSteps,
    onEvent: opts.onEvent,
    usage,
    state,
    ask: opts.ask,
    history,
    requireStateKey: agent.artifactKey,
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
