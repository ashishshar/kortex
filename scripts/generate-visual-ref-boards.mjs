#!/usr/bin/env node
/**
 * Generate VISUAL composition boards (PNG) for Kortex deck + webpage agents.
 *
 * These are original layout studies encoding hierarchy / spacing / density
 * patterns from publicly studied masters — NOT pixel copies of copyrighted decks.
 * The vision writer remises STRUCTURE from these boards; the exporter has
 * matching layout types so the look can actually land in .pptx / .html.
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "..", "library", "visual-refs");

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

/** RGB PNG writer (no alpha). fill(x,y) → [r,g,b] */
function writePng(file, w, h, fill) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    const row = y * (w * 3 + 1);
    raw[row] = 0;
    for (let x = 0; x < w; x++) {
      const [r, g, b] = fill(x, y);
      const i = row + 1 + x * 3;
      raw[i] = r; raw[i + 1] = g; raw[i + 2] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, png);
}

const hex = (h) => {
  const n = parseInt(h.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

function rect(px, py, pw, ph, color, canvas) {
  const [r, g, b] = hex(color);
  const x0 = Math.max(0, Math.floor(px));
  const y0 = Math.max(0, Math.floor(py));
  const x1 = Math.min(canvas.w, Math.ceil(px + pw));
  const y1 = Math.min(canvas.h, Math.ceil(py + ph));
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) canvas.set(x, y, r, g, b);
}

function canvas(w, h, bg = "#F7F6F3") {
  const [br, bg_, bb] = hex(bg);
  const data = new Uint8Array(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    data[i * 3] = br; data[i * 3 + 1] = bg_; data[i * 3 + 2] = bb;
  }
  return {
    w, h,
    set(x, y, r, g, b) {
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      const i = (y * w + x) * 3;
      data[i] = r; data[i + 1] = g; data[i + 2] = b;
    },
    fill: (x, y) => {
      const i = (y * w + x) * 3;
      return [data[i], data[i + 1], data[i + 2]];
    },
  };
}

function save(c, file) {
  writePng(file, c.w, c.h, (x, y) => c.fill(x, y));
  console.log("wrote", file);
}

// ── Deck pitch: 16:9 composition studies ───────────────────────────────────
function deckTitleAirbnbClarity(out) {
  const c = canvas(1280, 720, "#1A1C20");
  rect(80, 220, 140, 8, "#F97316", c); // accent hairline — confidence bar
  rect(80, 280, 720, 56, "#FFFFFF", c); // big headline block
  rect(80, 360, 420, 28, "#C9CCD3", c); // one-liner subtitle
  rect(80, 620, 200, 18, "#6B6F78", c); // quiet footer
  save(c, out);
}

function deckProblemThreeFrictions(out) {
  const c = canvas(1280, 720, "#FFFFFF");
  rect(80, 60, 520, 40, "#1A1C20", c); // assertion headline
  rect(80, 120, 200, 6, "#E2E0DA", c);
  // three short problem rows — Airbnb-style sparsity
  for (let i = 0; i < 3; i++) {
    const y = 200 + i * 120;
    rect(80, y, 36, 36, "#F97316", c);
    rect(140, y + 4, 640, 28, "#1A1C20", c);
    rect(140, y + 44, 480, 18, "#6B6F78", c);
  }
  save(c, out);
}

function deckTractionHonest(out) {
  const c = canvas(1280, 720, "#FFFFFF");
  rect(80, 50, 400, 36, "#1A1C20", c);
  // Buffer-style: one product frame + one big stat
  rect(80, 140, 560, 440, "#F0EEE8", c);
  rect(120, 180, 480, 280, "#FFFFFF", c);
  rect(160, 220, 400, 24, "#C9CCD3", c);
  rect(160, 270, 320, 24, "#C9CCD3", c);
  rect(160, 320, 360, 24, "#C9CCD3", c);
  rect(720, 200, 420, 120, "#1A1C20", c); // big number plate
  rect(760, 240, 280, 48, "#FFFFFF", c);
  rect(760, 310, 200, 20, "#C9CCD3", c);
  rect(720, 360, 420, 80, "#F7F6F3", c);
  rect(760, 390, 300, 24, "#1A1C20", c);
  save(c, out);
}

function deckMarketBottomUp(out) {
  const c = canvas(1280, 720, "#FFFFFF");
  rect(80, 50, 480, 36, "#1A1C20", c);
  // bottom-up stack, not vanity TAM circle alone
  const rows = [
    [80, 160, 900, 70, "#EEF2FF"],
    [80, 260, 720, 70, "#E0E7FF"],
    [80, 360, 480, 70, "#C7D2FE"],
    [80, 460, 280, 70, "#4F46E5"],
  ];
  for (const [x, y, w, h, col] of rows) rect(x, y, w, h, col, c);
  rect(900, 160, 280, 370, "#F7F6F3", c);
  rect(940, 200, 200, 24, "#1A1C20", c);
  rect(940, 250, 200, 24, "#6B6F78", c);
  rect(940, 300, 200, 24, "#6B6F78", c);
  save(c, out);
}

function deckCompetitionMatrix(out) {
  const c = canvas(1280, 720, "#FFFFFF");
  rect(80, 50, 520, 36, "#1A1C20", c);
  rect(200, 150, 880, 2, "#E2E0DA", c);
  rect(640, 120, 2, 480, "#E2E0DA", c);
  // 2x2 quadrants
  rect(220, 170, 380, 200, "#F7F6F3", c);
  rect(660, 170, 380, 200, "#EEF6FF", c);
  rect(220, 400, 380, 200, "#FFF7ED", c);
  rect(660, 400, 380, 200, "#ECFDF5", c);
  rect(780, 230, 140, 40, "#1A1C20", c); // "us" marker in winning quadrant
  save(c, out);
}

function deckAskConcrete(out) {
  const c = canvas(1280, 720, "#1A1C20");
  rect(80, 120, 360, 48, "#FFFFFF", c); // $ amount
  rect(80, 200, 520, 28, "#C9CCD3", c);
  // three use-of-funds bars
  const bars = [[0.45, "#F97316"], [0.3, "#2E5E8F"], [0.25, "#94A3B8"]];
  let y = 300;
  for (const [pct, col] of bars) {
    rect(80, y, 900 * pct, 36, col, c);
    rect(80 + 900 * pct + 16, y + 8, 160, 20, "#6B6F78", c);
    y += 70;
  }
  rect(80, 560, 400, 24, "#C9CCD3", c); // milestone line
  save(c, out);
}

// ── Landing page composition boards ────────────────────────────────────────
function lpMinimalMono(out) {
  const c = canvas(1280, 2200, "#FAFAF9");
  // sticky-ish header
  rect(0, 0, 1280, 64, "#FAFAF9", c);
  rect(64, 22, 100, 20, "#18181B", c);
  rect(980, 18, 100, 28, "#18181B", c); // CTA
  // hero — huge whitespace, one H1, one CTA
  rect(64, 180, 700, 64, "#18181B", c);
  rect(64, 270, 520, 28, "#71717A", c);
  rect(64, 340, 160, 44, "#4F46E5", c);
  rect(64, 340 + 60, 120, 16, "#71717A", c); // secondary
  // product frame
  rect(64, 460, 1152, 520, "#E4E4E7", c);
  rect(120, 520, 1040, 400, "#FFFFFF", c);
  // 3 benefit columns — hairline, not cards-with-shadow
  for (let i = 0; i < 3; i++) {
    const x = 64 + i * 390;
    rect(x, 1060, 48, 48, "#E4E4E7", c);
    rect(x, 1130, 300, 24, "#18181B", c);
    rect(x, 1170, 280, 60, "#71717A", c);
  }
  // social proof strip
  rect(0, 1320, 1280, 100, "#F4F4F5", c);
  for (let i = 0; i < 5; i++) rect(80 + i * 230, 1355, 140, 28, "#D4D4D8", c);
  // pricing 3-up with one accent
  for (let i = 0; i < 3; i++) {
    const x = 64 + i * 390;
    rect(x, 1500, 350, 320, i === 1 ? "#18181B" : "#FFFFFF", c);
    if (i !== 1) rect(x, 1500, 350, 2, "#E4E4E7", c);
    rect(x + 28, 1540, 200, 24, i === 1 ? "#FFFFFF" : "#18181B", c);
    rect(x + 28, 1600, 140, 40, i === 1 ? "#FFFFFF" : "#4F46E5", c);
  }
  // final CTA band
  rect(0, 1920, 1280, 200, "#18181B", c);
  rect(64, 1980, 480, 36, "#FFFFFF", c);
  rect(64, 2040, 160, 40, "#4F46E5", c);
  save(c, out);
}

function lpDarkTech(out) {
  const c = canvas(1280, 2000, "#0B0F19");
  rect(64, 40, 120, 24, "#E2E8F0", c);
  rect(64, 160, 760, 70, "#F8FAFC", c);
  rect(64, 260, 480, 28, "#94A3B8", c);
  rect(64, 330, 180, 48, "#22D3EE", c);
  // glow panel
  rect(64, 450, 1152, 420, "#111827", c);
  rect(120, 510, 1040, 300, "#0F172A", c);
  rect(200, 560, 300, 16, "#22D3EE", c);
  // feature grid 2x2
  for (let row = 0; row < 2; row++) for (let col = 0; col < 2; col++) {
    const x = 64 + col * 580;
    const y = 940 + row * 220;
    rect(x, y, 540, 180, "#111827", c);
    rect(x + 24, y + 28, 200, 20, "#E2E8F0", c);
    rect(x + 24, y + 70, 420, 60, "#64748B", c);
  }
  rect(0, 1480, 1280, 320, "#111827", c);
  rect(64, 1560, 500, 36, "#F8FAFC", c);
  rect(64, 1640, 180, 44, "#22D3EE", c);
  save(c, out);
}

function lpWarmEditorial(out) {
  const c = canvas(1280, 2100, "#F5F0E8");
  rect(64, 80, 180, 24, "#3F2A1D", c);
  // asymmetric hero — text left, media right (editorial)
  rect(64, 180, 560, 80, "#3F2A1D", c);
  rect(64, 290, 480, 40, "#7C6555", c);
  rect(64, 380, 160, 44, "#B45309", c);
  rect(700, 160, 500, 420, "#E7DCC8", c);
  rect(740, 220, 420, 300, "#D6C4A8", c);
  // long-form section with pull quote
  rect(200, 680, 880, 120, "#3F2A1D", c);
  rect(64, 860, 900, 24, "#7C6555", c);
  rect(64, 910, 900, 24, "#7C6555", c);
  rect(64, 960, 700, 24, "#7C6555", c);
  // story cards
  for (let i = 0; i < 3; i++) {
    const x = 64 + i * 390;
    rect(x, 1100, 350, 220, "#FFFBF5", c);
    rect(x + 24, 1140, 280, 20, "#3F2A1D", c);
    rect(x + 24, 1180, 280, 80, "#A89A8A", c);
  }
  rect(64, 1450, 1152, 280, "#3F2A1D", c);
  rect(120, 1520, 600, 40, "#F5F0E8", c);
  rect(120, 1600, 180, 44, "#B45309", c);
  save(c, out);
}

const deckDir = path.join(ROOT, "deck", "pitch-seed");
const boards = [
  [path.join(deckDir, "01-title-clarity.png"), deckTitleAirbnbClarity],
  [path.join(deckDir, "02-problem-three-frictions.png"), deckProblemThreeFrictions],
  [path.join(deckDir, "03-traction-honest.png"), deckTractionHonest],
  [path.join(deckDir, "04-market-bottom-up.png"), deckMarketBottomUp],
  [path.join(deckDir, "05-competition-matrix.png"), deckCompetitionMatrix],
  [path.join(deckDir, "06-ask-concrete.png"), deckAskConcrete],
  [path.join(ROOT, "webpage", "minimal-mono", "01-full-page.png"), lpMinimalMono],
  [path.join(ROOT, "webpage", "dark-tech", "01-full-page.png"), lpDarkTech],
  [path.join(ROOT, "webpage", "warm-editorial", "01-full-page.png"), lpWarmEditorial],
];

for (const [file, fn] of boards) fn(file);
console.log(`\n${boards.length} visual ref boards ready.`);
