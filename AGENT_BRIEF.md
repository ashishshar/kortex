# Kortex Agent Brief — End-to-End System Overview

**Kortex** is a TypeScript ReAct multi-agent system for content creation. Each agent is self-contained, independently deployable, and uses robust write⇄validate loops to ship quality output.

## System Architecture

### Root Agents (6 independent agents)
Each agent is a complete module with its own tools, pipelines, and state. They share nothing except the runtime.

| Agent | Purpose | Input | Output | Pipeline |
|---|---|---|---|---|
| **blogger** | Publish-ready blog posts | Topic | Full post + alternate titles + tweet hooks | outline → write → alternates |
| **linkedin** | Feed-native LinkedIn posts | Topic/brief | Post + 2 alternate opening hooks | research (optional) → write → alternates |
| **instagram** | Scroll-stopping captions | Topic/brief | Caption + hashtags + visual idea + 2 alt openers | research (optional) → write → alternates |
| **twitter** | Punchy X/Twitter threads | Topic/brief | Tweet/thread (280 chars/tweet) + 2 alt opens | research (optional) → write → alternates |
| **tagline** | Taglines + descriptions | Brief | Copy pack (6-8 taglines + short/long desc) + pick | research (optional) → write → recommend |
| **resume** | ATS-clean CVs/resumes | User background | PDF/DOCX export + markdown | gather → plan → write → export |

### Data Flow

```
User Input
    ↓
[Route to Agent]
    ↓
[Optional: Web Research via Gateway]
    ↓
[Write Tool: Robust Write⇄Validate Loop (max 3 iterations)]
    ├─ Write (LLM generates)
    ├─ Validate (LLM judges quality)
    ├─ If invalid: loop with feedback
    └─ If valid or max retries: store in state
    ↓
[Agent Finalizes: Alternates/Recommendations/Export]
    ↓
Output + Artifact (saved to user's session state)
```

## Core Concepts

### 1. ReAct Pattern
Each agent implements **Reasoning → Action → Observation → Loop**:
- **Reasoning**: Model decides what to do next (research? write? finalize?)
- **Action**: Call a tool (research_topic, write_X, export_file)
- **Observation**: Tool returns results, stored in agent state
- **Loop**: Model continues until maxSteps or completion

### 2. Web Research (Freshness)
- **Trigger**: Model calls `research_topic` when facts could be stale
- **How**: Agent sends query to `/research` gateway → gateway fetches + returns digest
- **Storage**: Results cached in agent state (`ctx.state.research`)
- **Guidance**: System prompt injects `freshnessNote()` — tells model "TODAY IS [DATE], your training data has a cutoff, research anything factual"
- **Applies to**: blogger, linkedin, instagram, twitter, tagline (resume doesn't research)

### 3. Write⇄Validate Loops
Each pipeline runs a robust validation loop:
```
for (iteration 1-3):
  draft = LLM writes based on brief + research + style reference
  validation = LLM rates: "is this good?"
  if validation says "ok" → accept, exit loop
  if validation says "needs fix: X" → feed back to LLM with feedback
  after 3 attempts → accept best draft (graceful degrade)
```

**Why**: Ensures consistency without requiring perfect-first-time writes.

### 4. Style Reference Libraries
- **Tagline**: 4 categories (consumer-app, saas-b2b, brand-slogan, website) with examples
- **Blogger**: 6 reference writers (paul-graham, Seth Godin, etc.) with actual article excerpts
- **LinkedIn/Instagram/Twitter**: Built-in style rules (hook, feed-native formatting, char limits, emoji rules)

Model matches the brief to a category/style BEFORE writing, then grounds in that reference. Prevents style bleed.

### 5. Session Memory
- **Location**: `~/.kortex/session.json`
- **Content**: Last 20 ConversationTurn objects (user input → agent output)
- **When**: Loaded on CLI start, appended after each turn
- **Why**: Users see conversation history; agents can reference prior work
- **Not**: No database — fully local, user-owned

### 6. Access Control (Soft Gate)
- **File**: `~/.kortex/access-key`
- **When**: CLI startup calls `ensureAccess()` if no saved key found
- **Prompt**: "🔐 Welcome to kortex — paste your access key to continue." (readline in TTY, static error in non-TTY)
- **Valid Key**: `mmb_ea_7F3A9C2E1D0B4A6F` (hardcoded; rotate before shipping)
- **Retries**: 5 attempts, then quit

## Agent Files & Patterns

```
src/
├── agents/
│   ├── blogger.ts          # 120 lines: Agent def + 3 tools (research, plan, write)
│   ├── linkedin.ts         # 70 lines: Agent def + 2 tools (research, write)
│   ├── instagram.ts        # 72 lines: Agent def + 2 tools (research, write)
│   ├── twitter.ts          # 70 lines: Agent def + 2 tools (research, write)
│   ├── tagline.ts          # 75 lines: Agent def + 2 tools (research, write_pack)
│   ├── resume.ts           # 140 lines: Agent def + 3 tools (gather, plan, write, export)
│   └── index.ts            # Imports & exports all agents
├── agent.ts                # Agent interface (name, description, system, tools, maxSteps, artifactKey)
├── tools.ts                # Tool interface (name, description, parameters, run function)
├── orchestrator.ts         # Runs one agent end-to-end (calls tools in a loop)
├── cli.ts                  # REPL: "run <agent> <user input>" or "reset"
├── access.ts               # ensureAccess(), savedAccessKey(), hasValidAccess()
├── memory.ts               # loadHistory(), saveHistory(), clearHistory()
├── freshness.ts            # freshnessNote() — injects today's date + research guidance
├── read-file.ts            # readFile() — parses PDF/DOCX/TXT, returns markdown
├── gateway.ts              # gateway(cfg, route, body, timeout) — calls backend /research endpoint
├── *-pipeline.ts           # Pipelines (robust loops, validators, style matching)
│   ├── linkedin-pipeline.ts
│   ├── instagram-pipeline.ts
│   ├── twitter-pipeline.ts
│   ├── tagline-pipeline.ts
│   ├── blog-pipeline.ts
│   └── resume-pipeline.ts
├── *-library.ts            # Reference libraries
│   ├── library.ts          # Blog styles (paul-graham, seth-godin, etc.)
│   ├── tagline-library.ts  # Tagline categories + examples
│   └── resume-library.ts   # ATS rules + bullet patterns
└── config.ts               # Loads env (API keys, gateway URL, etc.)
```

## How to Add a New Agent

1. **Create `src/agents/newagent.ts`**
   - Copy shape from any existing agent (e.g., linkedin.ts)
   - Define `researchTool` (if needed) and `writeXxxTool`
   - Export `const newagent: Agent = { name, description, system, tools, maxSteps, artifactKey }`
   - Use `freshnessNote()` in system prompt if research-capable

2. **Create `src/newagent-pipeline.ts`**
   - Export `robustWriteNewagent(cfg, input, research, ctx)` function
   - Implements write⇄validate loop (copy blog-pipeline.ts as template)
   - Validator checks quality, returns `{ ok: true }` or `{ ok: false, feedback: "..." }`

3. **Register in `src/agents/index.ts`**
   ```typescript
   import { newagent } from "./newagent.js";
   agents.push(newagent);
   ```

4. **Use it**
   ```bash
   kortex run newagent "your input here"
   ```

## Key Patterns & Rules

### Tools Pattern
```typescript
const myTool: Tool = {
  name: "tool_name",
  description: "What it does (called by the LLM when choosing tools)",
  parameters: { type: "object", properties: { arg1: { type: "string" }, ... }, required: ["arg1"] },
  run: async (args, cfg, ctx) => {
    // args: { arg1: "value" }
    // cfg: { apiKey, gateway, etc. }
    // ctx: { state, usage, onEvent, maxSteps }
    return "result string";  // Becomes model's observation
  },
};
```

### State Pattern
```typescript
// Inside a tool's run() function:
ctx.state.some_key = value;    // Write to agent's state
const saved = ctx.state.some_key as string;  // Read back
// State persists across all tool calls in one orchestrate() invocation
// Reset on next user turn
```

### Graceful Degrade
All pipelines have a **max 3 iterations** rule:
- After 3 write attempts, accept the best output even if validator says "needs work"
- Return it with a note: `DRAFT (failed validation after 3 attempts — reviewing...)`
- Never crash, never infinite loop

### Freshness in Social Agents
All 5 research-capable agents (blogger, linkedin, instagram, twitter, tagline) now carry:
```
${freshnessNote()}
```
in their system prompt, which injects:
- TODAY'S REAL DATE (e.g., "2026-07-10")
- Explanation of training cutoff
- Instruction: "Call research_topic for anything with facts that could have changed"

This replaces the old "skip research for evergreen topics" logic — now the model is equipped to decide better.

## Running & Testing

### CLI
```bash
npm install                          # installs + builds
npm run dev                          # starts REPL
> run blogger "write about AI"       # run agent
> run linkedin "post about remote work"
> reset                              # clear session history
```

### Programmatic
```typescript
import { orchestrate } from "./dist/orchestrator.js";
import { loadConfig } from "./dist/config.js";

const cfg = loadConfig();
const result = await orchestrate(cfg, "user input", { agent: "linkedin" });
console.log(result);
```

### Environment
```bash
KORTEX_ACCESS_KEY=mmb_ea_7F3A9C2E1D0B4A6F   # Optional: skip prompt
KORTEX_GATEWAY_URL=http://localhost:3000    # Default: localhost:3000
NODE_ENV=production                         # For npm build
```

## Output Structure

Every agent returns:
- **artifact**: The main output (post, tagline pack, resume markdown, etc.) stored in `ctx.state[artifactKey]`
- **alternates/recommendations**: Agent-specific follow-ups (tweet hooks, visual ideas, recommended tagline, etc.)
- **metadata**: Token count, tool calls made, elapsed time

## Cost & Performance

- **Blogger**: ~5-8k tokens/turn (research + outline + write + alternates)
- **LinkedIn/Instagram/Twitter**: ~2-3k tokens/turn (research optional + write + alternates)
- **Tagline**: ~2k tokens/turn (research optional + write_pack + recommend)
- **Resume**: ~3-5k tokens/turn (gather + plan + write + export)
- **Validation loops**: Add ~1-2k per extra iteration (max 3)

## What This Brief Covers

✅ Architecture & agent taxonomy
✅ Tool pattern & state management
✅ Research flow & freshness system
✅ Write⇄validate loops
✅ How to add new agents
✅ CLI & programmatic usage
✅ Output structure

## What to Read in Code

- **Agent definition**: `src/agents/*.ts` — see how tools are structured
- **Pipeline logic**: `src/*-pipeline.ts` — see the write⇄validate loop in detail
- **Orchestrator**: `src/orchestrator.ts` — see how agents run end-to-end
- **CLI**: `src/cli.ts` — see how access control & session memory work
