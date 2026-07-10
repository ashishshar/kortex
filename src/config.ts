import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * kortex is a SEPARATE system from wryt and nexel — its own config dir
 * (~/.kortex) — but it speaks to the same hosted gateway, and for zero setup it
 * falls back to an existing ~/.nexel key so it just works side-by-side.
 */

export const DEFAULT_GATEWAY = "https://mymindbase.ai/api/cli-agent/v1";
/** Model alias the gateway understands. "cli-agent-heavy" leads with the strong
 * model (best for long-form generation + reliable tool-calling). Override per
 * run with KORTEX_MODEL. */
export const DEFAULT_MODEL = process.env.KORTEX_MODEL || "cli-agent-heavy";

const OWN_DIR = path.join(os.homedir(), ".kortex");
const OWN_CONFIG = path.join(OWN_DIR, "config.json");
const NEXEL_CONFIG = path.join(os.homedir(), ".nexel", "config.json");

export interface KortexConfig {
  apiKey: string;
  baseUrl: string;
  /** Where the key came from — shown in the banner so there's no mystery. */
  source: "kortex" | "nexel-fallback" | "env";
}

export function loadConfig(): KortexConfig | null {
  // 1. Environment (CI / scripting).
  const envKey = process.env.KORTEX_API_KEY;
  if (envKey) return { apiKey: envKey, baseUrl: process.env.KORTEX_BASE_URL || DEFAULT_GATEWAY, source: "env" };
  // 2. Own config.
  try {
    const j = JSON.parse(fs.readFileSync(OWN_CONFIG, "utf8")) as { apiKey?: string; baseUrl?: string };
    if (j.apiKey) return { apiKey: j.apiKey, baseUrl: j.baseUrl || DEFAULT_GATEWAY, source: "kortex" };
  } catch {
    /* no own config */
  }
  // 3. Fall back to the nexel key (same gateway, same account).
  try {
    const j = JSON.parse(fs.readFileSync(NEXEL_CONFIG, "utf8")) as { apiKey?: string; baseURL?: string };
    if (j.apiKey) return { apiKey: j.apiKey, baseUrl: j.baseURL || DEFAULT_GATEWAY, source: "nexel-fallback" };
  } catch {
    /* no nexel either */
  }
  return null;
}

export function saveConfig(apiKey: string, baseUrl?: string): string {
  fs.mkdirSync(OWN_DIR, { recursive: true });
  fs.writeFileSync(OWN_CONFIG, JSON.stringify({ apiKey, baseUrl: baseUrl || DEFAULT_GATEWAY }, null, 2));
  return OWN_CONFIG;
}
