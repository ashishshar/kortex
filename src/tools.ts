import type { KortexConfig } from "./config.js";
import { gateway } from "./gateway.js";
import type { ToolCtx } from "./types.js";

/**
 * A tool an agent can ACT with. `parameters` is a JSON Schema object (the
 * OpenAI function-calling shape); `run` receives the model's parsed arguments,
 * the config, and a shared context (state + usage + trace), and returns a
 * string OBSERVATION fed back into the ReAct loop.
 *
 * This module holds SHARED tools any agent can use. Agent-SPECIFIC tools live in
 * that agent's own module under `src/agents/`.
 */
export interface Tool {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  run: (args: Record<string, unknown>, cfg: KortexConfig, ctx: ToolCtx) => Promise<string> | string;
}

/** Wrap a Tool in the OpenAI tools[] spec shape the gateway expects. */
export function toolSpec(t: Tool): Record<string, unknown> {
  return { type: "function", function: { name: t.name, description: t.description, parameters: t.parameters } };
}

// ── shared web tools (available to any agent) ────────────────────────────────

export const webSearch: Tool = {
  name: "web_search",
  description: "Search the web for current facts, news, data, or to learn what an unfamiliar brand/product/person actually is. Returns the top results as title + url + snippet.",
  parameters: { type: "object", properties: { query: { type: "string", description: "A concise, specific search query." } }, required: ["query"] },
  run: async (args, cfg) => {
    const q = String(args.query ?? "").trim().slice(0, 200);
    if (!q) return "No query provided.";
    const data = await gateway(cfg, "/research", { query: q }, 30_000);
    const results = (data?.results as Array<{ title?: string; url?: string; description?: string }> | undefined) ?? [];
    if (results.length === 0) return "No results found.";
    return results.slice(0, 5).map((r) => `- ${r.title ?? ""} (${r.url ?? ""}): ${r.description ?? ""}`).join("\n");
  },
};

export const readUrl: Tool = {
  name: "read_url",
  description: "Fetch a specific web page and return its readable text content.",
  parameters: { type: "object", properties: { url: { type: "string", description: "The full URL to read." } }, required: ["url"] },
  run: async (args, cfg) => {
    const url = String(args.url ?? "").trim();
    if (!/^https?:\/\//i.test(url)) return "Provide a full http(s) URL.";
    const data = await gateway(cfg, "/research", { url }, 30_000);
    const md = (data?.markdown as string | undefined) ?? "";
    return md.length > 100 ? md.slice(0, 6000) : "Couldn't read that page (empty or blocked).";
  },
};
