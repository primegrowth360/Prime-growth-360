# Gujarati Reel Maker (Prime Growth 360)

Output: 1080x1920, 30 fps MP4 (H.264 crf 17, AAC 192k, +faststart), delivered with SendUserFile.

## Inputs to collect
- Voice MP3 (ElevenLabs), the exact script (one sentence per line), and the mode: `brand` or `documentary`.
- Optional: reference video, AI clips and photos, CTA keyword, end-card line.
- Speed defaults to 1.3x unless the user says otherwise.
- If something is missing, proceed with defaults and say which ones you used.

## Brand kit (read from the "Ai Video" project first)
- `brand-kit/BRAND_THEME.md`: colours lime #D4F51A, black #0C0C07, grey #E7E7E0, white; Anek Gujarati and Inter Tight fonts.
- Brand-mode engine and avatar:
  - `brand-kit/template.html` plus `render.js`.
  - Avatar: `rig_avatar.js` (lip-sync) and `rig_avatar_gestures.js` (arm and hand gestures).
  - Patches: `rigfix2.py`, `capfix.py`.
- `brand-kit/documentary_engine.js`: the documentary-mode engine.
- `brand-kit/anchors.py` and `align2.py` (word timing), `audio.py` (music + SFX mix).

## Pipeline
1. **Voice.** `ffmpeg -af "silenceremove=start_periods=1:start_threshold=-45dB,atempo=1.3" -ar 44100 -ac 1 vfast.wav`, plus a 16 kHz copy for ASR.
2. **Timing.**
   - Run Whisper ASR (sherpa-onnx medium, language gu) to get segment start times.
   - Write anchors (para, word, time) and run `anchors.py NP ENDT` to produce `align.json` with per-word times.
3. **Scene plan.**
   - Split every paragraph into shots of about 2-3 s, snapped to word times.
   - Each shot is either a footage source (clip frames or a photo) with Ken Burns plus a snap zoom, or a motion-graphic scene keyed to spoken words.
   - Make a graphic for every line no clip covers.
4. **Mode `brand`.**
   - Brand colours, the user's avatar with lip-sync and gestures (palm, point, count c1-c5, thumb), and live phone/app mock screens that follow the script.
   - Bold Gujarati captions with word highlight; CTA scene (Follow, Comment KEYWORD, DM card).
5. **Mode `documentary`.**
   - Extract clip frames upscaled to 1080x1936 (lanczos + unsharp); clips shorter than their shot play in slow motion.
   - Look: warm grade, grain, vignette, light leaks, flash on cuts, shake on impacts.
   - Text: gold Noto Serif Gujarati with Playfair chapter tags; Anek Gujarati captions with gold word highlight.
   - Cinematic score (strings pad, piano, taiko) with braam, impact, whoosh and riser SFX.
   - Close with a short end card and a Follow button.
6. **Preview.**
   - Screenshot contact sheets of about 12 frames per section and fix any overlaps, faint text or wrong focus before the full render.
   - Gold text inside a parent with text-shadow needs `text-shadow:none`.
7. **Render and deliver.**
   - Render in 2-3 parallel Playwright parts against a local http.server, join them with the concat demuxer, and mux `mix.wav`.
   - Check a final contact sheet, then deliver.

## Rules
- Use only numbers and claims from the user's script, and remind the user to verify them.
- Do not draw real people, logos or mascots in new graphics; they can appear only in the user's own clips.
- Phone screens are clearly demo mock-ups with generic names (Channel A, B...).
- Reply in Gujarati written in Latin script: what is in the video, what was self-made, and any caveats.