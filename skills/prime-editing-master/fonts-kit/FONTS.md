# Gujarati font styles

Everything sits next to this SKILL.md (call that folder `SKILL_DIR`):

| Path | What |
|---|---|
| `fonts/` | 34 Gujarati .ttf files, each test-rendered for correct conjuncts |
| `data/fonts.json` | Catalog: file, ASS full name, weight, status, category, mood, note |
| `data/styles.json` | 14 style presets at 1080x1920 (9:16) |
| `scripts/gujfont.py` | List fonts/styles, print ASS style lines, render previews |
| `style-presets.png` | Picture of all 14 presets |

Run: `python "SKILL_DIR/scripts/gujfont.py" <command>` — needs **ffmpeg** (with libass) on PATH, no Python packages. It renders with HarfBuzz shaping, the same engine that burns subtitles, so previews match the final video.

## 1. Choose a font

| Job | Font |
|---|---|
| Subtitles (default) | Noto Sans Gujarati Bold / ExtraBold |
| Subtitles on a box, UI cards, lower thirds | Hind Vadodara SemiBold / Bold |
| Big hook text | Noto Sans Gujarati Black, Baloo Bhai 2 Bold |
| Festive / celebration | Mogra, Surat Unicode, VADODARA Unicode (short words) |
| Emotional quote / cinematic | AMDAVAD Unicode, BHUJ Unicode, VIJAYA Unicode |
| Documentary / news / heritage | Ekatra Bold, RAJKOT Unicode, Rekha, Padmaa Bold, Aakar |
| Playful / handwritten | Farsan |
| Premium minimal | Noto Sans Gujarati Light / ExtraLight |

`gujfont.py list` prints all fonts with moods. Status `caution`: Shrikhand (preview first) and Samyak Gujarati (glyphs are tiny — use ~170% size).

**Do not use** Mukta Vaani, Rasa, Saraswati, Kumar One, Avantika or Gopika if the user has them: they break Gujarati conjuncts or are legacy non-Unicode fonts.

**Mixed Gujarati + English:** Noto Sans Gujarati and Lohit have no Latin letters. For English words pick a font with Latin (Hind Vadodara, Baloo Bhai 2, Ekatra, Rajkot, AMDAVAD) or switch font for that word: `{\fnHind Vadodara Bold}AI{\fnNoto Sans Gujarati Bold}`.

## 2. Choose a style preset

`gujfont.py styles` lists: `bold-subtitle`, `box-subtitle`, `yellow-keyword`, `hook-title`, `friendly-hook`, `festive-title`, `ornamental-poster`, `calligraphy-quote`, `documentary-title`, `news-lower-third`, `traditional-print`, `playful-hand`, `minimal-premium`, `soft-handwriting`.

Subtitles for speech, `hook-title` for the first 3 seconds, `yellow-keyword` for the one important word, `calligraphy-quote` / `minimal-premium` for slow emotional beats, `festive-title` for festivals. Use at most two Gujarati fonts per video.

## 3. Apply it

### ASS subtitles / ffmpeg burn-in
1. `gujfont.py ass --style bold-subtitle` → paste the `Style:` line into the `.ass` `[V4+ Styles]` (header `PlayResX: 1080`, `PlayResY: 1920`). Optional `--size N`, `--font FILE`.
2. Burn in, pointing libass at the bundled fonts (`gujfont.py fontsdir` prints the path; escape the Windows drive colon):
   `ffmpeg -i in.mp4 -vf "subtitles=subs.ass:fontsdir='C\:/path/to/fonts'" -c:a copy out.mp4`
3. Keyword colour inside a line: `{\c&H00D4FF&}શબ્દ{\c&HFFFFFF&}` (ASS colours are BGR).

### HTML / CSS / Remotion
```css
@font-face { font-family: "Noto Sans Gujarati"; src: url("fonts/NotoSansGujarati-Bold.ttf"); font-weight: 700; }
.sub { font-family: "Noto Sans Gujarati", sans-serif; font-weight: 700; font-size: 72px; color: #fff;
       text-shadow: 0 0 6px #000, 0 3px 0 #000; line-height: 1.35; }
```
Copy the .ttf into the project (Remotion: `public/fonts/` + `loadFont`). Preset `size` = px at 1080 wide, `outline` = stroke width, `primary` = colour.

## 4. Preview (always before final export)

Write previews to the user's project or a temp folder, never into SKILL_DIR.

| Goal | Command |
|---|---|
| User's line in every font (9 per page) | `sheet --text "તમારું લખાણ" --out <dir>` |
| One styled frame | `style --style hook-title --text "..." --out f.png` |
| Over a real video frame | `style --style bold-subtitle --text "..." --bg frame.png --out f.png` |
| Every preset, same text | `styles-sheet --text "..." --out <dir>` |

Grab a frame: `ffmpeg -ss 2 -i clip.mp4 -frames:v 1 -update 1 frame.png`. Multi-line text: use `\n`.

Open each PNG and look: reject any font showing dotted circles (◌), a visible halant (્) inside words like શ્રેષ્ઠ / ક્ષેત્ર, or boxes. Then recommend one font + preset with a short reason.

## Gujarati typography rules
- **Never add letter spacing** (ASS `Spacing`, CSS `letter-spacing`): it detaches matras and shows dotted circles.
- Never fake bold on a Regular file; use the real Bold/Black file.
- Subtitle lines ~24 Gujarati characters, max 2 lines; break between words, never inside a conjunct.
- Extra line height for below-baseline matras (ુ ૂ ્ર): CSS `line-height: 1.35`.
- 9:16 safe zone: keep text clear of the top ~250 px and bottom ~400 px.
- Text must be Unicode Gujarati (U+0A80–U+0AFF); ask for Unicode if it arrives garbled.

Fonts are under their own licences (most are SIL Open Font License); check before commercial redistribution.
