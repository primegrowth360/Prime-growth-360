'use strict';
// Text helpers: script detection, SRT parsing, word timing.

const GUJ = /[઀-૿]/;
const DEV = /[ऀ-ॿ]/;
const LATIN = /[A-Za-z]/;

function scriptOf(word) {
  if (GUJ.test(word)) return 'gu';
  if (DEV.test(word)) return 'hi';
  if (LATIN.test(word)) return 'latin';
  return 'other'; // digits, punctuation
}

function parseTimestamp(ts) {
  const m = /(\d+):(\d+):(\d+)[,.](\d+)/.exec(ts);
  if (!m) return null;
  return +m[1] * 3600 + +m[2] * 60 + +m[3] + Number(`0.${m[4]}`);
}

/** Parse SRT text into [{start,end,text}]. Tolerates BOM, CRLF and missing indices. */
function parseSrt(content) {
  const blocks = content.replace(/^﻿/, '').replace(/\r/g, '').split(/\n\s*\n/);
  const cues = [];
  for (const b of blocks) {
    const lines = b.split('\n').map((l) => l.trim()).filter(Boolean);
    const i = lines.findIndex((l) => l.includes('-->'));
    if (i < 0) continue;
    const [a, z] = lines[i].split('-->');
    const start = parseTimestamp(a);
    const end = parseTimestamp(z);
    const text = lines.slice(i + 1).join(' ').replace(/<[^>]+>/g, '').trim();
    if (start === null || end === null || !text || end <= start) continue;
    cues.push({ start, end, text });
  }
  return cues;
}

/** Split cue text into words and spread the cue duration across them by length. */
function cuesToWords(cues) {
  const words = [];
  for (const c of cues) {
    const parts = c.text.split(/\s+/).filter(Boolean);
    if (!parts.length) continue;
    const weights = parts.map((p) => Math.max(1, [...p].length));
    const total = weights.reduce((a, b) => a + b, 0);
    let t = c.start;
    parts.forEach((p, idx) => {
      const d = ((c.end - c.start) * weights[idx]) / total;
      const w = { text: p, start: round3(t), end: round3(t + d) };
      if (idx === parts.length - 1) w.brk = true; // end of a subtitle line
      words.push(w);
      t += d;
    });
  }
  return words;
}

function round3(x) { return Math.round(x * 1000) / 1000; }

function toSrtTime(t) {
  const ms = Math.max(0, Math.round(t * 1000));
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const r = ms % 1000;
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(h)}:${p(m)}:${p(s)},${p(r, 3)}`;
}

/** Build an SRT from caption chunks [{start,end,text}]. */
function toSrt(chunks) {
  return chunks.map((c, i) => `${i + 1}\n${toSrtTime(c.start)} --> ${toSrtTime(c.end)}\n${c.text}\n`).join('\n');
}

module.exports = { scriptOf, parseSrt, cuesToWords, toSrt, parseTimestamp };
