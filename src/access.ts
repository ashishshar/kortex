import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Access gate — kortex requires a valid access key to run.
 *
 * TEMPORARY: the valid key(s) are hardcoded here for now. This is a soft gate,
 * not real security — a published package's source is readable — but it lets us
 * control who runs the tool until real per-user keys (issued/validated by the
 * gateway) replace this. To rotate: change VALID_ACCESS_KEYS and republish.
 *
 * A user supplies the key via the KORTEX_ACCESS_KEY env var or `kortex key <key>`
 * (saved to ~/.kortex/access-key).
 */

const VALID_ACCESS_KEYS = ["mmb_ea_7F3A9C2E1D0B4A6F"];

const KEY_FILE = path.join(os.homedir(), ".kortex", "access-key");

export function savedAccessKey(): string | null {
  const env = process.env.KORTEX_ACCESS_KEY?.trim();
  if (env) return env;
  try {
    const k = fs.readFileSync(KEY_FILE, "utf8").trim();
    if (k) return k;
  } catch { /* not saved yet */ }
  return null;
}

export function saveAccessKey(key: string): string {
  fs.mkdirSync(path.dirname(KEY_FILE), { recursive: true });
  fs.writeFileSync(KEY_FILE, `${key.trim()}\n`, { mode: 0o600 });
  return KEY_FILE;
}

export function hasValidAccess(): boolean {
  const k = savedAccessKey();
  return !!k && VALID_ACCESS_KEYS.includes(k);
}
