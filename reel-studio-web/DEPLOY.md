# Prime Reel Studio Online: going live

Users sign up, upload a raw talking-head video and get an edited 9:16 reel with captions, B-roll, music and sound effects. They pay with Razorpay (UPI, cards, netbanking) for credits.

The online service uses the same render engine as the desktop app (`reel-studio-desktop/src/pipeline`).

## What you need

| Item | Where | Approx. cost |
|---|---|---|
| A Linux server (VPS) with Docker. **4 vCPU / 8 GB RAM / 80 GB disk** handles about 2 reels at a time. | Hetzner, DigitalOcean, AWS Lightsail, Hostinger VPS | ₹1,500–3,500 / month |
| A domain, e.g. `reels.yourbrand.in` | Any registrar | ₹800 / year |
| Razorpay account with KYC done | dashboard.razorpay.com | 2% per payment |
| ElevenLabs API key (Gujarati / Hindi transcription) | elevenlabs.io | ~₹2–5 per minute of video |
| Anthropic API key (edit plan) | console.anthropic.com | ~₹1–3 per reel |
| Pexels API key (free B-roll) | pexels.com/api | free |

Without ElevenLabs or OpenAI keys, users must upload their own `.srt` file. Without the Anthropic key, simple rules pick the hook, keywords and B-roll.

## Step by step

1. **Server.** Create an Ubuntu 24.04 VPS, then install Docker:
   ```bash
   curl -fsSL https://get.docker.com | sh
   ```
2. **DNS.** Add an `A` record for your domain pointing to the server IP. Wait until `ping reels.yourbrand.in` shows that IP.
3. **Code.**
   ```bash
   git clone https://github.com/primegrowth360/Prime-growth-360.git
   cd Prime-growth-360/reel-studio-web/deploy
   cp ../.env.example .env
   nano .env        # fill DOMAIN, business details, keys, ADMIN_EMAILS
   ```
4. **Start.**
   ```bash
   docker compose up -d --build
   ```
   Caddy fetches an HTTPS certificate automatically. Open `https://<your domain>`.
5. **Admin.** Right after starting, sign up with the email you put in `ADMIN_EMAILS` (there is no email verification, so claim it before anyone else can). The **Admin** link shows users, reels, revenue and lets you give credits.
6. **Razorpay.**
   - Dashboard → Account & Settings → API Keys: put the Key Id and Secret in `.env`.
   - Dashboard → Webhooks → Add: URL `https://<your domain>/webhooks/razorpay`, events `payment.captured` and `order.paid`. Put the secret you choose in `RAZORPAY_WEBHOOK_SECRET`.
   - Razorpay checks your website before going live. It needs to see the Terms, Privacy, Refund and Contact pages (already built) with your real business name, email, phone and address from `.env`.
   - Test with **test mode** keys first (`rzp_test_...`), then switch to live keys.
7. After changing `.env`, run `docker compose up -d` again.

## Everyday

| Task | Command (in `reel-studio-web/deploy`) |
|---|---|
| Logs | `docker compose logs -f web` |
| Update to new code | `git pull && docker compose up -d --build` |
| Backup database | `docker compose exec web node -e "new (require('node:sqlite').DatabaseSync)('/data/studio.db').exec(\"VACUUM INTO '/data/backup-$(date +%F).db'\")"` |
| Change prices | edit `PACKS` in `.env`, then `docker compose up -d` |

## How it works

- **Credits.** Each reel costs 1 credit. Free signups get `FREE_REELS` reels, limited to `FREE_MAX_SECONDS` and carrying a small watermark. Paid reels have no watermark and allow up to `PAID_MAX_SECONDS`.
- **Failures.** If a render fails or is cancelled, the credit goes back automatically.
- **Caption edits.** Re-rendering after caption edits is free, up to `MAX_RERENDERS` times per reel.
- **Queue.** Reels wait in a queue, and `WORKERS` of them render at the same time. Running jobs restart after a server restart.
- **Retention.**
  - The raw upload is deleted as soon as the reel is ready.
  - Reels are deleted after `RETENTION_DAYS`.
- **Security.**
  - Passwords are hashed with scrypt.
  - Session cookies are HttpOnly, SameSite=Lax and Secure behind HTTPS.
  - Cross-site POSTs are refused.
  - Users can only open their own reels.
  - Payments are checked with HMAC signatures, and credits are added once per order.

## Run locally (no Docker)

```bash
cd reel-studio-desktop && npm ci && cd ../reel-studio-web && npm ci
ADMIN_EMAILS=you@example.com npm start      # http://localhost:3000
npm test                                     # full test incl. a real render
```
Node 22.5 or newer is needed (built-in SQLite).
