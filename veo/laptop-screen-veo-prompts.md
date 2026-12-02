# Veo Prompts: "AI Sorts My Photos" Laptop Screen Reel (no human)

Reverse-engineered from the reference reel (11.5 s, 9:16, 30 fps, 4 handheld shots).
**Change:** the woman and her hands are removed. Only the laptop and its screen are shown, and the screen animation drives the story.

---

## 1. What the original video does (shot by shot)

| # | Time | Camera | What's on screen | Original human action (REMOVED) |
|---|------|--------|------------------|------------------------------|
| 1 | 0.0–3.0 s | Wide, high angle, slow push-in toward the laptop | Pink web app, a round cluster of hundreds of photo thumbnails in the center, counters at 0 | Woman on a leather armchair, laptop on her lap, finger taps trackpad |
| 2 | 3.0–6.5 s | Low 3/4 angle from left, close on screen, slight drift | Thumbnails fly out of the cluster into category cards on the left. Counters tick up (32 → 81 → 121) | Hand leaves frame |
| 3 | 6.5–9.0 s | Handheld orbit to the right side of screen | "Videos" section: cards (Selfies & talking, Music & hobby, Work from home, Text & captions) filling with thumbnail grids. "Sort" button top right | none |
| 4 | 9.0–11.5 s | Tilt/arc to top-left, close-up of header | Header "Sorting my **Downloads** folder", TOTAL FILES 1065, VIDEOS 383, PHOTOS 500 climbing. Photo cards: Selfies & talking 88, Food & cafés 30, Nature 27, Outfits 23, Travel & vibe 35… | none |

**Look:** warm evening living room, dim tungsten light, dark leather armchair, the screen is the brightest thing in frame. Soft pink/white UI, glossy rounded-square thumbnails. Silver MacBook-style laptop, black keys. Phone-shot handheld feel.
**Overlay text (add in editing, not in Veo):** "CLAUDE SORTS MY PHOTOS AFTER A TRIP 🤓" (0–6 s), then "want this too? comment "sort"" (6–11.5 s).

---

## 2. Global style block (paste at the start of every prompt)

```
Vertical 9:16, shot on iPhone, handheld, natural micro-shake, shallow depth of field,
warm dim evening living room lit by a tungsten lamp, dark brown worn leather armchair,
silver aluminium laptop with black keyboard resting on the armchair cushion,
the laptop screen is the brightest light source, soft pink and white web app UI,
realistic screen glow and reflections, cinematic, 4K.
NO people, NO hands, NO fingers, NO body parts. Empty room, the laptop alone.
```

**Negative prompt** (if your Veo tool has a field for it):
```
person, woman, man, hands, fingers, arms, legs, face, body, reflection of a person, cursor hand,
blurry screen, warped keyboard, extra keys, melted text, watermark, logo
```

---

## 3. Veo shot prompts (one generation per shot)

### Shot 1: Establishing push-in (generate 4 s, use 3 s)
```
[GLOBAL STYLE BLOCK]
High-angle wide shot of an open laptop resting alone on a dark leather armchair in a cozy dim
living room, a radiator and a dark TV in the soft-focus background. The camera slowly pushes in
toward the laptop. On the screen, a pastel pink web app shows a dense round cluster of hundreds
of tiny glossy photo thumbnails floating in the center, gently pulsing. Small counters at the top
of the screen read zero. Calm, anticipatory mood.
Audio: quiet room tone, soft lofi beat begins, a single trackpad click at the end.
```

### Shot 2: Sorting begins (generate 4 s)
```
[GLOBAL STYLE BLOCK]
Low three-quarter angle from the left side of the laptop, close on the screen, keyboard in the
foreground slightly out of focus. On the pink web app, hundreds of tiny glossy rounded-square
photo thumbnails burst out of a central circular pile and fly in smooth arcs into neat rounded
category cards on the left side of the screen, stacking into tidy rows. Number counters at the
top rapidly count upward. Camera drifts slowly forward with gentle handheld motion.
Audio: soft whoosh and many tiny satisfying ticks as thumbnails land.
```

### Shot 3: Videos panel orbit (generate 4 s, use 2.5 s)
```
[GLOBAL STYLE BLOCK]
Handheld camera arcs slowly around to the right side of the laptop screen. Close-up of the
right half of a pastel pink web app: several white rounded cards, each filling up with a grid
of small photo and video thumbnails that drop in one by one from a swirling pile on the left.
A small round "Sort" button glows in the top-right corner. The macOS-style dock is visible at
the bottom edge of the screen. Laptop keyboard edge visible in the lower right.
Audio: continuous light ticking, beat continues.
```

### Shot 4: Header and totals hero (generate 4 s, use 2.5 s)
```
[GLOBAL STYLE BLOCK]
Camera tilts up and arcs to the top-left corner of the laptop screen for a close-up of the web
app header: a small round avatar, a large bold title with one word in elegant pink italic
script, and three big number counters ticking upward. Below, a list of rounded category cards,
each showing a row of tiny photo thumbnails and a count number, while the last few thumbnails
fly in from the right and settle. Browser tabs and a light menu bar at the very top. Satisfying
"task completed" feel.
Audio: final soft "ding" as the counters stop.
```

> **Tip:** Veo can't reliably render exact small text or numbers. Let it make the *motion and camera*, then put the real text (title, counts, category names) on the screen in editing with a **screen-replace / corner-pin**, or use the option in section 4.

---

## 4. Best-quality method (recommended): real screen + Veo camera

Veo is great at the room, the light and the handheld camera, but weak at readable UI. For a sharp, readable screen:

1. **Make the screen animation yourself.** Screen-record your own sorting app (or an HTML/JS mock: a thumbnail cluster flying into category cards, counters animating, *your* brand name in the header instead of the original creator's).
2. **Generate the "empty" laptop shots in Veo** with this screen instruction swapped in:
   ```
   ...the laptop screen shows a flat solid bright green (#00FF00) image, evenly lit, no content...
   ```
3. **Composite:** in CapCut / After Effects / DaVinci, chroma-key the green screen and corner-pin your screen recording onto it. Add a little screen glow and reflection on top.
4. **Image-to-video option:** take a still of your real UI on the laptop (photo or mock-up), upload it to Veo as the first frame, and prompt only the camera move (`slow handheld push-in, thumbnails animate on screen, no people, no hands`).

---

## 5. Edit assembly (11.5 s, 9:16)

| Time | Clip | Overlay |
|------|------|---------|
| 0.0–3.0 | Shot 1 | Hook: "AI SORTS MY PHOTOS AFTER A TRIP 🤓" (white bold, top third) |
| 3.0–6.5 | Shot 2 | same hook |
| 6.5–9.0 | Shot 3 | CTA: "want this too? comment "sort"" (centered) |
| 9.0–11.5 | Shot 4 | same CTA |

Cuts: hard cuts on the beat, no transitions (matches the original). Music: chill lofi / soft pop, ~100 BPM.
Rename the header and branding to your own (e.g. "Prime Growth 360"); don't copy the original creator's name, face or exact UI.
