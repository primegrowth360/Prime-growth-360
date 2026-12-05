'use strict';
// Full renders through FFmpeg for every style (no network, no API keys).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { runJob, renderJob } = require('../../src/pipeline');
const { applyCaptionEdits } = require('../../src/pipeline/edit');
const { makeFixtures, probe, grabPixel, FONTS } = require('./fixtures');

let fx;
test.before(async () => { fx = await makeFixtures(); });
test.after(() => { if (fx && !process.env.KEEP) fs.rmSync(fx.dir, { recursive: true, force: true }); });

function baseOpts(extra = {}) {
  return {
    input: fx.video, outputDir: fx.out, language: 'gu', engine: 'srt', srtFile: fx.srt,
    cutSilence: true, musicOn: true, sfxOn: true, brollOn: true, brollKeywords: 'money',
    settings: { brollFolder: fx.brollDir }, fontsDir: FONTS, cacheDir: fx.cache, ...extra,
  };
}

for (const styleId of ['lime', 'green', 'ribbon']) {
  test(`renders a 1080x1920 reel in style ${styleId}`, { timeout: 180_000 }, async () => {
    const progress = [];
    const job = await runJob(baseOpts({ styleId, onProgress: (p) => progress.push(p.percent) }));
    assert.ok(fs.existsSync(job.output));
    const info = await probe(job.output);
    assert.equal(info.width, 1080);
    assert.equal(info.height, 1920);
    assert.ok(info.hasAudio);
    // 14 s source with three ~1.4 s pauses and a trailing pause: about 10.5 s after cuts.
    assert.ok(info.duration > 9.5 && info.duration < 11.5, `duration ${info.duration}`);
    assert.equal(job.plan.broll.length, 1);
    assert.equal(job.plan.broll[0].source, 'local');
    assert.ok(progress.length > 5 && progress[progress.length - 1] === 100);
    for (const f of ['plan.json', 'captions.ass', 'transcript.srt']) assert.ok(fs.existsSync(path.join(job.jobDir, f)), f);
    if (styleId === 'green') {
      const [r, g, b] = await grabPixel(job.output, 8, 1, 2); // progress bar at the top
      assert.ok(g > 180 && r < 200 && b < 140, `progress bar colour ${r},${g},${b}`);
    }
  });
}

test('blur framing, no music/SFX, no silence cut, then re-render with edited captions', { timeout: 180_000 }, async () => {
  const job = await runJob(baseOpts({ styleId: 'green', framing: 'blur', musicOn: false, sfxOn: false, cutSilence: false, brollOn: false }));
  const info = await probe(job.output);
  assert.ok(info.duration > 13.5, `duration ${info.duration}`);
  assert.equal(job.plan.broll.length, 0);
  const plan = applyCaptionEdits(job.plan, { captions: ['નવું *લખાણ*'], hook: 'Navo hook' });
  const out = await renderJob({ ...job, plan }, { cacheDir: fx.cache });
  assert.ok(fs.existsSync(out));
  const ass = fs.readFileSync(path.join(job.jobDir, 'captions.ass'), 'utf8');
  assert.match(ass, /લખાણ/);
  assert.match(ass, /Navo/);
});

test('portrait source and custom music file', { timeout: 180_000 }, async () => {
  const p = await makeFixtures({ landscape: false });
  try {
    const music = path.join(p.dir, 'music.wav');
    const { ensureSounds } = require('../../src/pipeline/sounds');
    fs.copyFileSync(ensureSounds(path.join(p.dir, 's'), 'calm').music, music);
    const job = await runJob({ ...baseOpts({ styleId: 'lime' }), input: p.video, srtFile: p.srt, customMusic: music });
    const info = await probe(job.output);
    assert.equal(info.width, 1080);
  } finally { fs.rmSync(p.dir, { recursive: true, force: true }); }
});

test('clear errors for bad input', async () => {
  await assert.rejects(runJob(baseOpts({ styleId: 'lime', input: path.join(fx.dir, 'missing.mp4') })), /malti nathi/);
  await assert.rejects(runJob(baseOpts({ styleId: 'lime', engine: 'elevenlabs', settings: {} })), /ElevenLabs API key/);
  await assert.rejects(runJob(baseOpts({ styleId: 'nope' })), /Unknown style/);
  const empty = path.join(fx.dir, 'empty.srt');
  fs.writeFileSync(empty, 'nothing here');
  await assert.rejects(runJob(baseOpts({ styleId: 'lime', srtFile: empty })), /SRT file khali/);
  const silent = path.join(fx.dir, 'silent.mp4');
  const { ffmpeg } = require('../../src/pipeline/ffmpeg');
  await ffmpeg(['-f', 'lavfi', '-i', 'testsrc2=s=320x240:d=2', '-an', silent]);
  await assert.rejects(runJob(baseOpts({ styleId: 'lime', input: silent })), /audio nathi/);
});

test('cancel stops a running job', { timeout: 60_000 }, async () => {
  const controller = new AbortController();
  const p = runJob(baseOpts({ styleId: 'lime', signal: controller.signal, onProgress: (x) => { if (x.step === 'prepare') controller.abort(); } }));
  await assert.rejects(p, /Cancelled|abort/i);
});

test('audio track shorter than the picture still renders with music and SFX', { timeout: 180_000 }, async () => {
  const { ffmpeg } = require('../../src/pipeline/ffmpeg');
  const short = path.join(fx.dir, 'short-audio.mp4');
  await ffmpeg(['-f', 'lavfi', '-i', 'testsrc2=s=720x1280:r=30:d=10',
    '-f', 'lavfi', '-i', "aevalsrc='0.4*sin(2*PI*220*t)':s=48000:d=7",
    '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', short]);
  const srt = path.join(fx.dir, 'short.srt');
  fs.writeFileSync(srt, '1\n00:00:00,500 --> 00:00:06,500\nઆજે આપણે શીખીશું\n');
  const job = await runJob(baseOpts({ input: short, srtFile: srt, styleId: 'lime', cutSilence: false, brollOn: false }));
  const info = await probe(job.output);
  assert.ok(info.hasAudio);
  assert.ok(info.duration > 9.5 && info.duration < 10.5, `duration ${info.duration}`);
});

test('words first, then render with an outside plan and the saved words', { timeout: 180_000 }, async () => {
  const { checkPlan } = require('../../src/pipeline/plan');
  const { getStyle } = require('../../src/pipeline/styles');
  const first = await runJob(baseOpts({ styleId: 'green', stopAfter: 'words' }));
  assert.ok(first.words.length > 10);
  assert.ok(!fs.existsSync(path.join(first.jobDir, 'prepared.mp4')), 'stops before rendering');
  const n = first.words.length;
  const captions = [];
  for (let i = 0; i < n; i += 3) captions.push({ first_word: i, last_word: Math.min(n - 1, i + 2), keyword_word: i });
  const plan = { hook: 'My hook', captions, broll: [], zooms: [0], music_mood: 'calm' };
  assert.deepEqual(checkPlan(plan, first.words, getStyle('green')), []);
  const job = await runJob(baseOpts({ styleId: 'green', engine: 'srt', rawWords: first.rawWords, rawPlan: plan, brollOn: false }));
  assert.equal(job.plan.source, 'claude');
  assert.equal(job.plan.hook.text, 'My hook');
  assert.equal(job.plan.chunks.length, captions.length);
  assert.equal(job.plan.musicMood, 'calm');
  assert.deepEqual(job.plan.chunks.map((c) => c.words.map((w) => w.text).join(' ')),
    captions.map((c) => first.words.slice(c.first_word, c.last_word + 1).map((w) => w.text).join(' ')));
});
