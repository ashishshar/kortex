#!/usr/bin/env node
// Direct-to-Azure benchmark proxy — NOT part of the kortex product, NOT wired
// into any production path. Pins ONE upstream model and forwards every request
// straight to its Azure endpoint over plain HTTPS, mirroring the exact request
// shaping divijstudio's src/lib/cli-agent/dispatch.ts uses in production (so
// results reflect real behavior, not a different wire format) — but bypasses
// the gateway/failover chain entirely so each model is tested in isolation.
//
// Usage: MODEL=gpt54|deepseek|kimi PORT=8801 node tests/model-proxy.mjs
// Reads credentials from tests/../../../scratchpad/bench-secrets/bench.env
// (path passed via BENCH_ENV_FILE). Never logs credential values.

import http from "node:http";
import fs from "node:fs";

const BENCH_ENV_FILE = process.env.BENCH_ENV_FILE;
if (!BENCH_ENV_FILE || !fs.existsSync(BENCH_ENV_FILE)) {
  console.error("BENCH_ENV_FILE not set or missing");
  process.exit(1);
}
for (const line of fs.readFileSync(BENCH_ENV_FILE, "utf8").split("\n")) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m) process.env[m[1]] ??= m[2];
}

const WHICH = process.env.MODEL; // gpt54 | deepseek | kimi
const PORT = parseInt(process.env.PORT || "8801", 10);

function cfgFor(which) {
  if (which === "gpt54") {
    return { authStyle: "azure", endpoint: process.env.GPT54_ENDPOINT, apiKey: process.env.GPT54_API_KEY, label: "gpt-5.4" };
  }
  if (which === "deepseek") {
    return { authStyle: "kimi", endpoint: process.env.DEEPSEEK_ENDPOINT, apiKey: process.env.DEEPSEEK_API_KEY, model: process.env.DEEPSEEK_MODEL, label: "DeepSeek-V4-Pro" };
  }
  if (which === "kimi") {
    const origin = new URL(process.env.KIMI_ENDPOINT).origin;
    return { authStyle: "kimi", endpoint: `${origin}/openai/v1/chat/completions`, apiKey: process.env.KIMI_API_KEY, model: process.env.KIMI_MODEL, label: "Kimi-K2.6" };
  }
  throw new Error(`unknown MODEL=${which}`);
}
const CFG = cfgFor(WHICH);
if (!CFG.endpoint || !CFG.apiKey) {
  console.error(`[proxy:${WHICH}] missing endpoint/key for this model — check bench.env`);
  process.exit(1);
}

// Mirrors dispatch.ts buildHeaders/buildBody exactly (see divijstudio
// src/lib/cli-agent/dispatch.ts) so wire format matches production per model family.
function buildHeaders(cfg) {
  const h = { "Content-Type": "application/json" };
  if (cfg.authStyle === "kimi") h.Authorization = `Bearer ${cfg.apiKey}`;
  else h["api-key"] = cfg.apiKey;
  return h;
}
function buildBody(cfg, incoming) {
  const body = { messages: incoming.messages };
  if (incoming.tools !== undefined) body.tools = incoming.tools;
  if (incoming.tool_choice !== undefined) body.tool_choice = incoming.tool_choice;
  const maxTokens = incoming.max_tokens;
  if (typeof maxTokens === "number") {
    if (cfg.authStyle === "kimi") body.max_tokens = maxTokens;
    else body.max_completion_tokens = maxTokens;
  }
  if (cfg.authStyle === "kimi" && cfg.model) body.model = cfg.model;
  if (typeof incoming.temperature === "number") body.temperature = incoming.temperature;
  if (typeof incoming.top_p === "number") body.top_p = incoming.top_p;
  return body;
}

const LOG_FILE = process.env.BENCH_LOG_FILE || `/tmp/model-bench-${WHICH}.jsonl`;
function logLine(obj) {
  fs.appendFileSync(LOG_FILE, JSON.stringify(obj) + "\n");
}

const server = http.createServer(async (req, res) => {
  if (req.method !== "POST") { res.writeHead(404); res.end(); return; }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  let incoming;
  try { incoming = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { res.writeHead(400); res.end("bad json"); return; }

  const t0 = Date.now();
  let upstreamStatus = 0, errText = "";
  try {
    const r = await fetch(CFG.endpoint, {
      method: "POST",
      headers: buildHeaders(CFG),
      body: JSON.stringify(buildBody(CFG, incoming)),
      signal: AbortSignal.timeout(180_000),
    });
    upstreamStatus = r.status;
    const text = await r.text();
    const latencyMs = Date.now() - t0;
    if (!r.ok) {
      errText = text.slice(0, 500);
      logLine({ model: WHICH, ok: false, status: upstreamStatus, latencyMs, err: errText });
      res.writeHead(upstreamStatus, { "Content-Type": "application/json" });
      res.end(text);
      return;
    }
    let parsed;
    try { parsed = JSON.parse(text); } catch { parsed = null; }
    const usage = parsed?.usage || {};
    logLine({
      model: WHICH,
      ok: true,
      status: upstreamStatus,
      latencyMs,
      promptTokens: usage.prompt_tokens ?? null,
      completionTokens: usage.completion_tokens ?? null,
    });
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(text);
  } catch (e) {
    const latencyMs = Date.now() - t0;
    logLine({ model: WHICH, ok: false, status: 0, latencyMs, err: String(e).slice(0, 300) });
    res.writeHead(502, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: { message: String(e) } }));
  }
});

server.listen(PORT, () => {
  console.log(`[proxy:${WHICH}] ${CFG.label} listening on :${PORT} -> log: ${LOG_FILE}`);
});
