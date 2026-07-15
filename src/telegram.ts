import { loadConfig, DEFAULT_GATEWAY, type KortexConfig } from "./config.js";
import { getAgent, listAgents } from "./agent.js";
import "./agents/index.js"; // registers all root agents
import { orchestrate } from "./orchestrator.js";
import { loadHistory, saveHistory, clearHistory } from "./memory.js";
import { loadProfile, clearProfile, foldIntoProfile } from "./profile.js";
import type { ConversationTurn } from "./types.js";

/**
 * Telegram front-end for kortex — the SAME agents/orchestrator the CLI uses,
 * driven by Telegram messages instead of a terminal. Dependency-free: it talks
 * to the Bot API over `fetch` (Node 18+) with long-polling, so there's no
 * webhook server or public URL to run — start it anywhere (laptop, VM) and it
 * just works.
 *
 * Design (mirrors the CLI, but per-chat and message-driven):
 *  - The poll loop ONLY dispatches messages; it never blocks on a run, so an
 *    agent can pause mid-run to interview the user (ctx.ask) and the user's next
 *    message flows straight back in as the answer.
 *  - Each chat has isolated state: its own history (memory.ts, keyed by chat id),
 *    a serial task queue, and one pending ask-resolver at a time.
 *  - Concurrency: different chats run in parallel; one chat runs its tasks in
 *    order. Nothing is shared across chats, so users can't see each other.
 */

const API = "https://api.telegram.org";

/**
 * TESTING ONLY — paste a gateway key here to run the bot without any local
 * config (e.g. on a fresh VM). Leave it EMPTY to use the machine's normal key
 * (env KORTEX_API_KEY / ~/.kortex / ~/.nexel). All chats share this one key while
 * testing, so it bills YOUR account — keep the bot locked with
 * TELEGRAM_ALLOWED_CHAT_IDS. Never commit or `npm publish` with a real key here.
 */
const HARDCODED_KEY = "";

interface TgUser { id: number; username?: string; first_name?: string }
interface TgChat { id: number }
interface TgMessage { message_id: number; chat: TgChat; from?: TgUser; text?: string }
interface TgUpdate { update_id: number; message?: TgMessage }

/** Per-chat runtime state. */
interface ChatState {
  history: ConversationTurn[];
  queue: string[];
  busy: boolean;
  /** When an agent is interviewing this chat, the next message resolves this. */
  pendingAsk: ((answer: string) => void) | null;
}

async function tg<T = unknown>(token: string, method: string, body?: Record<string, unknown>): Promise<T | null> {
  try {
    const res = await fetch(`${API}/bot${token}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body ?? {}),
    });
    const data = (await res.json()) as { ok: boolean; result?: T };
    return data.ok ? (data.result ?? null) : null;
  } catch {
    return null; // network blip — caller decides whether to retry
  }
}

/** Telegram caps a message at 4096 chars. Split long answers on paragraph, then
 * line, then hard boundaries so a blog post / résumé arrives intact. */
function chunk(text: string, max = 3900): string[] {
  if (text.length <= max) return [text];
  const out: string[] = [];
  let buf = "";
  for (const para of text.split(/\n\n+/)) {
    const block = para.length > max ? para : para + "\n\n";
    if (buf.length + block.length > max) {
      if (buf) out.push(buf.trimEnd());
      buf = "";
      if (block.length > max) { // a single huge paragraph — hard-slice it
        for (let i = 0; i < block.length; i += max) out.push(block.slice(i, i + max));
        continue;
      }
    }
    buf += block;
  }
  if (buf.trim()) out.push(buf.trimEnd());
  return out.length ? out : [text.slice(0, max)];
}

async function send(token: string, chatId: number, text: string): Promise<void> {
  for (const part of chunk(text)) {
    // Plain text (no parse_mode): generated content is full of markdown/special
    // chars that would break Telegram's HTML/Markdown parsers.
    await tg(token, "sendMessage", { chat_id: chatId, text: part, disable_web_page_preview: true });
  }
}

// Warm, human first-touch — what /start sends. No internal names, no raw
// command dump: Cleo introduces herself and gives natural examples.
const WELCOME = [
  "Hi, I'm Cleo — your writing partner. ✍️",
  "",
  "Tell me what you need and I'll write it for you. For example:",
  "",
  "  • a tweet about launching my app",
  "  • a LinkedIn post on why I left my 9–5",
  "  • an Instagram caption for a coffee shop",
  "  • taglines for a plant-care app",
  "",
  "Just describe it in your own words — or type /help to see everything I can do.",
].join("\n");

// The full menu — only shown when someone asks for /help.
const HELP = [
  "Here's what I can write for you ✍️",
  "",
  "  /linkedin <topic> — a LinkedIn post",
  "  /twitter <topic> — a tweet or thread",
  "  /instagram <topic> — an Instagram caption",
  "  /tagline <brief> — taglines + descriptions",
  "  /blogger <topic> — a full blog post",
  "  /email <what it's for> — cold outreach, follow-ups, apologies & more",
  "  /dating <bio or their message> — openers, replies & how to keep it going",
  "  /resume — a résumé (I'll ask you a few quick things)",
  "",
  "Or just describe what you want and I'll pick the right format.",
  "",
  "  /reset — start fresh (clears our chat)",
  "  /profile — see what I've learned about you · /forget erases it",
].join("\n");

export async function startTelegramBot(): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    console.error("Missing TELEGRAM_BOT_TOKEN. Create a bot with @BotFather, then:");
    console.error("  TELEGRAM_BOT_TOKEN=<token> kortex telegram");
    process.exit(1);
  }
  const cfg: KortexConfig | null = HARDCODED_KEY
    ? { apiKey: HARDCODED_KEY, baseUrl: DEFAULT_GATEWAY, source: "env" }
    : loadConfig();
  if (!cfg) {
    console.error("No gateway API key found. Run `kortex login <key>`, set KORTEX_API_KEY, or paste one into HARDCODED_KEY in telegram.ts.");
    process.exit(1);
  }
  if (HARDCODED_KEY) console.log("⚠️  Using HARDCODED_KEY (testing) — all chats bill this one account. Remove before publishing.");

  // Optional allowlist — comma-separated chat/user ids. Empty = open to anyone
  // who has the bot's @handle. Set it to lock the bot to yourself/your team.
  const allow = new Set((process.env.TELEGRAM_ALLOWED_CHAT_IDS || "").split(",").map((s) => s.trim()).filter(Boolean));
  const allowed = (id: number): boolean => allow.size === 0 || allow.has(String(id));

  const me = await tg<{ username?: string }>(token, "getMe");
  console.log(`kortex telegram bot online${me?.username ? ` as @${me.username}` : ""} — polling for messages…`);
  if (allow.size) console.log(`(restricted to ${allow.size} allowed chat id${allow.size === 1 ? "" : "s"})`);

  // ── Observability ──────────────────────────────────────────────────────────
  // A running readout so you can SEE and MEASURE every request: who asked, which
  // agent answered, tokens spent (≈ cost), latency, and lifetime totals.
  const metrics = { requests: 0, ok: 0, failed: 0, tokens: 0, byAgent: new Map<string, number>() };
  const clock = (): string => new Date().toISOString().slice(11, 19); // HH:MM:SS
  const log = (line: string): void => console.log(`[${clock()}] ${line}`);

  const chats = new Map<number, ChatState>();
  const stateFor = (id: number): ChatState => {
    let s = chats.get(id);
    if (!s) {
      s = { history: loadHistory(`tg-${id}`), queue: [], busy: false, pendingAsk: null };
      chats.set(id, s);
    }
    return s;
  };

  // Process a chat's queued tasks one at a time. Detached from the poll loop, so
  // a pending ask() doesn't stall message intake.
  const drain = async (chatId: number): Promise<void> => {
    const s = stateFor(chatId);
    if (s.busy) return;
    s.busy = true;
    try {
      while (s.queue.length) {
        const task = s.queue.shift()!;
        const forced = parseCommand(task);
        const body = forced ? forced.rest : task;
        if (!body.trim()) { await send(token, chatId, "Send a topic or brief after the command."); continue; }

        await tg(token, "sendChatAction", { chat_id: chatId, action: "typing" });

        metrics.requests += 1;
        const t0 = Date.now();
        log(`→ [chat ${chatId}]${forced ? ` /${forced.agent}` : ""} "${body.replace(/\s+/g, " ").slice(0, 70)}"`);

        // The ask bridge: send the prompt, then park until the chat's next
        // message resolves it (see the update handler below).
        const ask = (prompt: string): Promise<string> => {
          void send(token, chatId, prompt);
          return new Promise<string>((resolve) => { s.pendingAsk = resolve; });
        };

        try {
          const result = await orchestrate(cfg, body, { agent: forced?.agent, ask, history: s.history, profile: loadProfile(`tg-${chatId}`), userId: `tg-${chatId}` });
          const secs = ((Date.now() - t0) / 1000).toFixed(1);
          if (!result) {
            metrics.failed += 1;
            log(`✗ [chat ${chatId}] gateway error · ${secs}s  (total ok ${metrics.ok}, failed ${metrics.failed})`);
            await send(token, chatId, "⚠️ Couldn't complete that (gateway error). Try again.");
          } else {
            const tok = result.usage.inTok + result.usage.outTok;
            metrics.ok += 1;
            metrics.tokens += tok;
            metrics.byAgent.set(result.agent, (metrics.byAgent.get(result.agent) ?? 0) + 1);
            log(`✓ [chat ${chatId}] agent=${result.agent} · ${tok} tok · ${result.usage.calls} calls · ${secs}s  (lifetime: ${metrics.ok} ok, ${(metrics.tokens / 1000).toFixed(1)}k tok)`);
            await send(token, chatId, result.answer);
            const turn = { user: body, answer: result.answer, agent: result.agent };
            s.history.push(turn);
            saveHistory(s.history, `tg-${chatId}`);
            // Silent learning: fold into this chat's local profile (best-effort).
            void foldIntoProfile(cfg, turn, `tg-${chatId}`, result.usage).catch(() => {});
          }
        } catch (err) {
          metrics.failed += 1;
          log(`✗ [chat ${chatId}] error: ${err instanceof Error ? err.message : String(err)}`);
          await send(token, chatId, `⚠️ Error: ${err instanceof Error ? err.message : String(err)}`);
        } finally {
          s.pendingAsk = null; // never leave a run half-listening
        }
      }
    } finally {
      s.busy = false;
    }
  };

  // Route an incoming text. Returns true if it was a bot command handled here.
  const handleText = async (chatId: number, text: string): Promise<void> => {
    const s = stateFor(chatId);

    // If an agent is mid-interview for this chat, this message IS the answer.
    if (s.pendingAsk) {
      const resolve = s.pendingAsk;
      s.pendingAsk = null;
      resolve(text);
      return;
    }

    const low = text.trim().toLowerCase();
    if (low === "/start") { await send(token, chatId, WELCOME); return; }
    if (low === "/help" || low === "help") { await send(token, chatId, HELP); return; }
    if (low === "/stats") {
      const byAgent = [...metrics.byAgent.entries()].map(([a, n]) => `  ${a}: ${n}`).join("\n") || "  (none yet)";
      await send(token, chatId, [
        "📊 Cleo — this session",
        `requests: ${metrics.requests}  (ok ${metrics.ok}, failed ${metrics.failed})`,
        `tokens:   ${(metrics.tokens / 1000).toFixed(1)}k`,
        "by agent:",
        byAgent,
      ].join("\n"));
      return;
    }
    if (low === "/agents") {
      await send(token, chatId, listAgents().map((a) => `• ${a.name} — ${a.description}`).join("\n\n"));
      return;
    }
    if (low === "/reset" || low === "/clear") {
      s.history.length = 0;
      clearHistory(`tg-${chatId}`);
      await send(token, chatId, "🧹 Memory cleared — starting fresh.");
      return;
    }
    if (low === "/profile") {
      const p = loadProfile(`tg-${chatId}`);
      await send(token, chatId, p ? `Here's what I've learned about you (stored locally, never in a database):\n\n${p}\n\nSend /forget to erase it.` : "I haven't learned anything about you yet — it builds up as we work together. You can also just tell me things like “I run a SaaS for dentists”.");
      return;
    }
    if (low === "/forget") {
      clearProfile(`tg-${chatId}`);
      await send(token, chatId, "🧹 Forgotten — I've erased everything I learned about you.");
      return;
    }

    // Everything else is a task (auto-routed, or forced via /agentname).
    s.queue.push(text.trim());
    void drain(chatId);
  };

  // Long-poll loop. Never awaits a run, so interviews stay responsive.
  let offset = 0;
  for (;;) {
    const updates = await tg<TgUpdate[]>(token, "getUpdates", { offset, timeout: 30, allowed_updates: ["message"] });
    if (!updates) { await new Promise((r) => setTimeout(r, 2000)); continue; } // backoff on error
    for (const u of updates) {
      offset = u.update_id + 1;
      const msg = u.message;
      if (!msg?.text || !msg.chat) continue;
      if (!allowed(msg.chat.id)) { await send(token, msg.chat.id, "🔒 This bot is private."); continue; }
      void handleText(msg.chat.id, msg.text);
    }
  }
}

/** If the message starts with /<agentname>, force that agent and strip the
 * command. Otherwise return null so the orchestrator auto-routes. */
function parseCommand(text: string): { agent: string; rest: string } | null {
  const m = text.match(/^\/([a-z0-9_]+)(?:@\w+)?\s*([\s\S]*)$/i);
  if (!m) return null;
  const name = m[1].toLowerCase();
  if (!getAgent(name)) return null; // not an agent command (e.g. /start handled elsewhere)
  return { agent: name, rest: m[2] ?? "" };
}
