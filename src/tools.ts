import type { KortexConfig } from "./config.js";
import { gateway } from "./gateway.js";

/**
 * A tool an agent can ACT with. `parameters` is a JSON Schema object (the
 * OpenAI function-calling shape); `run` receives the model's parsed arguments
 * and returns a string OBSERVATION fed back into the ReAct loop.
 *
 * Tools are the "act" half of ReAct. Add more here (fetch a URL, run code,
 * query a datastore, call another agent…) and hand them to an agent.
 */
export interface Tool {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  run: (args: Record<string, unknown>, cfg: KortexConfig) => Promise<string> | string;
}

/** Wrap a Tool in the OpenAI tools[] spec shape the gateway expects. */
export function toolSpec(t: Tool): Record<string, unknown> {
  return { type: "function", function: { name: t.name, description: t.description, parameters: t.parameters } };
}

/** Search the web via the gateway's /research endpoint. */
export const webSearch: Tool = {
  name: "web_search",
  description:
    "Search the web for current facts, news, data, or to learn what an unfamiliar brand/product/person actually is. Use it before writing about anything time-sensitive or specific you're not confident about. Returns the top results as title + url + snippet.",
  parameters: {
    type: "object",
    properties: { query: { type: "string", description: "A concise, specific search query." } },
    required: ["query"],
  },
  run: async (args, cfg) => {
    const q = String(args.query ?? "").trim().slice(0, 200);
    if (!q) return "No query provided.";
    const data = await gateway(cfg, "/research", { query: q }, 30_000);
    const results = (data?.results as Array<{ title?: string; url?: string; description?: string }> | undefined) ?? [];
    if (results.length === 0) return "No results found.";
    return results.slice(0, 5).map((r) => `- ${r.title ?? ""} (${r.url ?? ""}): ${r.description ?? ""}`).join("\n");
  },
};

/** Fetch and read a specific URL (markdown) via the gateway's /research endpoint. */
export const readUrl: Tool = {
  name: "read_url",
  description: "Fetch a specific web page and return its readable text content. Use when web_search surfaces a source worth reading in full, or when the user gives you a URL.",
  parameters: {
    type: "object",
    properties: { url: { type: "string", description: "The full URL to read." } },
    required: ["url"],
  },
  run: async (args, cfg) => {
    const url = String(args.url ?? "").trim();
    if (!/^https?:\/\//i.test(url)) return "Provide a full http(s) URL.";
    const data = await gateway(cfg, "/research", { url }, 30_000);
    const md = (data?.markdown as string | undefined) ?? "";
    return md.length > 100 ? md.slice(0, 6000) : "Couldn't read that page (empty or blocked).";
  },
};
