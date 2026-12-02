# Reverse-Engineering Report: "Luxury Macro Storyboard" Reel Style

**Reference:** AI-studio beauty reel ("Prompt. Polish. Perfect."). 10.10 s, 720×1280 (9:16), 30 fps, AAC 44.1 kHz.
**Measured with:** frame-difference cut detection on the video window only (the lower panel is static), audio onset and autocorrelation analysis, and spectrum split.
**Goal:** reproduce the *editing language*, not the brand. The original studio's name, logo, nail content and wording are **not** reused.

---

## 0. The core idea in one line

> **A 20-shot "process to hero" micro-story, one shot per beat, in a crisp video window floating over a blurred copy of itself, with a static "storyboard proof" panel underneath that shows the whole shot list and a serif wordmark.**

The format sells *craft* rather than the product: the viewer sees the beautiful result **and** the 20-step plan that produced it. That is why it works for any brand.

---

## 1. Visual effects

| Element | What it is | How to rebuild |
|---|---|---|
| **Split layout** | Top ~9% black logo strip, **video window y = 7%–48%** (full width, 16:10-ish), **panel y = 48%–100%** | Fixed template; only the window content changes |
| **Mirrored blur background** | The whole canvas behind the window and panel is the *same shot*, scaled to fill, **blurred about 40 px and darkened to about 35–45%**. Every cut recolours the whole frame | In editing: duplicate the clip, scale to fill, Gaussian blur 40–60, exposure −1.5 EV, under the crisp window |
| **Palette** | Deep burgundy `#5A0F2A`, wine `#8A1538`, magenta `#D6246E`, hot pink highlight `#FF4F9A`, near-black `#0E0709`, skin/nude neutrals. **One** contrast shot in violet/UV `#6B4BFF` (shot 12) | Grade every shot toward this; keep exactly one off-palette "accent" shot in the middle |
| **Lighting** | Low-key, single soft key from top-left, strong specular highlights, black falloff | Rim light plus large softbox reflections on glossy surfaces |
| **Surfaces** | Glossy lacquer, liquid gloss, chrome hairlines, knitted wool (soft texture against gloss) | Always pair *one glossy* with *one soft* texture in frame |
| **Lens** | Extreme macro (≈100 mm macro look), very shallow DOF, creamy bokeh | DOF blur on everything except a thin focal plane |
| **Grade** | Crushed blacks, lifted magenta in shadows, rich saturated midtones, soft highlight roll-off, fine grain | S-curve, shadows +magenta, highlights neutral, grain 3–5% |

## 2. Animation techniques

* **AI image to AI video:** each shot is a still keyframe (GPT Image) animated with an image-to-video model (Seedance), about 0.5 s per shot.
* **Micro-motion only:** a drip falls, a brush pulls a line, a file moves 1 cm, dust sparkles. Nothing big moves; the *camera* moves.
* **Particles:** dust or sparkle bursts on "action" shots (drill, shot 02), lit as specular points.
* **Liquid gloss:** a viscous ribbon or droplet stretching (shot 05), the "texture money shot".
* **Line drawing:** a thin glossy line being painted on (shots 08–09), the "precision" beat.

## 3. Camera movements

| Move | Where | Speed |
|---|---|---|
| Slow push-in (5–8%) | most macro shots | over 0.5 s |
| Lateral slide | tool shots 03–04, line art 08 | ≈ 3% frame width per 0.5 s |
| **Zoom-out reveal** | 4.27 → 4.50 s (macro nail to hand-in-sweater) | fast, eased, with motion blur |
| **Punch-in to extreme macro** | 8.13 → 8.50 s (hand to one nail to dark) | fast in, then cut on black |
| Slight orbit / parallax | hand reveal 16, dynamic 19 | 2–4° |
| Hold / breathe | final hero 9.5 → 10.1 s | ≈ 2% drift |

Speed ramping is implicit. Shots start slightly fast and ease out, so each 0.5 s shot "lands" (ease-out cubic).

## 4. Transition effects

* **≈ 80% hard cuts**, on the beat. No random wipes.
* **2 "signature" transitions**, at ≈ 40% and ≈ 82% of runtime:
  1. **Zoom-out match transition** (macro to wide, 0.23 s, motion-blurred).
  2. **Punch-in to black** (wide to extreme macro to dark frame, 0.35 s).
* **Flash and dark beats:** brief exposure dips to near-black at 8.4 s (the "breath" before the final reveal).
* Background blur re-colours on every cut, which acts as a soft "colour flash" transition for free.
* No light leaks or text transitions in the reference. Typography is **static** (luxury = stillness). Light-leak and particle accents may be added *sparingly* on the two signature transitions only.

## 5. Typography

| Item | Style | Position (of 1920 px height) |
|---|---|---|
| Logo mark | White monoline mark, ≈ 110 px | top centre, y ≈ 100 |
| Panel label | Geometric sans, medium, ALL CAPS, tracking +2%, ≈ 30 px, white | y ≈ 975, centred |
| Storyboard cells | 5 × 4 grid, cell number top-left (sans 13 px), timecode `00:00.00 – 00:00.50` + step name (caps 11 px) bottom-left | y ≈ 1040–1560 |
| Footer note | "TOTAL DURATION: 10 SECONDS" caps 12 px, 50% white | under grid |
| Wordmark | **High-contrast didone serif**, ≈ 140 px, white, with an accent mark | y ≈ 1640 |
| Sub-wordmark | Sans caps, ≈ 34 px, tracking +6% | y ≈ 1730 |

Text is **present from frame 1 and never animates**. Minimal and editorial.

## 6. Sound effects (measured)

Onsets at 0.46, 0.88, 1.58, 1.95, 2.16, 2.41, 3.37, 4.25, 5.39, 6.90, 8.06, 8.52, 9.15, 9.66 s.
* Percussive transients align with the cuts (±60 ms).
* High-mid energy (2–8 kHz) is the largest band (29%): crisp clicks, snaps and hats give the "precise, expensive" feeling.
* Sub and bass (20–120 Hz) 22%: a deep but not booming low end.
* Accents: soft whoosh into the 4.27 s zoom-out, impact on 8.1 s punch-in, a final soft hit at 9.5 s.

## 7. Background music style

* Tempo detected **≈ 161 BPM pulse (0.372 s)**, felt as half-time ≈ 80 BPM. A trending fashion/beauty electronic track.
* Character: dark, glossy, minimal electronic. Deep sub, tight snaps and clicks, airy pad, no busy melody.
* Loudness: steady (RMS 0.13–0.26), small lift at 2 s and 9 s, no long intro. **It starts on frame 1.**
* For brand use: commission or generate royalty-free music in this style (dark luxury electronic, minimal, 120–160 BPM, deep sub, crisp percussion). The recreation below uses an **original synthesized track at 120 BPM**, so **1 beat = 1 shot = 0.5 s**.

## 8. Exact editing timeline (reference, measured)

| # | Planned slot | Measured cut | Shot role (generic) | Framing / move |
|---|---|---|---|---|
| 01 | 0.00–0.50 | 0.00 | **Before** (raw state) | medium macro, static |
| 02 | 0.50–1.00 | 0.50 | Prep, action with particles | macro, push-in |
| 03 | 1.00–1.50 | 1.17 | Prep 2, tool detail | macro, lateral |
| 04 | 1.50–2.00 | 1.47 | Shaping | extreme macro |
| 05 | 2.00–2.50 | 1.93 / 2.17 | **Texture money shot** (liquid gloss) | abstract macro |
| 06 | 2.50–3.00 | 2.43 | Colour application | macro push-in |
| 07 | 3.00–3.50 | 3.00 | Colour build | macro |
| 08 | 3.50–4.00 | 3.47 | Line art (precision) | macro lateral |
| 09 | 4.00–4.50 | 3.90 → **4.27–4.50 zoom-out** | Detailing → reveal | signature transition 1 |
| 10 | 4.50–5.00 | 4.50 | Completion | wide |
| 11 | 5.00–5.50 | 5.23 | Top coat | macro |
| 12 | 5.50–6.00 | 5.90 | **Accent colour shot (UV violet)** | wide, off-palette |
| 13 | 6.00–6.50 | 6.27 | Shine perfected | macro |
| 14 | 6.50–7.00 | 6.63 | Oil / care | macro |
| 15 | 7.00–7.50 | 6.93 / 7.27 | Final touch | macro |
| 16 | 7.50–8.20 | 7.73 | **Hand reveal (hero wide)** | wide, slight orbit |
| 17 | 8.20–8.80 | 8.13 → **8.27–8.50 punch-in** | Macro shot → dark | signature transition 2 |
| 18 | 8.80–9.30 | 8.77 | Detail close-up | macro |
| 19 | 9.30–9.70 | 9.00 / 9.50 | Dynamic shot | moving wide |
| 20 | 9.70–10.10 | 9.50 → end | **Final hero** | hold, slow drift |

Opening: no intro. Shot 01 and all text are on screen at frame 0. Closing: hero hold, no end card, so the loop restarts cleanly (Reels auto-loop).

---

# Reusable Production Blueprint (any business)

### A. Story template (20 beats × 0.5 s = 10 s)
1–4 **Before / raw / problem** (4 beats)
5 **Texture money shot** (liquid, fabric, metal, steam, whatever your category's sensory hero is)
6–9 **Process steps**, each showing precision
9→10 **Signature transition 1:** zoom-out from macro detail to first result
10–11 **Result emerging**
12 **Accent-colour shot** (the one off-palette frame)
13–15 **Refinement / finishing**
16 **Hero wide reveal**
17 **Signature transition 2:** punch-in to extreme macro, then a dark beat
18–19 **Detail and dynamic**
20 **Final hero hold** (loop-friendly)

### B. Category examples
| Business | Before | Texture shot | Accent shot | Hero |
|---|---|---|---|---|
| Café | raw beans | espresso crema pour | blue flame of the roaster | latte art cup |
| Jeweller | rough gold | molten metal | UV light on diamond | ring on velvet |
| Real estate | empty plot | concrete pour / marble | night blue-hour façade | finished living room |
| Clinic / skincare | dull skin | serum drop | LED therapy glow | glowing face |
| SaaS / CRM | scattered notes | glass UI liquid | violet "AI" glow | device with dashboard |

### C. Prompt formula
**Still (GPT Image / any image model):**
`Extreme macro product photography, [SUBJECT + ACTION], deep burgundy and black background, magenta accents, glossy lacquer reflections, soft knitted wool texture, single soft key light top-left, crushed blacks, shallow depth of field, 100mm macro lens, luxury beauty campaign, 4K, no text, no logo.`

**Motion (Seedance / Veo / Kling, 0.5–1 s):**
`Subtle micro-motion: [ONE small action]. Camera: slow push-in / lateral slide / fast zoom-out. Keep lighting and colours identical. No new objects, no text.`

### D. Edit recipe (CapCut / Premiere / AE / DaVinci)
1. 1080×1920, 30 fps. Music 120 BPM, so place markers every 0.5 s.
2. Track 1: the 20 clips, scaled to fill, **Gaussian blur 50, exposure −1.6**.
3. Track 2: same clips, crisp, masked to window **y 130–920 px**.
4. Track 3: static panel PNG (label, 5×4 storyboard grid of your 20 stills with numbers, timecodes and step names, wordmark).
5. Cut every clip on its beat marker. Add ease-out speed ramp (start 120%, end 90%).
6. Transitions only at beat 9→10 (zoom-out plus motion blur) and 17 (punch-in plus dip to black).
7. Grade: S-curve, shadows toward magenta, grain 4%.
8. SFX: tick/click on every cut (−24 dB), whoosh into transition 1, low impact on transition 2, soft hit on the final hero.
9. Audio: music −14 LUFS, 0.15 s fade-in, 0.4 s fade-out. Export H.264 high bitrate, AAC 320k.

### E. Do / Don't
* Do: one subject, one palette, one accent shot, static typography, beat-locked cuts.
* Don't: big text animations, more than 2 special transitions, stock-looking wide shots, logos of other brands.

---

## The recreation in this repo

`veo/luxe/` contains a fully code-generated reel in this style for **Prime Growth 360 CRM**, with original 3D shots (glass, gloss, chrome, liquid), an original soundtrack and the same layout, timing and transition grammar. See `prime-growth-luxe-reel.mp4`.
