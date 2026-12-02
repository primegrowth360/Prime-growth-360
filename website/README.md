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

## Images
`assets/photos/` holds **free stock photos from Pexels** (free for commercial use under the Pexels licence, no attribution needed).
They make the site look real for presentations, but they are **not the actual Samudra project**. Replace them with the
architect's renders before launch, keeping the same file names (WebP, about 2000–2400 px wide):

| File | Used for | Pexels photo ID |
| --- | --- | --- |
| `hero-tower.webp` | Hero and final arch reveal (tower exterior, hotel sign on the crown retouched out) | 91629 |
| `clouds.webp` | Cloud fly-through at the top | 30741678 |
| `sea-link.webp` | "Why Worli?" background | 9305001 |
| `tower-residential.webp` | "Fifty-four storeys" frame | 20430716 |
| `living / kitchen / bedroom / bath.webp` | Arch cards and full-screen interiors | 31817163 · 20326399 · 31737843 · 31837901 |
| `amenity-*.webp` | Amenities list (pool, lounge, spa, gym, cinema, kids, club) | 1268871 · 3204577 · 7031704 · 7031705 · 8583821 · 14286943 · 29649754 |
| `spa-water.webp`, `gym-2.webp` | "A slower kind of everyday", "Room to move" | 6667430 · 30021732 |
| `pool-sea.webp` | Full-screen pool | 30615187 |
| `terrace.webp` | "Together" section | 2972860 |
| `why-mumbai.webp` | Contact section background | 15869454 |

`assets/img/map-light.svg` (location map) and the floor plans are drawn in code. `tools/make-art.mjs` regenerates the map and the older illustrated placeholders.

## Before going live
* Put the real **MahaRERA number**, WhatsApp and phone in `js/data.js`.
* Check every area, storey count, amenity and drive time against the approved project details. The current numbers are sample content.
* Keep the disclaimer in the footer.

It respects `prefers-reduced-motion`: all animation is turned off and the content is shown as a normal page.
