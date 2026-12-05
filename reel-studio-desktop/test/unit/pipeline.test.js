'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseSilences, keepSegments, mapTime, remapWords, totalLength } = require('../../src/pipeline/timeline');
const { parseSrt, cuesToWords, scriptOf, toSrt } = require('../../src/pipeline/text');
const { finalisePlan, heuristicChunks, chunksFromModel } = require('../../src/pipeline/plan');
const { buildAss, assColor } = require('../../src/pipeline/captions');
const { getStyle, listStyles } = require('../../src/pipeline/styles');
const { applyCaptionEdits, parseEdited, chunkToText } = require('../../src/pipeline/edit');
const { buildGraph, sfxEvents, loopsFor } = require('../../src/pipeline/render');
const { run } = require('../../src/pipeline/ffmpeg');
const { bestLocal } = require('../../src/pipeline/broll');

const SRT = `1
00:00:00,000 --> 00:00:02,000
આજે આપણે શીખીશું

2
00:00:03,000 --> 00:00:05,500
AI Video Editing સરળ છે
`;

test('parseSrt + cuesToWords', () => {
  const cues = parseSrt(`﻿${SRT.replace(/\n/g, '\r\n')}`);
  assert.equal(cues.length, 2);
  assert.equal(cues[1].start, 3);
  const words = cuesToWords(cues);
  assert.equal(words.length, 8);
  assert.equal(words[0].start, 0);
  assert.ok(Math.abs(words[2].end - 2) < 0.01);
  assert.equal(words[2].brk, true);
  assert.ok(words.every((w) => w.end > w.start));
});

test('parseSrt ignores broken blocks', () => {
  assert.deepEqual(parseSrt('garbage\n\n1\nnot a time\nx'), []);
  assert.equal(parseSrt('1\n00:00:01,000 --> 00:00:00,500\nbackwards').length, 0);
});

test('scriptOf', () => {
  assert.equal(scriptOf('આજે'), 'gu');
  assert.equal(scriptOf('पैसा'), 'hi');
  assert.equal(scriptOf('Video'), 'latin');
  assert.equal(scriptOf('123'), 'other');
});

test('silence parsing, keep segments and time mapping', () => {
  const stderr = [
    '[silencedetect @ 0x1] silence_start: 2.5',
    '[silencedetect @ 0x1] silence_end: 4.0 | silence_duration: 1.5',
    '[silencedetect @ 0x1] silence_start: 9.0',
  ].join('\n');
  const sil = parseSilences(stderr, 10);
  assert.deepEqual(sil, [{ start: 2.5, end: 4 }, { start: 9, end: 10 }]);
  const segs = keepSegments(sil, 10);
  assert.deepEqual(segs, [{ start: 0, end: 2.62 }, { start: 3.88, end: 9.12 }]);
  assert.ok(Math.abs(totalLength(segs) - 7.86) < 1e-6);
  assert.equal(mapTime(1, segs), 1);
  assert.equal(mapTime(3, segs), null);
  assert.ok(Math.abs(mapTime(5, segs) - (2.62 + 1.12)) < 1e-6);
  const words = remapWords([{ text: 'a', start: 0.5, end: 1 }, { text: 'gap', start: 3, end: 3.4 }, { text: 'b', start: 4, end: 4.5 }], segs);
  assert.deepEqual(words.map((w) => w.text), ['a', 'b']);
  assert.ok(words[1].start > words[0].end);
});

test('keepSegments with no silence keeps everything', () => {
  assert.deepEqual(keepSegments([], 7.5), [{ start: 0, end: 7.5 }]);
});

test('heuristic chunks obey limits and subtitle breaks', () => {
  const words = cuesToWords(parseSrt(SRT));
  const chunks = heuristicChunks(words, { maxWords: 3, maxChars: 18 });
  const flat = chunks.flatMap((c) => c.idx);
  assert.deepEqual(flat, words.map((_, i) => i));
  assert.ok(chunks.every((c) => c.idx.length <= 3));
  assert.ok(chunks.some((c) => c.idx[c.idx.length - 1] === 2), 'breaks at end of first subtitle');
});

test('model chunks are validated', () => {
  const words = cuesToWords(parseSrt(SRT));
  const good = [{ first_word: 0, last_word: 2, keyword_word: 2 }, { first_word: 3, last_word: 7, keyword_word: 5 }];
  const ok = chunksFromModel(good, words, { maxWords: 4 });
  assert.ok(ok);
  assert.deepEqual(ok.flatMap((c) => c.idx), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.equal(chunksFromModel([{ first_word: 0, last_word: 3, keyword_word: 0 }], words, { maxWords: 4 }), null);
  assert.equal(chunksFromModel([{ first_word: 1, last_word: 7, keyword_word: 2 }], words, { maxWords: 9 }), null);
});

test('finalisePlan works without Claude and with a broken Claude answer', () => {
  const words = cuesToWords(parseSrt(SRT));
  for (const style of listStyles().map((s) => getStyle(s.id))) {
    const plan = finalisePlan({ raw: null, words, duration: 5.5, style, manualBrollQueries: ['money'] });
    assert.equal(plan.source, 'rules');
    assert.ok(plan.chunks.length >= 2);
    assert.ok(plan.hook.text.length > 0);
    const bad = finalisePlan({ raw: { captions: 'x', broll: [{ first_word: 99, last_word: -3, query: '' }], zooms: [100], hook: '', music_mood: 'weird' }, words, duration: 5.5, style });
    assert.ok(bad.chunks.length >= 2);
    assert.equal(bad.musicMood, 'upbeat');
    assert.deepEqual(bad.zooms, []);
  }
});

test('finalisePlan uses Claude B-roll and keeps it inside the video', () => {
  const words = Array.from({ length: 30 }, (_, i) => ({ text: `w${i}`, start: i * 0.5, end: i * 0.5 + 0.4 }));
  const raw = {
    hook: 'big hook', music_mood: 'calm', zooms: [2, 3, 20],
    captions: Array.from({ length: 10 }, (_, i) => ({ first_word: i * 3, last_word: i * 3 + 2, keyword_word: i * 3 + 1 })),
    broll: [{ first_word: 0, last_word: 5, query: 'doctor checking patient!' }, { first_word: 6, last_word: 9, query: 'overlap' }, { first_word: 20, last_word: 29, query: 'city' }],
  };
  const plan = finalisePlan({ raw, words, duration: 15, style: getStyle('green') });
  assert.equal(plan.source, 'claude');
  assert.equal(plan.musicMood, 'calm');
  assert.equal(plan.chunks.length, 10);
  assert.equal(plan.chunks[0].keyword, 1);
  assert.equal(plan.broll[0].query, 'doctor checking patient');
  assert.ok(plan.broll[0].start >= 2);
  assert.ok(plan.broll.every((b) => b.end <= 14.5 && b.end - b.start <= 5));
  assert.equal(plan.zooms.length, 2, 'zooms closer than 4 s are merged');
});

test('ASS output has one keyword colour and per-script fonts', () => {
  const words = cuesToWords(parseSrt(SRT));
  const style = getStyle('lime');
  const plan = finalisePlan({ raw: null, words, duration: 5.5, style });
  const ass = buildAss(plan, style);
  assert.match(ass, /PlayResX: 1080/);
  assert.match(ass, /\\fnNoto Sans Gujarati Black/);
  assert.match(ass, /\\fnAnton/);
  assert.match(ass, /&H8CEDE7&/);
  assert.equal(assColor('#E7ED8C'), '&H008CEDE7');
  const ribbon = buildAss(finalisePlan({ raw: null, words, duration: 5.5, style: getStyle('ribbon') }), getStyle('ribbon'));
  assert.match(ribbon, /\\move\(/);
  assert.match(ribbon, /Playfair Display|Noto Sans Gujarati Black/);
  assert.ok(!ass.split('[Events]')[1].includes('{}'), 'no empty override blocks');
});

test('ASS escapes braces from transcripts', () => {
  const style = getStyle('green');
  const plan = finalisePlan({ raw: null, words: [{ text: '{bad}', start: 0, end: 1 }, { text: 'ok', start: 1, end: 2 }], duration: 2, style });
  const events = buildAss(plan, style).split('[Events]')[1];
  assert.ok(!events.includes('{bad}'));
});

test('caption edits', () => {
  assert.deepEqual(parseEdited('આજે *આપણે* શીખીશું'), { words: ['આજે', 'આપણે', 'શીખીશું'], keyword: 1 });
  assert.deepEqual(parseEdited('*a* *b*'), { words: ['a', 'b'], keyword: 0 });
  const words = cuesToWords(parseSrt(SRT));
  const plan = finalisePlan({ raw: null, words, duration: 5.5, style: getStyle('lime') });
  const texts = plan.chunks.map(chunkToText);
  texts[0] = 'નવું *લખાણ*';
  texts[1] = '';
  const next = applyCaptionEdits(plan, { captions: texts, hook: '  Navo hook  ' });
  assert.equal(next.chunks.length, plan.chunks.length - 1);
  assert.deepEqual(next.chunks[0].words.map((w) => w.text), ['નવું', 'લખાણ']);
  assert.equal(next.chunks[0].keyword, 1);
  assert.equal(next.hook.text, 'Navo hook');
  assert.equal(plan.chunks[0].words[0].text, 'આજે', 'original untouched');
});

test('filter graph covers B-roll, flash, progress bar, music and SFX', () => {
  const style = getStyle('green');
  const plan = {
    zooms: [{ start: 1, end: 3 }], hook: { text: 'x', start: 0, end: 2 }, chunks: [],
    broll: [{ start: 2.5, end: 5, query: 'q', file: '/tmp/a.mp4' }],
  };
  const sounds = { music: '/tmp/m.wav', whoosh: '/tmp/w.wav', charge: '/tmp/c.wav', pop: '/tmp/p.wav', ding: '/tmp/d.wav' };
  const { graph, inputs } = buildGraph({ plan, style, duration: 10, srcW: 1920, srcH: 1080, framing: 'blur', sounds, musicOn: true, sfxOn: true, musicVolume: 0.5 });
  assert.match(graph, /boxblur/);
  assert.match(graph, /zoompan/);
  assert.match(graph, /overlay=0:0:enable='between\(t,2.500,5.000\)'/);
  assert.match(graph, /eq=brightness=/);
  assert.match(graph, /drawbox=/);
  assert.match(graph, /sidechaincompress/);
  assert.match(graph, /amix=inputs=\d+:duration=first/);
  assert.ok(inputs.includes('/tmp/a.mp4') && inputs.includes('/tmp/m.wav'));
  const evs = sfxEvents(plan, style, 10, plan.broll);
  assert.ok(evs.some((e) => e.name === 'whoosh') && evs.some((e) => e.name === 'ding'));
  const plain = buildGraph({ plan: { ...plan, broll: [], zooms: [] }, style: getStyle('lime'), duration: 10, srcW: 1080, srcH: 1920, framing: 'crop', sounds, musicOn: false, sfxOn: false, musicVolume: 0 });
  assert.match(plain.graph, /anullsink/);
  assert.match(plain.graph, /\[voice\]anull\[mixed\]/);
  assert.equal(plain.inputs.length, 0);
});

test('local B-roll matching by file name', () => {
  const files = ['/b/money-counting.mp4', '/b/doctor_clinic.mov', '/b/city.mp4'];
  assert.equal(bestLocal(files, 'counting money', new Set()), '/b/money-counting.mp4');
  assert.equal(bestLocal(files, 'doctor checking patient', new Set()), '/b/doctor_clinic.mov');
  assert.equal(bestLocal(files, 'ocean waves', new Set()), null);
  assert.equal(bestLocal(files, 'money', new Set(['/b/money-counting.mp4'])), null);
});

test('toSrt round trip', () => {
  const srt = toSrt([{ start: 1.5, end: 3.25, text: 'હેલો' }]);
  assert.equal(srt, '1\n00:00:01,500 --> 00:00:03,250\nહેલો\n');
  assert.equal(parseSrt(srt)[0].text, 'હેલો');
});

test('finite loop counts for B-roll and music', () => {
  assert.equal(loopsFor(4, 6), 0);
  assert.equal(loopsFor(10, 6), 1);
  assert.equal(loopsFor(60, 18.46), 3);
  assert.equal(loopsFor(5, 0), 0);
  assert.equal(loopsFor(5, undefined), 0);
});

test('watchdog kills a process that stops printing', { skip: process.platform === 'win32' }, async () => {
  const t0 = Date.now();
  await assert.rejects(run('sleep', ['5'], { stallMs: 300 }), /atki gayu/);
  assert.ok(Date.now() - t0 < 3000);
});

test('watchdog kills a process that repeats the same progress line', async () => {
  const { run } = require('../../src/pipeline/ffmpeg');
  const stuck = "setInterval(() => process.stderr.write('frame=  10 fps=0 time=00:00:01.00 speed=0x\\r'), 50)";
  await assert.rejects(run(process.execPath, ['-e', stuck], { stallMs: 600 }), /atki gayu/);
  const moving = "let t=0; const i=setInterval(() => { t++; process.stderr.write(`time=00:00:0${t}.00\\r`); if (t>=8) { clearInterval(i); } }, 150)";
  await run(process.execPath, ['-e', moving], { stallMs: 600 });
});

test('checkPlan accepts a good plan and names every problem in a bad one', () => {
  const { checkPlan } = require('../../src/pipeline/plan');
  const words = Array.from({ length: 8 }, (_, i) => ({ text: `w${i}`, start: i, end: i + 0.8 }));
  const style = getStyle('lime');
  const good = {
    hook: 'w0 w1', music_mood: 'calm', zooms: [2, 7],
    captions: [{ first_word: 0, last_word: 2, keyword_word: 1 }, { first_word: 3, last_word: 5, keyword_word: -1 }, { first_word: 6, last_word: 7, keyword_word: 7 }],
    broll: [{ first_word: 3, last_word: 5, query: 'city street' }],
  };
  assert.deepEqual(checkPlan(good, words, style), []);
  const bad = { ...good, hook: '', music_mood: 'x', zooms: [2, 3],
    captions: [{ first_word: 0, last_word: 3, keyword_word: 9 }, { first_word: 5, last_word: 7, keyword_word: 6 }],
    broll: [{ first_word: 0, last_word: 2, query: '' }] };
  const p = checkPlan(bad, words, style).join('\n');
  for (const want of ['hook', 'music_mood', 'captions[0]: 4 shabd', 'keyword_word', 'captions[1]: first_word 5', 'broll[0]: query', 'pehli 2 second', 'zooms']) {
    assert.ok(p.includes(want), `missing "${want}" in:\n${p}`);
  }
});
