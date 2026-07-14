import type { KortexConfig } from "./config.js";
import { DEFAULT_MODEL } from "./config.js";

export interface Usage {
  inTok: number;
  outTok: number;
  calls: number;
}

/** OpenAI-compatible multimodal content part — text or an image (as a data:
 * URL or a real http(s) URL) for vision-capable models. */
export type ContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

/** OpenAI-compatible message shape (loose — assistant tool_calls, tool results,
 * etc. all pass through as extra keys). `content` may be a plain string OR a
 * multimodal array (text + image_url parts) when an image is attached. */
export interface ChatMessage {
  role: string;
  content?: string | ContentPart[] | null;
  tool_calls?: unknown;
  tool_call_id?: string;
  [k: string]: unknown;
}

/**
 * Raw POST to the hosted gateway with one retry on 429/5xx/network.
 * Returns the parsed JSON body, or `{ __error: true, status, message }` /
 * null on hard failure — callers should degrade gracefully and surface message.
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
        let message = `HTTP ${res.status}`;
        try {
          const errBody = (await res.json()) as { error?: { message?: string }; message?: string };
          message = errBody?.error?.message || errBody?.message || message;
        } catch {
          try { message = (await res.text()).slice(0, 200) || message; } catch { /* */ }
        }
        if (res.status === 404) {
          message = `Endpoint ${pathName} not found on gateway (404). ${message}`;
        }
        return { __error: true, status: res.status, message };
      }
      return (await res.json()) as Record<string, unknown>;
    } catch (e) {
      if (attempt === 0) continue;
      return {
        __error: true,
        status: 0,
        message: e instanceof Error ? e.message : String(e),
      };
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
  if (!data || data.__error) return null;
  const u = data.usage as { prompt_tokens?: number; completion_tokens?: number } | undefined;
  usage.inTok += u?.prompt_tokens ?? 0;
  usage.outTok += u?.completion_tokens ?? 0;
  usage.calls += 1;
  const choices = data.choices as Array<{ message?: Record<string, unknown> }> | undefined;
  const message = choices?.[0]?.message;
  return message ?? null;
}
