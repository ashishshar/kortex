# kortex

A **system of ReAct agents**. Each agent reasons and acts — it thinks, calls
tools, observes the results, and repeats until the task is done (ReAct:
*Synergizing Reasoning and Acting in Language Models*, Yao et al. 2022). A
router (the "cortex") sends each task to the best-fit agent.

Same hosted-gateway family as `wryt` and `nexel` — its own config (`~/.kortex`),
falls back to an existing `~/.nexel` key for zero setup.

## Install

```bash
npm i -g @ashish-tradex/kortex
```

## Setup

```bash
kortex login <your-gateway-key>   # or reuse an existing ~/.nexel key automatically
```

## Use

```bash
kortex "write a blog post about why small teams ship faster"   # routes to the best agent
kortex run blogger "write about the state of AI video in 2026"  # run a specific agent
kortex agents                                                   # list agents
```

## How an agent works (ReAct)

```
task ─▶ [reason] ─▶ [act: call a tool] ─▶ [observe result] ─▶ [reason] ─▶ … ─▶ final answer
```

The engine (`src/react.ts`) drives this with native function-calling: while the
model returns tool calls, it runs them and feeds the results back; the first
turn with no tool call is the final answer.

## Agents

- **blogger** — researches (web search / read a page) then writes a complete,
  publish-ready blog post.

More agents are just a role + a set of tools — see `src/registry.ts`.
