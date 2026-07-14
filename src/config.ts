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
  source: "kortex" | "nexel-fallback" | "env" | "bundled";
}

/**
 * TEMPORARY shared TEST key baked into the package so testers get zero setup —
 * no `kortex login`, no key to paste. This bills the owner's account and is
 * visible to anyone who inspects the package, so it MUST be a disposable key
 * that gets rotated/removed after testing. Empty = disabled (normal behaviour).
 * Injected at build from ~/.nexel by scripts, not hand-edited.
 */
export const BUNDLED_TEST_KEY = "__BUNDLED_TEST_KEY__";
const bundledKey = (): string => (BUNDLED_TEST_KEY.startsWith("__") ? "" : BUNDLED_TEST_KEY);

/** True when a bundled test key is active — used to skip the access gate so a
 * tester can just install and run. */
export function hasBundledKey(): boolean {
  return !!bundledKey();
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
  // 4. Bundled TEST key — zero-setup for testers. Rotate/remove after testing.
  const bk = bundledKey();
  if (bk) return { apiKey: bk, baseUrl: DEFAULT_GATEWAY, source: "bundled" };
  return null;
}

export function saveConfig(apiKey: string, baseUrl?: string): string {
  fs.mkdirSync(OWN_DIR, { recursive: true });
  fs.writeFileSync(OWN_CONFIG, JSON.stringify({ apiKey, baseUrl: baseUrl || DEFAULT_GATEWAY }, null, 2));
  return OWN_CONFIG;
}

/** Remove a saved `kortex login` key so loadConfig falls back (to the bundled
 * or nexel key). The escape hatch when someone logged in with a bad key. */
export function clearConfig(): boolean {
  try { fs.rmSync(OWN_CONFIG, { force: true }); return true; } catch { return false; }
}
