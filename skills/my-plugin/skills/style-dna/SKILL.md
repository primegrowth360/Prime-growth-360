---
name: style-dna
description: Visual design style, brand colors, typography, layouts and creative direction.
---

# Style DNA: what every Prime Growth 360 reel has in common

This is a study of all the user's editing skills, built over many past chats: 30 numbered styles, Ribbon, Green Motion, Lime caption, 100 talking-head styles, Gujarati fonts, B-roll, effects and transcription. The rules below repeat across all of them. Treat them as the house style unless the user says otherwise.

## 1. Brand
| Item | Value |
|---|---|
| Brand | Prime Growth 360, "Ai Video" brand kit |
| Main accent | Lime **#D4F51A** on black **#0C0C07**, grey #E7E7E0, white |
| Caption keyword (Gujarati lime look) | **#E7ED8C**, ASS `&H8CEDE7&` |
| Green look keyword | **#8BF34A**; big-beat flash #4AE37C |
| Brand fonts | Anek Gujarati (700-800) + Inter Tight |
| Caption font, lime look | Noto Sans Gujarati Black, squeezed to 76 % width; Anton for English words |
| CTA phone | **8460372867** |
| CTA end card (Gujarati) | "આ આખું Editing ૧ ક્લિક માં Ai થી થયેલ છે — Ai થી Editing શીખવા માટે AI Video Editing Course માં Enrol કરો" |
| Course promo | "Raw Video" vs "AI Edit" side-by-side card, "Registration Start" in a lime box, black pill with the number in lime |

## 2. Audience and language
- The speech is mostly **Gujarati**, sometimes Hindi or English. The user writes Gujarati/Hindi/English in Latin script. Reply the same way, short, and do all the work yourself.
- Subtitles in the spoken language with **one keyword per line** in the accent colour, plus a smaller English translation line when the style asks for it. Tell the user to check translations.
- Common topics: doctor/health tips, business and shop owners, AI video editing course, money and growth.

## 3. Output format (every style)
- 1080×1920, 9:16, 30 fps, H.264 CRF 17-18, yuv420p, AAC 192k, `+faststart`.
- Loudness about **-14 LUFS** (Green Motion: -16), true peak -1.5.
- Deliver the MP4 with a one-line summary, and remind the user to watch it before posting.

## 4. The never-break rules
1. Never change or cut the spoken words. Fix only transcription spelling.
2. Never cover the face. Text goes above the head, below the chin, or behind the person.
3. Zoom never goes past 2×. Never upscale the person.
4. Only the user's real words, numbers and names. Ask for real numbers before any chart.
5. No copyrighted music, logos, mascots, or real people in new graphics.
6. No random stock: every B-roll and graphic must show what is said at that moment.
7. Look at stills of every scene **before** the full render, and at a contact sheet after it.

## 5. Rhythm and structure
- **Hook** in the first 1-2 s: the strongest claim, 2-6 of the speaker's words.
- The picture changes about **every 3 s** (2-4 s; never more than 5 s).
- Talking-head styles change layout every 3-4 s. Ribbon alternates speaker and abstract scenes in blocks of about 10 s.
- One accent word per text block, never two big words.
- CTA only when the user gives one; use their exact text.

## 6. Captions and type
- 2-4 words per chunk (Lime: 3 words / 18 characters; Green: 4 / 24; Ribbon: 5 / 30). At most 2 lines.
- Never end a chunk on "a, the, to, of, and, or". Numbers and units stay together.
- Position: lime look at about 78 % height (baseline y≈1502); English styles y 1420-1520; safe zone x 90-990, y 190-1730.
- Gujarati: never letter-spacing; real Bold/Black files only; line-height 1.35; about 24 characters per line; break between words, never inside a conjunct.
- Mixed Gujarati + English: switch to a Latin font per word (Anton, Hind Vadodara).
- Do not use Mukta Vaani, Rasa, Saraswati, Kumar One, Avantika or Gopika: they break Gujarati.
- Text motion: words never just pop. They slide or rise with `cubic-bezier(.33,0,.10,1)` over 0.67-0.89 s, opacity with `cubic-bezier(.33,.6,0,1)` over 0.5-0.66 s. Halve the times for fast talkers.

## 7. Camera and cuts
- The first frame is already close: a light zoom-out from about 135 % in the first 0.9 s.
- Key phrase: zoom in 12-15 % over 1 s around the head, hold, release on the next scene.
- Shakes only on things that land, at least 1 s apart.
- Cut effects last 0.18-0.3 s:
  - soft white flash (peak 0.3) plus a warm light leak, alternating left and right;
  - green flash on the 1-2 biggest beats;
  - RGB prism, whip pan, vertical shake, depending on the style.
- Build a light leak from a wide pre-rendered strip and crop it. Never `np.roll` (it leaves a seam).

## 8. Sound
- Voice: high-pass 70-80 Hz, gentle compression (`acompressor threshold=-20dB ratio=3`); denoise only if noisy.
- Music: an original synthesised bed, or the user's track.
  - Calm or lo-fi: 100-108 BPM (Green: 104 BPM, I-V-vi-IV).
  - Hype: 118-128 BPM.
  - Sidechain-ducked under the voice (`sidechaincompress threshold=0.02 ratio=6-8`), faded in and out.
- A **different SFX on every cut**, never the same twice in a row:

| Moment | Sound | Level |
|---|---|---|
| Reel start | soft charge | -8 dB |
| Cut to graphic or abstract | charge with flicker / swoosh | -10 dB |
| Back to speaker | smooth whoosh | -10 dB |
| Pill or label | camera shutter | -10 dB |
| Accent word | big click | -12 dB |
| Card rows, list items | soft taps or pops | -16 dB |
| Check or success | chime | -12 dB |
| Chat or question | notification ding | -12 dB |
| Big beat or CTA | riser into impact | -10 dB |
| End | old shutter / chime | -12 dB |

- Finish with `alimiter 0.93` and `loudnorm=I=-14:TP=-1.5:LRA=9`; check with `ebur128`.

## 9. Lessons learned (do these and save time)
- **Gujarati transcription:**
  - Whisper writes poor Gujarati script. Run it with `hi`, convert Devanagari to Gujarati (code point +0x180, drop the nukta), then rewrite each line by hand from context (`બાડક`→`બાળક`, `પ્રશ્ણ`→`પ્રશ્ન`, `શે/સે`→`છે`).
  - ElevenLabs is the best for Gujarati. The user's own SRT beats both.
- **Burned-in captions:**
  - Read them from timed frame crops: the timing is exact and the text is correct.
  - Then remove them: inpaint, blur the strip with a feathered mask, and zoom about 1.12 anchored at the bottom.
- **Whisper decoding:** split the audio at `silencedetect` pauses (-30/-35 dB, 0.15-0.25 s). Pad each phrase with 0.3 s of silence before and 1.5 s after, or Whisper drops words.
- **In the claude.ai sandbox:**
  - Hugging Face is often blocked; use sherpa-onnx Whisper from GitHub releases.
  - Pexels and Pixabay are reached through the built-in browser.
  - Pinterest is for ideas and reference only. Its clips are mostly re-uploads with no licence, so never put them in a reel.
- **B-roll never repeats:**
  - No clip or photo is used twice in one reel, not even in the end card or a blurred backdrop.
  - No clip from an earlier reel is used again. Keep a log of the ids used (for example `broll_used.json`) and skip them while searching.
  - If nothing new fits a line, search wider (a synonym, the emotion, the place). If still nothing fits, tell the user which line has no fresh clip. Never reuse quietly.
  - The user's own footage is not B-roll and can appear as needed.
- **Cut-out quality:** use a guided-filter matte refine at full resolution. Check the hair at 100 % in a still. A "torn" ribbon or graphic means a hole in the matte.
- **Music already in the clip:**
  - Sign: the quiet parts stay above -20 dB and there are tonal lines.
  - Separate the voice first (Kim_Vocal_2 MDX), then add new music.
- **Long renders:** run one render at a time, in the background, and poll it.

## 10. Which style when (quick picker)
| Content / clip | First choice | Alternatives |
|---|---|---|
| Gujarati talking head, fast turnaround | Engine `lime` (Style 9 look) | Engine `green` |
| Doctor / health tips, speaker on screen | Style 1 Green Doctor | 4 Ribbon Lime |
| Voice only, no face wanted | Style 2 Green Faceless | 7 Cinematic Documentary |
| Coach / finance / tech, darker room | Style 3 Ribbon Violet | 13 Mono Split Stack |
| Bright white wall, seated full figure | Style 5 Ribbon Light Lime | 23 Lime Pip Graphic |
| Brand explainer with avatar (voice MP3 + script) | Style 6 Gujarati Brand Explainer | — |
| Story / history with photos | Style 7 or 8 Documentary | 26 Magazine Cover |
| List or steps | Style 27 Checklist Coach | 17 Peach Card Stage |
| Numbers / growth results | Style 28 Growth Numbers | 14 Aurora Split Stack |
| Myth-busting | Style 30 Bold Statement | 12 Orange Behind Word |
| DMs, testimonials | Style 29 Social Proof | 19 Crimson Phone Frame |
| Course promotion | Raw vs AI Edit card + CTA end card | — |
