'use strict';
// All settings come from environment variables (see .env.example).
const path = require('path');

function int(name, def) {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? v : def;
}

function packs() {
  // PACKS="starter:10:499,pro:30:1299,agency:100:3999"  (id:reels:price in rupees)
  const raw = process.env.PACKS || 'starter:10:499,pro:30:1299,agency:100:3999';
  return raw.split(',').map((p) => {
    const [id, reels, rupees] = p.split(':');
    return { id: id.trim(), reels: Number(reels), rupees: Number(rupees) };
  }).filter((p) => p.id && p.reels > 0 && p.rupees > 0);
}

function load() {
  const dataDir = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
  return {
    port: int('PORT', 3000),
    baseUrl: (process.env.BASE_URL || '').replace(/\/$/, ''),
    dataDir,
    dbFile: path.join(dataDir, 'studio.db'),
    cookieSecure: process.env.COOKIE_SECURE === '1',
    trustProxy: process.env.TRUST_PROXY === '1',
    workers: int('WORKERS', 1),
    maxUploadMb: int('MAX_UPLOAD_MB', 500),
    freeReels: process.env.FREE_REELS === '0' ? 0 : int('FREE_REELS', 2),
    freeMaxSeconds: int('FREE_MAX_SECONDS', 60),
    paidMaxSeconds: int('PAID_MAX_SECONDS', 180),
    retentionDays: int('RETENTION_DAYS', 7),
    maxRerenders: int('MAX_RERENDERS', 3),
    signupsPerHour: int('SIGNUPS_PER_HOUR', 5),
    watermark: process.env.WATERMARK_TEXT || 'Made with Prime Reel Studio',
    adminEmails: (process.env.ADMIN_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
    packs: packs(),
    business: {
      name: process.env.BUSINESS_NAME || 'Prime Growth 360',
      product: process.env.PRODUCT_NAME || 'Prime Reel Studio',
      email: process.env.CONTACT_EMAIL || '',
      phone: process.env.CONTACT_PHONE || '',
      address: process.env.BUSINESS_ADDRESS || '',
    },
    keys: {
      anthropicKey: process.env.ANTHROPIC_API_KEY || '',
      elevenlabsKey: process.env.ELEVENLABS_API_KEY || '',
      openaiKey: process.env.OPENAI_API_KEY || '',
      pexelsKey: process.env.PEXELS_API_KEY || '',
      pixabayKey: process.env.PIXABAY_API_KEY || '',
      claudeModel: process.env.CLAUDE_MODEL || 'claude-opus-5-5',
      elevenlabsModel: process.env.ELEVENLABS_MODEL || 'scribe_v1',
      brollFolder: process.env.BROLL_FOLDER || '',
    },
    razorpay: {
      keyId: process.env.RAZORPAY_KEY_ID || '',
      keySecret: process.env.RAZORPAY_KEY_SECRET || '',
      webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
      apiBase: process.env.RAZORPAY_API_BASE || 'https://api.razorpay.com',
    },
    fontsDir: process.env.FONTS_DIR || path.join(__dirname, '..', '..', 'reel-studio-desktop', 'assets', 'fonts'),
  };
}

/** Which transcription engine the server can use without an SRT from the user. */
function defaultEngine(cfg) {
  if (cfg.keys.elevenlabsKey) return 'elevenlabs';
  if (cfg.keys.openaiKey) return 'openai';
  return null;
}

module.exports = { load, defaultEngine };
