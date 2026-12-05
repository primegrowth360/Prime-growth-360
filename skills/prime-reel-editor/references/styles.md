# The three styles

Pass the style with `--style` to `words` and to `render`. Use the same value for both.

| `--style` | Look | Caption limit | Best for |
|---|---|---|---|
| `lime` (default) | Very big white Noto Sans Gujarati Black text, squeezed to ~76% width, low on screen; one keyword in soft lime `#E7ED8C`; English words in Anton. Plain hook at the top. SFX: charge at start, whoosh on B-roll, pop on zooms. | 3 words / ~18 letters | Doctors, coaches, explainers. Short punchy lines. Gujarati first. |
| `green` | White bold captions with one green `#8BF34A` keyword, green progress bar at the top, white flash on B-roll cuts, glowing hook. SFX add a ding at the end. | 4 words / ~24 letters | Fast tips, lists, motivation, Hindi + English mix. |
| `ribbon` | Premium layout: small words above and below, one big italic accent word in lime `#D4F51A` that slides in with an underline; cream pill hook. SFX: click on zooms, shutter at end. | 5 words / ~30 letters | Brand and business reels, founders, premium feel. Pick strong accent words. |

How to choose when the user does not say:
- Gujarati speech → `lime`.
- Hindi or Hinglish fast talk → `green`.
- A brand or premium feel was asked for → `ribbon`.

Framing:
- `--framing crop` (default) fills 9:16 and works for phone videos.
- `--framing blur` keeps a landscape video whole on a blurred copy. Use it when the speaker is not centred or two people are in frame.
