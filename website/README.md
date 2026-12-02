# Samudra by TRILOK Group: luxury real estate website

A cinematic one-page website for **Samudra**, a 54-storey sea-facing tower by **TRILOK Group** on the Worli seafront, Mumbai.
Plain HTML, CSS and JavaScript with no build step. GSAP, ScrollTrigger, Lenis and the fonts are bundled locally in `js/vendor` and `assets/fonts`.

## Run it
Open `website/index.html` through any static server, for example:
```
cd website && python3 -m http.server 8080   # then open http://localhost:8080
```
To publish it, use GitHub Pages, Netlify or Vercel and point them at the `website/` folder.

## Page sections (in scroll order)
1. Loader (TRILOK wordmark and counter), then the hero: the camera **descends through clouds** onto the tower
2. **Why Worli?**: drifting aerial background and animated stats
3. **The tower**: the frame opens to full width as you scroll
4. **Explore residences**: level tabs, an interactive floor plate, and a unit drawer with plan and RERA areas. "Enquire" fills in the form
5. Welcome. The page switches from dark to cream here
6. **Step inside the everyday**: arch-shaped image cards
7. **Interiors**: full-screen pinned rooms with a counter
8. **Amenities**: hover or tap a name to swap the image
9. A slower kind of everyday · Room to move (parallax images)
10. **Pool**: an arch that grows to full screen · large scrolling headline text
11. Together (community) · Life, considered (specifications)
12. **Everything within reach**: map with pins and drive times
13. **Arch reveal** of the tower · contact form (opens WhatsApp) · footer with RERA and disclaimer

## Editing content
* **Residences, areas, levels, WhatsApp number, phone, RERA number:** `js/data.js`
* **Text:** `index.html`
* **Colours and fonts:** the CSS variables at the top of `css/style.css`

## Replacing the images (important)
Everything in `assets/img/` is a **placeholder illustration** made by `tools/make-art.mjs` (`node tools/make-art.mjs` rebuilds them).
When the architect's renders are ready, export them as WebP or JPG (about 2400 px wide, under 400 KB),
put them in `assets/img/`, and change the matching `src` in `index.html`:

| Placeholder | Replace with |
| --- | --- |
| `tower-dusk.svg` | Hero exterior render at dusk (landscape) |
| `tower-portrait.svg` | Exterior render in portrait (final arch reveal) |
| `aerial-dark.svg` | Drone or aerial photo of Worli |
| `interior-*.svg` | Living, kitchen, bedroom and bath interiors |
| `amenity-*.svg` | Pool, lounge, spa, gym, cinema, kids, clubhouse |
| `map-light.svg` | Location map (move the pins in `index.html`, `.map__pin` left/top %) |

## Before going live
* Put the real **MahaRERA number**, WhatsApp and phone in `js/data.js`.
* Check every area, storey count, amenity and drive time against the approved project details. The current numbers are sample content.
* Keep the disclaimer in the footer.

It respects `prefers-reduced-motion`: all animation is turned off and the content is shown as a normal page.
