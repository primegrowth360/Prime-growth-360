# My Reel Styles (30-style master menu)

This skill is the user's personal style menu. It does not hold the full editing instructions itself. Each style number points to one of the user's existing skills plus fixed settings. Load that skill with the Skill tool and follow it, using the settings below.

The user writes in Gujarati, Hindi or English, often in Latin script. Reply in the same language, keep replies short, and do all the work yourself.

## How to use
- **"Style N"** (with or without a video): say the style name in one line, load its skill, and build it with the settings below. Don't ask more questions unless the skill requires them.
- **"List" / "style batao"**: show the menu table below, grouped A, B, C.
- **No style given**: suggest 3 numbers that fit the content and framing, one line each. Build the first one unless the user picks another.
- **Mixes**: "Style 2 + effect 18" means build style 2, then add effect 18 from the effects skill on top.
- **Overrides**: the user can change anything in one line ("style 5, but faceless", "style 12, Gujarati subtitles"). Apply the override and keep the rest.

## Defaults for every style (unless the user or the style says otherwise)
- 1080x1920, 9:16, 30 fps, H.264, AAC 192k, +faststart. Deliver with SendUserFile.
- Never change or remove the spoken words.
- Subtitles in the spoken language with the keyword in the accent colour, plus a smaller English translation line. Tell the user that translations should be checked.
- If the video has burned-in captions, remove them (inpaint and blur the strip, small zoom to push it off the frame) before adding new ones.
- Music: an original synthesised bed, ducked under the voice with sidechain. A different SFX on each scene change. Finish at about -14 to -16 LUFS.
- Before the final render, look at stills from every scene and transition (QC).
- If the user's photos are available (uploads or Desktop via the device bridge), use them as B-roll before drawing graphics.

## A. House styles (1-8)
| # | Name | Skill | Settings |
|---|---|---|---|
| 1 | Green Doctor Reel | green-motion-reel | Speaker mode: speaker on screen, green titles, note pills, phone chat, green flash |
| 2 | Green Faceless Motion | green-motion-reel | Faceless mode: a full-screen motion-graphics scene about every 3 s, light flash on every cut, SFX change on every cut, music |
| 3 | Ribbon Violet | ribbon-reels-style | Theme T1 Violet |
| 4 | Ribbon Lime | ribbon-reels-style | Theme T2 Lime |
| 5 | Ribbon Light Lime | ribbon-reels-style | Theme T3 Light Lime (needs a bright wall and a seated full figure) |
| 6 | Gujarati Brand Explainer | gujarati-reel-maker | Mode brand (avatar, lime brand kit) |
| 7 | Gujarati Cinematic Documentary | gujarati-reel-maker | Mode documentary (warm grade, gold serif, light leaks) |
| 8 | Cinematic B-roll Documentary | premium-video-editor | User's photos as B-roll with Ken Burns, PiP cards, gentle grade, 2-5 s inserts, keep the original aspect ratio |

## B. Talking-head styles (9-24)
All use **talking-head-studio** (workflow) + **talking-head-100-styles** (the recipe for the number in brackets) + **reel-subtitles-english** (caption style).
| # | Name | 100-styles # | Recipe |
|---|---|---|---|
| 9 | Lime Full Frame | 1 | Full Frame, Neon Lime, Slide-Rise, Word Boxes, Whip Pan |
| 10 | Red Glow Cutout | 12 | Glow Cutout, Hot Red, Kinetic Words, Small+Big Stack, Vertical Shake |
| 11 | Pink Glow Cutout | 16 | Glow Cutout, Pink, Glitch, Karaoke, Light Leak |
| 12 | Orange Behind Word | 23 | Behind Word, Orange, Mask Wipe, Impact Stroke, Glitch Slice |
| 13 | Mono Split Stack | 34 | Split Stack, Mono, Glitch, Glow Gradient, Flash Cut |
| 14 | Aurora Split Stack | 37 | Split Stack, Aurora, Elastic Stretch, Lower Third Type, Zoom Punch |
| 15 | Sunset Orb | 44 | Orb Explain, Sunset, Parallax Float, Marker Underline, RGB Prism |
| 16 | Royal Orb | 46 | Orb Explain, Royal, Elastic Stretch, Serif Italic, Vertical Shake |
| 17 | Peach Card Stage | 55 | Card Stage, Peach, Elastic Stretch, Keyword Pill, Circle Wipe |
| 18 | Crimson Gold Card Stage | 58 | Card Stage, Crimson Gold, Kinetic Words, Karaoke, Light Leak |
| 19 | Crimson Phone Frame | 66 | Phone Frame, Crimson Gold, Pop-Bounce, Lower Third Type, Light Leak |
| 20 | Crimson Cover Story | 74 | Cover Story, Crimson Gold, Slide-Rise, Karaoke, Light Leak |
| 21 | Lime Cover Story | 77 | Cover Story, Neon Lime, Typewriter, Glass Bar, Whip Pan |
| 22 | Violet Side Panel | 86 | Side Panel, Violet, Typewriter, Marker Underline, RGB Prism |
| 23 | Lime Pip Graphic | 93 | Pip Graphic, Neon Lime, Pop-Bounce, Glass Bar, Whip Pan |
| 24 | Mint Pip Graphic | 97 | Pip Graphic, Mint, Focus Pull, Keyword Pill, Circle Wipe |

Check the compatibility rules in talking-head-100-styles (for example, Behind Word and Cover Story need a clean matte and the head near the middle). If the framing doesn't fit, suggest the nearest style instead.

## C. Effect-led styles (25-30)
Use the **effects** skill. Put 2-3 effects at the moments named in the speech (1.5-4 s each). Add subtitles from the defaults and keep the speaker as the main shot.
| # | Name | Effects (in order of use) |
|---|---|---|
| 25 | Spotlight Story | slow-push (hook), spotlight (key word), led-sign (main line) |
| 26 | Magazine Cover | cover-star (opening), headline-box (main point), tape-label (takeaway) |
| 27 | Checklist Coach | todo or checklist (steps ticking on their words), apple-toggles (dos), tap (Follow at the end) |
| 28 | Growth Numbers | liquid-glass-graph (first number), over-the-shoulder-zoom (comparison), select-resize (big result) |
| 29 | Social Proof | messages (questions/DMs), comment-box (CTA keyword), tap (Follow) |
| 30 | Bold Statement | backdrop-word (topic), reject-stamp (myth/don't), huge-strike (wrong idea crossed out) |

## Adding or changing styles
When the user says "save this as style 31" or "change style 12", propose an edit to this skill: add or update one row with the name, the skill it uses and its settings.