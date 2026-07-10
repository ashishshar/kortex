import type { KortexConfig } from "./config.js";
import { DEFAULT_MODEL } from "./config.js";

export interface Usage {
  inTok: number;
  outTok: number;
  calls: number;
}

/** OpenAI-compatible message shape (loose — assistant tool_calls, tool results,
 * etc. all pass through as extra keys). */
export interface ChatMessage {
  role: string;
  content?: string | null;
  tool_calls?: unknown;
  tool_call_id?: string;
  [k: string]: unknown;
}

/**
 * Raw POST to the hosted gateway with one retry on 429/5xx/network. Returns the
 * parsed JSON body, or null on hard failure — callers degrade gracefully.
 */
export async function gateway(
  cfg: KortexConfig,
  pathName: string,
  body: Record<string, unknown>,
  timeoutMs: number,
): Promise<Record<string, unknown> | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(`${cfg.baseUrl}${pathName}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.apiKey}` },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        if (attempt === 0 && (res.status === 429 || res.status >= 500)) continue;
        return null;
      }
      return (await res.json()) as Record<string, unknown>;
    } catch {
      if (attempt === 0) continue;
      return null;
    }
  }
  return null;
}

export interface ChatOptions {
  messages: ChatMessage[];
  tools?: unknown[];
  toolChoice?: unknown;
  model?: string;
  maxTokens?: number;
  temperature?: number;
}

/**
 * One chat completion. Returns the raw assistant `message` object (which may
 * carry `tool_calls`) and accumulates token usage. The ReAct loop drives this.
 */
export async function chat(cfg: KortexConfig, opts: ChatOptions, usage: Usage): Promise<Record<string, unknown> | null> {
  const body: Record<string, unknown> = {
    model: opts.model || DEFAULT_MODEL,
    messages: opts.messages,
    max_tokens: opts.maxTokens ?? 2000,
  };
  if (opts.temperature !== undefined) body.temperature = opts.temperature;
  if (opts.tools && opts.tools.length > 0) {
    body.tools = opts.tools;
    body.tool_choice = opts.toolChoice ?? "auto";
  }
  const data = await gateway(cfg, "/chat/completions", body, 180_000);
  if (!data) return null;
  const u = data.usage as { prompt_tokens?: number; completion_tokens?: number } | undefined;
  usage.inTok += u?.prompt_tokens ?? 0;
  usage.outTok += u?.completion_tokens ?? 0;
  usage.calls += 1;
  const choices = data.choices as Array<{ message?: Record<string, unknown> }> | undefined;
  const message = choices?.[0]?.message;
  return message ?? null;
}
