# Prime Growth 360 CRM

A simple, free CRM for **MSMEs and small businesses of any kind**: shops, manufacturers, traders, agencies, clinics, coaching centres, real-estate firms and service providers.

It runs entirely in the web browser. There is nothing to install, no server and no monthly fee. Your data stays on your device.

## What's inside

| Screen | What it does |
| --- | --- |
| **Founder dashboard** | Greeting band with money collected this month vs last, a today strip, a 3D skyline of the last 30 days, KPIs, the onboarding funnel, cash to collect, needs-attention list, latest payments, top customers this FY, follow-ups |
| **Customers & journey** | Segment chips (New, Repeat, Loyal, At risk, Lost, Prospect). One click opens the **whole customer journey**: first contact → deal → won → onboarding → first payment → repeat, with a timeline and tabs for payments, invoices, deals and tasks |
| **Onboarding** | Stages per customer with **start date, target date and end date**. Board view by current stage, or a **timeline (Gantt)**. Delayed and blocked stages are flagged. Industry presets for stage names; winning a deal starts onboarding automatically |
| **Payments (date-wise)** | Record payments against an invoice or on account: date, amount, mode (UPI, cash, bank, cheque, card), reference. Receipt numbers, grouped by day, filter by mode, search, printable receipt |
| **Sales by date** | Today, yesterday, 7/30 days, this or last month, quarter, Indian FY (Apr–Mar) or custom range. Compares with the previous period. Chart, top customers, products and payment modes, plus a day-wise register you can export to CSV |
| **Repeat customers** | Repeat rate, average gap between orders, segment picture, win-back list with WhatsApp links, purchase history |
| **Invoices, pipeline, follow-ups, products** | GST invoices whose status (Paid, Partly paid, Unpaid, Overdue) comes from the payments recorded. Drag-and-drop pipeline. Tasks with due dates. Catalogue with HSN/SAC and stock |

Premium UI: light and dark themes, Outfit and Inter type, 3D tilt cards, a 3D particle globe on the lock screen, a privacy blur for amounts (eye button), Ctrl+K quick search, and full phone support. Animation is switched off if the device asks for reduced motion.

## Security: nobody else can see your data

- The app opens behind a **passcode**. Data is stored only as an **AES-256-GCM encrypted vault** in this browser. The key comes from your passcode via PBKDF2-SHA256 with 310,000 rounds and never leaves memory.
- Auto-lock after idle time (you choose it), lock button, 5-try lockout, change passcode.
- Backups are encrypted with the same passcode.
- There is no server. Nothing is sent anywhere unless you turn on Google Sheets sync.
- **There is no reset.** If you forget the passcode, the data cannot be recovered. Keep an encrypted backup.
- Keep this repository **private**. The code holds no customer data, but private keeps your setup to yourself.

## Google Sheets sync

1. Create a new Google Sheet → **Extensions → Apps Script**.
2. In the app go to **Settings → Google Sheets** and copy the script shown there (it already contains your private token). A reference copy is in `integrations/google-sheets/Code.gs`; paste your token into it.
3. **Deploy → New deployment → Web app**, execute as *Me*, access *Anyone*. Copy the `/exec` URL.
4. Paste the URL in Settings, click **Sync now**, and optionally turn on auto-sync.

The sheet gets tabs for Customers, Payments, Invoices, Daily Sales, Onboarding, Deals, Tasks and a Sync log. Only requests carrying your token are written. Sync from the artifact viewer may be blocked by its sandbox; it works from `index.html` or a hosted copy.

## How to use

1. Open `index.html` (or `dist/prime-growth-360.html`, a single self-contained file) in Chrome, Edge, Firefox or Safari.
2. Create a passcode (at least 6 characters, not 123456).
3. Load demo data to explore, or go to **Settings** and enter your business details.
4. Use the green **Payment** button to record money received.

## Project structure

```
index.html            App shell
css/styles.css        Design system, light/dark themes, print
js/utils.js           Pure helpers: money, GST, dates and ranges, segments, onboarding maths
js/secure.js          Encryption (WebCrypto AES-GCM + PBKDF2) and passcode rules
js/store.js           In-memory data model, migrations, presets, demo data
js/fx3d.js            3D skyline chart, particle globe, tilt
js/sheets.js          Google Sheets tables, Apps Script and sync
js/ui.js              Icons, dialogs, forms, charts
js/forms.js           Add/edit forms
js/views.js           Every screen
js/app.js             Lock screen, router, actions, boot
tools/build.js        Builds dist/prime-growth-360.html (one file)
tests/                Unit tests; tests/e2e/smoke.js is the browser QC run
```

## Development

No dependencies.

```bash
node --test tests/*.test.js     # unit tests
node tools/build.js             # single-file build in dist/
node tests/e2e/smoke.js         # browser QC (needs Playwright + Chromium)
```
