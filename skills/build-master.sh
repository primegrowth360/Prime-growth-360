#!/usr/bin/env bash
# Builds skills/dist/prime-editing-master.zip: the master guide + references +
# Gujarati font kit + the tested engine and scripts from prime-reel-editor.
set -euo pipefail
cd "$(dirname "$0")"
bash build.sh >/dev/null                  # refreshes prime-reel-editor/engine
M=prime-editing-master; OUT=dist/$M
rm -rf "$OUT" "dist/$M.zip"; mkdir -p "$OUT"
cp -R "$M"/. "$OUT"/
cp -R prime-reel-editor/scripts prime-reel-editor/engine "$OUT"/
rm -rf "$OUT/engine/node_modules" "$OUT"/scripts/__pycache__
cp prime-reel-editor/references/*.md "$OUT/references/"
# engine workflow = prime-reel-editor's SKILL.md body (same folder layout)
python3 - "prime-reel-editor/SKILL.md" "$OUT/references/engine-workflow.md" <<'PY'
import re, sys
t = open(sys.argv[1]).read()
t = re.sub(r'^---\n.*?\n---\n', '', t, flags=re.S).lstrip()
open(sys.argv[2], 'w').write("<!-- S = the prime-editing-master skill folder -->\n" + t)
PY
if command -v zip >/dev/null 2>&1; then (cd dist && zip -qr $M.zip $M)
else (cd dist && python3 -m zipfile -c $M.zip $M); fi
rm -rf "$OUT"
echo "Built skills/dist/$M.zip ($(du -h dist/$M.zip | cut -f1))"
