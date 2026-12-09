# Auto B-roll for talking-head reels

Goal: every B-roll clip or image must match the exact sentence being spoken. Never random stock.

## 1. Understand the script first
- Probe the video (ffprobe) and make a contact sheet to find which upload is the user's clip and which is a style reference.
- If the clip has burned-in captions, read them from timed crops (3 crops per second, tiled with timestamps). This gives an exact script with 0.3 s timing and beats Whisper for Gujarati.
- Otherwise transcribe with the gujarati-hindi-transcribe skill (Hindi mode, then convert to Gujarati script and clean by hand).
- Write a line table: time, spoken text, English meaning, the key visual word.

## 2. Plan B-roll per line
For each line pick one visual that shows the key word: owner sitting → shopkeeper in shop; discount → sale sign; money → counting cash or rupee notes; customer comes in → shop with customers. Mix:
- full-screen video (motion adds value)
- photo with slow Ken Burns
- photo or video card over the speaker's chest, never over the face
- 3-card collage for lists (ingredients, options)
- self-made graphics for numbers (counters, bar charts, timers)
B-roll should change roughly every 2–4 s. Don't use the same clip for two lines unless it's on purpose.

## 3. Search Pexels (the shell cannot reach it; use the built-in browser)
Open any pexels.com page in the built-in browser, then in javascript_tool:
```js
window.px = async (q, kind) => { const h = await (await fetch(`/search/${kind==='v'?'videos/':''}${encodeURIComponent(q)}/?orientation=portrait`)).text(); return JSON.parse(h.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)[1]).props.pageProps.initialData; };
```
- `px(q,'v').data[i].attributes` → id, title, duration, width, height, and `video.video_files` (pick the width closest to 720 or 1080).
- Photos: `https://images.pexels.com/photos/ID/pexels-photo-ID.jpeg?auto=compress&cs=tinysrgb&w=1080`.
- Run 10–20 queries in one call and list `id|title|duration` before choosing.
- Skip suggestive or off-tone clips (lingerie, bikini, shower). Check each pick with a frame strip before using it.
- Don't use Pinterest: most pins are re-uploaded copyrighted photos. Pexels and Pixabay are free to use.

## 4. Download and bring files into the workspace
Ask once for permission (number of files, source, approximate size) and for access to ~/Downloads.
```js
window.dl = async (url, name) => { const r = await fetch(url); const b = await r.blob(); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); a.remove(); return [name, r.status, b.size]; };
```
- Files land in Downloads as GUID `.tmp` names. Record each returned byte size, then list Downloads and match files by size. If two files have the same size, match by mtime in download order.
- Stage the matched files with device_stage_files, then copy them by size into a `br/` folder with real names (D1.mp4, Q1.jpg…).
- Tell the user at the end that the `.tmp` files in Downloads can be deleted.

## 5. Music and SFX (Pixabay, same browser)
Pixabay pages load their data from a bootstrap JSON:
```js
window.pxa = async (path) => { const h = await (await fetch(path)).text(); const b=(h.match(/\/bootstrap\/[a-f0-9]+\.json/)||[])[0]; const J = JSON.parse(await (await fetch(b)).text()); const out=[]; (function walk(o){ if(o&&typeof o==='object'){ const s=JSON.stringify(o); if(o.name&&s.includes('.mp3')&&s.length<6000){ out.push([o.name,o.duration,(s.match(/https:[^"]+?\.mp3/)||[])[0]]); return;} for(const k in o) walk(o[k]); } })(J); return out; };
```
- Music: `/music/search/<query>/`, needs duration ≥ video length. Documentary style → "dark documentary"; upbeat reel → "upbeat background".
- SFX: `/sound-effects/search/<query>/`, filter duration ≤ 4 s: whoosh, swoosh, pop, click, ding, sparkle, shutter, riser, bass hit, cinematic low hit, reverse whoosh.
- Loudnorm every SFX to −20 LUFS before mixing.

## 6. Audio checks before mixing
- If the quietest 0.1 s windows of the original are above about −20 dB and the spectrogram shows steady tonal lines, the clip already has music baked in. Separate the voice first with Kim_Vocal_2.onnx (GitHub TRvlvr/model_repo releases; MDX: n_fft 7680, hop 1024, dim_f 3072, dim_t 256, ×1.009), then add the new music.
- Noisy voice: highpass 80 Hz + arnndn (std.rnnn) + mild afftdn + loudnorm −14 to −16 LUFS.
- Music about 12–16 dB under the voice, ducked from the voice envelope, a little louder during B-roll and graphics, faded in and out.
- SFX on B-roll entries and key words. For fast reels keep at most about 3 s between SFX and never repeat the same sound twice in a row. For documentary style use them sparingly.

## 7. Render (PIL frame compositor + ffmpeg pipes)
- Decode the base and each active B-roll clip as rawvideo pipes and composite in PIL. Encode with libx264 at CRF 18–19, yuv420p, faststart.
- B-roll entry: 0.3 s push-in (scale 1.12→1.0) or a 2–3 frame light flash. Add a bottom gradient when text sits on B-roll.
- Text never covers the face. Use the area above the head or the lower chest; shift the speaker down if needed. Run u2net_human_seg (rembg GitHub release) at 10 fps if text must go behind the head.
- Removing burned-in captions: build a clean plate from the 12th percentile of that band across frames, then replace only bright, low-saturation pixels (dilated and feathered). Hands and hair stay untouched.

## 8. QC before sending
- Contact sheet of 18–25 stills across the video: B-roll matches each line, no text on the face, labels not hidden, no off-tone clips.
- Check video and audio stream durations match.
- Report anything uncertain (unclear lines, channel names) to the user instead of guessing.