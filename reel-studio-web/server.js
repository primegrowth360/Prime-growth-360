'use strict';
// Prime Reel Studio online: sign up, upload a raw video, get an edited reel.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const Busboy = require('busboy');

const { load, defaultEngine } = require('./lib/config');
const { open, tx } = require('./lib/db');
const auth = require('./lib/auth');
const pay = require('./lib/payments');
const views = require('./lib/views');
const { createQueue, cleanup, ENGINE_DIR } = require('./lib/queue');

const VIDEO_EXT = new Set(['.mp4', '.mov', '.m4v', '.mkv', '.webm']);
const COOKIE = 'rs_session';

function createApp(cfg = load(), { log = console.log, engine } = {}) {
  fs.mkdirSync(path.join(cfg.dataDir, 'jobs'), { recursive: true });
  const db = open(cfg.dbFile);
  const queue = createQueue({ db, cfg, log, ...(engine ? { engine } : {}) });
  const styles = require(path.join(ENGINE_DIR, 'styles.js')).listStyles();
  const styleIds = new Set(styles.map((s) => s.id));
  const { chunkToText } = require(path.join(ENGINE_DIR, 'edit.js'));

  const loginLimit = auth.limiter(10, 15 * 60e3);
  const signupLimit = auth.limiter(cfg.signupsPerHour, 60 * 60e3);
  const uploadLimit = auth.limiter(20, 60 * 60e3);

  const app = express();
  app.disable('x-powered-by');
  if (cfg.trustProxy) app.set('trust proxy', 1);

  // Security headers.
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Content-Security-Policy': "default-src 'self'; script-src 'self' https://checkout.razorpay.com; "
        + "frame-src https://api.razorpay.com https://checkout.razorpay.com; connect-src 'self' https://lumberjack.razorpay.com; "
        + "img-src 'self' data: https:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'self'",
    });
    if (cfg.cookieSecure) res.set('Strict-Transport-Security', 'max-age=31536000');
    next();
  });

  // Razorpay webhook needs the raw body, so it is registered before the parsers.
  app.post('/webhooks/razorpay', express.raw({ type: '*/*', limit: '1mb' }), (req, res) => {
    const r = pay.handleWebhook({ db, cfg, rawBody: req.body || Buffer.alloc(0), signature: req.get('x-razorpay-signature') || '' });
    res.sendStatus(r.status);
  });

  app.use('/static', express.static(path.join(__dirname, 'public'), { maxAge: '1h' }));
  app.use(express.urlencoded({ extended: false, limit: '64kb' }));
  app.use(express.json({ limit: '256kb' }));
  app.use((req, res, next) => { if (!req.body || typeof req.body !== 'object') req.body = {}; next(); });

  // Cross-site POSTs are refused (SameSite=Lax cookies plus this check).
  app.use((req, res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD') return next();
    const origin = req.get('origin');
    if (origin) {
      let host;
      try { host = new URL(origin).host; } catch { host = ''; }
      if (host !== req.get('host')) return res.status(403).send('Bad origin');
    }
    next();
  });

  // Current user.
  app.use((req, res, next) => {
    const token = auth.parseCookies(req.get('cookie'))[COOKIE];
    req.token = token;
    req.user = auth.userForToken(db, token);
    next();
  });

  const send = (res, html, status = 200) => res.status(status).type('html').send(html);
  const msg = (req, res, title, text, status) => {
    const m = views.message({ cfg, user: req.user, title, text, status });
    send(res, m.html, m.status);
  };
  const needUser = (req, res, next) => (req.user ? next() : res.redirect('/login'));
  const needApiUser = (req, res, next) => (req.user ? next() : res.status(401).json({ error: 'Login karo.' }));
  const needAdmin = (req, res, next) => (req.user && req.user.is_admin ? next() : res.status(404).send('Not found'));
  const ip = (req) => req.ip || req.socket.remoteAddress || '';
  const fresh = (id) => db.prepare('SELECT * FROM users WHERE id = ?').get(id);

  function setSession(res, userId) {
    const s = auth.createSession(db, userId);
    res.cookie(COOKIE, s.token, { httpOnly: true, sameSite: 'lax', secure: cfg.cookieSecure, maxAge: s.maxAge, path: '/' });
  }

  // A queued job that has not started: stop it and give its credit back.
  // A queued caption re-render just goes back to the finished reel.
  function unqueue(job, reason) {
    tx(db, () => {
      if (JSON.parse(job.options).rerender) {
        const o = JSON.parse(job.options); delete o.rerender; delete o.edits;
        db.prepare("UPDATE jobs SET status = 'done', percent = 100, step = 'done', options = ? WHERE id = ? AND status = 'queued'")
          .run(JSON.stringify(o), job.id);
        return;
      }
      const r = db.prepare("UPDATE jobs SET status = 'failed', error = ?, finished_at = datetime('now') WHERE id = ? AND status = 'queued'").run(reason, job.id);
      if (r.changes) {
        db.prepare(`UPDATE users SET ${job.paid ? 'credits = credits + 1' : 'free_left = free_left + 1'} WHERE id = ?`).run(job.user_id);
        db.prepare('INSERT INTO credit_log (user_id, delta, reason) VALUES (?, 1, ?)').run(job.user_id, `${reason} ${job.id}`);
      }
    });
  }

  function ownJob(req) {
    const job = db.prepare('SELECT * FROM jobs WHERE id = ?').get(String(req.params.id));
    if (!job || (job.user_id !== req.user.id && !req.user.is_admin)) return null;
    return job;
  }

  // ---------- pages ----------
  app.get('/healthz', (req, res) => res.json({ ok: true, running: queue.running }));
  app.get('/', (req, res) => send(res, views.landing({ cfg, user: req.user, styles })));
  for (const page of ['terms', 'privacy', 'refund', 'contact']) {
    app.get(`/${page}`, (req, res) => send(res, views.legal({ cfg, user: req.user, page })));
  }

  app.get('/signup', (req, res) => (req.user ? res.redirect('/app') : send(res, views.authForm({ cfg, mode: 'signup' }))));
  app.post('/signup', (req, res) => {
    const email = String(req.body.email || '').trim().toLowerCase();
    const name = String(req.body.name || '').trim().slice(0, 80);
    const password = String(req.body.password || '');
    const again = (error, status = 400) => send(res, views.authForm({ cfg, mode: 'signup', error, email, name }), status);
    if (!signupLimit(ip(req))) return again('Bahu vaar try karyu. Thodi var pachi try karo.', 429);
    if (!auth.validEmail(email)) return again('Sachu email lakho.');
    if (password.length < 8 || password.length > 200) return again('Password ochama ocho 8 akshar no rakho.');
    if (!req.body.agree) return again('Terms sweekaro.');
    if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) return again('Aa email thi account pehla thi che. Login karo.');
    const isAdmin = cfg.adminEmails.includes(email) ? 1 : 0;
    const r = db.prepare('INSERT INTO users (email, name, pass_hash, free_left, is_admin) VALUES (?, ?, ?, ?, ?)')
      .run(email, name, auth.hashPassword(password), cfg.freeReels, isAdmin);
    setSession(res, Number(r.lastInsertRowid));
    res.redirect('/app');
  });

  app.get('/login', (req, res) => (req.user ? res.redirect('/app') : send(res, views.authForm({ cfg, mode: 'login' }))));
  app.post('/login', (req, res) => {
    const email = String(req.body.email || '').trim().toLowerCase();
    const again = (error, status = 400) => send(res, views.authForm({ cfg, mode: 'login', error, email }), status);
    if (!loginLimit(`${ip(req)}|${email}`)) return again('Bahu vaar khotu password. 15 minute pachi try karo.', 429);
    const u = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!u || !auth.checkPassword(String(req.body.password || ''), u.pass_hash)) return again('Email athva password khotu che.');
    if (u.disabled) return again('Aa account band che.', 403);
    if (cfg.adminEmails.includes(email) && !u.is_admin) db.prepare('UPDATE users SET is_admin = 1 WHERE id = ?').run(u.id);
    setSession(res, u.id);
    res.redirect('/app');
  });

  app.post('/logout', (req, res) => {
    auth.destroySession(db, req.token);
    res.clearCookie(COOKIE, { path: '/' });
    res.redirect('/');
  });

  app.get('/app', needUser, (req, res) => {
    const jobs = db.prepare('SELECT * FROM jobs WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 50').all(req.user.id);
    send(res, views.dashboard({ cfg, user: req.user, jobs, styles, engine: defaultEngine(cfg) }));
  });

  function captionsFor(job) {
    if (job.status !== 'done' || !job.job_dir || job.deleted) return {};
    try {
      const saved = JSON.parse(fs.readFileSync(path.join(job.job_dir, 'plan.json'), 'utf8'));
      return { captions: saved.plan.chunks.map(chunkToText), hook: (saved.plan.hook && saved.plan.hook.text) || '' };
    } catch { return {}; }
  }

  app.get('/jobs/:id', needUser, (req, res) => {
    const job = ownJob(req);
    if (!job) return msg(req, res, 'Malyu nahi', 'Aa reel nathi.', 404);
    const { captions, hook } = captionsFor(job);
    send(res, views.jobPage({
      cfg, user: req.user, job, position: job.status === 'queued' ? queue.position(job.id) : 0,
      captions, hook, canRerender: job.rerenders < cfg.maxRerenders,
    }));
  });

  app.get('/jobs/:id/video', needUser, (req, res) => {
    const job = ownJob(req);
    if (!job || !job.output || job.deleted || !fs.existsSync(job.output)) return res.status(404).send('Not found');
    const base = (job.original_name || 'reel').replace(/\.[^.]+$/, '').replace(/[^\w\- ]+/g, '').trim().slice(0, 60) || 'reel';
    if (req.query.download) res.attachment(`${base}-${job.style}.mp4`);
    res.sendFile(job.output, { headers: { 'Cache-Control': 'private, max-age=0' } });
  });

  app.get('/jobs/:id/srt', needUser, (req, res) => {
    const job = ownJob(req);
    const file = job && job.job_dir && path.join(job.job_dir, 'transcript.srt');
    if (!file || job.deleted || !fs.existsSync(file)) return res.status(404).send('Not found');
    res.attachment('transcript.srt');
    res.sendFile(file);
  });

  app.post('/jobs/:id/delete', needUser, (req, res) => {
    const job = ownJob(req);
    if (!job) return res.redirect('/app');
    queue.cancel(job.id);
    if (job.status === 'queued') unqueue(job, 'Delete karyu.');
    fs.rmSync(path.join(cfg.dataDir, 'jobs', job.id), { recursive: true, force: true });
    db.prepare('UPDATE jobs SET deleted = 1, output = NULL WHERE id = ?').run(job.id);
    res.redirect('/app');
  });

  // ---------- API ----------
  app.post('/api/jobs', needApiUser, (req, res) => {
    if (!uploadLimit(String(req.user.id))) return res.status(429).json({ error: 'Ek kalak ma bahu badha upload. Thodi var pachi try karo.' });
    const user = fresh(req.user.id);
    if (user.credits + user.free_left < 1) return res.status(402).json({ error: 'Credits khatam. Credits lo.' });
    const busy = db.prepare("SELECT COUNT(*) AS n FROM jobs WHERE user_id = ? AND status IN ('queued','running')").get(user.id).n;
    if (busy >= 3) return res.status(429).json({ error: '3 reels pehla thi line ma che. Te puri thava do.' });

    const id = crypto.randomBytes(9).toString('base64url');
    const dir = path.join(cfg.dataDir, 'jobs', id);
    fs.mkdirSync(dir, { recursive: true });
    const fields = {};
    const files = {};
    const writes = [];
    let failed = null;
    const fail = (status, error) => { if (!failed) failed = { status, error }; };

    let bb;
    try {
      bb = Busboy({ headers: req.headers, limits: { fileSize: cfg.maxUploadMb * 1024 * 1024, files: 2, fields: 20, fieldSize: 4096 } });
    } catch {
      fs.rmSync(dir, { recursive: true, force: true });
      return res.status(400).json({ error: 'Upload samjayu nahi.' });
    }
    bb.on('field', (name, val) => { fields[name] = val; });
    bb.on('file', (name, stream, info) => {
      const ext = path.extname(info.filename || '').toLowerCase();
      let target = null;
      if (name === 'video' && VIDEO_EXT.has(ext)) target = `input${ext}`;
      else if (name === 'srt' && ext === '.srt') target = 'subs.srt';
      if (!target || files[name]) { if (name === 'video') fail(400, 'Fakt MP4, MOV, MKV athva WEBM video chale.'); stream.resume(); return; }
      if (name === 'srt' && !info.filename) { stream.resume(); return; }
      files[name] = { file: target, name: path.basename(info.filename).slice(0, 120) };
      const out = fs.createWriteStream(path.join(dir, target));
      stream.on('limit', () => fail(413, name === 'video' ? `Video ${cfg.maxUploadMb} MB thi motu che.` : 'SRT bahu motu che.'));
      writes.push(new Promise((resolve) => { out.on('close', resolve); out.on('error', (e) => { fail(500, 'File save na thai.'); resolve(e); }); }));
      stream.pipe(out);
    });
    bb.on('error', () => fail(400, 'Upload adhuru rahyu.'));
    bb.on('close', async () => {
      await Promise.all(writes);
      const done = (status, body) => { if (status >= 400) fs.rmSync(dir, { recursive: true, force: true }); res.status(status).json(body); };
      if (failed) return done(failed.status, { error: failed.error });
      if (!files.video) return done(400, { error: 'Video file pasand karo.' });
      if (!fs.statSync(path.join(dir, files.video.file)).size) return done(400, { error: 'Video file khali che.' });
      if (files.srt && !fs.statSync(path.join(dir, files.srt.file)).size) delete files.srt;
      const engineName = defaultEngine(cfg);
      if (!files.srt && !engineName) return done(400, { error: 'Subtitle (.srt) file jaruri che.' });
      const style = styleIds.has(fields.style) ? fields.style : styles[0].id;
      const language = ['gu', 'hi', 'en'].includes(fields.language) ? fields.language : 'gu';
      const bool = (k) => fields[k] === 'on' || fields[k] === 'true' || fields[k] === '1';
      const vol = Number(fields.musicVolume);
      const options = {
        inputFile: files.video.file,
        srtFile: files.srt ? files.srt.file : null,
        engine: engineName,
        cutSilence: bool('cutSilence'),
        brollOn: bool('brollOn'),
        musicOn: bool('musicOn'),
        sfxOn: bool('sfxOn'),
        musicVolume: Number.isFinite(vol) ? Math.min(1, Math.max(0, vol)) : 0.5,
        framing: fields.framing === 'blur' ? 'blur' : 'crop',
        brollKeywords: String(fields.brollKeywords || '').slice(0, 200),
      };
      let paid;
      try {
        paid = tx(db, () => {
          const u = fresh(user.id);
          let isPaid;
          if (u.credits > 0) { isPaid = 1; db.prepare('UPDATE users SET credits = credits - 1 WHERE id = ?').run(u.id); }
          else if (u.free_left > 0) { isPaid = 0; db.prepare('UPDATE users SET free_left = free_left - 1 WHERE id = ?').run(u.id); }
          else return null;
          db.prepare('INSERT INTO credit_log (user_id, delta, reason) VALUES (?, -1, ?)').run(u.id, `job ${id}`);
          db.prepare(`INSERT INTO jobs (id, user_id, style, language, options, original_name, paid)
            VALUES (?, ?, ?, ?, ?, ?, ?)`).run(id, u.id, style, language, JSON.stringify(options), files.video.name, isPaid);
          return isPaid;
        });
      } catch (e) {
        log(`job create failed: ${e.stack || e}`);
        return done(500, { error: 'Server bhul. Fari try karo.' });
      }
      if (paid === null) return done(402, { error: 'Credits khatam. Credits lo.' });
      queue.kick();
      done(201, { id, url: `/jobs/${id}` });
    });
    req.on('aborted', () => fail(400, 'Upload adhuru rahyu.'));
    req.pipe(bb);
  });

  app.get('/api/jobs/:id', needApiUser, (req, res) => {
    const job = ownJob(req);
    if (!job) return res.status(404).json({ error: 'Not found' });
    res.json({
      id: job.id, status: job.status, percent: job.percent, step: job.step, error: job.error,
      position: job.status === 'queued' ? queue.position(job.id) : 0,
    });
  });

  app.post('/api/jobs/:id/cancel', needApiUser, (req, res) => {
    const job = ownJob(req);
    if (!job) return res.status(404).json({ error: 'Not found' });
    if (job.status === 'running') queue.cancel(job.id);
    else if (job.status === 'queued') unqueue(job, 'Cancel karyu.');
    res.json({ ok: true });
  });

  app.post('/api/jobs/:id/rerender', needApiUser, (req, res) => {
    const job = ownJob(req);
    if (!job) return res.status(404).json({ error: 'Not found' });
    if (job.status !== 'done' || job.deleted || !job.job_dir) return res.status(409).json({ error: 'Aa reel hju taiyar nathi.' });
    if (job.rerenders >= cfg.maxRerenders) return res.status(429).json({ error: 'Fari render ni maryada puri thai.' });
    const captions = Array.isArray(req.body.captions) ? req.body.captions.slice(0, 2000).map((c) => (c == null ? undefined : String(c).slice(0, 300))) : undefined;
    const hook = typeof req.body.hook === 'string' ? req.body.hook.slice(0, 60) : undefined;
    const options = { ...JSON.parse(job.options), rerender: true, edits: { captions, hook } };
    db.prepare("UPDATE jobs SET status = 'queued', percent = 0, step = '', error = NULL, rerenders = rerenders + 1, options = ? WHERE id = ?")
      .run(JSON.stringify(options), job.id);
    queue.kick();
    res.json({ ok: true });
  });

  // ---------- payments ----------
  app.get('/buy', needUser, (req, res) => {
    const history = db.prepare('SELECT * FROM payments WHERE user_id = ? ORDER BY created_at DESC LIMIT 20').all(req.user.id);
    send(res, views.buy({ cfg, user: req.user, enabled: pay.enabled(cfg), history }));
  });

  app.post('/api/pay/order', needApiUser, async (req, res) => {
    try {
      const o = await pay.createOrder({ db, cfg, user: req.user, packId: String(req.body.pack || '') });
      res.json({ ...o, name: cfg.business.product, email: req.user.email, userName: req.user.name });
    } catch (e) {
      if (!e.status) log(`order failed: ${e.stack || e}`);
      res.status(e.status || 500).json({ error: e.status ? e.message : 'Payment sharu na thayu.' });
    }
  });

  app.post('/api/pay/verify', needApiUser, (req, res) => {
    try {
      const credits = pay.verifyCheckout({
        db, cfg, user: req.user,
        orderId: req.body.razorpay_order_id, paymentId: req.body.razorpay_payment_id, signature: req.body.razorpay_signature,
      });
      res.json({ ok: true, credits });
    } catch (e) {
      res.status(e.status || 500).json({ error: e.message });
    }
  });

  // ---------- admin ----------
  app.get('/admin', needAdmin, (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase().slice(0, 100);
    const one = (sql) => db.prepare(sql).get().n;
    const stats = {
      users: one('SELECT COUNT(*) AS n FROM users'),
      jobs: one('SELECT COUNT(*) AS n FROM jobs'),
      queued: one("SELECT COUNT(*) AS n FROM jobs WHERE status IN ('queued','running')"),
      failed: one("SELECT COUNT(*) AS n FROM jobs WHERE status = 'failed'"),
      revenue: one("SELECT COALESCE(SUM(amount_paise),0) AS n FROM payments WHERE status = 'paid'"),
    };
    const users = db.prepare(`SELECT u.*, (SELECT COUNT(*) FROM jobs j WHERE j.user_id = u.id) AS jobs FROM users u
      WHERE u.email LIKE ? ORDER BY u.id DESC LIMIT 100`).all(`%${q}%`);
    const jobs = db.prepare(`SELECT j.*, u.email FROM jobs j JOIN users u ON u.id = j.user_id ORDER BY j.created_at DESC, j.rowid DESC LIMIT 50`).all();
    send(res, views.admin({ cfg, user: req.user, stats, users, jobs, q }));
  });

  app.post('/admin/credits', needAdmin, (req, res) => {
    const userId = Number(req.body.user_id);
    const delta = Math.trunc(Number(req.body.delta));
    if (userId && delta && Math.abs(delta) <= 10000) {
      tx(db, () => {
        db.prepare('UPDATE users SET credits = MAX(0, credits + ?) WHERE id = ?').run(delta, userId);
        db.prepare('INSERT INTO credit_log (user_id, delta, reason) VALUES (?, ?, ?)').run(userId, delta, `admin ${req.user.email}`);
      });
    }
    res.redirect('/admin');
  });

  app.post('/admin/disable', needAdmin, (req, res) => {
    const userId = Number(req.body.user_id);
    if (userId && userId !== req.user.id) {
      db.prepare('UPDATE users SET disabled = 1 - disabled WHERE id = ?').run(userId);
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
    }
    res.redirect('/admin');
  });

  app.use((req, res) => msg(req, res, 'Malyu nahi', 'Aa page nathi.', 404));
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    log(`error: ${err.stack || err}`);
    if (res.headersSent) return;
    if (req.path.startsWith('/api/')) return res.status(err.status || 500).json({ error: 'Server bhul.' });
    msg(req, res, 'Bhul', 'Kaik khotu thayu. Fari try karo.', err.status || 500);
  });

  const cleaner = setInterval(() => { try { cleanup(db, cfg, log); } catch (e) { log(`cleanup: ${e}`); } }, 60 * 60e3);
  cleaner.unref();
  try { cleanup(db, cfg, log); } catch (e) { log(`cleanup: ${e}`); }

  return { app, db, queue, cfg, close() { clearInterval(cleaner); queue.stop(); db.close(); } };
}

if (require.main === module) {
  const cfg = load();
  const { app, close } = createApp(cfg);
  const server = app.listen(cfg.port, () => {
    console.log(`${cfg.business.product} listening on :${cfg.port} (data: ${cfg.dataDir})`);
    if (!defaultEngine(cfg)) console.log('Note: no ELEVENLABS_API_KEY / OPENAI_API_KEY set, users must upload an SRT.');
    if (!pay.enabled(cfg)) console.log('Note: Razorpay keys not set, buying credits is off.');
  });
  server.requestTimeout = 0; // large uploads on slow connections
  const stop = () => { server.close(); close(); process.exit(0); };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

module.exports = { createApp };
