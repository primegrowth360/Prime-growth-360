# English Reel Subtitles

Word-timed captions in 10 styles C1-C10 (styles in `talking-head-100-styles` point to these). Works for English speech. For Hindi or Gujarati speech, write English subtitles as a translation and tell the user to check them.

## 1. Get the words
1. Extract mono 16 kHz audio. Find pauses with `silencedetect=n=-30dB:d=0.15`.
2. Decode each phrase with sherpa-onnx Whisper (`small.en` or `medium`), padded with 0.3 s silence before and 1.5 s after. Take the segment's start as the phrase start.
3. Word times: split each phrase evenly across its words weighted by letter count. For tighter timing use the token timestamps the recogniser returns.
4. Read the whole transcript once. Fix names, brands and numbers by hand if they sound wrong.

## 2. Chunking
- 2-4 words per chunk, at most 26 characters, never more than 2 lines.
- Break at pauses of 0.25 s or more, and at commas and full stops.
- Do not end a chunk on "a, the, to, of, and, or".
- A chunk stays on screen from its first word's start to its last word's end plus 0.15 s. Chunks never overlap.
- Numbers and units stay together ("3 decisions", "$79").

## 3. Keyword emphasis
Pick one emphasised word per chunk: a number, a strong verb, a noun the story depends on, or a contrast word (never, only, free, stop). Emphasis means accent colour (the style's accent), larger size or a box, depending on the caption style.

## 4. Placement
- 1080x1920. Caption block centre at y 1420-1520, x within 108-972, so it sits below the chin and above the platform UI.
- If the head is large and low, move the block to y 1560. If another card sits there, move the caption to y 1300 and keep the card above it. Captions and graphics must never overlap.
- Font size 64-84 px for the main text. Never below 58 px.
- Contrast: light text on dark glass, or dark text on a light pill. Add a soft shadow (blur 10, 60 % black) when text sits on video.

## 5. The ten styles
C1 Karaoke: the whole chunk in white, the active word in accent colour with a small scale-up of 1.08. Bold sans (Inter 800).
C2 Keyword Pill: chunk on a dark rounded pill (radius 40, 92 % black), emphasised word on an accent-colour rounded box with dark text.
C3 Impact Stroke: uppercase heavy sans (Bebas Neue or Inter 900), 10 px black stroke, active word in accent, pop-in with a back-ease overshoot.
C4 Serif Italic: Playfair or Instrument Serif Italic, off-white, emphasised word in accent, soft fade and rise.
C5 Word Boxes: each word on its own small rounded box that pops in as it is spoken, emphasised word box in accent.
C6 Lower Third Type: left-aligned lower-third block, typewriter reveal with a caret, thin accent line above.
C7 Glow Gradient: bold sans with a vertical gradient fill (accent to second accent) and a soft glow (blur 26).
C8 Marker Underline: white text, emphasised word gets a hand-drawn underline that draws itself in 0.35 s.
C9 Small+Big Stack: one or two small words on top, then one BIG italic accent word, then the rest small below. One big word per block, tight spacing, negative tracking -2 to -4 %.
C10 Glass Bar: full-width translucent dark glass bar, text centred, emphasised word in accent.
Motion for every style: enter 0.2-0.3 s, exit 0.1 s. On fast speech halve the durations.

## 6. Render
- Draw the caption layer last, above graphics and the person, but never over the face.
- Cache each rendered chunk image. Use RAQM Pillow text.
- Keep the caption layer separate so it can be switched off.

## 7. QA
- Play the transcript against 6 stills at word times: the active word must match the voice.
- No chunk wraps to 3 lines. No caption sits over the face or another text block.
- Spelling check on every chunk. Report anything you were unsure about.