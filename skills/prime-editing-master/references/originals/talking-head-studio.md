# Talking Head Studio (workflow and engine rules)

Turns a raw talking-head clip into a premium vertical reel. The look comes from `talking-head-100-styles`. Subtitles come from `reel-subtitles-english`. Reply in the user's language, short and friendly. Do the work yourself; never ask a non-technical user to run commands.

## 0. Originality rules
- Build everything from scratch with the tools below. Use only open-licence fonts (Google Fonts, OFL), synthesised sound and original graphics.
- Never copy another creator's templates, logos, mascots or brand assets. Real people appear only in the user's own footage.
- The user's own logo, photo or asset: animate it, never redraw it.

## 1. Setup (once per workspace)
- `ffmpeg` and `ffprobe` must exist.
- Python packages: `pip install --break-system-packages opencv-python-headless pillow numpy scipy mediapipe soundfile sherpa-onnx`.
- Cut-out and face: use the legacy `mediapipe.solutions.selfie_segmentation` and `face_detection`. Their models ship inside the wheel, so no download is needed.
- Fonts: download from `raw.githubusercontent.com/google/fonts/main/ofl/<family>/`. Good picks: Inter, Space Grotesk, Montserrat, Bebas Neue, Playfair Display Italic, Instrument Serif Italic, Anek Gujarati and Noto Sans Devanagari for other scripts. Pillow needs the RAQM layout engine for Indic scripts.
- Speech to text: faster-whisper models often sit on a blocked host. Use the sherpa-onnx Whisper release `k2-fsa/sherpa-onnx` (`sherpa-onnx-whisper-small.en` or `medium`) from GitHub.

## 2. Intake (ask at most two short questions)
1. Which style? A number 1-100, or "surprise me". Pick by niche if they give one.
2. Brand colour or logo, if any.
Defaults: English subtitles ON, music ON, 1080x1920 at 30 fps.

## 3. Analyse FIRST, edit second
1. `ffprobe`: duration, size, rotation, audio. If the clip is below 1080 wide, upscale with lanczos plus `unsharp=5:5:0.6` and say so (source quality limits sharpness).
2. Contact sheet: `ffmpeg -vf fps=1/2,scale=200:-2,tile=8x2`. Look at it. Classify the framing:
   - F1 chest-up seated
   - F2 close-up face
   - F3 full figure
   - F4 handheld or walking
   - F5 horizontal 16:9
3. Transcript with word times. Split the audio at `silencedetect` pauses (-30 dB, 0.15-0.25 s) and decode each phrase on its own, padded with 0.3 s of silence before and 1.5 s after. A clip start with no padding makes Whisper drop words.
4. Write a one-line summary of what the speaker says, and a scene plan (section 6).

## 4. Cut-out and tracking
- Run the segmenter and face detector on every frame at about 540x960. Smooth the face centre and width over 30 frames.
- Refine the matte at full resolution. This stops blurred or see-through hair:
  1. Resize the mask to 1080x1920 (cubic).
  2. Guided filter with the grey frame as guide: box radius 13, eps 1e-3.
  3. Contrast ramp `m = clip((m-0.22)/0.45, 0, 1)`.
  4. Dilate with a 7 px ellipse, then Gaussian blur sigma 1.2.
- Check the hair and shoulder edge at 100 % in a still before the full render. A hole in the matte shows up as a torn graphic behind the person.
- Light clothes on a light wall or backlight give a weak matte: pick a dark-background style.
- Sharpen the person slightly (`p + 0.6*(p - blur(p,1.6))`) and add a small contrast bump.

## 5. Render engine
- Draw each frame with Pillow (RGBA layers, RAQM text), numpy and OpenCV. Pipe raw RGB into `ffmpeg` (`libx264 -preset medium -crf 17 -pix_fmt yuv420p`), then mux the audio at the end. Run one render at a time in the background and poll it.
- Layers, back to front: graded background, glow behind the person, behind-person graphics, the person (matte composite), front text, subtitles, camera post effects.
- Text motion: words never just pop. Slide or rise with `cubic-bezier(.33,0,.10,1)` over 0.67-0.89 s, opacity with `cubic-bezier(.33,.6,0,1)` over 0.5-0.66 s. Fast talkers get half the duration.
- Camera: the first frame is already close, with a light zoom-out in the first 0.9 s. On the key phrase, zoom in about 12-15 % over 1 s around the head. Never go past 2x. Shake only on things that land, never closer than 1 s apart.
- Cuts: whichever cut effect the style says (flash, RGB prism, vertical shake, whip). Cut effects last 0.18-0.25 s.
- Safe zone on 1080x1920: x 90-990, y 190-1730. Keep it intact at the peak of a zoom.
- Nothing ever covers the face. Text sits above the head, below the chin, or beside the head over the dark area.

## 6. Scene plan
Write `plan.json`: a list of scenes `{start, end, layout, graphic, text, accent_word, zoom_key}`.
- Change the layout every 3-4 s: full frame, cut-out on glow, split, card, then full frame again.
- Start with a 1-2 s hook line: the strongest claim in the clip.
- Only the speaker's real words and numbers appear on screen. Ask for real numbers before drawing any chart.
- Never repeat the same graphic twice in a row. Each scene gets one accent word.
- End with a CTA only if the user gives one. Use their exact text and contact.

## 7. Audio
- Voice: high-pass 70 Hz, `acompressor threshold=-20dB ratio=3`.
- Music: synthesise a 120-128 BPM beat with numpy (kick, snare, hats, bass, plucks). Duck it under the voice with `sidechaincompress threshold=0.02 ratio=6 release=350`. Music gain 0.4, fade out in the last 1.2 s. If the user gives their own track, use it the same way.
- SFX (synthesised): charge, whoosh, click, tap, chime, shutter, typing ticks.
- Place SFX under the voice at -8 to -16 dB: cut into a graphic scene, charge with flicker; back to the speaker, whoosh; accent word, big click; ticks on cards, soft tap; end, chime or shutter.
- Final mix `loudnorm=I=-14:TP=-1.5:LRA=9`. Check with `ebur128`.

## 8. QA (before the full render, and again after)
Render one still per scene (`stills` mode) and look at every one. Tick:
- face is clear, nothing over it, everything inside the safe zone
- hair edge is clean at 100 %
- one accent word per text block, correct spelling and script
- text is readable on its background
- no two identical graphics, layout changes every 3-4 s
- subtitles match the audio and do not collide with other text
After the render: check duration, audio stream, loudness, and look at 6-8 frames. Then send the MP4 with SendUserFile. Tell the user in one line to watch it before posting.

## 9. Honest limits
- Captions or transcripts in non-English languages may need the user's check.
- A low-resolution source stays soft even after upscaling.
- This is a code-drawn engine. Say so if the user compares it with a hand-edited reel.