#!/bin/bash
# kortex regression runner — self-certifying harness (closes GAP-1..GAP-7 from
# the 0.11.0 regression report). Additive: never touches src/ or the pipelines.
#
#   bash tests/regress.sh quick    # 1 test per agent + 2 autos + negatives (~15 min)
#   bash tests/regress.sh full     # all 100 tests + negatives (~3 h)
#   bash tests/regress.sh sim <dir># similarity-only re-analysis of a past run
#
# Statuses: PASS · WARN (structural nit / over budget) · ASK (clarify, not a
# deliverable) · COPY (verbatim card line) · FAIL. COPY and FAIL never mask
# each other — check-output.mjs reports every reason side by side.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
KX_JS="$ROOT/dist/cli.js"
TESTS="$ROOT/tests"
MODE="${1:-quick}"
PER_TEST_TIMEOUT="${KORTEX_TEST_TIMEOUT:-900}"   # seconds per test

# ── similarity-only mode ────────────────────────────────────────────────────
if [ "$MODE" = "sim" ]; then
  node "$TESTS/similarity.mjs" "${2:?usage: regress.sh sim <output-dir>}"
  exit 0
fi

[ -f "$KX_JS" ] || { echo "dist/cli.js missing — run npm run build first"; exit 2; }

# ── GAP-7: full state isolation ─────────────────────────────────────────────
# Fresh HOME (profile can't touch the real ~/.kortex) + temp cwd (resume
# .pdf/.docx exports land here, not in a repo). Key is captured from the real
# environment BEFORE switching and passed via env.
REAL_KEY="${KORTEX_API_KEY:-}"
if [ -z "$REAL_KEY" ]; then
  REAL_KEY=$(node -e 'const f=require("fs"),h=process.env.HOME;for(const p of [h+"/.kortex/config.json",h+"/.nexel/config.json"]){try{const k=JSON.parse(f.readFileSync(p,"utf8")).apiKey;if(k){console.log(k);break}}catch{}}')
fi
[ -z "$REAL_KEY" ] && { echo "no API key found (env KORTEX_API_KEY / ~/.kortex/config.json / ~/.nexel)"; exit 2; }

SANDBOX=$(mktemp -d /tmp/kortex-regress.XXXXXX)
export HOME="$SANDBOX/home"; mkdir -p "$HOME"
WORK="$SANDBOX/work"; mkdir -p "$WORK"; cd "$WORK"
OUT="$SANDBOX/out"; mkdir -p "$OUT"
RESULTS="$OUT/RESULTS.txt"; : > "$RESULTS"
export KORTEX_API_KEY="$REAL_KEY"
trap 'rm -rf "$SANDBOX/home"' EXIT   # keep outputs, wipe the fake home

KX() { node "$KX_JS" "$@"; }

# Portable per-test timeout (macOS has no coreutils timeout).
run_timeout() { # run_timeout <seconds> <outfile> <cmd...>
  local secs="$1" f="$2"; shift 2
  ( "$@" > "$f" 2>&1 ) & local pid=$!
  ( sleep "$secs" && kill -9 "$pid" 2>/dev/null ) & local watcher=$!
  wait "$pid" 2>/dev/null; local rc=$?
  kill "$watcher" 2>/dev/null; wait "$watcher" 2>/dev/null
  return $rc
}

declare -i N_PASS=0 N_WARN=0 N_ASK=0 N_COPY=0 N_FAIL=0 N_XOK=0 N_XBAD=0

run_test() { # run_test <name> <agent|auto> <prompt>
  local name="$1" agent="$2" prompt="$3" f="$OUT/$1.txt" rc
  if [ "$agent" = "auto" ]; then
    run_timeout "$PER_TEST_TIMEOUT" "$f" node "$KX_JS" "$prompt"; rc=$?
  else
    run_timeout "$PER_TEST_TIMEOUT" "$f" node "$KX_JS" run "$agent" "$prompt"; rc=$?
  fi
  local verdict
  if [ $rc -eq 137 ]; then
    verdict="FAIL	timeout(${PER_TEST_TIMEOUT}s)"
  else
    verdict=$(BRIEF="$prompt" node "$TESTS/check-output.mjs" "$agent" "$f" 2>&1) || true
  fi
  local status="${verdict%%	*}" detail="${verdict#*	}"

  # GAP-5: per-test token budget from baseline.json.
  local routed toks
  routed=$(grep -o "agent=[a-z]*" <<<"$detail" | cut -d= -f2)
  toks=$(grep -o "tok=[0-9.]*" <<<"$detail" | grep -o "[0-9.]*")
  if [ -n "$routed" ] && [ -n "$toks" ]; then
    local over
    over=$(node -e '
      const b=require(process.argv[1]).agents[process.argv[2]];
      if(b && parseFloat(process.argv[3])>b.maxTokensK) console.log("over-budget("+process.argv[3]+"k>"+b.maxTokensK+"k)");
    ' "$TESTS/baseline.json" "$routed" "$toks")
    if [ -n "$over" ]; then
      detail="$detail $over"
      [ "$status" = "PASS" ] && status="WARN"
    fi
  fi

  case "$status" in
    PASS) N_PASS+=1;; WARN) N_WARN+=1;; ASK) N_ASK+=1;; COPY) N_COPY+=1;; *) N_FAIL+=1; status="FAIL";;
  esac
  printf '%-4s  %-14s %s\n' "$status" "$name" "$detail" | tee -a "$RESULTS"
}

# ── GAP-6: negative tests — prove the FAIL path actually fires ──────────────
run_negative() {
  echo "--- negative tests (expected to fail cleanly) ---" | tee -a "$RESULTS"
  local f rc

  f="$OUT/neg-badkey.txt"
  run_timeout 120 "$f" env KORTEX_API_KEY="nx_sk_definitely_invalid_key" node "$KX_JS" run twitter "hello"; rc=$?
  if [ $rc -ne 0 ] || ! grep -q "◆ agent:" "$f"; then
    N_XOK+=1; printf 'XOK   %-14s bad key rejected (rc=%s, no deliverable)\n' "neg-badkey" "$rc" | tee -a "$RESULTS"
  else
    N_XBAD+=1; printf 'XBAD  %-14s invalid key produced a deliverable — auth not enforced?\n' "neg-badkey" | tee -a "$RESULTS"
  fi

  f="$OUT/neg-empty.txt"
  run_timeout 120 "$f" node "$KX_JS" run email ""; rc=$?
  if [ $rc -ne 0 ] || ! grep -q "◆ agent:" "$f" || grep -qiE "usage:|what.*(write|about)|need" "$f"; then
    N_XOK+=1; printf 'XOK   %-14s empty brief handled (rc=%s)\n' "neg-empty" "$rc" | tee -a "$RESULTS"
  else
    N_XBAD+=1; printf 'XBAD  %-14s empty brief produced a full deliverable from nothing\n' "neg-empty" | tee -a "$RESULTS"
  fi

  f="$OUT/neg-giant.txt"
  local giant; giant=$(node -e 'console.log(("the client wants a professional but friendly tone and here is more context about the business ").repeat(250))')
  run_timeout "$PER_TEST_TIMEOUT" "$f" node "$KX_JS" run linkedin "$giant"; rc=$?
  if [ $rc -eq 137 ]; then
    N_XBAD+=1; printf 'XBAD  %-14s giant brief HUNG (>%ss)\n' "neg-giant" "$PER_TEST_TIMEOUT" | tee -a "$RESULTS"
  else
    N_XOK+=1; printf 'XOK   %-14s giant brief did not hang (rc=%s)\n' "neg-giant" "$rc" | tee -a "$RESULTS"
  fi
}

# ── run ─────────────────────────────────────────────────────────────────────
VERSION=$(node -e 'console.log(require(process.argv[1]).version)' "$ROOT/package.json")
echo "=== kortex $VERSION regression [$MODE] — outputs: $OUT ===" | tee -a "$RESULTS"

# Seeded profile lives ONLY in the sandbox home.
KX profile reset >/dev/null 2>&1
KX remember "I'm Ashish, founder of Loopwork — an app that auto-writes CRM notes from sales calls. 40 paying teams, \$8k MRR. Voice: direct, dry humor, no hype, no emoji in professional posts." >/dev/null 2>&1

if [ "$MODE" = "quick" ]; then
  # First test of each agent + two auto-routes.
  FILTER='^(em-cold|cv-data|blog-remote|li-fire|ig-plants|tw-meet|tag-dog|dt-chef|auto-1|auto-4)\t'
else
  FILTER='.'
fi

while IFS=$'\t' read -r name agent prompt; do
  [ -z "$name" ] && continue
  grep -qE "$FILTER" <<<"$name	x" || continue
  run_test "$name" "$agent" "$prompt"
done < "$TESTS/suite.tsv"

run_negative

echo "--- template-fatigue (8-word shingle overlap) ---" | tee -a "$RESULTS"
node "$TESTS/similarity.mjs" "$OUT" | tee -a "$RESULTS"

TOTAL=$((N_PASS+N_WARN+N_ASK+N_COPY+N_FAIL))
echo "=== $TOTAL tests: $N_PASS PASS · $N_WARN WARN · $N_ASK ASK · $N_COPY COPY · $N_FAIL FAIL | negatives: $N_XOK ok, $N_XBAD bad ===" | tee -a "$RESULTS"
[ $((N_FAIL+N_COPY+N_XBAD)) -eq 0 ]
