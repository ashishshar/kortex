import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ConversationTurn } from "./types.js";

/**
 * Session memory — persisted to a JSON file on the USER'S OWN MACHINE
 * (~/.kortex/session.json). No database, nothing leaves the device. It lets the
 * conversation survive across `kortex` runs so follow-ups still have context;
 * `reset` (or deleting the file) wipes it. Best-effort: memory is a convenience,
 * so any read/write error degrades to an empty history rather than failing.
 *
 * Multi-user: the CLI is single-user and uses the default file. Other front-ends
 * (e.g. the Telegram bot) pass a `userId` so every chat gets its OWN isolated
 * history under ~/.kortex/sessions/<id>.json — same gateway, same agents, but
 * one memory per person. Passing no userId keeps the original CLI behaviour, so
 * this stays 100% backward compatible.
 */

const DIR = path.join(os.homedir(), ".kortex");
const CLI_FILE = path.join(DIR, "session.json");
const MAX_TURNS = 20;

/** Resolve the history file for a user. No id → the shared CLI file. An id →
 * a per-user file under ~/.kortex/sessions/, with the id sanitised so a hostile
 * chat id can't escape the directory. */
function fileFor(userId?: string): string {
  if (!userId) return CLI_FILE;
  const safe = userId.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64) || "anon";
  return path.join(DIR, "sessions", `${safe}.json`);
}

function isTurn(t: unknown): t is ConversationTurn {
  return !!t && typeof (t as ConversationTurn).user === "string"
    && typeof (t as ConversationTurn).answer === "string"
    && typeof (t as ConversationTurn).agent === "string";
}

export function loadHistory(userId?: string): ConversationTurn[] {
  try {
    const data = JSON.parse(fs.readFileSync(fileFor(userId), "utf8")) as unknown;
    if (Array.isArray(data)) return data.filter(isTurn).slice(-MAX_TURNS);
  } catch { /* no memory yet, or unreadable */ }
  return [];
}

export function saveHistory(history: ConversationTurn[], userId?: string): void {
  try {
    const file = fileFor(userId);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(history.slice(-MAX_TURNS), null, 2), { mode: 0o600 });
  } catch { /* best-effort */ }
}

export function clearHistory(userId?: string): void {
  try { fs.rmSync(fileFor(userId), { force: true }); } catch { /* ignore */ }
}
