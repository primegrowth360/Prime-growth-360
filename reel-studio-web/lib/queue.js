'use strict';
// Job queue in SQLite. A fixed number of workers render one reel each.
// On restart, jobs that were running go back to the queue.
const fs = require('fs');
const path = require('path');
const { tx } = require('./db');

const ENGINE_DIR = path.join(__dirname, '..', '..', 'reel-studio-desktop', 'src', 'pipeline');

function loadEngine() {
  const pipeline = require(ENGINE_DIR);
  const edit = require(path.join(ENGINE_DIR, 'edit.js'));
  return { ...pipeline, applyCaptionEdits: edit.applyCaptionEdits, chunkToText: edit.chunkToText };
}

function createQueue({ db, cfg, log = console.log, engine = loadEngine() }) {
  let running = 0;
  let stopped = false;
  const controllers = new Map();

  db.prepare("UPDATE jobs SET status = 'queued', percent = 0, step = '' WHERE status = 'running'").run();

  function refund(job, reason) {
    tx(db, () => {
      if (job.paid) db.prepare('UPDATE users SET credits = credits + 1 WHERE id = ?').run(job.user_id);
      else db.prepare('UPDATE users SET free_left = free_left + 1 WHERE id = ?').run(job.user_id);
      db.prepare('INSERT INTO credit_log (user_id, delta, reason) VALUES (?, 1, ?)').run(job.user_id, `refund ${job.id}: ${reason}`.slice(0, 200));
    });
  }

  async function work(job) {
    const opts = JSON.parse(job.options);
    const dir = path.join(cfg.dataDir, 'jobs', job.id);
    const controller = new AbortController();
    controllers.set(job.id, controller);
    let lastWrite = 0;
    const setProgress = db.prepare('UPDATE jobs SET percent = ?, step = ? WHERE id = ?');
    const onProgress = (p) => {
      const now = Date.now();
      if (now - lastWrite > 700 || p.percent >= 100) { lastWrite = now; setProgress.run(p.percent, p.label, job.id); }
    };
    if (opts.rerender) return rerender(job, opts, controller, onProgress);
    try {
      const engineName = opts.srtFile ? 'srt' : opts.engine;
      if (!engineName) throw new Error('Transcription mate SRT file upload karo (server par transcription key set nathi).');
      const result = await engine.runJob({
        input: path.join(dir, opts.inputFile),
        srtFile: opts.srtFile ? path.join(dir, opts.srtFile) : null,
        outputDir: path.join(dir, 'out'),
        styleId: job.style,
        language: job.language,
        engine: engineName,
        cutSilence: opts.cutSilence !== false,
        brollOn: opts.brollOn !== false,
        musicOn: opts.musicOn !== false,
        sfxOn: opts.sfxOn !== false,
        musicVolume: opts.musicVolume,
        framing: opts.framing,
        brollKeywords: opts.brollKeywords,
        watermark: job.paid ? null : cfg.watermark,
        maxDuration: job.paid ? cfg.paidMaxSeconds : cfg.freeMaxSeconds,
        settings: cfg.keys,
        fontsDir: cfg.fontsDir,
        cacheDir: path.join(cfg.dataDir, 'cache'),
        signal: controller.signal,
        onProgress,
        onLog: (l) => log(`[job ${job.id}] ${l}`),
      });
      db.prepare(`UPDATE jobs SET status = 'done', percent = 100, step = 'done', output = ?, job_dir = ?, warnings = ?,
        finished_at = datetime('now') WHERE id = ?`).run(result.output, result.jobDir, JSON.stringify(result.warnings || []), job.id);
      // The raw upload is no longer needed once the reel exists.
      fs.rm(path.join(dir, opts.inputFile), { force: true }, () => {});
    } catch (e) {
      const msg = String((e && e.message) || e).split('\n')[0].slice(0, 400);
      log(`[job ${job.id}] failed: ${e && e.stack ? e.stack : e}${e && e.log ? `\n${e.log.slice(-3000)}` : ''}`);
      db.prepare("UPDATE jobs SET status = 'failed', error = ?, finished_at = datetime('now') WHERE id = ?")
        .run(controller.signal.aborted ? 'Cancel karyu.' : msg, job.id);
      refund(job, msg);
    } finally {
      controllers.delete(job.id);
    }
  }

  // Caption edits: render again from the saved plan. A failure keeps the old reel.
  async function rerender(job, opts, controller, onProgress) {
    try {
      const saved = JSON.parse(fs.readFileSync(path.join(job.job_dir, 'plan.json'), 'utf8'));
      const edited = { ...saved, plan: engine.applyCaptionEdits(saved.plan, opts.edits || {}) };
      const output = await engine.renderJob(edited, {
        cacheDir: path.join(cfg.dataDir, 'cache'), signal: controller.signal, onProgress,
        onLog: (l) => log(`[job ${job.id}] ${l}`),
      });
      const clean = { ...opts }; delete clean.rerender; delete clean.edits;
      db.prepare(`UPDATE jobs SET status = 'done', percent = 100, step = 'done', output = ?, error = NULL, options = ?,
        finished_at = datetime('now') WHERE id = ?`).run(output, JSON.stringify(clean), job.id);
    } catch (e) {
      log(`[job ${job.id}] rerender failed: ${e && e.stack ? e.stack : e}`);
      const clean = { ...opts }; delete clean.rerender; delete clean.edits;
      db.prepare("UPDATE jobs SET status = 'done', percent = 100, step = 'done', error = ?, options = ? WHERE id = ?")
        .run(`Fari render na thayu: ${String(e.message || e).split('\n')[0].slice(0, 300)}`, JSON.stringify(clean), job.id);
    } finally {
      controllers.delete(job.id);
    }
  }

  function claim() {
    return tx(db, () => {
      const job = db.prepare("SELECT * FROM jobs WHERE status = 'queued' AND deleted = 0 ORDER BY created_at, rowid LIMIT 1").get();
      if (!job) return null;
      db.prepare("UPDATE jobs SET status = 'running', percent = 0, step = 'Sharu thay che' WHERE id = ?").run(job.id);
      return job;
    });
  }

  function pump() {
    while (!stopped && running < cfg.workers) {
      const job = claim();
      if (!job) return;
      running++;
      work(job).finally(() => { running--; setImmediate(pump); });
    }
  }

  const timer = setInterval(pump, 2000);
  timer.unref();
  setImmediate(pump);

  return {
    kick: () => setImmediate(pump),
    cancel(jobId) { const c = controllers.get(jobId); if (c) c.abort(); },
    position(jobId) {
      const row = db.prepare(`SELECT COUNT(*) AS n FROM jobs WHERE status = 'queued' AND deleted = 0 AND
        (created_at, rowid) < (SELECT created_at, rowid FROM jobs WHERE id = ?)`).get(jobId);
      return row ? row.n : 0;
    },
    stop() { stopped = true; clearInterval(timer); for (const c of controllers.values()) c.abort(); },
    get running() { return running; },
  };
}

/** Delete job files older than the retention period. */
function cleanup(db, cfg, log = console.log) {
  const old = db.prepare(`SELECT id FROM jobs WHERE deleted = 0 AND status IN ('done','failed')
    AND finished_at < datetime('now', ?)`).all(`-${cfg.retentionDays} days`);
  for (const j of old) {
    fs.rmSync(path.join(cfg.dataDir, 'jobs', j.id), { recursive: true, force: true });
    db.prepare('UPDATE jobs SET deleted = 1, output = NULL WHERE id = ?').run(j.id);
  }
  if (old.length) log(`cleanup: removed ${old.length} old jobs`);
  return old.length;
}

module.exports = { createQueue, cleanup, loadEngine, ENGINE_DIR };
