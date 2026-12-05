#!/usr/bin/env bash
# One-time install of the render engine (Node packages + FFmpeg). Safe to run again.
#   bash setup.sh            engine only
#   bash setup.sh --whisper  also offline transcription (faster-whisper, needs Python 3.9+)
set -euo pipefail
WHISPER=0
for a in "$@"; do [ "$a" = "--whisper" ] && WHISPER=1; done
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENGINE="$HERE/../engine"
cd "$ENGINE"

if ! command -v node >/dev/null 2>&1; then
  echo "ERROR: Node.js 18+ jaruri che (https://nodejs.org)"; exit 1
fi
NODE_MAJOR=$(node -p 'process.versions.node.split(".")[0]')
if [ "$NODE_MAJOR" -lt 18 ]; then echo "ERROR: Node.js 18+ joie, che $(node -v)"; exit 1; fi

if [ -d node_modules/ffprobe-static ] && [ -d node_modules/@anthropic-ai/sdk ]; then
  echo "Engine pehla thi installed."
else
  # The bundled FFmpeg is downloaded by ffmpeg-static's install script. If that
  # download is blocked, install without it and use a system FFmpeg instead.
  if ! npm install --omit=dev --no-audit --no-fund --loglevel=error; then
    echo "Bundled FFmpeg download na thayu; system FFmpeg vaparishu."
    npm install --omit=dev --no-audit --no-fund --loglevel=error --ignore-scripts
  fi
fi

BUNDLED=$(node -p 'try{const p=require("ffmpeg-static");require("fs").existsSync(p)?p:""}catch(e){""}')
if [ -z "$BUNDLED" ] && ! command -v ffmpeg >/dev/null 2>&1; then
  echo "FFmpeg nathi. Install karva prayas..."
  if command -v apt-get >/dev/null 2>&1; then (apt-get install -y ffmpeg >/dev/null 2>&1 || sudo apt-get install -y ffmpeg >/dev/null 2>&1) || true
  elif command -v brew >/dev/null 2>&1; then brew install ffmpeg || true
  fi
fi
if [ "$WHISPER" = 1 ]; then
  PY=$(command -v python3 || command -v python || true)
  if [ -z "$PY" ]; then echo "ERROR: Python 3.9+ jaruri che offline transcription mate"; exit 1; fi
  if [ ! -d .venv ]; then "$PY" -m venv .venv; fi
  VPY=.venv/bin/python; [ -x "$VPY" ] || VPY=.venv/Scripts/python.exe
  "$VPY" -m pip install --quiet --upgrade pip >/dev/null 2>&1 || true
  "$VPY" -m pip install --quiet "faster-whisper>=1.1,<2"
  "$VPY" -c "import faster_whisper; print('Offline Whisper ready', faster_whisper.__version__)"
fi
node "$HERE/reel.js" doctor
