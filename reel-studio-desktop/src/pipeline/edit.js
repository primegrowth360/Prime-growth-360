'use strict';
// Caption edits from the UI. Each caption is edited as plain text where the
// keyword is wrapped in stars, e.g. "આજે *આપણે* શીખીશું".

function chunkToText(chunk) {
  return chunk.words.map((w, i) => (i === chunk.keyword ? `*${w.text}*` : w.text)).join(' ');
}

function parseEdited(text) {
  const raw = String(text || '').trim().split(/\s+/).filter(Boolean);
  let keyword = -1;
  const words = raw.map((t, i) => {
    const m = /^\*(.+)\*$/.exec(t);
    if (m && keyword < 0) { keyword = i; return m[1]; }
    return t.replace(/^\*+|\*+$/g, '');
  }).filter(Boolean);
  if (keyword >= words.length) keyword = -1;
  return { words, keyword };
}

/** Returns a new plan with edited captions and hook. Timing of each caption is kept;
 * words inside it are re-spread by length. An empty caption is removed. */
function applyCaptionEdits(plan, { captions, hook }) {
  const next = JSON.parse(JSON.stringify(plan));
  if (Array.isArray(captions)) {
    const chunks = [];
    plan.chunks.forEach((chunk, i) => {
      const text = captions[i] === undefined ? chunkToText(chunk) : captions[i];
      const { words, keyword } = parseEdited(text);
      if (!words.length) return;
      const same = words.length === chunk.words.length && words.every((w, j) => w === chunk.words[j].text);
      let ws;
      if (same) ws = chunk.words.map((w) => ({ ...w }));
      else {
        const span = chunk.words[chunk.words.length - 1].end - chunk.words[0].start;
        const weights = words.map((w) => Math.max(1, [...w].length));
        const total = weights.reduce((a, b) => a + b, 0);
        let t = chunk.words[0].start;
        ws = words.map((w, j) => {
          const d = (span * weights[j]) / total;
          const o = { text: w, start: Math.round(t * 1000) / 1000, end: Math.round((t + d) * 1000) / 1000 };
          t += d;
          return o;
        });
      }
      chunks.push({ start: chunk.start, end: chunk.end, words: ws, keyword });
    });
    next.chunks = chunks;
  }
  if (typeof hook === 'string') next.hook = { ...next.hook, text: hook.trim().slice(0, 60) };
  return next;
}

module.exports = { chunkToText, parseEdited, applyCaptionEdits };
