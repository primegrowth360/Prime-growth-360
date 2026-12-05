# Prime Reel Studio Online

The sellable web version of Prime Reel Studio. Anyone can sign up, upload a raw video and download an edited 9:16 reel. You sell credits through Razorpay.

- Landing page with pricing, plus signup and login
- Upload with progress, a queue, live render progress, and a player with MP4 / SRT download
- Caption editor with free re-render
- Free plan: watermark and a short video limit; paid plan: no watermark
- Razorpay checkout and webhook; credits are refunded automatically when a render fails
- Admin page: users, reels, revenue, and giving credits
- Terms, Privacy, Refund and Contact pages, filled from your business details
- Docker + Caddy (automatic HTTPS) deployment

See **[DEPLOY.md](DEPLOY.md)** to go live.

```bash
npm ci && npm start   # needs ../reel-studio-desktop installed (npm ci there first)
npm test              # signup, upload + real render, payments, admin
```
