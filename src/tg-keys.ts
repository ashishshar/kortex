import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DEFAULT_GATEWAY, DEFAULT_MODEL } from "./config.js";

/**
 * Per-chat activated keys for the Telegram bot — the "sell via access keys"
 * model. Each Telegram chat activates ITS OWN gateway key (bought from you), and
 * the bot runs that chat's messages under that key, so every user's usage bills
 * to THEIR account — never your shared key. Stored one file per chat under
 * ~/.kortex/tg-keys/, mode 0600, best-effort like session memory.
 */

const DIR = path.join(os.homedir(), ".kortex", "tg-keys");

function fileFor(chatId: number | string): string {
  const safe = String(chatId).replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64) || "anon";
  return path.join(DIR, `${safe}.json`);
}

export function getKey(chatId: number | string): string | null {
  try {
    const j = JSON.parse(fs.readFileSync(fileFor(chatId), "utf8")) as { apiKey?: string };
    return typeof j.apiKey === "string" && j.apiKey ? j.apiKey : null;
  } catch { return null; }
}

export function setKey(chatId: number | string, apiKey: string): void {
  try {
    fs.mkdirSync(DIR, { recursive: true });
    fs.writeFileSync(fileFor(chatId), JSON.stringify({ apiKey }), { mode: 0o600 });
  } catch { /* best-effort */ }
}

export function clearKey(chatId: number | string): void {
  try { fs.rmSync(fileFor(chatId), { force: true }); } catch { /* ignore */ }
}

/** Mask a key for display/logs — never echo the whole thing back. */
export function maskKey(key: string): string {
  if (key.length <= 8) return "••••";
  return `${key.slice(0, 4)}…${key.slice(-4)}`;
}

export type KeyStatus = "valid" | "invalid" | "nocredit" | "unreachable";

/** Validate a key by making the cheapest possible real gateway call (1 token).
 * The HTTP status tells us exactly why it failed, so /activate can give the user
 * a precise answer instead of a vague "error". */
export async function validateKey(apiKey: string, baseUrl: string = DEFAULT_GATEWAY): Promise<KeyStatus> {
  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model: DEFAULT_MODEL, messages: [{ role: "user", content: "ping" }], max_tokens: 1 }),
      signal: AbortSignal.timeout(20_000),
    });
    if (res.ok) return "valid";
    if (res.status === 401 || res.status === 403) return "invalid";
    if (res.status === 402 || res.status === 429) return "nocredit";
    return "unreachable";
  } catch {
    return "unreachable";
  }
}
