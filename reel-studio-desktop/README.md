# Prime Reel Studio (Desktop App)

Raw talking-head video upload karo → 1 click ma edited 9:16 reel:
Gujarati/Hindi/English captions, ek keyword highlight, silence cut, B-roll, punch-in zoom,
background music ane sound effects.

## 3 styles (tamari skills mathi)

| Style | Look |
|---|---|
| **Lime Caption** | Noto Sans Gujarati Black (76% squeeze), white text, ek `#E7ED8C` lime keyword, 78% niche |
| **Green Motion Reel** | Green `#8BF34A` keyword subtitles, upar green progress bar, B-roll cut par white flash, lo-fi music |
| **Ribbon Reels (Lime)** | Nana shabdo upar, ek motu italic accent word `#D4F51A` lime ma, underline draw thay, slide-in motion |

## Kevi rite chale che

1. **Video check** ane audio kadhvo (FFmpeg app ni andar j che, alag install nahi).
2. **Transcription**: ElevenLabs Scribe (Gujarati mate best), OpenAI Whisper, athva tamari potani `.srt` file.
3. **Silence kapvi**: pauses kadhi nakhe, audio-video sync rahe (audio frames = video frames).
4. **AI edit plan (Claude)**: captions na tukda, darek ma ek keyword, B-roll kya ane shu shodhvu, zoom kya, hook title, music mood.
   Anthropic key na hoy to simple rules thi plan bane che, app atakti nathi.
5. **B-roll**: pehla tamara B-roll folder mathi (file na naam thi match), pachhi Pexels, pachhi Pixabay. Na male to skip.
6. **Render**: 1080×1920, 30fps, H.264, -14 LUFS audio. Music ane SFX app ma j banavela che (copyright free).
7. **Captions sudharo**: result ma darek caption edit karo (`*keyword*` star ma), "Pharithi render".

## API keys (⚙ Settings)

| Key | Shena mate | Jaruri? |
|---|---|---|
| Anthropic (Claude) | Smart edit plan + B-roll pasandgi | Bhalaman |
| ElevenLabs | Gujarati/Hindi transcription | SRT na hoy to |
| OpenAI | Whisper transcription | Optional |
| Pexels / Pixabay | Free stock B-roll | B-roll mate (athva tamaro folder) |

Keys aa computer par encrypted save thay che (Windows/Mac). Keys vagar pan SRT file + B-roll folder thi aakhi reel bane che.

## Developer

```bash
npm install
npm start            # app kholo
npm test             # unit tests
npm run test:e2e     # sachi FFmpeg renders (3 styles) + Electron UI test (Playwright hoy to)
npm run dist:win     # Windows installer (.exe) — Windows par chalavo
npm run dist:mac     # Mac .dmg — Mac par chalavo
```

GitHub Actions (`.github/workflows/reel-studio-build.yml`) darek push par Windows, Mac ane Linux par
tests chalave ane installers banave. Actions tab → latest run → Artifacts mathi download karo.

**Note:** installers code-signed nathi. Windows par "Windows protected your PC" aave to
*More info → Run anyway*. Mac par pehli vaar right-click → *Open*.

## Files

```
src/main.js              Electron window, settings, IPC
src/preload.js           UI <-> app bridge
src/renderer/            UI (HTML/CSS/JS)
src/pipeline/            video engine
  index.js               job: probe → transcribe → silence → plan → B-roll → render
  transcribe.js          ElevenLabs / OpenAI / SRT
  plan.js                Claude edit plan (structured JSON) + rule-based fallback
  captions.js            .ass captions per style (Gujarati/Hindi/Latin fonts)
  render.js              FFmpeg filter graphs
  broll.js               local folder / Pexels / Pixabay
  sounds.js              synthesised SFX + music loops
  styles.js              3 styles
assets/fonts/            OFL fonts (Noto Sans Gujarati, Hind, Hind Vadodara, Anton, Poppins, Playfair Display)
```

## Hal ni limits (next version)

- Speaker cut-out (text maatha pachhal), ribbon graphic, cards ane 51 effects hal nathi; aa version captions, B-roll, zoom, flash, music, SFX kare che.
- Offline transcription (internet vagar) hal nathi; SRT import vaparo.
- Bija 27 styles pachhi umerashe; `src/pipeline/styles.js` ma navo style umeravo saral che.
