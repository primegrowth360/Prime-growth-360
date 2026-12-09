#!/usr/bin/env bash
# Smoke test of the packaged MASTER skill, the way a new user runs it: unzip, setup,
# doctor, words, check, render (+QA), captions, rerender.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
T="$(mktemp -d)"
trap 'rm -rf "$T"' EXIT
# Native node on Windows needs C:/... paths inside -e scripts.
TN=$(cygpath -m "$T" 2>/dev/null || echo "$T")
bash "$ROOT/skills/build-master.sh"
cd "$T"
if command -v unzip >/dev/null 2>&1; then unzip -q "$ROOT/skills/dist/prime-editing-master.zip"
else "$(command -v python3 || command -v python)" -m zipfile -e "$ROOT/skills/dist/prime-editing-master.zip" .; fi
bash prime-editing-master/scripts/setup.sh > setup.log || { cat setup.log; exit 1; }
(cd "$ROOT/reel-studio-desktop" && node -e "
require('./test/e2e/fixtures').makeFixtures().then((f) => { const fs=require('fs');
  fs.cpSync(f.video, '$TN/raw.mp4'); fs.cpSync(f.srt, '$TN/raw.srt'); fs.cpSync(f.brollDir, '$TN/broll', {recursive:true}); });")
R="node $T/prime-editing-master/scripts/reel.js"
last() { tail -1 | sed 's/^RESULT //'; }
$R doctor --input raw.mp4 | last
$R words --input raw.mp4 --srt raw.srt --work work --style lime | last
N=$(wc -l < work/words.txt)
node -e "
const n=$N, caps=[]; for (let i=0;i<n;i+=3) caps.push({first_word:i,last_word:Math.min(n-1,i+2),keyword_word:i});
require('fs').writeFileSync('work/plan.json', JSON.stringify({hook:'Test hook',captions:caps,broll:[{first_word:6,last_word:10,query:'counting money'}],zooms:[3],music_mood:'upbeat'}));"
$R check --work work --plan work/plan.json | last
OUT=$($R render --input raw.mp4 --work work --plan work/plan.json --broll-folder broll | last)
echo "$OUT"
JOB=$(node -e "const r=JSON.parse(process.argv[1]); if(!r.ok||r.counts.broll!==1) process.exit(1); console.log(r.jobDir)" "$OUT")
$R captions --job "$JOB" | last
$R rerender --job "$JOB" --captions "$JOB/captions.txt" --hook "New hook" | last
echo "SKILL SMOKE TEST PASSED"
# Master-only checks: every file SKILL.md routes to exists, and the font kit runs.
M="$T/prime-editing-master"
for f in $(grep -o '`[a-z-]*\.md`\|references/[a-z/-]*\.md\|fonts-kit/[A-Z]*\.md' "$M/SKILL.md" | tr -d '`' | sort -u); do
  [ -f "$M/$f" ] || [ -f "$M/references/$f" ] || [ -f "$M/references/originals/$f" ] || { echo "MISSING $f"; exit 1; }
done
"$(command -v python3 || command -v python)" "$M/fonts-kit/scripts/gujfont.py" ass --style yellow-keyword | grep -q '^Style:' || { echo "font kit broken"; exit 1; }
grep -rl '^name:' "$M/references" && { echo "nested frontmatter would register extra skills"; exit 1; } || true
echo "MASTER SKILL OK"
