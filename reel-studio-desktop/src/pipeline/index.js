'use strict';
// Orchestrates one job: raw video -> edited 9:16 reel.
const fs = require('fs');
const path = require('path');
const { probe, checkFfmpeg } = require('./ffmpeg');
const { parseSilences, keepSegments, remapWords, totalLength } = require('./timeline');
const { transcribe } = require('./transcribe');
const { finalisePlan, planWithClaude } = require('./plan');
const { buildAss } = require('./captions');
const { resolveBroll } = require('./broll');
const { ensureSounds } = require('./sounds');
const render = require('./render');
const { getStyle } = require('./styles');
const { toSrt } = require('./text');

const STEPS = [
  ['probe', 'Video check', 2],
  ['audio', 'Audio kadhvo', 3],
  ['transcribe', 'Transcription (bolela shabdo)', 15],
  ['silence', 'Silence shodhvi', 4],
  ['prepare', 'Silence kapvi + 30fps', 18],
  ['plan', 'AI edit plan', 10],
  ['broll', 'B-roll shodhvo', 8],
  ['render', 'Final reel render', 40],
];

function progressTracker(onProgress) {
  const total = STEPS.reduce((a, s) => a + s[2], 0);
  const before = {};
  let acc = 0;
  for (const [id, , w] of STEPS) { before[id] = acc; acc += w; }
  const weight = Object.fromEntries(STEPS.map(([id, , w]) => [id, w]));
  const label = Object.fromEntries(STEPS.map(([id, l]) => [id, l]));
  return (id, frac = 0, detail = '') => {
    const pct = Math.min(100, ((before[id] + weight[id] * Math.max(0, Math.min(1, frac))) / total) * 100);
    onProgress({ step: id, label: label[id], percent: Math.round(pct * 10) / 10, detail });
  };
}

function copyFonts(fontsDir, jobDir) {
  const dst = path.join(jobDir, 'fonts');
  fs.mkdirSync(dst, { recursive: true });
  for (const f of fs.readdirSync(fontsDir)) {
    if (/\.(ttf|otf)$/i.test(f)) fs.copyFileSync(path.join(fontsDir, f), path.join(dst, f));
  }
}

function safeName(file) {
  return path.basename(file, path.extname(file)).replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 40) || 'video';
}

/**
 * opts: input, outputDir, styleId, language, engine (elevenlabs|openai|srt), srtFile,
 *       cutSilence, musicOn, sfxOn, musicVolume, framing, brollOn, brollKeywords,
 *       settings {anthropicKey, openaiKey, elevenlabsKey, pexelsKey, pixabayKey, brollFolder, claudeModel},
 *       fontsDir, cacheDir, onProgress, onLog, signal
 */
async function runJob(opts) {
  const { styleId, language = 'gu', engine, settings, signal } = opts;
  const input = opts.input ? path.resolve(opts.input) : opts.input;
  const style = getStyle(styleId);
  const log = opts.onLog || (() => {});
  const step = progressTracker(opts.onProgress || (() => {}));
  const warnings = [];
  if (!input || !fs.existsSync(input)) throw new Error('Video file malti nathi (input not found).');

  const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
  const jobDir = path.join(path.resolve(opts.outputDir), `${safeName(input)}-${styleId}-${stamp}`);
  fs.mkdirSync(jobDir, { recursive: true });
  copyFonts(opts.fontsDir, jobDir);
  log(`Job folder: ${jobDir}`);

  step('probe');
  await checkFfmpeg();
  const info = await probe(input);
  if (!info.hasAudio) throw new Error('Aa video ma audio nathi. Bolta hoy evo video pasand karo.');
  if (!info.duration || info.duration < 1) throw new Error('Video bahu nano che (1 second thi ocho).');
  if (opts.maxDuration && info.duration > opts.maxDuration + 0.5) {
    throw new Error(`Video ${Math.round(info.duration)} second no che; aa plan ma vadhu ma vadhu ${opts.maxDuration} second chale.`);
  }
  log(`Source: ${info.width}x${info.height}, ${info.duration.toFixed(1)} s`);

  // rawWords: a transcript from an earlier stopAfter:'words' run (no second transcription).
  const preWords = Array.isArray(opts.rawWords) && opts.rawWords.length ? opts.rawWords : null;
  step('audio');
  const audioFile = path.join(jobDir, 'audio.mp3');
  if (engine !== 'srt' && !preWords) await render.extractAudio({ input, output: audioFile, jobDir, signal });

  step('transcribe', 0, preWords ? 'saved' : engine);
  let words = preWords
    ? preWords.map((w) => ({ ...w }))
    : await transcribe({ engine, audioFile, srtFile: opts.srtFile && path.resolve(opts.srtFile), language, settings, signal });
  const rawWords = words.map((w) => ({ ...w }));
  log(`Transcript: ${words.length} words`);

  step('silence');
  let segs = null;
  if (opts.cutSilence !== false) {
    const stderr = await render.detectSilence({ input, signal });
    const silences = parseSilences(stderr, info.duration);
    segs = keepSegments(silences, info.duration);
    const cutAway = info.duration - totalLength(segs);
    log(`Silence: ${silences.length} pauses, ${cutAway.toFixed(1)} s removed`);
    if (cutAway < 0.3) segs = null;
  }
  if (segs) words = remapWords(words, segs);
  if (!words.length) throw new Error('Silence kapya pachi koi shabd na bachya. "Silence kapvi" band kari ne try karo.');
  if (opts.stopAfter === 'words') {
    // Hand the words to an outside planner (e.g. an agent); render later with rawWords + rawPlan.
    return { jobDir, rawWords, words, sourceDuration: info.duration, width: info.width, height: info.height };
  }

  step('prepare');
  const prepared = path.join(jobDir, 'prepared.mp4');
  const expected = segs ? totalLength(segs) : info.duration;
  await render.prepareSource({
    input, output: prepared, segs, jobDir, signal,
    onTime: (t) => step('prepare', t / expected),
  });
  const pinfo = await probe(prepared);
  const duration = pinfo.duration;

  step('plan', 0, opts.rawPlan ? 'given' : settings.anthropicKey ? 'Claude' : 'rules');
  const brollWanted = opts.brollOn !== false;
  const { raw, warning } = opts.rawPlan
    ? { raw: opts.rawPlan, warning: null }
    : await planWithClaude({ words, settings, style, language, signal });
  if (warning) warnings.push(warning);
  const manual = String(opts.brollKeywords || '').split(',').map((s) => s.trim()).filter(Boolean);
  const plan = finalisePlan({ raw, words, duration, style, manualBrollQueries: manual });
  if (!brollWanted) plan.broll = [];
  if (opts.watermark) plan.watermark = String(opts.watermark).slice(0, 40);
  log(`Plan (${plan.source}): ${plan.chunks.length} captions, ${plan.broll.length} B-roll, ${plan.zooms.length} zooms`);

  step('broll');
  if (plan.broll.length) {
    const r = await resolveBroll(plan.broll, { settings, cacheDir: path.resolve(opts.cacheDir, 'broll'), signal, log });
    plan.broll = r.broll;
    warnings.push(...r.warnings);
  }

  const job = {
    jobDir, input, prepared, styleId, duration, srcW: pinfo.width, srcH: pinfo.height,
    framing: opts.framing || 'crop', musicOn: opts.musicOn !== false, sfxOn: opts.sfxOn !== false,
    musicVolume: opts.musicVolume == null ? 0.5 : Number(opts.musicVolume),
    language, plan,
  };
  fs.writeFileSync(path.join(jobDir, 'transcript.srt'), toSrt(plan.chunks.map((c) => ({
    start: c.start, end: c.end, text: c.words.map((w) => w.text).join(' '),
  }))));
  const output = await renderJob(job, { ...opts, step, log });
  return { ...job, output, warnings };
}

/** Render (or re-render after caption edits) from a saved job. */
async function renderJob(job, opts) {
  const style = getStyle(job.styleId);
  const step = opts.step || progressTracker(opts.onProgress || (() => {}));
  const log = opts.log || opts.onLog || (() => {});
  const plan = job.plan;
  fs.writeFileSync(path.join(job.jobDir, 'plan.json'), JSON.stringify(job, null, 2));
  fs.writeFileSync(path.join(job.jobDir, 'captions.ass'), buildAss(plan, style));
  const sounds = ensureSounds(path.resolve(opts.cacheDir, 'sounds'), plan.musicMood);
  if (opts.customMusic && fs.existsSync(opts.customMusic)) sounds.music = opts.customMusic;
  const output = path.join(job.jobDir, `reel-${job.styleId}.mp4`);
  step('render', 0);
  await render.renderFinal({
    jobDir: job.jobDir, source: job.prepared, output, plan, style, duration: job.duration,
    srcW: job.srcW, srcH: job.srcH, framing: job.framing, sounds,
    musicOn: job.musicOn, sfxOn: job.sfxOn, musicVolume: job.musicVolume,
    onTime: (t) => step('render', t / job.duration), signal: opts.signal,
  });
  step('render', 1, 'done');
  log(`Done: ${output}`);
  return output;
}

module.exports = { runJob, renderJob, STEPS };
