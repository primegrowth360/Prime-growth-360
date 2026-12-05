---
name: prime-reel-editor
description: Edit any raw talking-head video into a finished 9:16 Instagram Reel / YouTube Short with silence cuts, word-timed Gujarati, Hindi or English captions with keyword colour, a hook title, B-roll, punch-in zooms, background music with ducking and sound effects. Claude writes the edit plan itself, renders with a tested FFmpeg engine, then checks the result automatically. Use for "edit my video", "reel banavo", "video edit karo", "add captions/subtitles and B-roll", "talking head to reel", or any request to turn a raw clip into a ready-to-post reel.
---

# Prime Reel Editor

Turns a raw talking-head clip into a ready-to-post 1080×1920 reel. The rendering is done by a tested engine (`engine/`). Your job is to:
- run the steps in order;
- write a good edit plan;
- check the result before handing it over.

All commands print a short summary and end with a line `RESULT {json}`. Read that line: `ok:false` always comes with a reason, and often with a `FIX` line that tells you what to change.

`S` below means this skill's folder (the folder holding this file).

## The workflow (follow in order)

### 1. Setup and preflight

Run setup once per machine. It is fast if already done:
```bash
bash "$S/scripts/setup.sh"            # engine
bash "$S/scripts/setup.sh" --whisper  # + offline transcription; use this when there is no transcription key or SRT
```
Then check the user's file:
```bash
node "$S/scripts/reel.js" doctor --input "/path/to/video.mp4"
```
Fix every `FIX` line before going on. `doctor` also reports which keys are set:
- **Transcription:** `ELEVENLABS_API_KEY` (best for Gujarati and Hindi), `OPENAI_API_KEY`, or offline Whisper. Offline Whisper needs no key; it is installed with `--whisper`, and the model is downloaded on first use.
- **B-roll:** `PEXELS_API_KEY` / `PIXABAY_API_KEY`, or a local clip folder via `--broll-folder`.

No Anthropic key is needed: you write the plan.

### 2. Ask only what you must

Use defaults unless the user said otherwise:

| Setting | Default | Ask the user? |
|---|---|---|
| Style | `lime` | Only if they care. See `references/styles.md`. |
| Language | `gu` | Set `hi` / `en` if the speech is Hindi / English. |
| Framing | `crop` | `blur` keeps a landscape video whole, on a blurred background. |
| Music, SFX, silence cut | all on | — |

**Transcript.** Choose in this order:
1. The user's `.srt` for this exact video.
2. A transcription key.
3. Offline Whisper.

Whisper's model size matters: the default is `medium` for `gu`/`hi` and `small` for `en`. Use `--model large-v3` for the best Gujarati, but it is slower. Whisper is weaker on Gujarati spelling, so read `words.txt`. Spelling is fixed after the render (step 7); the timing stays right.

If every option fails, for example because the model download is blocked, ask the user for an SRT. Never invent subtitles.

### 3. Get the words

```bash
node "$S/scripts/reel.js" words --input VIDEO --work WORK --style lime --lang gu [--srt subs.srt] [--model medium]
```
`WORK` is any empty folder. This writes:
- `WORK/words.txt`: `index<TAB>start<TAB>word`, after silence cuts;
- `WORK/plan-guide.md`: the exact rules and limits for this style.

Add `--no-cut` to keep pauses.

### 4. Write the plan (this is where quality comes from)

Read `WORK/words.txt` and `WORK/plan-guide.md`, then `references/planning.md`. Write `WORK/plan.json`:
```json
{
  "hook": "2-6 words from the speaker",
  "captions": [{"first_word": 0, "last_word": 2, "keyword_word": 1}],
  "broll": [{"first_word": 14, "last_word": 22, "query": "counting money cash"}],
  "zooms": [9, 31],
  "music_mood": "upbeat"
}
```
Then validate it:
```bash
node "$S/scripts/reel.js" check --work WORK --plan WORK/plan.json
```
Repeat until it prints `OK`. Each `FIX` line names the caption or B-roll entry and the exact problem.

### 5. Render

```bash
node "$S/scripts/reel.js" render --input VIDEO --work WORK --plan WORK/plan.json [--framing blur] [--music song.mp3] [--no-sfx] [--broll-folder DIR]
```
A render takes about 1–3× the video's length. Run it in the background for long videos.

The command runs QA automatically:
- size is 1080×1920;
- audio is present and loudness is about −14 LUFS;
- the length is as expected;
- there is no long black or frozen picture.

It also writes a **contact sheet** (`…-qa-sheet.jpg`) with 8 frames from across the reel.

### 6. Look before you deliver

Open the contact sheet image and check:
- Captions are readable and inside the frame.
- Gujarati or Hindi letters are joined correctly (no broken conjuncts).
- Exactly one coloured keyword appears per caption.
- The hook is at the top in the first frame.
- B-roll matches what is being said.
- No face is cut off when the framing is `crop`. If it is, use `--framing blur`.

If anything is wrong, fix the plan and render again. For caption text only, use the faster re-render in step 7.

Deliver only when `RESULT ok:true` and the sheet looks right. Give the user:
- the MP4 path;
- one line on what was done (cuts, captions, B-roll count, music mood);
- any `WARN` lines in plain words, for example "no B-roll key, so no stock clips".

### 7. Caption fixes (fast, no new transcription)

```bash
node "$S/scripts/reel.js" captions --job JOBDIR
```
`JOBDIR` comes from `RESULT.jobDir`. This writes `JOBDIR/captions.txt`, one caption per line, with the keyword in `*stars*`. Edit the lines, keeping the same number of lines; an empty line removes that caption. Then:
```bash
node "$S/scripts/reel.js" rerender --job JOBDIR --captions JOBDIR/captions.txt [--hook "new hook"]
```

## Rules that keep it error-free

- Always run `doctor` before the first render. Always run `check` before `render`.
- Use the same `--input` and `WORK` for `words`, `check` and `render`. Word numbers belong to that run.
- Never edit `words.txt` to change captions. Fix spelling with step 7 after rendering.
- Keep the caption text exactly as spoken. Only fix obvious transcription spelling.
- On any `ERROR`, read `references/troubleshooting.md`. Do not retry the same command unchanged.
- Never claim the reel is done without having seen the QA result and the contact sheet.

## Files

- `scripts/reel.js`: all commands (`doctor`, `words`, `check`, `render`, `qa`, `captions`, `rerender`).
- `scripts/setup.sh`: installs the engine; uses a system FFmpeg if the download is blocked; `--whisper` adds offline transcription.
- `scripts/transcribe.py`: offline Whisper. `reel.js` calls it, and it also writes `WORK/whisper.srt`.
- `references/styles.md`: the three looks and when to use each.
- `references/planning.md`: how to write a strong hook, captions, keywords, B-roll and zooms.
- `references/troubleshooting.md`: every error and its fix.
- `engine/`: the render engine and fonts. Do not modify.
