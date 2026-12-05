#!/usr/bin/env bash
# Real offline-transcription test (needs internet for pip + the Whisper model, and espeak-ng):
# speech is synthesised, muxed into a video, transcribed with Whisper "tiny", then rendered.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
T="$(mktemp -d)"
trap 'rm -rf "$T"' EXIT
bash "$ROOT/skills/build.sh" >/dev/null
cd "$T" && unzip -q "$ROOT/skills/dist/prime-reel-editor.zip"
bash prime-reel-editor/scripts/setup.sh --whisper | tail -3
espeak-ng -s 140 -w speech.wav "Today we learn video editing. Saving money is easy. Follow for more tips."
FF=$(node -p 'require("./prime-reel-editor/engine/node_modules/ffmpeg-static")')
"$FF" -hide_banner -loglevel error -f lavfi -i testsrc2=s=720x1280:r=30 -i speech.wav -shortest -c:v libx264 -preset ultrafast -c:a aac -y talk.mp4
R="node $T/prime-reel-editor/scripts/reel.js"
$R words --input talk.mp4 --work work --lang en --model tiny | tail -1
cat work/words.txt
N=$(wc -l < work/words.txt)
[ "$N" -ge 8 ] || { echo "too few words: $N"; exit 1; }
grep -qi "money" work/words.txt || { echo "expected the word money"; exit 1; }
$R render --input talk.mp4 --work work --style green | tail -1 | grep -q '"ok":true'
echo "WHISPER TEST PASSED"
