'use strict';
// API calls against local fakes: request shape and error handling.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { planWithClaude, finalisePlan } = require('../../src/pipeline/plan');
const { getStyle } = require('../../src/pipeline/styles');
const { transcribe } = require('../../src/pipeline/transcribe');
const { resolveBroll } = require('../../src/pipeline/broll');

const WORDS = Array.from({ length: 12 }, (_, i) => ({ text: `w${i}`, start: i * 0.6, end: i * 0.6 + 0.5 }));

function fakeAnthropic(handler) {
  return new Promise((resolve) => {
    const seen = [];
    const server = http.createServer((req, res) => {
      let body = '';
      req.on('data', (d) => { body += d; });
      req.on('end', () => {
        seen.push({ url: req.url, headers: req.headers, body: JSON.parse(body || '{}') });
        handler(req, res, seen[seen.length - 1]);
      });
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, seen, url: `http://127.0.0.1:${server.address().port}` }));
  });
}

function message(text, stop = 'end_turn') {
  return JSON.stringify({
    id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-5', stop_reason: stop, stop_sequence: null,
    content: [{ type: 'text', text }], usage: { input_tokens: 10, output_tokens: 10 },
  });
}

test('planWithClaude sends a structured-output request and parses the plan', async () => {
  const plan = {
    hook: 'w0 w1', music_mood: 'calm', zooms: [3],
    captions: [{ first_word: 0, last_word: 3, keyword_word: 1 }, { first_word: 4, last_word: 7, keyword_word: 5 }, { first_word: 8, last_word: 11, keyword_word: -1 }],
    broll: [{ first_word: 4, last_word: 8, query: 'office desk' }],
  };
  const fake = await fakeAnthropic((req, res) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(message(JSON.stringify(plan))); });
  process.env.REEL_ANTHROPIC_BASE_URL = fake.url;
  try {
    const r = await planWithClaude({ words: WORDS, settings: { anthropicKey: 'sk-test' }, style: getStyle('green'), language: 'gu' });
    assert.equal(r.warning, null);
    assert.deepEqual(r.raw, plan);
    const req = fake.seen[0];
    assert.match(req.url, /\/v1\/messages/);
    assert.equal(req.body.model, 'claude-opus-5-5');
    assert.equal(req.body.fallbacks, 'default');
    assert.match(String(req.headers['anthropic-beta']), /server-side-fallback-2026-07-01/);
    assert.equal(req.body.output_config.format.type, 'json_schema');
    assert.equal(req.body.output_config.effort, 'medium');
    assert.ok(req.headers['x-api-key'] === 'sk-test' || req.headers.authorization === 'Bearer sk-test', 'key is sent');
    const final = finalisePlan({ raw: r.raw, words: WORDS, duration: 7.2, style: getStyle('green') });
    assert.equal(final.source, 'claude');
    assert.equal(final.chunks.length, 3);
    assert.equal(final.broll[0].query, 'office desk');
  } finally {
    delete process.env.REEL_ANTHROPIC_BASE_URL;
    fake.server.close();
  }
});

test('planWithClaude falls back to rules on bad key, refusal or bad JSON', async () => {
  const cases = [
    [(req, res) => { res.writeHead(401, { 'content-type': 'application/json' }); res.end('{"type":"error","error":{"type":"authentication_error","message":"bad key"}}'); }, /API key khoti/],
    [(req, res) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(message('', 'refusal')); }, /plan na banavyo/],
    [(req, res) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(message('not json')); }, /samjayo nahi/],
  ];
  for (const [handler, expected] of cases) {
    const fake = await fakeAnthropic(handler);
    process.env.REEL_ANTHROPIC_BASE_URL = fake.url;
    try {
      const r = await planWithClaude({ words: WORDS, settings: { anthropicKey: 'sk-test' }, style: getStyle('lime'), language: 'gu' });
      assert.equal(r.raw, null);
      assert.match(r.warning, expected);
    } finally {
      delete process.env.REEL_ANTHROPIC_BASE_URL;
      fake.server.close();
    }
  }
});

test('planWithClaude without a key does nothing', async () => {
  assert.deepEqual(await planWithClaude({ words: WORDS, settings: {}, style: getStyle('lime'), language: 'gu' }), { raw: null, warning: null });
});

test('ElevenLabs and OpenAI transcription requests and responses', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-api-'));
  const audio = path.join(dir, 'a.mp3');
  fs.writeFileSync(audio, Buffer.alloc(2000, 1));
  const realFetch = global.fetch;
  t.after(() => { global.fetch = realFetch; fs.rmSync(dir, { recursive: true, force: true }); });
  const calls = [];
  global.fetch = async (url, init) => {
    calls.push({ url, init });
    if (url.includes('elevenlabs')) {
      return new Response(JSON.stringify({ words: [
        { text: 'આજે', start: 0.1, end: 0.4, type: 'word' }, { text: ' ', start: 0.4, end: 0.5, type: 'spacing' },
        { text: 'શીખીશું', start: 0.5, end: 1.1, type: 'word' }] }), { status: 200 });
    }
    if (url.includes('openai')) {
      return new Response(JSON.stringify({ words: [{ word: 'hello', start: 0, end: 0.5 }] }), { status: 200 });
    }
    return new Response('nope', { status: 404 });
  };
  const words = await transcribe({ engine: 'elevenlabs', audioFile: audio, language: 'gu', settings: { elevenlabsKey: 'k' } });
  assert.deepEqual(words.map((w) => w.text), ['આજે', 'શીખીશું']);
  const form = calls[0].init.body;
  assert.equal(calls[0].init.headers['xi-api-key'], 'k');
  assert.equal(form.get('language_code'), 'guj');
  assert.equal(form.get('model_id'), 'scribe_v1');
  const w2 = await transcribe({ engine: 'openai', audioFile: audio, language: 'hi', settings: { openaiKey: 'o' } });
  assert.equal(w2[0].text, 'hello');
  assert.equal(calls[1].init.body.get('language'), 'hi');
  global.fetch = async () => new Response('{"detail":"bad"}', { status: 401 });
  await assert.rejects(transcribe({ engine: 'elevenlabs', audioFile: audio, language: 'gu', settings: { elevenlabsKey: 'k' } }), /API key khoti/);
});

test('Pexels B-roll search, download and caching; failures never throw', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-api-'));
  const realFetch = global.fetch;
  t.after(() => { global.fetch = realFetch; fs.rmSync(dir, { recursive: true, force: true }); });
  let downloads = 0;
  global.fetch = async (url, init) => {
    if (url.startsWith('https://api.pexels.com/')) {
      assert.equal(init.headers.Authorization, 'px');
      if (url.includes('nothing')) return new Response(JSON.stringify({ videos: [] }), { status: 200 });
      return new Response(JSON.stringify({ videos: [{ duration: 8, video_files: [
        { link: 'https://v/small.mp4', file_type: 'video/mp4', height: 640 },
        { link: 'https://v/hd.mp4', file_type: 'video/mp4', height: 1920 }] }] }), { status: 200 });
    }
    if (url === 'https://v/hd.mp4') { downloads++; return new Response(Buffer.alloc(20_000, 2), { status: 200 }); }
    if (url.includes('pixabay')) return new Response('err', { status: 500 });
    throw new Error(`unexpected ${url}`);
  };
  const items = [{ start: 2, end: 5, query: 'office desk' }, { start: 7, end: 10, query: 'nothing here' }];
  const settings = { pexelsKey: 'px', pixabayKey: 'pb' };
  const r = await resolveBroll(items, { settings, cacheDir: dir });
  assert.equal(r.broll.length, 1);
  assert.equal(r.broll[0].source, 'pexels');
  assert.equal(downloads, 1);
  assert.ok(r.warnings.some((w) => /nothing here/.test(w)));
  const again = await resolveBroll([items[0]], { settings, cacheDir: dir });
  assert.equal(again.broll[0].source, 'cache');
  assert.equal(downloads, 1, 'second time comes from cache');
});
