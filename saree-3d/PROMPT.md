# Prompt: 3D saree boutique website

Build a single-page, premium 3D website for a silk saree brand called "<BRAND NAME>" using Three.js (r128) with plain HTML, CSS and JS in one file. White background, kumkum red (#c8102e) as the lead colour, temple maroon (#5b0e22) for the nav and footer, zari gold (#d9a441) for accents. Headings in Outfit, body in Inter, wordmark in Marcellus.

Sections, in order:
1. Floating maroon pill navbar with the logo, section links and a "Bag" button with an item count.
2. Full-screen hero: a WebGL red Kanjivaram silk cloth rippling like it is in a breeze, with gold zari paisleys, a temple border and a pallu. Use a specular map so the zari shines as a moving light passes. The camera moves closer as the user scrolls. Headline "Woven with heritage. Draped for today." with two buttons.
3. A maroon marquee strip with weave names (Kanjivaram, Banarasi, Paithani, Patola...).
4. "Pick a Silk": a horizontal snap carousel of bold coloured cards (one per silk, big uppercase name, fabric swatch, town and price) that tilt in 3D based on their distance from the centre.
5. "Every silk, on the rail": a 3D clothes rail with hangers holding sarees, half sarees (lehenga + dupatta) and blouses. Add filter chips (All, Silk sarees, Half sarees, Blouses), drag to scroll, hover to lift a piece, tap to select it, and show the selected piece with its price and "Add to bag".
6. "Three silks, one weave": three silk ribbons braiding in 3D. The user picks up to 3 silks from round swatches, the ribbons change texture live, and a running total shows 10% off the trio.
7. "The Bridal Collection": arch-shaped cards in a fan carousel; the centre card is larger.
8. "From the loom to you": three craft promises.
9. Maroon footer with the closing line, WhatsApp button, shop/help/visit columns and a giant faint wordmark.

Also add a slide-in bag drawer with quantity controls, a total and an "Order on WhatsApp" link that pre-fills the order list. Draw every saree texture procedurally on canvas (motifs: butta, paisley, checks, stripes, bandhani dots, ikat), so no image files are needed. It must be mobile-first, run fast (render each WebGL scene only while it is on screen), respect prefers-reduced-motion and have no horizontal scroll at 390px.
