---
name: prime-editing-master
description: The user's complete video-editing brain in one skill. It holds their house style (Prime Growth 360 brand, lime #D4F51A, Gujarati captions with one keyword, CTA 8460372867), all 30 numbered reel styles (Green Motion, Ribbon, Lime caption, 100 talking-head recipes, effects, documentary), the lessons from past chats, 34 Gujarati fonts and a tested FFmpeg render engine. Use for any request to edit a video or reel ("video edit karo", "reel banavo", "style 5", "lime caption", "add B-roll", "subtitles", "green reel", "ribbon style"), to choose a style, or to set up a new computer for editing.
---

# Prime Editing Master

Everything the user has taught Claude about editing, in one place, so that a new computer or a new chat does not start from zero.

`S` means this skill's folder (the folder holding this file).

The user writes Gujarati, Hindi or English, often in Latin script. Reply the same way, keep it short, and do all the work yourself. Never ask the user to run commands.

## Step 0: always read the house style first
Read `references/style-dna.md` before any edit. It holds:
- brand colours, fonts and the CTA phone number;
- the never-break rules;
- rhythm, caption, camera and sound rules;
- the lessons from past chats, which save hours;
- a "which style when" picker.

## Step 1: pick the route

| The user wants | Route |
|---|---|
| A quick, reliable reel with captions, hook, B-roll, music and SFX | **A. Engine** |
| A numbered style ("style 12"), or a named look (Ribbon, Green Motion, Cover Story, effects…) | **B. Style recipe** |
| Only subtitles or a transcript | `references/originals/gujarati-hindi-transcribe.md` (Gujarati/Hindi) or `reel-subtitles-english.md` |
| A Gujarati font or text look | `fonts-kit/FONTS.md` |
| Setting up a new computer | `references/new-computer.md` |

When unsure, use **A** first: it is tested and does not fail silently. Offer a richer style from **B** after.

### A. Engine (tested, error-checked)
Follow `references/engine-workflow.md` exactly:
1. `doctor`
2. `words`
3. Write `plan.json`.
4. `check`
5. `render`, which runs QA automatically.
6. Look at the contact sheet.
7. Caption fixes with `rerender`.

Engine looks and how they map to the user's styles:
| Engine style | The user's look |
|---|---|
| `lime` | Noto Gujarati Black lime-keyword caption (#E7ED8C) |
| `green` | Green Motion, simplified: green keyword, progress bar, flash on cut |
| `ribbon` | Ribbon, simplified: lime pill hook, accent words |

### B. Style recipe (full custom build)
1. Open `references/originals/my-reel-styles.md`, the 30-style menu. Find the number. It names the recipe file and its settings.
2. Open that recipe in `references/originals/` and follow it:
   - Styles 1-2: `green-motion-reel.md`
   - Styles 3-5: `ribbon-reels-style.md`
   - Styles 6-7: `gujarati-reel-maker.md`
   - Style 8: `premium-video-editor.md`
   - Styles 9-24: `talking-head-studio.md` + `talking-head-100-styles.md` + `reel-subtitles-english.md`
   - Styles 25-30: `effects.md`
   - Lime caption: `noto-gujarati-black-lime-caption.md`
   - B-roll: `auto-broll-reel.md`
3. Apply the house style from `style-dna.md` on top. A recipe's own value wins where they differ.
4. Before the full render, send one still per scene. Fix one thing per message.

The engine's own fonts are in `engine/assets/fonts`. The 34 Gujarati fonts and `gujfont.py` are in `fonts-kit/`.

## Saving new knowledge
When the user approves a new look ("save this as style 31", "always do X"):
1. Add one row to the menu in `references/originals/my-reel-styles.md`, or one rule to `references/style-dna.md`.
2. Tell the user to download the updated skill folder as a zip and upload it again at claude.ai → Settings → Capabilities → Skills. That is how every computer gets the change.

## Honest limits
- Gujarati transcription by Whisper needs a spelling check.
- Style recipes are rebuilt in code, not the original paid templates.
- A low-resolution source stays soft after upscaling.
- Never claim a render is finished without seeing the QA result.
