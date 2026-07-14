#!/usr/bin/env node
// Template-fatigue check (GAP-4): measures cross-output sameness within one
// agent by 8-word shingle overlap. Catches "every LinkedIn post uses the same
// skeleton" — something the verbatim COPY tripwire can't see.
//
// Usage: node similarity.mjs <dir> [threshold=0.18]
// Groups files by agent prefix before the first "-" (em-*, li-*, tw-*, …) and
// by the agent named in the footer for auto-* files. Prints pairs above the
// threshold and a per-agent average. Exit 0 always (informational).

import fs from "node:fs";
import path from "node:path";

const dir = process.argv[2];
const THRESHOLD = parseFloat(process.argv[3] || "0.18");
if (!dir) { console.error("usage: similarity.mjs <dir> [threshold]"); process.exit(2); }

function shingles(text, n = 8) {
  const w = text
    .toLowerCase()
    .replace(/[#*_>\-–—•|]/g, " ")
    .match(/[a-z0-9'%$]+/g) || [];
  const s = new Set();
  for (let i = 0; i + n <= w.length; i++) s.add(w.slice(i, i + n).join(" "));
  return s;
}
function overlap(a, b) {
  if (!a.size || !b.size) return 0;
  let hit = 0;
  const [small, big] = a.size < b.size ? [a, b] : [b, a];
  for (const x of small) if (big.has(x)) hit++;
  return hit / small.size;
}

const groups = {};
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".txt") && f !== "RESULTS.txt")) {
  const raw = fs.readFileSync(path.join(dir, f), "utf8");
  const fm = raw.match(/◆ agent: (\w+)/);
  const agent = fm ? fm[1] : f.split("-")[0];
  const body = raw.slice(0, raw.indexOf("◆ agent:")).trim();
  (groups[agent] ||= []).push({ name: f.replace(/\.txt$/, ""), sh: shingles(body) });
}

let flagged = 0;
for (const [agent, files] of Object.entries(groups).sort()) {
  if (files.length < 2) continue;
  let sum = 0, pairs = 0;
  const hot = [];
  for (let i = 0; i < files.length; i++)
    for (let j = i + 1; j < files.length; j++) {
      const o = overlap(files[i].sh, files[j].sh);
      sum += o; pairs++;
      if (o >= THRESHOLD) hot.push(`${files[i].name}~${files[j].name}=${o.toFixed(2)}`);
    }
  const avg = pairs ? sum / pairs : 0;
  const mark = hot.length ? "HOT " : avg > THRESHOLD / 2 ? "warm" : "ok  ";
  console.log(`${mark} ${agent.padEnd(10)} avg-overlap=${avg.toFixed(3)} files=${files.length}${hot.length ? "  " + hot.join(" ") : ""}`);
  flagged += hot.length;
}
console.log(flagged ? `\n${flagged} pair(s) above ${THRESHOLD} — outputs are sharing templates` : `\nno pair above ${THRESHOLD} — outputs are structurally fresh`);
