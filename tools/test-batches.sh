#!/usr/bin/env bash
# Runs Muka's hook tests in batches of 3 files, each batch from a temporary copy of the plugin.
# A full run (no names) also runs the tests of the scripts inside the skills (tools/tests, with node).
# Why: running every test file at once times out at random on a slow computer.
#
# Usage:   bash tools/test-batches.sh [test file names...]
#          (no names: every hooks/*.test.tsx)
# Example: bash tools/test-batches.sh wakes.test.tsx webhook.test.tsx
# Logs:    one per batch in $MUKA_BATCH_OUT (default: muka-test-batches under the system temp folder).
# Exit:    0 when every batch passed, 1 when a test failed or a batch gave no result.
set -u
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT="${MUKA_BATCH_OUT:-${TMPDIR:-/tmp}/muka-test-batches}"
rm -rf "$OUT"
mkdir -p "$OUT"

FULL=0
if [ "$#" -gt 0 ]; then
  FILES=("$@")
else
  FULL=1
  FILES=()
  for f in "$SRC"/hooks/*.test.tsx; do FILES+=("$(basename "$f")"); done
fi

i=0
n=0
passed=0
failed=0
broken=0
while [ "$i" -lt "${#FILES[@]}" ]; do
  n=$((n + 1))
  W="$OUT/b$n"
  mkdir -p "$W/hooks"
  for d in .claude-plugin types extras sounds skills; do
    [ -e "$SRC/$d" ] && cp -r "$SRC/$d" "$W/$d"
  done
  cp "$SRC/hooks/hooks.json" "$SRC/hooks/register.tsx" "$W/hooks/"
  names=""
  for j in 0 1 2; do
    k=$((i + j))
    if [ "$k" -lt "${#FILES[@]}" ]; then
      if cp "$SRC/hooks/${FILES[$k]}" "$W/hooks/" 2>/dev/null; then
        names="$names ${FILES[$k]}"
      else
        echo "no such test file: hooks/${FILES[$k]}"
        broken=$((broken + 1))
      fi
    fi
  done
  i=$((i + 3))
  [ -z "$names" ] && continue
  claude plugin test "$W" > "$OUT/b$n.log" 2>&1
  p=$(grep -oE '^ *[0-9]+ pass' "$OUT/b$n.log" | tail -1 | grep -oE '[0-9]+')
  f=$(grep -oE '^ *[0-9]+ fail' "$OUT/b$n.log" | tail -1 | grep -oE '[0-9]+')
  if [ -z "$p" ] || [ -z "$f" ]; then
    echo "batch $n:$names => no result (see $OUT/b$n.log)"
    broken=$((broken + 1))
    continue
  fi
  passed=$((passed + p))
  failed=$((failed + f))
  echo "batch $n:$names => $p pass, $f fail"
  [ "$f" -gt 0 ] && grep -E '^\(fail\)' "$OUT/b$n.log"
done

# The scripts inside the skills are plain node, so node tests them.
if [ "$FULL" -eq 1 ] && [ -d "$SRC/tools/tests" ]; then
  node --test --test-reporter=tap "$SRC/tools/tests/" > "$OUT/scripts.log" 2>&1
  p=$(grep -oE '^# pass [0-9]+' "$OUT/scripts.log" | tail -1 | grep -oE '[0-9]+')
  f=$(grep -oE '^# fail [0-9]+' "$OUT/scripts.log" | tail -1 | grep -oE '[0-9]+')
  if [ -z "$p" ] || [ -z "$f" ]; then
    echo "skill scripts: no result (see $OUT/scripts.log)"
    broken=$((broken + 1))
  else
    passed=$((passed + p))
    failed=$((failed + f))
    echo "skill scripts (node --test tools/tests): $p pass, $f fail"
    [ "$f" -gt 0 ] && grep -E '^not ok' "$OUT/scripts.log"
  fi
fi

echo "total: $passed pass, $failed fail, $broken with no result. Logs in $OUT"
[ "$failed" -eq 0 ] && [ "$broken" -eq 0 ]
