#!/usr/bin/env node
// Structural output checker — closes GAP-1/2/3/4(partial) from the 0.11.0
// regression report. Pure post-hoc analysis of a CLI output file: it never
// calls the gateway and never touches the pipelines.
//
// Usage: node check-output.mjs <agent|auto> <output-file>
//        env BRIEF="<the prompt>"  (enables the resume fabrication scan)
//
// Prints one line:  STATUS<TAB>details
// STATUS is the worst of: FAIL > COPY > ASK > WARN > PASS.
// COPY never *overwrites* FAIL — all reasons are kept side by side.

import fs from "node:fs";

const [, , agentArg, file] = process.argv;
if (!agentArg || !file) {
  console.error("usage: check-output.mjs <agent|auto> <file>");
  process.exit(2);
}
const raw = fs.readFileSync(file, "utf8");
const brief = process.env.BRIEF || "";

const fails = [];
const warns = [];
const copies = [];
let ask = false;

// ── Footer: liveness + routed agent + cost ─────────────────────────────────
const fm = raw.match(/◆ agent: (\w+) · ([\d.]+)k? tokens · (\d+) calls/);
if (!fm) {
  console.log(`FAIL\tno-footer`);
  process.exit(1);
}
const routed = fm[1];
const tokensK = raw.includes(`${fm[2]}k tokens`) ? parseFloat(fm[2]) : parseFloat(fm[2]) / 1000;
const calls = parseInt(fm[3], 10);
const agent = agentArg === "auto" ? routed : agentArg;
if (agentArg !== "auto" && routed !== agentArg) fails.push(`routed-to-${routed}-not-${agentArg}`);

// Body = everything before the footer line.
const body = raw.slice(0, raw.indexOf("◆ agent:")).trim();
const words = (s) => (s.trim().match(/\S+/g) || []).length;

// ── COPY tripwire (verbatim reference-card lines) ──────────────────────────
const COPY_PHRASES = [
  "got lost on a hike", "Important compatibility question", "Settle a debate for me",
  "Belong Anywhere", "Broadcast Yourself", "Music for everyone", "private driver",
  "Worn by supermodels", "cut 600 apps to 400", "Zylo", "check back in Q3",
  "getting pummeled", "interviewed 100 CFOs", "500 to 50,000", "90% of viral threads",
  "quit my 9", "1,000 cold emails",
];
for (const p of COPY_PHRASES) if (body.toLowerCase().includes(p.toLowerCase())) copies.push(p);

// ── ASK detection (GAP-1): clarify short-circuit is not a deliverable ──────
// Heuristic: very few calls AND the agent's deliverable skeleton is absent.
const DELIVERABLE_MARKER = {
  email: /## Email/,
  resume: /## Experience/i,
  blogger: /^#{1,2} /m,
  linkedin: /\S/, // any body (no fixed skeleton)
  instagram: /#\w+/,
  twitter: /\S/,
  tagline: /## Taglines/,
  dating: /^(OPENERS|REPLIES)/m,
  research: /\S/,
  image: /## Main prompt/,
  brainstorm: /## Ideas/,
  language: /\S/,
  tutor: /\S/,
  story: /^# /m,
  novel: /\S/,
  song: /## Title/,
  deck: /^## Slide /m,
  webpage: /<!doctype html/i,
};
const marker = DELIVERABLE_MARKER[agent];
if (calls <= 2 && marker && !marker.test(body)) ask = true;

// ── Per-agent structural asserts (GAP-2) + real body floors (GAP-3) ────────
function section(name) {
  const re = new RegExp(`## ${name}\\s*\\n([\\s\\S]*?)(?=\\n## |$)`);
  const m = body.match(re);
  return m ? m[1].trim() : null;
}

if (!ask) {
  switch (agent) {
    case "email": {
      if (!/## Subject lines/.test(body)) fails.push("missing-subject-lines-section");
      const em = section("Email");
      if (em === null) fails.push("missing-email-section");
      // Floor 25: briefs can legitimately ask for a very short note (sick day).
      else if (words(em) < 25) fails.push(`email-body-short(${words(em)}w)`);
      const subjects = (section("Subject lines") || "").split("\n").filter((l) => l.trim().startsWith("-"));
      if (subjects.length < 2) warns.push(`only-${subjects.length}-subject-options`);
      break;
    }
    case "resume": {
      if (!/^#{1,3} .*(experience|work history)/im.test(body)) fails.push("missing-experience-section");
      if (!/## Education|\[ADD: .*(education|degree)/i.test(body)) warns.push("missing-education-section");
      if (words(body) < 80) fails.push(`resume-short(${words(body)}w)`);
      // Fabrication scan (WARN-level): numbers in the resume that are neither
      // in the brief nor inside an [ADD:] placeholder are suspect.
      if (brief) {
        const scrubbed = body.replace(/\[ADD:[^\]]*\]/g, "");
        const briefNorm = brief.replace(/,/g, "").toLowerCase();
        const nums = [...new Set((scrubbed.match(/\d[\d,]*(?:\.\d+)?%?/g) || []))];
        const suspect = nums.filter((n) => {
          const plain = n.replace(/[,%]/g, "");
          if (plain.length <= 1 || briefNorm.includes(plain)) return false;
          // "3,000" in the CV when the brief said "3k" is the same fact.
          if (plain.endsWith("000") && briefNorm.includes(`${plain.slice(0, -3)}k`)) return false;
          return true;
        });
        if (suspect.length) warns.push(`unverified-numbers:${suspect.slice(0, 5).join("/")}`);
      }
      break;
    }
    case "blogger": {
      if (!/^#{1,2} /m.test(body)) fails.push("no-heading");
      const w = words(body);
      if (w < 150) fails.push(`post-short(${w}w)`);
      else if (w < 350) warns.push(`post-thin(${w}w)`);
      break;
    }
    case "linkedin": {
      const main = body.split(/\n---\n|## Alternate/)[0];
      const w = words(main);
      if (w < 40) fails.push(`post-short(${w}w)`);
      if (w > 400) warns.push(`post-long(${w}w)`);
      break;
    }
    case "instagram": {
      const tags = body.match(/#[A-Za-z0-9_]+/g) || [];
      if (tags.length < 5) fails.push(`hashtags-${tags.length}(<5)`);
      else if (tags.length > 15) warns.push(`hashtags-${tags.length}(>15)`);
      const main = body.split(/\n---\n|## Alternate/)[0];
      if (words(main) < 20) fails.push(`caption-short(${words(main)}w)`);
      break;
    }
    case "twitter": {
      // Independent 280 check (don't trust the pipeline's own guard).
      const main = body.split(/\n---\n|## Alternate/)[0].trim();
      if (words(main) < 5) fails.push(`tweet-short(${words(main)}w)`);
      const tweets = main.split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean);
      for (const [i, t] of tweets.entries()) {
        const len = [...t].length;
        if (len > 280) fails.push(`tweet-${i + 1}-over-280(${len})`);
      }
      break;
    }
    case "tagline": {
      if (!/## Taglines/.test(body)) fails.push("missing-taglines-section");
      else {
        const bullets = (section("Taglines") || "").split("\n").filter((l) => l.trim().startsWith("-"));
        if (bullets.length < 5 || bullets.length > 9) warns.push(`tagline-count-${bullets.length}(want 6-8)`);
        if (bullets.length < 3) fails.push(`tagline-count-${bullets.length}`);
      }
      const sd = section("Short description");
      if (sd === null) fails.push("missing-short-description");
      else if ([...sd].length > 250) warns.push(`short-desc-long(${[...sd].length}ch)`);
      if (section("Long description") === null) warns.push("missing-long-description");
      break;
    }
    case "dating": {
      if (!/^(OPENERS|REPLIES)/m.test(body)) fails.push("missing-openers/replies-header");
      const opts = body.match(/^[123]\. /gm) || [];
      if (opts.length !== 3) fails.push(`options-${opts.length}(want exactly 3)`);
      if (/^4\. /m.test(body)) fails.push("more-than-3-options");
      if (!/^NEXT/m.test(body)) fails.push("missing-NEXT");
      const metaBait = /paste (her|his|their) bio|send me the (chat|screenshot)|anything I write/i;
      if (metaBait.test(body)) fails.push("meta-commentary-instead-of-lines");
      break;
    }
    case "research": {
      if (words(body) < 100) fails.push(`brief-short(${words(body)}w)`);
      if (!/## Double-check before relying on this/.test(body)) warns.push("missing-double-check-section");
      break;
    }
    case "image": {
      for (const s of ["Main prompt", "Alternates", "Negative prompt", "Notes"]) {
        if (!section(s) && !new RegExp(`## ${s}`).test(body)) fails.push(`missing-${s.toLowerCase().replace(/\s+/g, "-")}-section`);
      }
      const alts = (section("Alternates") || "").split("\n").filter((l) => /^\d\./.test(l.trim()));
      if (alts.length < 2) warns.push(`only-${alts.length}-alternates`);
      if (/## Saved\s*\n-\s*generation failed/i.test(body)) warns.push("image-generation-failed(backend-not-deployed-or-error)");
      else if (!/## Saved/.test(body)) fails.push("missing-saved-section");
      break;
    }
    case "brainstorm": {
      if (!/## Ideas/.test(body)) fails.push("missing-ideas-section");
      const ideas = (section("Ideas") || "").split("\n").filter((l) => /^\d+\./.test(l.trim()));
      if (ideas.length < 6) fails.push(`idea-count-${ideas.length}(want 8-12)`);
      if (!/🃏/.test(body)) warns.push("no-wildcard-marker");
      if (!/## Top 3/.test(body)) fails.push("missing-top-3-section");
      if (!/## The pick/.test(body)) fails.push("missing-the-pick-section");
      break;
    }
    case "language": {
      if (words(body) < 60) fails.push(`lesson-short(${words(body)}w)`);
      if (!/practice|drill|say it|try it/i.test(body)) warns.push("no-obvious-retrieval-practice");
      break;
    }
    case "tutor": {
      if (words(body) < 80) fails.push(`lesson-short(${words(body)}w)`);
      if (!/## Test yourself/i.test(body)) warns.push("missing-test-yourself-section");
      if (!/## Answers/i.test(body)) warns.push("missing-answers-section");
      break;
    }
    case "story": {
      if (!/^# /m.test(body)) fails.push("missing-title-heading");
      if (words(body) < 100) fails.push(`story-short(${words(body)}w)`);
      break;
    }
    case "novel": {
      if (words(body) < 100) fails.push(`doc-short(${words(body)}w)`);
      if (!/^#{1,3} /m.test(body)) warns.push("no-heading-structure");
      break;
    }
    case "song": {
      if (!/## Title/.test(body)) fails.push("missing-title-section");
      if (!/## Structure/.test(body)) fails.push("missing-structure-section");
      if (!/(verse|chorus)/i.test(body)) fails.push("no-verse-or-chorus-labels");
      break;
    }
    case "deck": {
      const slides = body.match(/^## Slide \d+/gm) || [];
      if (slides.length < 3) fails.push(`slide-count-${slides.length}(want 6+)`);
      const savedMatch = body.match(/## Saved\s*\n-\s*(\S+\.pptx)/);
      if (!savedMatch) fails.push("missing-saved-pptx-path");
      break;
    }
    case "webpage": {
      // This is exactly the class of check that would have auto-caught the
      // truncated-HTML bug: a syntactically incomplete document is a FAIL,
      // not a WARN, no matter how good the visible content looks.
      if (!/<!doctype html/i.test(body)) fails.push("missing-doctype");
      if (!/<\/html\s*>/i.test(body)) fails.push("truncated-no-closing-html-tag");
      if (!/<\/body\s*>/i.test(body)) fails.push("truncated-no-closing-body-tag");
      // Exclude <link rel="canonical"> — it's metadata (no network fetch),
      // its placeholder domain is checked separately below.
      const bodyNoCanonical = body.replace(/<link\s+rel=["']canonical["'][^>]*>/gi, "");
      const externalRes = bodyNoCanonical.match(/(?:href|src)=["'](https?:)?\/\//gi) || [];
      if (externalRes.length) fails.push(`external-resource-refs(${externalRes.length})`);
      const canonicalMatch = body.match(/<link\s+rel=["']canonical["']\s+href=["']([^"']+)["']/i);
      if (canonicalMatch && !/\[ADD:/i.test(canonicalMatch[1])) warns.push("canonical-uses-a-real-looking-domain-not-a-placeholder");
      const savedMatch = body.match(/## Saved\s*\n-\s*(\S+\.html)/);
      if (!savedMatch) fails.push("missing-saved-html-path");
      // SEO essentials — independent of the pipeline's own completenessCheck.
      // Content quality, not just tag presence: a live bug shipped <title>
      // Landing Page</title> and a boilerplate description that both pass a
      // bare "does the tag exist" check — gate on length/genericness too.
      const titleMatch = body.match(/<title>([^<]*)<\/title>/i);
      if (!titleMatch) fails.push("missing-title-tag");
      else if (titleMatch[1].trim().length < 20 || /^(landing page|my (website|page|site)|untitled|home ?page)$/i.test(titleMatch[1].trim()))
        fails.push(`generic-title("${titleMatch[1].trim()}")`);
      const descMatch = body.match(/<meta\s+name=["']description["']\s+content=["']([^"']*)["']/i);
      if (!descMatch) fails.push("missing-meta-description");
      else if (descMatch[1].trim().length < 60) fails.push(`generic-meta-description(${descMatch[1].trim().length}ch)`);
      if (!/<meta\s+name=["']viewport["']/i.test(body)) fails.push("missing-viewport-meta");
      const h1s = body.match(/<h1[\s>]/gi) || [];
      if (h1s.length === 0) fails.push("missing-h1");
      else if (h1s.length > 1) warns.push(`multiple-h1(${h1s.length})`);
      if (!/property=["']og:title["']/i.test(body)) warns.push("missing-og-title");
      if (!/<(header|main|section|footer)[\s>]/i.test(body)) warns.push("no-semantic-html5-elements");
      break;
    }
  }
}

// ── Verdict (FAIL > COPY > ASK > WARN > PASS; nothing overwrites anything) ──
const parts = [];
if (fails.length) parts.push(`fail:${fails.join(",")}`);
if (copies.length) parts.push(`copy:${copies.join("|")}`);
if (warns.length) parts.push(`warn:${warns.join(",")}`);
parts.push(`agent=${routed}`, `tok=${tokensK}k`, `calls=${calls}`);

const status = fails.length ? "FAIL" : copies.length ? "COPY" : ask ? "ASK" : warns.length ? "WARN" : "PASS";
console.log(`${status}\t${parts.join(" ")}`);
process.exit(status === "FAIL" || status === "COPY" ? 1 : 0);
