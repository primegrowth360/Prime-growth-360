'use strict';
// The edit plan: caption chunks with one keyword each, B-roll moments, punch-in
// zooms, the hook title and the music mood. Claude writes it when an Anthropic
// key is set; otherwise a rule-based plan is used so the app always works.
const { scriptOf } = require('./text');

const MOODS = ['upbeat', 'calm', 'emotional', 'corporate', 'energetic'];

const PLAN_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['hook', 'captions', 'broll', 'zooms', 'music_mood'],
  properties: {
    hook: { type: 'string', description: 'Short hook title (2-6 words) taken from the speaker\'s own words, same language.' },
    captions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['first_word', 'last_word', 'keyword_word'],
        properties: {
          first_word: { type: 'integer' },
          last_word: { type: 'integer' },
          keyword_word: { type: 'integer', description: 'Index of the single most important word in this chunk, or -1.' },
        },
      },
    },
    broll: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['first_word', 'last_word', 'query'],
        properties: {
          first_word: { type: 'integer' },
          last_word: { type: 'integer' },
          query: { type: 'string', description: '2-4 word English stock-footage search query that literally shows what is said.' },
        },
      },
    },
    zooms: { type: 'array', items: { type: 'integer' }, description: 'Word indices where a punch-in zoom starts (key phrases).' },
    music_mood: { type: 'string', enum: MOODS },
  },
};

const SYSTEM_PROMPT = `You are the planning step of a short-form video editor for Indian creators (Gujarati, Hindi and English talking-head reels, 9:16).
You receive the transcript as numbered words with start times in seconds. Return an edit plan as JSON.

Captions: split ALL words, in order, into consecutive chunks with no gaps and no overlaps, so every word index appears in exactly one chunk. A chunk is what is on screen at once: at most {MAXW} words and about {MAXC} characters, breaking at natural phrase boundaries and pauses. For each chunk pick the single word that carries the meaning (keyword_word, an index inside the chunk), or -1 for filler chunks.

B-roll: choose moments where stock footage would illustrate what is being said (concrete nouns, actions, places, numbers about money/time). Each B-roll covers roughly 2.5-5 seconds of speech, never starts in the first 2 seconds, never overlaps another, and together they cover about 20-35% of the video. The query must be an English stock-video search phrase of 2-4 words that literally shows the spoken idea (e.g. "doctor checking patient", "indian street market", "counting money"). Leave B-roll out entirely for very abstract talk.

Zooms: 3-8 word indices where an important phrase begins; spread them out, at least 4 seconds apart.

Hook: 2-6 words from the speaker's own words in the first sentences, same language and script as spoken. Music mood: one of ${MOODS.join(', ')}.

Never invent words, numbers or claims that the speaker did not say.`;

function graphemes(s) {
  try {
    return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)].length;
  } catch {
    return [...s].length;
  }
}

const STOP = new Set(['the', 'a', 'an', 'is', 'are', 'and', 'or', 'to', 'of', 'in', 'on', 'for', 'it', 'this', 'that',
  'છે', 'અને', 'તો', 'પણ', 'આ', 'એ', 'કે', 'માં', 'નો', 'ની', 'નું', 'ને', 'થી',
  'है', 'और', 'तो', 'भी', 'यह', 'वह', 'की', 'का', 'के', 'में', 'से', 'को', 'हैं']);

function cleanWord(w) {
  return w.replace(/^[\s"'“”‘’(\[]+|[\s"'“”‘’)\],.!?।:;]+$/g, '');
}

function pickKeyword(words) {
  if (words.length < 2) return -1;
  let best = -1;
  let bestLen = 0;
  words.forEach((w, i) => {
    const c = cleanWord(w.text);
    if (!c || STOP.has(c.toLowerCase()) || /^\d+$/.test(c) && c.length < 3) return;
    const len = graphemes(c);
    if (len > bestLen) { best = i; bestLen = len; }
  });
  return bestLen >= 3 ? best : -1;
}

/** Rule-based chunking: break on pauses, punctuation, word and character limits. */
function heuristicChunks(words, { maxWords, maxChars }) {
  const chunks = [];
  let cur = [];
  let chars = 0;
  const flush = () => { if (cur.length) chunks.push(cur); cur = []; chars = 0; };
  words.forEach((w, i) => {
    const len = graphemes(w.text);
    if (cur.length && (cur.length >= maxWords || chars + len + 1 > maxChars)) flush();
    cur.push(i);
    chars += len + 1;
    const next = words[i + 1];
    const pause = next ? next.start - w.end : 0;
    if (w.brk || /[.!?।,]$/.test(w.text) || pause > 0.35) flush();
  });
  flush();
  return chunks.map((idx) => ({ idx, keyword: -1 }));
}

/** Validate Claude's chunks: must cover every word once, in order. Returns null if unusable. */
function chunksFromModel(raw, words, { maxWords }) {
  if (!Array.isArray(raw) || !raw.length) return null;
  const sorted = raw
    .filter((c) => Number.isInteger(c.first_word) && Number.isInteger(c.last_word))
    .sort((a, b) => a.first_word - b.first_word);
  const out = [];
  let expect = 0;
  for (const c of sorted) {
    if (c.first_word !== expect || c.last_word < c.first_word || c.last_word >= words.length) return null;
    const idx = [];
    for (let i = c.first_word; i <= c.last_word; i++) idx.push(i);
    // Over-long chunk: split it rather than reject the whole plan.
    for (let s = 0; s < idx.length; s += maxWords + 1) {
      const part = idx.slice(s, s + maxWords + 1);
      const k = part.includes(c.keyword_word) ? part.indexOf(c.keyword_word) : -1;
      out.push({ idx: part, keyword: k });
    }
    expect = c.last_word + 1;
  }
  return expect === words.length ? out : null;
}

function buildChunks(chunkIdx, words) {
  return chunkIdx.map(({ idx, keyword }) => {
    const ws = idx.map((i) => ({ text: words[i].text, start: words[i].start, end: words[i].end }));
    return { start: ws[0].start, end: ws[ws.length - 1].end, words: ws, keyword };
  });
}

/** Make chunk times continuous so captions don't flicker between words. */
function settleChunkTimes(chunks, duration) {
  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i];
    const next = chunks[i + 1];
    const maxEnd = next ? next.start : duration;
    if (next && next.start - c.end < 0.6) c.end = next.start;
    else c.end = Math.min(maxEnd, c.end + 0.3);
    if (c.end - c.start < 0.25) c.end = Math.min(maxEnd, c.start + 0.25);
  }
  return chunks;
}

function normaliseBroll(raw, words, duration) {
  const out = [];
  const items = (Array.isArray(raw) ? raw : [])
    .filter((b) => Number.isInteger(b.first_word) && Number.isInteger(b.last_word) && typeof b.query === 'string')
    .sort((a, b) => a.first_word - b.first_word);
  for (const b of items) {
    const f = words[Math.max(0, Math.min(words.length - 1, b.first_word))];
    const l = words[Math.max(0, Math.min(words.length - 1, b.last_word))];
    let start = Math.max(2, f.start);
    let end = Math.max(l.end, start + 2.5);
    end = Math.min(end, start + 5, duration - 0.5);
    const prev = out[out.length - 1];
    if (prev && start < prev.end + 0.8) continue;
    if (end - start < 1.5) continue;
    const query = b.query.replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!query) continue;
    out.push({ start: r3(start), end: r3(end), query });
  }
  return out;
}

function normaliseZooms(raw, words, duration) {
  const out = [];
  const idx = (Array.isArray(raw) ? raw : []).filter(Number.isInteger).sort((a, b) => a - b);
  for (const i of idx) {
    if (i < 0 || i >= words.length) continue;
    const start = words[i].start;
    if (out.length && start - out[out.length - 1].start < 4) continue;
    out.push({ start: r3(start), end: r3(Math.min(duration, start + 2.2)) });
  }
  return out;
}

function heuristicZooms(chunks, duration) {
  const zooms = [];
  let last = -10;
  for (const c of chunks) {
    if (c.keyword < 0) continue;
    if (c.start - last >= 6) {
      zooms.push({ start: r3(c.start), end: r3(Math.min(duration, c.start + 2.2)) });
      last = c.start;
    }
  }
  return zooms;
}

function hookFrom(words, maxWords = 5) {
  return words.slice(0, maxWords).map((w) => cleanWord(w.text)).filter(Boolean).join(' ');
}

function r3(x) { return Math.round(x * 1000) / 1000; }

/** Final plan from optional Claude output (raw) plus the words. Never throws on bad model output. */
function finalisePlan({ raw, words, duration, style, manualBrollQueries }) {
  const limits = { maxWords: style.caption.maxWords, maxChars: style.caption.maxChars };
  let chunkIdx = raw ? chunksFromModel(raw.captions, words, limits) : null;
  const usedModelCaptions = !!chunkIdx;
  if (!chunkIdx) chunkIdx = heuristicChunks(words, limits);
  let chunks = buildChunks(chunkIdx, words);
  chunks.forEach((c) => { if (c.keyword < 0 && !usedModelCaptions) c.keyword = pickKeyword(c.words); });
  chunks = settleChunkTimes(chunks, duration);

  let broll = raw ? normaliseBroll(raw.broll, words, duration) : [];
  if (!broll.length && manualBrollQueries && manualBrollQueries.length) {
    broll = spreadManualBroll(manualBrollQueries, duration);
  }
  const zooms = raw && Array.isArray(raw.zooms) && raw.zooms.length
    ? normaliseZooms(raw.zooms, words, duration) : heuristicZooms(chunks, duration);
  const hookText = (raw && typeof raw.hook === 'string' && raw.hook.trim()) || hookFrom(words);
  return {
    version: 1,
    duration: r3(duration),
    hook: { text: hookText.trim().slice(0, 60), start: 0, end: r3(Math.min(2.6, duration)) },
    chunks,
    broll,
    zooms,
    musicMood: raw && MOODS.includes(raw.music_mood) ? raw.music_mood : 'upbeat',
    source: raw ? 'claude' : 'rules',
  };
}

/** Without Claude: place the user's own B-roll keywords evenly through the video. */
function spreadManualBroll(queries, duration) {
  const usable = duration - 3;
  if (usable < 4) return [];
  const n = Math.min(queries.length, Math.floor(usable / 6));
  const out = [];
  for (let i = 0; i < n; i++) {
    const start = 2.5 + (usable * (i + 0.5)) / n - 1.5;
    out.push({ start: r3(start), end: r3(Math.min(duration - 0.5, start + 3.2)), query: queries[i] });
  }
  return out;
}

/**
 * Strict check of a hand- or agent-written plan (same shape as PLAN_SCHEMA).
 * Returns a list of problems; empty means the plan will be used as written.
 */
function checkPlan(raw, words, style) {
  const p = [];
  if (!raw || typeof raw !== 'object') return ['plan JSON object nathi'];
  const n = words.length;
  const { maxWords, maxChars } = style.caption;
  if (typeof raw.hook !== 'string' || !raw.hook.trim()) p.push('hook khali che');
  else if (raw.hook.trim().split(/\s+/).length > 7) p.push('hook 2-6 shabd no rakho');
  if (!MOODS.includes(raw.music_mood)) p.push(`music_mood aa mathi ek: ${MOODS.join(', ')}`);
  if (!Array.isArray(raw.captions) || !raw.captions.length) p.push('captions khali che');
  else {
    let expect = 0;
    raw.captions.forEach((c, k) => {
      const where = `captions[${k}]`;
      if (!Number.isInteger(c.first_word) || !Number.isInteger(c.last_word)) { p.push(`${where}: first_word/last_word integer joie`); return; }
      if (c.first_word !== expect) p.push(`${where}: first_word ${c.first_word} hovu joie ${expect} (koi shabd chhutyo ke be vaar aavyo)`);
      if (c.last_word < c.first_word || c.last_word >= n) p.push(`${where}: last_word ${c.last_word} khotu (0..${n - 1})`);
      const count = c.last_word - c.first_word + 1;
      if (count > maxWords) p.push(`${where}: ${count} shabd; vadhu ma vadhu ${maxWords}`);
      const chars = words.slice(c.first_word, c.last_word + 1).reduce((a, w) => a + graphemes(w.text) + 1, -1);
      if (chars > maxChars + 4) p.push(`${where}: ${chars} akshar; aashre ${maxChars} sudhi rakho`);
      if (c.keyword_word !== -1 && (c.keyword_word < c.first_word || c.keyword_word > c.last_word)) p.push(`${where}: keyword_word chunk ni andar hovo joie athva -1`);
      expect = c.last_word + 1;
    });
    if (expect !== n) p.push(`captions badha shabdo cover nathi karta: chhello ${expect - 1}, hovo joie ${n - 1}`);
  }
  if (!Array.isArray(raw.broll)) p.push('broll array joie ([] chale)');
  else {
    let prevEnd = -1;
    raw.broll.forEach((b, k) => {
      const where = `broll[${k}]`;
      if (!Number.isInteger(b.first_word) || !Number.isInteger(b.last_word) || b.first_word > b.last_word || b.last_word >= n) { p.push(`${where}: word index khota`); return; }
      if (typeof b.query !== 'string' || !b.query.trim()) p.push(`${where}: query khali`);
      if (words[b.first_word].start < 2) p.push(`${where}: pehli 2 second ma B-roll na muko`);
      if (b.first_word <= prevEnd) p.push(`${where}: aagla B-roll sathe overlap`);
      prevEnd = b.last_word;
    });
  }
  if (!Array.isArray(raw.zooms)) p.push('zooms array joie ([] chale)');
  else if (raw.zooms.some((i) => !Number.isInteger(i) || i < 0 || i >= n)) p.push(`zooms ma word index 0..${n - 1} hova joie`);
  else {
    const t = [...raw.zooms].sort((a, b) => a - b).map((i) => words[i].start);
    for (let k = 1; k < t.length; k++) {
      if (t[k] - t[k - 1] < 4) { p.push(`zooms: ${t[k - 1].toFixed(1)}s ane ${t[k].toFixed(1)}s vachche 4 second thi ochu antar`); break; }
    }
  }
  return p;
}

/** Ask Claude for the plan. Returns { raw, warning }. raw is null on any failure. */
async function planWithClaude({ words, settings, style, language, signal }) {
  if (!settings.anthropicKey) return { raw: null, warning: null };
  const Anthropic = require('@anthropic-ai/sdk');
  // The base URL is fixed so a stray ANTHROPIC_BASE_URL on the user's PC can't redirect the key.
  const client = new Anthropic({
    apiKey: settings.anthropicKey,
    baseURL: process.env.REEL_ANTHROPIC_BASE_URL || 'https://api.anthropic.com',
    maxRetries: 2,
    timeout: 180_000,
  });
  const listing = words.map((w, i) => `${i}\t${w.start.toFixed(2)}\t${w.text}`).join('\n');
  const system = SYSTEM_PROMPT
    .replace('{MAXW}', String(style.caption.maxWords))
    .replace('{MAXC}', String(style.caption.maxChars));
  try {
    const response = await client.beta.messages.create({
      model: settings.claudeModel || 'claude-opus-5-5',
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system,
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: PLAN_SCHEMA } },
      messages: [{
        role: 'user',
        content: `Spoken language: ${language}. Video length: ${words[words.length - 1].end.toFixed(1)} s. Words (index, start, text):\n${listing}`,
      }],
    }, { signal });
    if (response.stop_reason === 'refusal') return { raw: null, warning: 'Claude e plan na banavyo; simple rules thi edit karyu.' };
    if (response.stop_reason === 'max_tokens') return { raw: null, warning: 'Video bahu lambo che AI plan mate; simple rules thi edit karyu.' };
    const text = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    return { raw: JSON.parse(text), warning: null };
  } catch (err) {
    if (signal && signal.aborted) throw err;
    const status = err && err.status;
    let msg = `Claude plan ma bhul (${err.message || err}); simple rules thi edit karyu.`;
    if (status === 401 || status === 403) msg = 'Anthropic API key khoti che; simple rules thi edit karyu. Settings ma key check karo.';
    else if (status === 429) msg = 'Anthropic limit puri thai; simple rules thi edit karyu.';
    else if (err instanceof SyntaxError) msg = 'Claude no jawab samjayo nahi; simple rules thi edit karyu.';
    return { raw: null, warning: msg };
  }
}

module.exports = {
  finalisePlan, planWithClaude, checkPlan, heuristicChunks, chunksFromModel, pickKeyword, scriptOf, PLAN_SCHEMA, MOODS, SYSTEM_PROMPT,
};
