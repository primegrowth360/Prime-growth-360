'use strict';
// Razorpay: create an order on the server, the browser pays with Razorpay
// Checkout, the server checks the signature and adds credits. The webhook does
// the same in case the browser closes early. Crediting is idempotent per order.
const crypto = require('crypto');
const { tx } = require('./db');

function enabled(cfg) {
  return !!(cfg.razorpay.keyId && cfg.razorpay.keySecret);
}

async function createOrder({ db, cfg, user, packId }) {
  const pack = cfg.packs.find((p) => p.id === packId);
  if (!pack) throw Object.assign(new Error('Aa pack nathi.'), { status: 400 });
  if (!enabled(cfg)) throw Object.assign(new Error('Online payment hju chalu nathi. Admin no sampark karo.'), { status: 503 });
  const amount = Math.round(pack.rupees * 100);
  const auth = Buffer.from(`${cfg.razorpay.keyId}:${cfg.razorpay.keySecret}`).toString('base64');
  const res = await fetch(`${cfg.razorpay.apiBase}/v1/orders`, {
    method: 'POST',
    headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount, currency: 'INR', receipt: `u${user.id}-${Date.now()}`, notes: { user_id: String(user.id), pack: pack.id } }),
  });
  if (!res.ok) throw Object.assign(new Error(`Razorpay order na banyo (HTTP ${res.status}).`), { status: 502 });
  const order = await res.json();
  db.prepare('INSERT INTO payments (order_id, user_id, pack, reels, amount_paise) VALUES (?, ?, ?, ?, ?)')
    .run(order.id, user.id, pack.id, pack.reels, amount);
  return { orderId: order.id, amount, currency: 'INR', keyId: cfg.razorpay.keyId, pack };
}

function safeEqualHex(a, b) {
  const x = Buffer.from(String(a), 'utf8');
  const y = Buffer.from(String(b), 'utf8');
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function checkoutSignature(secret, orderId, paymentId) {
  return crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
}

/** Mark the order paid and add its reels once. Returns true if credits were added now. */
function markPaid(db, orderId, paymentId) {
  return tx(db, () => {
    const p = db.prepare('SELECT * FROM payments WHERE order_id = ?').get(orderId);
    if (!p || p.status === 'paid') return false;
    db.prepare("UPDATE payments SET status = 'paid', payment_id = ?, paid_at = datetime('now') WHERE order_id = ?").run(paymentId, orderId);
    db.prepare('UPDATE users SET credits = credits + ? WHERE id = ?').run(p.reels, p.user_id);
    db.prepare('INSERT INTO credit_log (user_id, delta, reason) VALUES (?, ?, ?)').run(p.user_id, p.reels, `payment ${orderId}`);
    return true;
  });
}

function verifyCheckout({ db, cfg, user, orderId, paymentId, signature }) {
  const p = db.prepare('SELECT * FROM payments WHERE order_id = ?').get(String(orderId || ''));
  if (!p || p.user_id !== user.id) throw Object.assign(new Error('Order malyo nahi.'), { status: 404 });
  const expected = checkoutSignature(cfg.razorpay.keySecret, p.order_id, String(paymentId || ''));
  if (!safeEqualHex(expected, signature)) throw Object.assign(new Error('Payment verify na thayu.'), { status: 400 });
  markPaid(db, p.order_id, String(paymentId));
  return db.prepare('SELECT credits FROM users WHERE id = ?').get(user.id).credits;
}

function handleWebhook({ db, cfg, rawBody, signature }) {
  if (!cfg.razorpay.webhookSecret) return { status: 503 };
  const expected = crypto.createHmac('sha256', cfg.razorpay.webhookSecret).update(rawBody).digest('hex');
  if (!safeEqualHex(expected, signature)) return { status: 400 };
  let ev;
  try { ev = JSON.parse(rawBody.toString('utf8')); } catch { return { status: 400 }; }
  const pay = ev && ev.payload && ev.payload.payment && ev.payload.payment.entity;
  const order = ev && ev.payload && ev.payload.order && ev.payload.order.entity;
  if ((ev.event === 'payment.captured' || ev.event === 'order.paid') && (pay || order)) {
    const orderId = (pay && pay.order_id) || (order && order.id);
    if (orderId) markPaid(db, orderId, (pay && pay.id) || 'webhook');
  }
  return { status: 200 };
}

module.exports = { enabled, createOrder, verifyCheckout, handleWebhook, checkoutSignature, markPaid };
