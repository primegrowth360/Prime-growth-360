'use strict';
// Original sound effects and a background music loop, synthesised in code, so
// there is no copyright risk and nothing to download.
const fs = require('fs');
const path = require('path');

const SR = 44100;

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296 * 2 - 1;
  };
}

function writeWav(file, left, right = left) {
  const n = left.length;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, left[i])) * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, right[i])) * 32767), 46 + i * 4);
  }
  fs.writeFileSync(file, buf);
}

function normalise(a, peak = 0.9) {
  let m = 0;
  for (const v of a) m = Math.max(m, Math.abs(v));
  if (m > 0) for (let i = 0; i < a.length; i++) a[i] = (a[i] / m) * peak;
  return a;
}

/** One-pole low-pass with a cutoff that can change per sample. */
function lowpass(input, cutoffAt) {
  const out = new Float32Array(input.length);
  let y = 0;
  for (let i = 0; i < input.length; i++) {
    const fc = cutoffAt(i / SR);
    const a = 1 - Math.exp((-2 * Math.PI * fc) / SR);
    y += a * (input[i] - y);
    out[i] = y;
  }
  return out;
}

const SFX = {
  whoosh() {
    const d = 0.55; const n = Math.round(d * SR); const r = rng(7);
    const noise = Float32Array.from({ length: n }, () => r());
    const lp = lowpass(noise, (t) => 300 + 5500 * Math.sin(Math.PI * Math.min(1, t / d)));
    for (let i = 0; i < n; i++) { const t = i / SR; lp[i] *= Math.sin(Math.PI * t / d) ** 2; }
    return normalise(lp, 0.8);
  },
  pop() {
    const d = 0.12; const n = Math.round(d * SR); const a = new Float32Array(n);
    for (let i = 0; i < n; i++) { const t = i / SR; a[i] = Math.sin(2 * Math.PI * (900 - 3000 * t) * t) * Math.exp(-t * 40); }
    return normalise(a, 0.7);
  },
  click() {
    const d = 0.06; const n = Math.round(d * SR); const r = rng(3); const a = new Float32Array(n);
    for (let i = 0; i < n; i++) { const t = i / SR; a[i] = (0.6 * r() + Math.sin(2 * Math.PI * 2200 * t)) * Math.exp(-t * 90); }
    return normalise(a, 0.7);
  },
  charge() {
    const d = 0.9; const n = Math.round(d * SR); const r = rng(11); const a = new Float32Array(n);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SR; const f = 180 + 900 * (t / d) ** 2; ph += (2 * Math.PI * f) / SR;
      a[i] = (Math.sin(ph) * 0.6 + r() * 0.25 * (t / d)) * Math.min(1, t / 0.1) * Math.min(1, (d - t) / 0.08);
    }
    return normalise(lowpass(a, () => 4000), 0.7);
  },
  ding() {
    const d = 1.2; const n = Math.round(d * SR); const a = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      a[i] = (Math.sin(2 * Math.PI * 1318.5 * t) + 0.5 * Math.sin(2 * Math.PI * 2637 * t) + 0.25 * Math.sin(2 * Math.PI * 3955 * t)) * Math.exp(-t * 4);
    }
    return normalise(a, 0.6);
  },
  shutter() {
    const d = 0.25; const n = Math.round(d * SR); const r = rng(5); const a = new Float32Array(n);
    for (let i = 0; i < n; i++) { const t = i / SR; a[i] = r() * (Math.exp(-t * 120) + 0.8 * Math.exp(-Math.max(0, t - 0.09) * 140) * (t > 0.09 ? 1 : 0)); }
    return normalise(lowpass(a, () => 6000), 0.7);
  },
};

const MOOD = {
  upbeat: { bpm: 104, root: 57, minor: false, drums: 1 },
  energetic: { bpm: 118, root: 57, minor: false, drums: 1.2 },
  calm: { bpm: 84, root: 55, minor: false, drums: 0.4 },
  emotional: { bpm: 76, root: 57, minor: true, drums: 0.3 },
  corporate: { bpm: 100, root: 60, minor: false, drums: 0.8 },
};

const midi = (m) => 440 * 2 ** ((m - 69) / 12);

/** A loopable 8-bar lo-fi bed: I-V-vi-IV (or i-VI-III-VII for "emotional"). */
function musicLoop(mood) {
  const m = MOOD[mood] || MOOD.upbeat;
  const beat = 60 / m.bpm;
  const bars = 8;
  const len = Math.round(bars * 4 * beat * SR);
  const L = new Float32Array(len);
  const R = new Float32Array(len);
  const prog = m.minor ? [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]] : [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]];
  const r = rng(42);
  for (let bar = 0; bar < bars; bar++) {
    const chord = prog[Math.floor(bar / 2) % 4];
    const barStart = bar * 4 * beat;
    // Pad: soft detuned triangle-ish chord across the bar.
    for (const [ni, note] of chord.entries()) {
      const f = midi(m.root + note);
      const s0 = Math.round(barStart * SR); const s1 = Math.round((barStart + 4 * beat) * SR);
      for (let i = s0; i < s1 && i < len; i++) {
        const t = (i - s0) / SR; const dur = (s1 - s0) / SR;
        const env = Math.min(1, t / 0.08) * Math.min(1, (dur - t) / 0.08);
        const v = (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(2 * Math.PI * f * 2.002 * t)) * 0.09 * env;
        L[i] += v * (ni === 0 ? 1 : 0.8); R[i] += v * (ni === 2 ? 1 : 0.8);
      }
    }
    // Bass on beats 1 and 3.
    for (const b of [0, 2]) {
      const f = midi(m.root - 12 + chord[0]);
      const s0 = Math.round((barStart + b * beat) * SR);
      for (let i = 0; i < Math.round(beat * 1.6 * SR) && s0 + i < len; i++) {
        const t = i / SR; const v = Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 2.2) * 0.22 * Math.min(1, t / 0.01);
        L[s0 + i] += v; R[s0 + i] += v;
      }
    }
    // Drums: kick on 1 and 3, snare-ish on 2 and 4, hats on eighths.
    for (let e = 0; e < 8; e++) {
      const at = Math.round((barStart + (e * beat) / 2) * SR);
      if (e % 4 === 0) {
        for (let i = 0; i < Math.round(0.25 * SR) && at + i < len; i++) {
          const t = i / SR; const v = Math.sin(2 * Math.PI * (55 + 90 * Math.exp(-t * 30)) * t) * Math.exp(-t * 14) * 0.5 * m.drums;
          L[at + i] += v; R[at + i] += v;
        }
      }
      if (e % 4 === 2) {
        for (let i = 0; i < Math.round(0.18 * SR) && at + i < len; i++) {
          const t = i / SR; const v = r() * Math.exp(-t * 22) * 0.16 * m.drums;
          L[at + i] += v; R[at + i] += v * 0.9;
        }
      }
      for (let i = 0; i < Math.round(0.04 * SR) && at + i < len; i++) {
        const t = i / SR; const v = r() * Math.exp(-t * 120) * 0.05 * m.drums;
        L[at + i] += v * 0.7; R[at + i] += v;
      }
    }
  }
  const l = lowpass(L, () => 5200);
  const rr = lowpass(R, () => 5200);
  let peak = 0;
  for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(l[i]), Math.abs(rr[i]));
  for (let i = 0; i < len; i++) { l[i] = (l[i] / peak) * 0.85; rr[i] = (rr[i] / peak) * 0.85; }
  return [l, rr];
}

/** Writes every SFX and the requested music loop into dir (cached). Returns file paths. */
function ensureSounds(dir, mood) {
  fs.mkdirSync(dir, { recursive: true });
  const files = {};
  for (const [name, make] of Object.entries(SFX)) {
    const f = path.join(dir, `sfx-${name}.wav`);
    if (!fs.existsSync(f)) writeWav(f, make());
    files[name] = f;
  }
  const moodKey = MOOD[mood] ? mood : 'upbeat';
  const mf = path.join(dir, `music-${moodKey}.wav`);
  if (!fs.existsSync(mf)) { const [l, r] = musicLoop(moodKey); writeWav(mf, l, r); }
  files.music = mf;
  return files;
}

module.exports = { ensureSounds, SFX_NAMES: Object.keys(SFX) };
