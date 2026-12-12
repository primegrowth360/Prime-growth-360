#!/usr/bin/env bash
# Builds skills/dist/my-plugin.zip (plugin) and one zip per skill for claude.ai upload.
set -euo pipefail
cd "$(dirname "$0")"
rm -rf dist/my-plugin dist/my-plugin.zip dist/separate; mkdir -p dist/separate
cp -R my-plugin dist/my-plugin
(cd dist && zip -qr my-plugin.zip my-plugin && rm -rf my-plugin)
for s in my-plugin/skills/*/; do n=$(basename "$s"); cp -R "$s" dist/separate/$n; (cd dist/separate && zip -qr $n.zip $n && rm -rf $n); done
ls dist/my-plugin.zip dist/separate/*.zip
