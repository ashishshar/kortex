import type { KortexConfig } from "./config.js";
import { chat, type ChatMessage, type ContentPart, type Usage } from "./gateway.js";
import { toolSpec, type Tool } from "./tools.js";
import type { AgentEvent, ConversationTurn, ToolCtx } from "./types.js";

/**
 * The ReAct runtime — the core every kortex agent runs on.
 *
 * ReAct = "Synergizing Reasoning and Acting in Language Models" (Yao et al.,
 * 2022): the model REASONS about the task, takes an ACTION (a tool call),
 * OBSERVES the result, and loops until it can produce a final answer. We
 * implement this with native function-calling: while the model returns
 * tool_calls we execute them (handing each a shared ToolCtx: mutable state +
 * usage + trace) and feed the results back; the first turn with NO tool call is
 * the final answer.
 */

const REACT_GUIDANCE = `You operate as a ReAct agent: REASON about the task, take ACTIONS by calling tools, OBSERVE the results, and repeat until you can give a complete final answer.
- Briefly state your reasoning in the message content before a tool call (one or two sentences: what you're about to do and why).
- Only call a tool when it genuinely helps.
- When you have everything you need, STOP calling tools and write the final deliverable as your message with no tool call. That message is exactly what the user receives — no preamble, no meta-commentary.`;

export interface ReactResult {
  answer: string;
  steps: number;
  usage: Usage;
  state: Record<string, unknown>;
}

export interface RunReactOptions {
  cfg: KortexConfig;
  system: string;
  tools: Tool[];
  /** Plain text, or a multimodal array (text + image_url parts) when the task
   * has an attached image for a vision-capable model to see directly. */
  input: string | ContentPart[];
  maxSteps?: number;
  model?: string;
  maxTokens?: number;
  onEvent?: (e: AgentEvent) => void;
  usage?: Usage;
  /** Shared scratch pad tools read/write (blog_outline, blog_post, …). */
  state?: Record<string, unknown>;
  /** Optional input channel so tools can interview the user (interactive only). */
  ask?: (prompt: string, opts?: { multiline?: boolean }) => Promise<string>;
  /** Prior turns of this session, injected as context so "it"/follow-ups work. */
  history?: ConversationTurn[];
  /** If set, the agent may NOT finish while state[requireStateKey] is empty —
   * the final answer is rejected and the agent is sent back to its tools.
   * Closes the blog-vague class of bug: per-stage validators can't see that
   * the assembled deliverable was never produced. */
  requireStateKey?: string;
}

/** Prior turns → alternating user/assistant messages, each answer capped so a
 * long artifact (CV, blog) can't blow up the context on every later turn. */
const HISTORY_TURNS = 6;
const HISTORY_ANSWER_CAP = 2000;
function historyMessages(history: ConversationTurn[] | undefined): ChatMessage[] {
  if (!history?.length) return [];
  const out: ChatMessage[] = [];
  for (const t of history.slice(-HISTORY_TURNS)) {
    out.push({ role: "user", content: t.user });
    const a = t.answer.length > HISTORY_ANSWER_CAP ? `${t.answer.slice(0, HISTORY_ANSWER_CAP)}\n…[truncated]` : t.answer;
    out.push({ role: "assistant", content: a });
  }
  return out;
}

interface ToolCall {
  id: string;
  function: { name: string; arguments?: string };
}

export async function runReactAgent(o: RunReactOptions): Promise<ReactResult | null> {
  const usage: Usage = o.usage ?? { inTok: 0, outTok: 0, calls: 0 };
  const state = o.state ?? {};
  const ctx: ToolCtx = { state, usage, onEvent: o.onEvent, ask: o.ask };
  const maxSteps = o.maxSteps ?? 8;
  const specs = o.tools.map(toolSpec);
  const toolMap = new Map(o.tools.map((t) => [t.name, t]));
  const messages: ChatMessage[] = [
    { role: "system", content: `${o.system}\n\n${REACT_GUIDANCE}` },
    ...historyMessages(o.history),
    { role: "user", content: o.input },
  ];

  let artifactNudges = 0;
  for (let step = 0; step < maxSteps; step++) {
    const msg = await chat(o.cfg, { messages, tools: specs, model: o.model, maxTokens: o.maxTokens ?? 3000 }, usage);
    if (!msg) return null;
    const content = typeof msg.content === "string" ? msg.content : "";
    const calls = (msg.tool_calls as ToolCall[] | undefined) ?? [];

    if (calls.length === 0) {
      // Deliverable guard: refuse to finish while the declared artifact slot is
      // empty — the agent skipped its writing step (validators inside the tools
      // never see this). Nudge it back to the tools, at most twice.
      const artifactMissing = o.requireStateKey && !(typeof state[o.requireStateKey] === "string" && (state[o.requireStateKey] as string).trim());
      if (artifactMissing && artifactNudges < 2) {
        artifactNudges++;
        o.onEvent?.({ type: "stage", text: `final answer rejected — deliverable not written yet (nudge ${artifactNudges}/2)` });
        messages.push({ role: "assistant", content });
        messages.push({ role: "user", content: "STOP — the deliverable was never produced: the writing tool did not complete. Call the tool that writes the deliverable now, then finish. ONLY EXCEPTION: if you truly cannot proceed without information only the user has, reply asking the user plainly for exactly what you need (never invent a brief)." });
        continue;
      }
      o.onEvent?.({ type: "final", text: content });
      return { answer: content, steps: step + 1, usage, state };
    }

    if (content) o.onEvent?.({ type: "thought", text: content });
    // One tool per turn — prevents write+export (or rewrite loops) in one model response.
    // Must rewrite tool_calls on the assistant message so unused ids aren't left hanging.
    const orderedCalls = calls.slice(0, 1);
    const trimmedToolCalls = Array.isArray(msg.tool_calls)
      ? (msg.tool_calls as unknown[]).slice(0, 1)
      : msg.tool_calls;
    messages.push({ role: "assistant", content: content || null, tool_calls: trimmedToolCalls });

    for (const call of orderedCalls) {
      const tool = toolMap.get(call.function.name);
      o.onEvent?.({ type: "action", tool: call.function.name, args: call.function.arguments });
      let result: string;
      if (!tool) {
        result = `Error: unknown tool "${call.function.name}".`;
      } else {
        try {
          const parsed = JSON.parse(call.function.arguments || "{}") as Record<string, unknown>;
          result = String(await tool.run(parsed, o.cfg, ctx));
        } catch (e) {
          result = `Error running ${call.function.name}: ${e instanceof Error ? e.message : String(e)}`;
        }
      }
      o.onEvent?.({ type: "observation", tool: call.function.name, text: result });
      messages.push({ role: "tool", tool_call_id: call.id, content: result.slice(0, 12000) });
    }
  }

  // Hit the step limit — force a final answer with the tools withdrawn.
  messages.push({ role: "user", content: "You've reached the step limit. Write your best complete final answer now from what you have — do not call any more tools." });
  const msg = await chat(o.cfg, { messages, model: o.model, maxTokens: o.maxTokens ?? 3000 }, usage);
  const answer = typeof msg?.content === "string" ? msg.content : "";
  o.onEvent?.({ type: "final", text: answer });
  return { answer, steps: maxSteps, usage, state };
}
