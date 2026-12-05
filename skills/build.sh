#!/usr/bin/env bash
# Builds skills/dist/prime-reel-editor.zip: the skill plus a copy of the render
# engine from reel-studio-desktop (single source of truth).
set -euo pipefail
cd "$(dirname "$0")"
SKILL=prime-reel-editor
SRC=../reel-studio-desktop
rm -rf "$SKILL/engine" dist/$SKILL dist/$SKILL.zip
mkdir -p "$SKILL/engine/src" "$SKILL/engine/assets" dist
cp -R "$SRC/src/pipeline" "$SKILL/engine/src/pipeline"
cp -R "$SRC/assets/fonts" "$SKILL/engine/assets/fonts"
node -e '
const src = require(process.argv[1] + "/package.json");
const pick = ["@anthropic-ai/sdk", "ffmpeg-static", "ffprobe-static"];
const deps = Object.fromEntries(pick.map((k) => [k, src.dependencies[k]]));
console.log(JSON.stringify({ name: "prime-reel-engine", version: src.version, private: true, license: "UNLICENSED", dependencies: deps }, null, 2));
' "$SRC" > "$SKILL/engine/package.json"
cp -R "$SKILL" dist/$SKILL
rm -rf dist/$SKILL/engine/node_modules
if command -v zip >/dev/null 2>&1; then
  (cd dist && zip -qr $SKILL.zip $SKILL)
else
  PY=$(command -v python3 || command -v python)
  (cd dist && "$PY" -m zipfile -c $SKILL.zip $SKILL)
fi
rm -rf dist/$SKILL
echo "Built skills/dist/$SKILL.zip ($(du -h dist/$SKILL.zip | cut -f1))"
