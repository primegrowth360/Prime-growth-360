# Velmora 3D Car Showroom

A real-time 3D car dealership website, reverse-engineered from the "Car Showroom" style reference video. It uses an original brand (Velmora Motors is fictional) and sample prices.

## What's inside

| View | What it does |
|---|---|
| **Showroom** (`#showroom`) | Night showroom in three.js: 6 cars in lit bays, mirror floor reflecting a hex LED ceiling, a backlit wordmark wall. Hover, tap, swipe or use the arrow keys to pick a car. The info card updates and the camera glides to the bay. |
| **Car page** (`#car-vela-rs` etc.) | Cream brochure layout: drag-to-rotate 3D car with camera presets (360°, Front, Side, Rear, Top), trim selector, buy/rent price cards, drive packages, a live **Build it** configurator (paint, wheels, interior, running total) and specs. |
| **Booking** | Test-drive and offer form with on-page confirmation. It does not send anything yet; connect it to WhatsApp, email or your CRM. |
| **Sections** | How it works, visit the showroom (address, hours, phone) and footer. |

## Run it

Serve the folder over HTTP (the 3D model can't load from `file://`):

```bash
cd car-showroom
python3 -m http.server 8080
# open http://localhost:8080
```

Host it anywhere static (Netlify, Vercel, GitHub Pages, cPanel). three.js r147 loads from the jsDelivr CDN.

## Customise

* **Brand:** search `velmora` in `index.html` (logo, wall texture, number plate, dashboard).
* **Cars and prices:** edit the `CARS`, `PKGS`, `TRIMS`, `WHEELS` and `INTS` arrays at the top of the script.
* **Your own car model:** replace `assets/car.glb`. Paint materials are matched by names starting with `Paint`.

## Credits

3D car: [“Car Concept”](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept), Khronos Group glTF sample asset, licensed **CC BY 4.0** (based on a CC0 model by Unity Fan). Khronos logos in its textures are stripped at load time, as the licence excludes trademarks. The model was deduplicated and quantized with glTF-Transform.
