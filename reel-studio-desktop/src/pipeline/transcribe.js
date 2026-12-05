'use strict';
// Speech to text with word timings. Engines:
//   elevenlabs - ElevenLabs Scribe (best for Gujarati), needs an ElevenLabs key
//   openai     - OpenAI Whisper API, needs an OpenAI key
//   srt        - the user's own .srt file (e.g. from their own transcription skill)
const fs = require('fs');
const path = require('path');
const { parseSrt, cuesToWords } = require('./text');

const LANG3 = { gu: 'guj', hi: 'hin', en: 'eng' };

async function readBlob(file, type) {
  const buf = await fs.promises.readFile(file);
  return new Blob([buf], { type });
}

async function httpError(res, who) {
  let body = '';
  try { body = (await res.text()).slice(0, 400); } catch { /* ignore */ }
  if (res.status === 401 || res.status === 403) {
    return new Error(`${who}: API key khoti che athva permission nathi (HTTP ${res.status}). Settings ma key check karo.`);
  }
  if (res.status === 429) return new Error(`${who}: limit/credit puri thai gai (HTTP 429). Thodi var pachi try karo.`);
  return new Error(`${who} error HTTP ${res.status}: ${body}`);
}

async function transcribeElevenLabs(audioFile, { apiKey, language, model, signal }) {
  const form = new FormData();
  form.append('file', await readBlob(audioFile, 'audio/mpeg'), path.basename(audioFile));
  form.append('model_id', model || 'scribe_v1');
  if (language && LANG3[language]) form.append('language_code', LANG3[language]);
  form.append('timestamps_granularity', 'word');
  form.append('tag_audio_events', 'false');
  const res = await fetch('https://api.elevenlabs.io/v1/speech-to-text', {
    method: 'POST', headers: { 'xi-api-key': apiKey }, body: form, signal,
  });
  if (!res.ok) throw await httpError(res, 'ElevenLabs');
  const j = await res.json();
  return (j.words || [])
    .filter((w) => (w.type || 'word') === 'word' && String(w.text || '').trim())
    .map((w) => ({ text: String(w.text).trim(), start: Number(w.start), end: Number(w.end) }));
}

async function transcribeOpenAI(audioFile, { apiKey, language, signal }) {
  const form = new FormData();
  form.append('file', await readBlob(audioFile, 'audio/mpeg'), path.basename(audioFile));
  form.append('model', 'whisper-1');
  form.append('response_format', 'verbose_json');
  form.append('timestamp_granularities[]', 'word');
  if (language) form.append('language', language);
  const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST', headers: { Authorization: `Bearer ${apiKey}` }, body: form, signal,
  });
  if (!res.ok) throw await httpError(res, 'OpenAI');
  const j = await res.json();
  return (j.words || [])
    .filter((w) => String(w.word || '').trim())
    .map((w) => ({ text: String(w.word).trim(), start: Number(w.start), end: Number(w.end) }));
}

async function transcribe({ engine, audioFile, srtFile, language, settings, signal }) {
  let words;
  if (engine === 'srt') {
    if (!srtFile) throw new Error('SRT file pasand karo (Choose an .srt file).');
    const cues = parseSrt(await fs.promises.readFile(srtFile, 'utf8'));
    if (!cues.length) throw new Error('SRT file khali che athva format khoto che.');
    words = cuesToWords(cues);
  } else if (engine === 'elevenlabs') {
    if (!settings.elevenlabsKey) throw new Error('Settings ma ElevenLabs API key nakho, athva SRT import pasand karo.');
    words = await transcribeElevenLabs(audioFile, {
      apiKey: settings.elevenlabsKey, language, model: settings.elevenlabsModel, signal,
    });
  } else if (engine === 'openai') {
    if (!settings.openaiKey) throw new Error('Settings ma OpenAI API key nakho, athva SRT import pasand karo.');
    words = await transcribeOpenAI(audioFile, { apiKey: settings.openaiKey, language, signal });
  } else {
    throw new Error(`Unknown transcription engine: ${engine}`);
  }
  words = words.filter((w) => Number.isFinite(w.start) && Number.isFinite(w.end) && w.end >= w.start);
  if (!words.length) throw new Error('Video ma koi bolelo shabd na malyo (no speech found).');
  return words;
}

module.exports = { transcribe };
