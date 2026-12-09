# Ribbon Reels editing style

The user's saved house style for Instagram reels, taken from their "Ribbon Reels" Guide and Library PDFs. The user is not technical and writes in Gujarati, Hindi or English, often in Latin script. Reply in the same language and keep replies short. Do all the work yourself.

## 0. Tools (build everything here, no outside engine)
The original product ships its own engine, HANDBOOK.md and SFX pack. Those files are NOT available. Rebuild the look yourself:
- Person cut-out and face track: the `effects` skill's `Tracker` (mediapipe selfie_segmenter + YuNet) from `$HOME/effects-skill/scripts/fx.py`. Clone it if needed: `git clone --depth 1 https://github.com/Vibha-Ramprakash/claude-video-effects $HOME/effects-skill && bash $HOME/effects-skill/scripts/setup.sh`. Save the masks and smoothed face track to an .npz once, then reuse them.
- Frames: Pillow (RAQM layout) + numpy + OpenCV, piped to ffmpeg (libx264 crf 18, yuv420p, AAC 192k, +faststart). The output is 1080x1920 at 30 fps.
- Fonts:
  - Latin text: Inter or Montserrat for the small words. The accent word uses InstrumentSerif-Italic or PlayfairDisplay-Italic from `$HOME/effects-skill/fonts`.
  - Gujarati text: download Anek Gujarati (variable font, set weight 700-800) from `raw.githubusercontent.com/google/fonts/main/ofl/anekgujarati/`. The original product does not support Gujarati, so this is our own addition.
- Word timings:
  - faster-whisper from Hugging Face is blocked by the proxy.
  - Instead, use sherpa-onnx with Whisper medium int8 (GitHub release `k2-fsa/sherpa-onnx` asr-models/sherpa-onnx-whisper-medium.tar.bz2).
  - Split the audio at `silencedetect` pauses and run each phrase separately.
  - Gujarati ASR is weak: try `hi` as well as `gu`, then write the captions yourself and tell the user to check them.
- Sound: there is no approved SFX pack. Synthesise the sounds with numpy/scipy: a soft charge, whoosh, click, tap, chime, typing ticks and shutter. Mix them under the voice, then bring the reel to -14 LUFS with `loudnorm`.

## 1. Before anything: two questions (ask, add nothing else)
1. **Theme**:
   - T1 Violet: the user's room graded dark with a violet glow. Abstract scenes sit on a violet gradient. Best for darker rooms, coaches, tech and finance.
   - T2 Lime: the same room darkened, with cream cards. Abstract scenes sit on lime fluted glass.
   - T3 Light Lime: a white wall with soft lime shades in the top corners, a white-lime ribbon, lime glitter text and dark cinematic photo cards with a lime edge. Needs a seated full figure on a bright wall.
   - Or the user's own brand colour: change only the accent colour and keep the light/dark logic. The user's brand lime is #D4F51A, on black #0C0C07.
2. **Which graphic elements** (codes below). Nothing goes in that the user did not pick. If they say "you choose", pick from this library.

Then check the clip against the framing table and say in one line what you will adapt.

## 2. Framing check
| Clip | Result |
|---|---|
| F1 seated, chest up, tripod | Best: card above the head, ribbon round the shoulders |
| F2 podcast with mic | Mic and chair stay in front of the graphics (part of the cut-out) |
| F3 close-up, face large | Ribbon exactly x1.6, fully behind. Cards bigger and lower, right behind the head. Never upscale the person. Show a still first |
| F4 full figure, walking in | The ribbon wraps the place, the card sits above like a title |
| F5 seated full figure, white wall | T3 Light Lime with elements L1-L9 |
| Walking or handheld | Only use these parts for abstract scenes, stabilised lightly |
| Horizontal 16:9 | Crop to 9:16 only if the person fills at least 45 % of the frame height, otherwise put it in a card |
| Two people or camera cuts | One speaker per scene; cover the cuts with abstract scenes |
| Light clothes on a light wall, backlight | Weak cut-out: use Violet and check the matte at 100 % |

## 3. Reel structure
The rhythm is **speaker, abstract, speaker, abstract, speaker**, about 10 s per block of thought.
- For longer clips, repeat the rhythm and change the layout every 3-4 s.
- Only the speaker's own words appear on screen, each on the word it is said.
- Nothing ever covers the face.

**Speaker scenes (1, 3, 5)**: one card C behind the head, plus extras X/P, plus text in front W.
- C1 Checklist card: rows tick on their words (for a list of things)
- C2 Steps card: icon rows joined by a line, each lights up on its word (for a process)
- C3 Funnel card: tiers fill one by one (for "A equals B")
- C4 Chart card: a rising line draws itself on the word (for a number or growth)
- X1: glass icon circles around the head with dotted links to the card
- X2: a cursor flies in and clicks a row or the chart top
- P1: a glass icon tile pops on the ribbon with a short shake
- P2: a big glowing check tile at the end of the thought

**Text in front (W)**: W2 goes in every scene.
- W1: the first words in a cream pill above the headline
- W2: the headline with ONE italic accent word; an underline draws itself under the accent
- W3: a line under the headline whose words appear one by one
- W4: navy icon circles with labels
- W5: two or three icons joined by arrows, a little flow

**Abstract scenes (2, 4)**: no person on screen, the voice keeps playing. Use one type plus W2. The first abstract scene is always A1 + A2.
- A1: two or three glass cards joined by a light beam, at different depths
- A2: a search bar that types the next spoken words letter by letter
- A3: small icon cards with the user's words, joined by an arrow
- A4: a big button the cursor clicks on its word, with ripple rings (for a call to action)
- A5: a glass funnel where icons flow into a glowing core (for "A leads to B")

**Light Lime set (T3 only)**: pick 3-5 of these, not all of them.
- L1: three dark cinematic photo cards land behind the head with a light sweep and a shake
- L2: an orbit ring of letters circling the head
- L3: a text block behind the head
- L4: a frosted glass name plate on the chest, with a hand-drawn arrow from the head
- L5: a hard cut to the face in a round mask, with half-round text and a typing search bar. Use it once per reel; it is a straight cut, held, with no zoom
- L6: three scattered 3D icons at different sizes and depths, not in a row
- L7: one platform tile per word at chest height (Reels, TikTok, Shorts...)
- L8: a black-glass editing timeline at lap level
- L9: a dark film strip behind light text

L8 and L9 are for video-editing topics only.

**Ribbon**: a glass spiral drawn in code, behind the speaker, never cut and never on the face.
- It hides behind the mic and the chair because they are part of the cut-out.
- Its ends leave the frame cleanly. It appears with the first words.
- Size: full figure gets the standard size; a close-up gets exactly x1.6, fully behind. Never any other size.
- A "torn" ribbon almost always means a hole in the cut-out: fix the mask first.

**Icons**: thin navy line icons on cream glass. The set: eye, cursor, cart, bulb, users, user, check, search, arrow, house, heart, mic, file, clock, wave, text, tag, box, key.

**Ready recipes**:
- K1 Violet seated:
  1. C1+X1+P2+W1+W2+W4
  2. A1+A2+A3+W2
  3. C2+X1+P1+P2+W2
  4. A1+A3+W1+W2+W3
  5. C1+X1+P2+W1+W2+W4
- K2 Lime podcast:
  1. C2+X1+P1+P2+W1+W2+W5
  2. A1+A2+A3+W2
  3. C4+X1+X2+P1+P2+W1+W2+W4
  4. A5+W2
  5. C3+X1+X2+P1+P2+W1+W2+W5
- K3 Lime walk-in (F4):
  1. C2+X1+P1+P2+W1+W2+W5
  2. A1+A2+W2
  3. C1+X1+X2+P1+P2+W1+W2+W5
  4. A5+W2
  5. C2+X1+P1+P2+W2+W5

## 4. Text system (every block, every time)
1. **One accent word**: 1-3 small words on top, then ONE big italic word, then the rest under it. Never two big words in one block.
2. **Tight spacing**: the small words sit on the big word's lowercase height. The gap is 0.35x the small size and the line pitch is 1.18.
3. **Not over tall letters**: never place small words above a capital or above l, d, f, k, h, t. The small words slide into the gaps.
4. **Tracking**: always negative, -2 to -4 %. No letter-spaced caps.
5. **Short accents bigger**: an accent of 4 letters or fewer is set larger (Violet). In Light Lime, pick a longer accent word.
6. **Head covers a third** of the big word: not touching from above, not sinking behind the head.
7. **Safe zone**: x 108-972, y 192-1728 on 1080x1920, also at the peak of a zoom.
8. **Only the speaker's words**: each appears on its word timing and stays while the thought lasts.

**Text motion**: words move in; they never just pop.
- Top words slide in from the left by 9.26 % of the width. Position takes 0.67 s, opacity 0.49 s.
- The accent and bottom line rise from 5.21 % of the height. Position takes 0.89 s, opacity 0.66 s.
- Easing: position cubic-bezier(.33,0,.10,1); opacity cubic-bezier(.33,.6,0,1).
- Motion blur: 8 sub-samples.
- Fast talkers (a word lasts about 0.5 s): run the same curves at half the duration, so every block settles before it leaves.

## 5. Camera & shakes
- The first frame is already close. Never punch in at the start.
- Opening move (0-0.9 s): a light zoom-out from about 135 % while the cards land.
- Key phrase: zoom in +15 % over about 1 s and hold. Zoom out with the next scene.
- The zoom centre follows the head (head track from the matte).
- Motion blur: 16 sub-samples on every zoom, never across a hard cut.
- Shakes only on things that land (cards, tiles), and never closer than 1 s apart.
- Violet also shakes the full frame on the 4 approved cuts:
  - card lands: horizontal shake
  - speaker to abstract: hard RGB-split prism
  - abstract to speaker: vertical shake
  - final click: a small shake
- Light Lime: only the cards shake.

## 6. Sound map (place under the voice, -14 LUFS)
| Moment | Sound | Level |
|---|---|---|
| Start of the reel | Soft charge | -8 dB |
| Cut into an abstract scene | Charge with flicker | -10 dB |
| Back to the speaker | Smooth whoosh | -10 dB |
| Pill (W1) | Camera shutter | -10 dB |
| Accent word | Big click | -12 dB |
| Card rows | Soft taps | -16 dB |
| Icon or tile | Click | -14 dB |
| Check tile | Chime | -12 dB |
| Search bar | Phone typing, only while it types | -15 dB |
| Button | Double click + select | |
| End of the reel | Old shutter | |

If the user asks for background music, make a beat and duck it under the voice with a sidechain.

## 7. Infographics rules
- **Must be**: universal (works for any topic), behind the person and partly hidden by the head and shoulders, readable (light text on a light wall gets a dark backing).
- **Never**: bubbles in the accent colour, iOS stickers, random dot networks, arrows going up, simple line charts as decoration, or two identical elements (two timelines, two icon rows).
- If the user gives a picture or asset, animate it and never redraw it.
- If the user wants something outside the library, suggest the 3-prompt route in ChatGPT or Gemini, then animate the result:
  1. Three concepts as one triptych image of the user's frame, in black frosted glass with white neon edges: 'Bento 3D', 'Orbit system', 'Layered stack'.
  2. A motion spec with numbers.
  3. The panels in flat front view on a transparent background, with no words.

## 8. Workflow
1. Ask the two questions, check the framing, get the word timings.
2. Write `plan.json` with the five scenes and their element codes, mapped to word times.
3. Render **one still per scene** and send it. Fix one thing per message and keep everything else exactly as it is. Once the user approves a detail, keep it in every scene.
4. Tick this checklist on every still:
   - fonts are right (zoom in on the accent word)
   - one accent word per block
   - small words tight and not over tall letters
   - negative tracking
   - the head covers a third of the big word
   - nothing on the face, everything inside the safe zone
   - only the speaker's words, on their words
   - cards behind the text, photos not merging with the wall
   - ribbon behind and the right size
   - no duplicated elements
   - close start with a key-phrase zoom
5. Render the full reel (one render at a time), then send the MP4 with SendUserFile. Remind the user in one line to watch it before posting.

## 9. The user's standard extras (from past reels)
- **CTA end card** (Gujarati): "આ આખું Editing ૧ ક્લિક માં Ai થી થયેલ છે — Ai થી Editing શીખવા માટે AI Video Editing Course માં Enrol કરો", plus a phone pill with **8460372867**.
- **Raw vs AI Edit comparison**:
  - White background, headline "Ai Video Editing Course" with "Registration Start" in a lime box.
  - A small "Raw Video" card on the left and a big "AI Edit" card on the right with a lime label. Both cards have rounded corners and a soft shadow.
  - At the bottom: "For Registration Contact On :-" and a black pill with the number in lime.
  - Audio comes from the AI edit. When the raw clip ends, hold its last frame.

## Rules
- Never cover the face. Never upscale the person. Zoom never goes past 2x.
- Use only the user's own words and numbers, and ask for the real numbers for any chart.
- No logos, mascots or real people in new graphics; real people appear only in the user's own clips.
- Be honest that this is a rebuild of the style without the original engine. Show stills before the final render.