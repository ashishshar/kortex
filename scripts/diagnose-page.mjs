import fs from "node:fs";

const file = process.argv[2];
const html = fs.readFileSync(file, "utf8");
console.log("bytes", html.length);

const style = html.match(/<style[^>]*>([\s\S]*?)<\/style>/i)?.[1] || "";
console.log("styleLen", style.length);
console.log("braces", (style.match(/\{/g) || []).length, (style.match(/\}/g) || []).length);

const checks = {
  clamp: /clamp\(/.test(style),
  colorMix: /color-mix\(/.test(style),
  fontWeight650: /font-weight:\s*650/.test(style),
  mdFences: /```/.test(html),
  doctype: /<!doctype html>/i.test(html),
  rootVars: /--accent\s*:/.test(style),
  ch14: /max-width:\s*14ch/.test(style),
  displayGrid: /display:\s*grid/.test(style),
  bento: /\.bento/.test(style),
};
console.log(checks);

console.log("\n--- STYLE HEAD ---\n");
console.log(style.slice(0, 1200));
console.log("\n--- STYLE TAIL ---\n");
console.log(style.slice(-800));

const stripped = html.replace(/data:image\/[^"']+/g, "data:image…");
const body = stripped.match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] || "";
console.log("\n--- BODY STRUCTURE (truncated) ---\n");
console.log(body.slice(0, 2500));

for (const pat of [
  "undefined",
  "OUTCOME_",
  "PRIMARY_CTA",
  "REF_TITLE",
  "font-weight: 650",
  "color-mix",
  "grid-template-columns: repeat(12",
  "span-7",
]) {
  console.log(pat, html.includes(pat));
}
