# 100 Talking Head Styles

A style is a recipe: Layout family + Palette + Motion + Caption + Transition + Sound. Use together with `talking-head-studio` (the workflow) and `reel-subtitles-english` (the caption styles C1-C10).

## How to pick
- User gives a number 1-100: compute the recipe with the formula below, say its name in one line, and build it.
- User gives a vibe or niche: pick 3 matching numbers, describe them in one line each, and build the first unless they choose another.
- User asks for the list or a catalogue: compute all 100 rows with the formula and print a table: number, name, layout, palette, motion, caption, transition.
- "Surprise me": pick a number that fits the framing and niche.

## Formula
For style N (1-100): `f = ceil(N/10)` (layout family 1-10), `k = ((N-1) mod 10) + 1` (variant 1-10).
- Layout = L(f)
- Palette = P(((f-1)*2 + k - 1) mod 20 + 1)
- Motion = M(((k + f - 2) mod 10) + 1)
- Caption = C(((3*k + f) mod 10) + 1)
- Transition = T(((k + 2*f - 2) mod 10) + 1)
- Name: `<Layout name> - <Palette name>`

Inside one family all 10 palettes, motions, captions and transitions are different, so no two styles match.

## Palettes (background / accent / second accent)
1 Neon Lime: #0C0C07 / #D4F51A / #F6FFC0
2 Violet: #0B0716 / #8B5CF6 / #D8C8FF
3 Electric Blue: #050B1A / #2F7BFF / #A8CCFF
4 Hot Red: #0D0507 / #FF3B4E / #FFB4BB
5 Mint: #06100D / #2EE6A6 / #B8FFE6
6 Gold: #0E0A03 / #FFC83D / #FFE9A8
7 Orange: #0F0803 / #FF7A1A / #FFD0A8
8 Pink: #12040C / #FF4FA3 / #FFC2E0
9 Cyan: #031013 / #22D3EE / #B5F3FF
10 Mono: #0A0A0A / #FFFFFF / #9A9A9A
11 Cream Navy (light): #F6F0E2 / #1C2654 / #E3D8BC
12 Sunset: #1A0A0A / #FF5E62 to #FF9966 / #FFE0CC
13 Aurora: #04120F / #00F5A0 to #00D9F5 / #C8FFF1
14 Royal: #0A1128 / #C9A227 / #F1E2A6
15 Peach: #2B1B17 / #FFB4A2 / #FFE5DC
16 Forest: #07130A / #5BD66B / #C7F5CC
17 Ice: #08121A / #BFE9FF / #FFFFFF
18 Crimson Gold: #12030A / #B3001B + #FFD24A / #FFE9A8
19 Duotone: #08040F / #FF2BD6 + #00E5FF / #FFFFFF
20 Terracotta (light): #F4F1DE / #E07A5F / #3D405B

Light palettes (11, 20): grade the background lighter instead of darker, use dark text, and check the matte edge extra carefully.

## Layout families
L1 Full Frame: full-bleed speaker, glass card beside the head, caption pill at the lower third, key-word zoom.
L2 Glow Cutout: cut-out on a dark gradient, accent glow around the person, big headline above (small words, one big accent word).
L3 Behind-Head Word: giant outlined or filled word behind the head, the head overlaps a third of it.
L4 Split Stack: top 50 % graphic or infographic, bottom 50 % speaker, lime divider line that wipes in.
L5 Orb Explain: face in a circle (about 560 px) with a rotating dashed ring, big graphic above it.
L6 Card Stage: one large infographic card (checklist, steps or chart) behind the head, rows light up on their words.
L7 Phone Frame: the whole scene sits inside a rounded phone outline, headline in the top half, speaker in the bottom half.
L8 Cover Story: magazine cover look, masthead behind the head, issue line, 2-3 cover lines.
L9 Side Panel: speaker takes 60 % of the width, a vertical list or timeline fills the side, with numbers.
L10 Picture-in-Graphic: abstract animated background (grid, fluted glass or gradient mesh), the speaker small in a rounded card.

Family names (for the style name): 1 Full Frame, 2 Glow Cutout, 3 Behind Word, 4 Split Stack, 5 Orb Explain, 6 Card Stage, 7 Phone Frame, 8 Cover Story, 9 Side Panel, 10 Pip Graphic.

## Motions
M1 Slide-Rise: slide from left, accent rises (the studio default timing).
M2 Pop-Bounce: back-ease overshoot scale 0 to 1.
M3 Kinetic Words: each word drops in on its spoken time.
M4 Typewriter: letters appear with a caret.
M5 Mask Wipe: text reveals through a moving mask.
M6 Focus Pull: blur-in from 24 px to sharp.
M7 Glitch: RGB split flicker 0.2 s then settle.
M8 Parallax Float: layers drift at different speeds, 8-20 px.
M9 Flip Card: cards rotate in on the Y axis.
M10 Elastic Stretch: scale-X overshoot with a settle.

## Captions (English subtitles, full specs in `reel-subtitles-english`)
C1 Karaoke, C2 Keyword Pill, C3 Impact Stroke, C4 Serif Italic, C5 Word Boxes, C6 Lower Third Type, C7 Glow Gradient, C8 Marker Underline, C9 Small+Big Stack, C10 Glass Bar.

## Transitions
T1 Flash Cut: 3-frame white flash plus 6 % zoom bump.
T2 Whip Pan: horizontal motion blur slide, 0.2 s.
T3 RGB Prism: red and blue channels split 26 px then merge.
T4 Zoom Punch: scale 1.12 to 1.0 with ease out.
T5 Vertical Shake: 22 px sine shake decaying in 0.25 s.
T6 Circle Wipe: expanding circle mask to the next scene.
T7 Slide Push: next scene pushes the old one out.
T8 Glitch Slice: horizontal slice offsets for 4-5 frames.
T9 Light Leak: warm gradient sweep across the cut.
T10 Blur Morph: both scenes blur and cross-dissolve over 0.25 s.

## Sound pack (same for all, tuned by palette)
Warm palettes (4, 6, 7, 12, 14, 15, 18, 20): softer chime plus warm pad. Cool palettes: crisp clicks and a brighter pluck. Beat 118-128 BPM for hype styles (even-numbered variants), 100-108 BPM for calm ones (odd-numbered).

## Compatibility rules
- L3 and L8 need a clean matte and the head near the middle: check it in a still before the render.
- L5 and L7 work for any framing. L4 and L9 need the speaker's head in the upper half.
- Close-up framing: keep graphics behind the head and keep them big. Do not shrink the person below their natural size.
- Light palettes with L3 or L8 only on a bright, clean background clip.
- Never mix two styles in one reel unless the user asks. One style, 3-4 layout changes inside it (use that family's layout plus the neighbouring families' sub-scenes if the clip is long).