# Noto Sans Gujarati Black - lime keyword caption

Reverse-engineered from reference reel frames (Gujarati doctor reel). The exact original font is unknown; glyph aspect ratios match **Noto Sans Gujarati Black squeezed to 70-76% width**, so this is an approximation. Say so if the user asks.

## Fonts
- Gujarati: `NotoSansGujarati-Black.ttf` (also bundled in the `gujarati-font-styles` skill, `fonts/`).
- English / Latin words (e.g. BODY): `Anton-Regular.ttf` (OFL). Noto Gujarati has no Latin glyphs. If Anton is missing, ask the user for it or use Archivo Black.

## Look (1080x1920 canvas)
| Part | Value |
|---|---|
| White words | `#FFFFFF`, black outline 3 px, shadow 7 px down, blur 8, alpha 0.6 |
| ONE keyword per line | **`#E7ED8C`** (ASS `&H8CEDE7&`), outline 1 px only |
| Gujarati size / squeeze | 158 px, horizontal scale 0.76, +1 px fill thickening |
| Latin (Anton) | 150 px, stretch 1.10 |
| Position | baseline y~1502 (78% down), centred, max 2 lines, word gap ~22 px |

Colour source: median of keyword pixels in two references = (231,237,140) and (230,237,141).

## Use
### ASS / ffmpeg
Add `WrapStyle: 2` to `[Script Info]` (no wrapping), then:
`Style: Lime,Noto Sans Gujarati Black,200,&H00FFFFFF,&H00FFFFFF,&H00000000,&H99000000,0,0,0,0,76,100,0,0,1,3,5,2,40,40,350,1`
Keyword: `{\c&H8CEDE7&}શબ્દ{\c&HFFFFFF&}`. ASS Size 200 is roughly PIL size 158. Burn in with `subtitles=subs.ass:fontsdir=<fonts folder>`. ASS has no Latin font here: switch per word with `{\fnAnton\fscx110\fs190}BODY{\fnNoto Sans Gujarati Black\fscx76\fs200}`.

### CSS / Remotion
```css
.run{display:inline-block;font-family:'NGBlack';font-size:158px;transform:scaleX(.76);
  -webkit-text-stroke:4px #000;paint-order:stroke fill;text-shadow:0 7px 8px rgba(0,0,0,.6)}
.k{color:#E7ED8C;-webkit-text-stroke:1px #000}
.latin{font-family:'AntonLC';font-size:150px;transform:scaleX(1.1)}
```
Container: `display:flex;justify-content:center;align-items:flex-end;gap:22px;white-space:nowrap;line-height:1.2`.

### PIL (preview frames)
Render each run with `ImageFont.truetype(path, size, layout_engine=ImageFont.Layout.RAQM)` (needed for Gujarati conjuncts), resize the mask horizontally by the squeeze, dilate 1 px, then outline (dilate by 3 px, black), shadow (shift down 7 px, Gaussian blur 8, alpha 0.6), then fill. Align glyph bottoms to the baseline.

## Rules
- Never add letter spacing to Gujarati (detaches matras).
- One lime keyword per line, never the whole line.
- Keep the caption above the bottom ~400 px UI zone only if the platform needs it; the reference sits at 78% height.
- Always preview over a real frame and compare with the reference crop; tune size and squeeze by eye.
- If the user names the real font, swap the file and re-tune size and squeeze.