import type { KortexConfig } from "./config.js";
import { chat, type ChatMessage, type Usage } from "./gateway.js";
import { toolSpec, type Tool } from "./tools.js";
import type { AgentEvent, ToolCtx } from "./types.js";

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
  input: string;
  maxSteps?: number;
  model?: string;
  maxTokens?: number;
  onEvent?: (e: AgentEvent) => void;
  usage?: Usage;
  /** Shared scratch pad tools read/write (blog_outline, blog_post, …). */
  state?: Record<string, unknown>;
}

interface ToolCall {
  id: string;
  function: { name: string; arguments?: string };
}

export async function runReactAgent(o: RunReactOptions): Promise<ReactResult | null> {
  const usage: Usage = o.usage ?? { inTok: 0, outTok: 0, calls: 0 };
  const state = o.state ?? {};
  const ctx: ToolCtx = { state, usage, onEvent: o.onEvent };
  const maxSteps = o.maxSteps ?? 8;
  const specs = o.tools.map(toolSpec);
  const toolMap = new Map(o.tools.map((t) => [t.name, t]));
  const messages: ChatMessage[] = [
    { role: "system", content: `${o.system}\n\n${REACT_GUIDANCE}` },
    { role: "user", content: o.input },
  ];

  for (let step = 0; step < maxSteps; step++) {
    const msg = await chat(o.cfg, { messages, tools: specs, model: o.model, maxTokens: o.maxTokens ?? 3000 }, usage);
    if (!msg) return null;
    const content = typeof msg.content === "string" ? msg.content : "";
    const calls = (msg.tool_calls as ToolCall[] | undefined) ?? [];

    if (calls.length === 0) {
      o.onEvent?.({ type: "final", text: content });
      return { answer: content, steps: step + 1, usage, state };
    }

    if (content) o.onEvent?.({ type: "thought", text: content });
    messages.push({ role: "assistant", content: content || null, tool_calls: msg.tool_calls });

    for (const call of calls) {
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
