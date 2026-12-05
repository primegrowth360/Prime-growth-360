'use strict';
// End-to-end tests of the web service: real HTTP server, real SQLite, real
// FFmpeg render, and a fake Razorpay API.
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');

const { load } = require('../lib/config');
const { createApp } = require('../server');
const { makeFixtures } = require('../../reel-studio-desktop/test/e2e/fixtures');

const SECRET = 'test_secret';
const WEBHOOK = 'whsec_test';

let server; let base; let ctx; let fx; let razor; let razorBase;
const logs = [];

class Client {
  constructor() { this.cookie = ''; }
  async req(url, { method = 'GET', form, json, body, headers = {} } = {}) {
    const h = { ...headers };
    if (this.cookie) h.cookie = this.cookie;
    if (!('origin' in h) && method !== 'GET') h.origin = base;
    let payload = body;
    if (form) { h['content-type'] = 'application/x-www-form-urlencoded'; payload = new URLSearchParams(form).toString(); }
    if (json) { h['content-type'] = 'application/json'; payload = JSON.stringify(json); }
    const res = await fetch(base + url, { method, headers: h, body: payload, redirect: 'manual' });
    const set = res.headers.get('set-cookie');
    if (set) this.cookie = set.split(';')[0];
    return res;
  }
  async signup(email, password = 'password123') {
    const r = await this.req('/signup', { method: 'POST', form: { name: 'Test', email, password, agree: '1' } });
    assert.strictEqual(r.status, 302, await r.text());
    return r;
  }
  async upload({ video, srt, fields = {} }) {
    const fd = new FormData();
    for (const [k, v] of Object.entries({ style: 'lime', language: 'gu', cutSilence: 'on', brollOn: 'off', musicOn: 'on', sfxOn: 'on', ...fields })) fd.append(k, v);
    if (srt) fd.append('srt', new Blob([fs.readFileSync(srt)]), 'sub.srt');
    fd.append('video', new Blob([fs.readFileSync(video)]), path.basename(video));
    return this.req('/api/jobs', { method: 'POST', body: fd });
  }
  async waitJob(id, timeout = 240000) {
    const until = Date.now() + timeout;
    for (;;) {
      const j = await (await this.req(`/api/jobs/${id}`)).json();
      if (j.status === 'done' || j.status === 'failed') return j;
      if (Date.now() > until) throw new Error(`job ${id} timed out: ${JSON.stringify(j)}\n${logs.slice(-30).join('\n')}`);
      await new Promise((r) => setTimeout(r, 500));
    }
  }
}

const userRow = (email) => ctx.db.prepare('SELECT * FROM users WHERE email = ?').get(email);

test.before(async () => {
  fx = await makeFixtures();
  // Fake Razorpay orders API.
  razor = http.createServer((req, res) => {
    let b = '';
    req.on('data', (c) => { b += c; });
    req.on('end', () => {
      const ok = req.headers.authorization === `Basic ${Buffer.from(`rzp_test_key:${SECRET}`).toString('base64')}`;
      if (!ok || req.url !== '/v1/orders') { res.writeHead(401); res.end('{}'); return; }
      const o = JSON.parse(b);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ id: `order_${crypto.randomBytes(6).toString('hex')}`, amount: o.amount, currency: o.currency }));
    });
  });
  await new Promise((r) => razor.listen(0, '127.0.0.1', r));
  razorBase = `http://127.0.0.1:${razor.address().port}`;

  const cfg = load();
  Object.assign(cfg, {
    dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'reel-web-')),
    freeReels: 2, freeMaxSeconds: 60, paidMaxSeconds: 180, maxRerenders: 2,
    signupsPerHour: 100, adminEmails: ['boss@example.com'], watermark: 'Made with Test Studio',
  });
  cfg.dbFile = path.join(cfg.dataDir, 'studio.db');
  cfg.keys = { ...cfg.keys, anthropicKey: '', elevenlabsKey: '', openaiKey: '', pexelsKey: '', pixabayKey: '', brollFolder: '' };
  cfg.razorpay = { keyId: 'rzp_test_key', keySecret: SECRET, webhookSecret: WEBHOOK, apiBase: razorBase };
  ctx = createApp(cfg, { log: (l) => logs.push(l) });
  server = ctx.app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(() => {
  server.close();
  razor.close();
  ctx.close();
});

test('pages and signup / login', async () => {
  const c = new Client();
  const home = await c.req('/');
  assert.strictEqual(home.status, 200);
  const html = await home.text();
  assert.match(html, /Pricing/);
  assert.match(html, /₹1,500/);
  for (const p of ['/terms', '/privacy', '/refund', '/contact']) assert.strictEqual((await c.req(p)).status, 200, p);
  assert.strictEqual((await c.req('/app')).headers.get('location'), '/login');

  await c.signup('Asha@Example.com');
  const u = userRow('asha@example.com');
  assert.strictEqual(u.free_left, 2);
  assert.ok(!u.pass_hash.includes('password123'));
  const dash = await c.req('/app');
  assert.strictEqual(dash.status, 200);
  assert.match(await dash.text(), /Navi reel/);

  const dup = await new Client().req('/signup', { method: 'POST', form: { name: 'x', email: 'asha@example.com', password: 'password123', agree: '1' } });
  assert.strictEqual(dup.status, 400);

  const bad = new Client();
  assert.strictEqual((await bad.req('/login', { method: 'POST', form: { email: 'asha@example.com', password: 'nope-nope' } })).status, 400);
  const good = new Client();
  assert.strictEqual((await good.req('/login', { method: 'POST', form: { email: 'asha@example.com', password: 'password123' } })).status, 302);
  assert.strictEqual((await good.req('/app')).status, 200);

  // Cross-site POST is refused.
  const evil = await good.req('/api/pay/order', { method: 'POST', json: { pack: 'starter' }, headers: { origin: 'https://evil.example' } });
  assert.strictEqual(evil.status, 403);

  await good.req('/logout', { method: 'POST' });
  assert.strictEqual((await good.req('/app')).status, 302);
});

test('upload with SRT makes a watermarked reel, captions can be edited and rendered again', async () => {
  const c = new Client();
  await c.signup('maker@example.com');
  const r = await c.upload({ video: fx.video, srt: fx.srt });
  assert.strictEqual(r.status, 201, await r.clone().text());
  const { id } = await r.json();
  assert.strictEqual(userRow('maker@example.com').free_left, 1);

  // Somebody else cannot see it.
  const other = new Client();
  await other.signup('other@example.com');
  assert.strictEqual((await other.req(`/api/jobs/${id}`)).status, 404);
  assert.strictEqual((await other.req(`/jobs/${id}/video`)).status, 404);

  const j = await c.waitJob(id);
  assert.strictEqual(j.status, 'done', `${j.error}\n${logs.slice(-20).join('\n')}`);
  const row = ctx.db.prepare('SELECT * FROM jobs WHERE id = ?').get(id);
  const saved = JSON.parse(fs.readFileSync(path.join(row.job_dir, 'plan.json'), 'utf8'));
  assert.strictEqual(saved.plan.watermark, 'Made with Test Studio');
  await new Promise((r) => setTimeout(r, 200));
  assert.ok(!fs.existsSync(path.join(ctx.cfg.dataDir, 'jobs', id, 'input.mp4')), 'raw upload is removed');

  const video = await c.req(`/jobs/${id}/video`, { headers: { range: 'bytes=0-99' } });
  assert.strictEqual(video.status, 206);
  assert.strictEqual((await video.arrayBuffer()).byteLength, 100);
  const dl = await c.req(`/jobs/${id}/video?download=1`);
  assert.match(dl.headers.get('content-disposition'), /attachment/);
  assert.strictEqual((await c.req(`/jobs/${id}/srt`)).status, 200);

  const page = await (await c.req(`/jobs/${id}`)).text();
  assert.match(page, /class="cap"/);
  // Only the first caption changes; null means "keep as is".
  const captions = saved.plan.chunks.map((_, i) => (i === 0 ? 'નવું *લખાણ*' : null));
  const rr = await c.req(`/api/jobs/${id}/rerender`, { method: 'POST', json: { captions, hook: 'Navo hook' } });
  assert.strictEqual(rr.status, 200);
  const j2 = await c.waitJob(id);
  assert.strictEqual(j2.status, 'done');
  const after = ctx.db.prepare('SELECT * FROM jobs WHERE id = ?').get(id);
  assert.strictEqual(after.rerenders, 1);
  assert.strictEqual(after.error, null);
  const plan2 = JSON.parse(fs.readFileSync(path.join(after.job_dir, 'plan.json'), 'utf8')).plan;
  assert.strictEqual(plan2.hook.text, 'Navo hook');
  assert.deepStrictEqual(plan2.chunks[0].words.map((w) => w.text), ['નવું', 'લખાણ']);
  assert.strictEqual(plan2.chunks[0].keyword, 1);
  assert.strictEqual(userRow('maker@example.com').free_left, 1, 'rerender costs nothing');
});

test('a broken upload fails and the credit comes back; no credits means 402', async () => {
  const c = new Client();
  await c.signup('broken@example.com');
  const junk = path.join(fx.dir, 'junk.mp4');
  fs.writeFileSync(junk, 'this is not a video');
  const r = await c.upload({ video: junk, srt: fx.srt });
  assert.strictEqual(r.status, 201);
  const j = await c.waitJob((await r.json()).id);
  assert.strictEqual(j.status, 'failed');
  assert.ok(j.error);
  assert.strictEqual(userRow('broken@example.com').free_left, 2);

  const txt = path.join(fx.dir, 'notes.txt');
  fs.writeFileSync(txt, 'x');
  assert.strictEqual((await c.upload({ video: txt, srt: fx.srt })).status, 400);
  assert.strictEqual((await c.upload({ video: fx.video })).status, 400, 'SRT required without a transcription key');

  ctx.db.prepare('UPDATE users SET free_left = 0 WHERE email = ?').run('broken@example.com');
  assert.strictEqual((await c.upload({ video: fx.video, srt: fx.srt })).status, 402);
});

test('Razorpay order, checkout verify and webhook add credits once', async () => {
  const c = new Client();
  await c.signup('buyer@example.com');
  assert.strictEqual((await c.req('/buy')).status, 200);
  const o = await (await c.req('/api/pay/order', { method: 'POST', json: { pack: 'starter' } })).json();
  assert.strictEqual(o.amount, 150000);
  assert.match(o.orderId, /^order_/);
  assert.strictEqual((await c.req('/api/pay/order', { method: 'POST', json: { pack: 'nope' } })).status, 400);

  const bad = await c.req('/api/pay/verify', { method: 'POST', json: { razorpay_order_id: o.orderId, razorpay_payment_id: 'pay_1', razorpay_signature: 'f'.repeat(64) } });
  assert.strictEqual(bad.status, 400);
  assert.strictEqual(userRow('buyer@example.com').credits, 0);

  const sig = crypto.createHmac('sha256', SECRET).update(`${o.orderId}|pay_1`).digest('hex');
  const ok = await c.req('/api/pay/verify', { method: 'POST', json: { razorpay_order_id: o.orderId, razorpay_payment_id: 'pay_1', razorpay_signature: sig } });
  assert.strictEqual(ok.status, 200);
  assert.strictEqual((await ok.json()).credits, 10);
  await c.req('/api/pay/verify', { method: 'POST', json: { razorpay_order_id: o.orderId, razorpay_payment_id: 'pay_1', razorpay_signature: sig } });
  assert.strictEqual(userRow('buyer@example.com').credits, 10, 'second verify adds nothing');

  // Someone else cannot claim this order.
  const thief = new Client();
  await thief.signup('thief@example.com');
  assert.strictEqual((await thief.req('/api/pay/verify', { method: 'POST', json: { razorpay_order_id: o.orderId, razorpay_payment_id: 'pay_1', razorpay_signature: sig } })).status, 404);

  // Webhook for a second order (browser closed before verify).
  const o2 = await (await c.req('/api/pay/order', { method: 'POST', json: { pack: 'pro' } })).json();
  const body = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_2', order_id: o2.orderId } } } });
  const hook = (s) => fetch(`${base}/webhooks/razorpay`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-razorpay-signature': s }, body });
  assert.strictEqual((await hook('0'.repeat(64))).status, 400);
  const good = crypto.createHmac('sha256', WEBHOOK).update(body).digest('hex');
  assert.strictEqual((await hook(good)).status, 200);
  assert.strictEqual((await hook(good)).status, 200);
  assert.strictEqual(userRow('buyer@example.com').credits, 25);
});

test('admin can see stats and give credits; others cannot', async () => {
  const user = new Client();
  await user.signup('plain@example.com');
  assert.strictEqual((await user.req('/admin')).status, 404);
  assert.strictEqual((await user.req('/admin/credits', { method: 'POST', form: { user_id: '1', delta: '99' } })).status, 404);

  const boss = new Client();
  await boss.signup('boss@example.com');
  const page = await boss.req('/admin');
  assert.strictEqual(page.status, 200);
  assert.match(await page.text(), /plain@example.com/);
  const id = userRow('plain@example.com').id;
  await boss.req('/admin/credits', { method: 'POST', form: { user_id: String(id), delta: '5' } });
  assert.strictEqual(userRow('plain@example.com').credits, 5);
  await boss.req('/admin/disable', { method: 'POST', form: { user_id: String(id) } });
  assert.strictEqual((await user.req('/app')).status, 302, 'disabled user is logged out');
});
