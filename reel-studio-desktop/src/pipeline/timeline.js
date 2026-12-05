'use strict';
// Silence detection, "keep" segments and mapping source times to the cut timeline.

/** Parse ffmpeg silencedetect stderr into [{start,end}] silences. */
function parseSilences(stderr, duration) {
  const out = [];
  let start = null;
  for (const line of stderr.split('\n')) {
    const s = /silence_start:\s*(-?[\d.]+)/.exec(line);
    if (s) { start = Math.max(0, Number(s[1])); continue; }
    const e = /silence_end:\s*([\d.]+)/.exec(line);
    if (e && start !== null) { out.push({ start, end: Number(e[1]) }); start = null; }
  }
  if (start !== null) out.push({ start, end: duration });
  return out;
}

/**
 * Turn silences into the segments we keep. Each silence is shortened by `pad`
 * on both sides so words are never clipped. Segments shorter than minKeep are
 * merged away.
 */
function keepSegments(silences, duration, { pad = 0.12, minKeep = 0.2 } = {}) {
  const segs = [];
  let cursor = 0;
  for (const s of silences) {
    // Silence at the very start or end of the video is removed completely.
    const cutStart = s.start <= 0.01 ? 0 : s.start + pad;
    const cutEnd = s.end >= duration - 0.01 ? duration : s.end - pad;
    if (cutEnd - cutStart < 0.15) continue; // too short to bother cutting
    if (cutStart > cursor) segs.push({ start: cursor, end: cutStart });
    cursor = Math.max(cursor, cutEnd);
  }
  if (duration - cursor > 0.01) segs.push({ start: cursor, end: duration });
  const merged = [];
  for (const seg of segs) {
    if (seg.end - seg.start < minKeep && merged.length) {
      merged[merged.length - 1].end = seg.end;
    } else merged.push({ ...seg });
  }
  const r = merged.map((s) => ({ start: round3(s.start), end: round3(s.end) }));
  return r.length ? r : [{ start: 0, end: round3(duration) }];
}

function round3(x) { return Math.round(x * 1000) / 1000; }

/** Map a time on the source video to the cut video. Returns null if inside a removed part. */
function mapTime(t, segs) {
  let acc = 0;
  for (const s of segs) {
    if (t < s.start) return null;
    if (t <= s.end) return acc + (t - s.start);
    acc += s.end - s.start;
  }
  return null;
}

/** Same as mapTime but snaps times in removed parts to the nearest kept edge. */
function mapTimeClamped(t, segs) {
  let acc = 0;
  for (const s of segs) {
    if (t < s.start) return acc;
    if (t <= s.end) return acc + (t - s.start);
    acc += s.end - s.start;
  }
  return acc;
}

/** Re-time words [{text,start,end}] onto the cut timeline; words cut away are dropped. */
function remapWords(words, segs) {
  const out = [];
  for (const w of words) {
    const mid = (w.start + w.end) / 2;
    if (mapTime(mid, segs) === null) continue;
    const start = mapTimeClamped(w.start, segs);
    const end = Math.max(start + 0.05, mapTimeClamped(w.end, segs));
    out.push({ ...w, start: round3(start), end: round3(end) });
  }
  return out;
}

function totalLength(segs) {
  return segs.reduce((a, s) => a + (s.end - s.start), 0);
}

/** ffmpeg select expression that keeps the given segments. */
function selectExpr(segs) {
  return segs.map((s) => `between(t,${s.start.toFixed(3)},${s.end.toFixed(3)})`).join('+');
}

module.exports = { parseSilences, keepSegments, mapTime, remapWords, totalLength, selectExpr };
