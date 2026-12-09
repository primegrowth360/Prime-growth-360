# Setting up a new computer (or a new chat)

## 1. Get the skill everywhere (once)
Upload `prime-editing-master.zip` at claude.ai → Settings → Capabilities → Skills → Upload skill.
- Skills belong to the claude.ai **account**, not the computer. Every computer, the desktop app and claude.ai on the web, signed in to the same account, gets the skill automatically.
- On a computer with Claude Code only, unzip into `~/.claude/skills/` (Mac/Linux) or `%USERPROFILE%\.claude\skills\` (Windows).

## 2. Install the tools (Claude does this the first time it edits)
```bash
bash "$S/scripts/setup.sh"            # Node packages + FFmpeg for the engine
bash "$S/scripts/setup.sh" --whisper  # + offline transcription (about 1.5 GB model on first use)
node "$S/scripts/reel.js" doctor --input VIDEO
```
- **Needs:** Node 18 or newer, and Python 3.9 or newer (Whisper only). `setup.sh` uses the system FFmpeg if the download is blocked.
- **If Node is missing:**
  - Mac: `brew install node`
  - Windows: `winget install OpenJS.NodeJS.LTS`
  - Linux: `apt-get install -y nodejs npm`
- **If FFmpeg is missing:** Mac `brew install ffmpeg`, Windows `winget install ffmpeg`, Linux `apt-get install -y ffmpeg`.
- **Style recipes (route B) also use Python packages:** `pip install opencv-python-headless pillow numpy scipy mediapipe soundfile sherpa-onnx`.
- **Effects recipes (styles 25-30):** clone and set up the effects engine as described in `originals/effects.md`, section 0.

## 3. Optional keys (better results)
Set these as environment variables on the machine. Never paste them into a chat.
| Key | Gives |
|---|---|
| `ELEVENLABS_API_KEY` | best Gujarati/Hindi transcription |
| `OPENAI_API_KEY` | alternative transcription |
| `PEXELS_API_KEY` / `PIXABAY_API_KEY` | automatic stock B-roll |
Without them, offline Whisper and a local `--broll-folder` still work.

## 4. Check it works
Ask Claude: "aa video edit karo, lime style" with any 20-60 s clip. A working setup:
- passes `doctor`;
- renders;
- prints `RESULT ok:true`;
- shows a contact sheet.
