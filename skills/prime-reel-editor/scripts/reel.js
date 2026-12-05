#!/usr/bin/env node
'use strict';
// Prime Reel Editor: command line for the skill. Every command prints a short
// human summary and ends with one line "RESULT {json}" for the agent to read.
//
//   node reel.js doctor  [--input video]
//   node reel.js words   --input video --work DIR [--style lime] [--lang gu] [--srt file] [--engine auto|elevenlabs|openai|whisper|srt] [--model medium] [--no-cut]
//   node reel.js check   --work DIR --plan plan.json [--style lime]
//   node reel.js render  --input video --work DIR [--plan plan.json] [--style lime] [--out DIR] [--framing crop|blur]
//                        [--no-music] [--no-sfx] [--no-broll] [--music-volume 0.5] [--music file] [--broll-folder DIR]
//                        [--broll "kw1, kw2"] [--watermark text]
//   node reel.js qa      --video out.mp4 [--expect-duration S]
//   node reel.js captions --job JOBDIR            (writes captions.txt for editing)
//   node reel.js rerender --job JOBDIR [--captions captions.txt] [--hook "new hook"]
const fs = require('fs');
const path = require('path');
const { execFileSync, spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const ENGINE = path.join(ROOT, 'engine');
const FONTS = path.join(ENGINE, 'assets', 'fonts');

// ---------- small helpers ----------
/** Plain-language message for common low-level failures. */
function friendly(msg, log = '') {
  const all = `${msg}\n${log}`;
  if (/Invalid data found|moov atom not found|could not find codec parameters/i.test(all)) {
    return 'Aa file sachi video nathi athva adhuri/tuteli che. Fari download karo athva MP4 ma convert karo.';
  }
  if (/No space left on device/i.test(all)) return 'Disk bharai gai che. Juna WORK folder delete karo.';
  if (/No such file or directory/i.test(all)) return 'File malti nathi. Path check karo.';
  return msg.split('\n')[0];
}

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { out._.push(a); continue; }
    const key = a.slice(2);
    if (key.startsWith('no-')) { out[key.slice(3)] = false; continue; }
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) out[key] = true;
    else { out[key] = next; i++; }
  }
  return out;
}

function result(obj, code = 0) {
  console.log(`RESULT ${JSON.stringify(obj)}`);
  process.exit(code);
}

function fail(message, extra = {}) {
  console.error(`ERROR: ${message}`);
  result({ ok: false, error: message, ...extra }, 1);
}

function which(bin) {
  try {
    const cmd = process.platform === 'win32' ? 'where' : 'which';
    return execFileSync(cmd, [bin], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split(/\r?\n/)[0].trim() || null;
  } catch { return null; }
}

/** Use the bundled ffmpeg if it was downloaded, else a system ffmpeg. */
function chooseFfmpeg() {
  if (!process.env.REEL_FFMPEG) {
    let bundled = null;
    try { bundled = require(path.join(ENGINE, 'node_modules', 'ffmpeg-static')); } catch { /* not installed */ }
    if (!bundled || !fs.existsSync(bundled)) {
      const sys = which('ffmpeg');
      if (sys) process.env.REEL_FFMPEG = sys;
    }
  }
  if (!process.env.REEL_FFPROBE) {
    let bundled = null;
    try { bundled = require(path.join(ENGINE, 'node_modules', 'ffprobe-static')).path; } catch { /* not installed */ }
    if (!bundled || !fs.existsSync(bundled)) {
      const sys = which('ffprobe');
      if (sys) process.env.REEL_FFPROBE = sys;
    }
  }
}

function engine() {
  if (!fs.existsSync(path.join(ENGINE, 'node_modules'))) {
    fail(`Engine install nathi. Pehla chalavo: bash "${path.join(__dirname, 'setup.sh')}"`);
  }
  chooseFfmpeg();
  const pipeline = require(path.join(ENGINE, 'src', 'pipeline'));
  return {
    ...pipeline,
    ff: require(path.join(ENGINE, 'src', 'pipeline', 'ffmpeg')),
    plan: require(path.join(ENGINE, 'src', 'pipeline', 'plan')),
    styles: require(path.join(ENGINE, 'src', 'pipeline', 'styles')),
    edit: require(path.join(ENGINE, 'src', 'pipeline', 'edit')),
  };
}

/** Python that can import faster_whisper: the skill's venv first, then the system one. */
function whisperPython() {
  const cands = [
    process.env.REEL_WHISPER_PYTHON,
    path.join(ENGINE, '.venv', 'bin', 'python'),
    path.join(ENGINE, '.venv', 'Scripts', 'python.exe'),
    which('python3'), which('python'),
  ].filter(Boolean);
  for (const py of cands) {
    if (!fs.existsSync(py)) continue;
    try {
      execFileSync(py, ['-c', 'import faster_whisper'], { stdio: 'ignore', timeout: 60_000 });
      return py;
    } catch { /* not this one */ }
  }
  return null;
}

/** Offline transcription of the original video. Returns words with times in seconds. */
async function whisperWords({ input, lang, model, work }) {
  const py = whisperPython();
  if (!py) fail('Offline transcription install nathi. Chalavo: bash scripts/setup.sh --whisper (athva --srt aapo).', { needs: 'srt' });
  fs.mkdirSync(work, { recursive: true });
  const wav = path.join(work, 'whisper-16k.wav');
  await engine().ff.ffmpeg(['-i', input, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', wav]);
  const out = path.join(work, 'whisper.words.json');
  const srt = path.join(work, 'whisper.srt');
  const argv = [path.join(__dirname, 'transcribe.py'), '--input', wav, '--lang', lang, '--out', out, '--srt', srt];
  if (model) argv.push('--model', model);
  console.log(`  … Whisper (offline) transcription, pehli vaar model download thay che`);
  return new Promise((resolve) => {
    const child = spawn(py, argv, { stdio: ['ignore', 'inherit', 'pipe'] });
    let err = '';
    child.stderr.on('data', (d) => {
      const t = d.toString();
      err += t;
      for (const line of t.split(/\r?\n/)) if (/^(Whisper model|Words:)/.test(line)) console.log(`  ${line}`);
    });
    child.on('error', (e) => fail(`Whisper start na thayu: ${e.message}`));
    child.on('close', (code) => {
      if (code !== 0) {
        const msg = (err.match(/ERROR: .*/g) || []).pop() || err.trim().split('\n').slice(-3).join(' ');
        fail(msg.replace(/^ERROR: /, ''), { needs: code === 5 ? undefined : 'srt' });
      }
      fs.rmSync(wav, { force: true });
      const ws = readJson(out, 'whisper words');
      console.log(`  Whisper: ${ws.length} words (SRT: ${srt})`);
      resolve(ws);
    });
  });
}

function settingsFromEnv(args) {
  return {
    anthropicKey: process.env.ANTHROPIC_API_KEY || '',
    elevenlabsKey: process.env.ELEVENLABS_API_KEY || '',
    openaiKey: process.env.OPENAI_API_KEY || '',
    pexelsKey: process.env.PEXELS_API_KEY || '',
    pixabayKey: process.env.PIXABAY_API_KEY || '',
    claudeModel: process.env.CLAUDE_MODEL || 'claude-opus-5-5',
    elevenlabsModel: process.env.ELEVENLABS_MODEL || 'scribe_v1',
    brollFolder: args['broll-folder'] ? path.resolve(args['broll-folder']) : (process.env.BROLL_FOLDER || ''),
  };
}

function pickEngine(args, settings) {
  if (args.srt) return 'srt';
  const want = args.engine && args.engine !== 'auto' ? args.engine : null;
  if (want) return want;
  if (settings.elevenlabsKey) return 'elevenlabs';
  if (settings.openaiKey) return 'openai';
  if (whisperPython()) return 'whisper';
  return null;
}

function need(args, ...keys) {
  for (const k of keys) if (!args[k] || args[k] === true) fail(`--${k} aapo`);
}

function readJson(file, what) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return fail(`${what} vanchayu nahi (${file}): ${e.message}`); }
}

function progressPrinter() {
  let last = '';
  return (p) => {
    const line = `${p.label || p.step} ${Math.round(p.percent)}%`;
    const bucket = `${p.step}-${Math.floor(p.percent / 10)}`;
    if (bucket !== last) { last = bucket; console.log(`  … ${line}`); }
  };
}

// ---------- commands ----------
async function doctor(args) {
  const checks = [];
  const add = (ok, name, detail, fix) => checks.push({ ok, name, detail, fix });
  const major = Number(process.versions.node.split('.')[0]);
  add(major >= 18, 'node', process.version, 'Node.js 18 athva navu install karo');
  const installed = fs.existsSync(path.join(ENGINE, 'node_modules'));
  add(installed, 'engine', installed ? 'installed' : 'missing', `bash "${path.join(__dirname, 'setup.sh')}"`);
  add(fs.existsSync(FONTS) && fs.readdirSync(FONTS).some((f) => /\.ttf$/i.test(f)), 'fonts', FONTS, 'skill fari unzip karo (engine/assets/fonts)');
  let e = null;
  if (installed) {
    try {
      e = engine();
      await e.ff.checkFfmpeg();
      add(true, 'ffmpeg', e.ff.ffmpegPath(), '');
    } catch (err) {
      add(false, 'ffmpeg', String(err.message || err).split('\n')[0],
        'setup.sh fari chalavo; athva libass + libx264 vadu ffmpeg install karo (apt-get install -y ffmpeg / brew install ffmpeg)');
    }
  }
  const s = settingsFromEnv(args);
  const keys = {
    transcription: s.elevenlabsKey ? 'ElevenLabs' : s.openaiKey ? 'OpenAI'
      : whisperPython() ? 'offline Whisper' : 'none (SRT aapo athva: setup.sh --whisper)',
    plan: 'you write plan.json (no key needed)',
    broll: s.pexelsKey || s.pixabayKey ? 'stock (Pexels/Pixabay)' : s.brollFolder ? 'local folder' : 'none (B-roll vagar)',
  };
  let input = null;
  if (args.input && args.input !== true && !fs.existsSync(path.resolve(args.input))) {
    add(false, 'input', `file malti nathi: ${path.resolve(args.input)}`, 'saacho path aapo (space hoy to quotes ma)');
  } else if (args.input && args.input !== true && e) {
    try {
      const info = await e.ff.probe(path.resolve(args.input));
      input = info;
      add(info.hasAudio, 'input audio', info.hasAudio ? 'yes' : 'NO AUDIO', 'bolta hoy evo video joie');
      add(info.duration >= 3, 'input length', `${info.duration.toFixed(1)} s`, '3 second thi lambo video joie');
      if (info.duration > 600) add(false, 'input length', `${Math.round(info.duration)} s`, '10 minute thi nano video aapo athva kapo');
    } catch (err) {
      add(false, 'input', friendly(String(err.message || err), String(err.log || '')), 'sachi video file aapo (mp4/mov/mkv/webm)');
    }
  }
  for (const c of checks) console.log(`${c.ok ? 'OK  ' : 'FIX '} ${c.name}: ${c.detail}${c.ok ? '' : `  -> ${c.fix}`}`);
  console.log(`Keys: transcription=${keys.transcription}; broll=${keys.broll}`);
  const ok = checks.every((c) => c.ok);
  result({ ok, checks, keys, input }, ok ? 0 : 1);
}

async function words(args) {
  need(args, 'input', 'work');
  const e = engine();
  const style = e.styles.getStyle(args.style || 'lime');
  const settings = settingsFromEnv(args);
  const eng = pickEngine(args, settings);
  if (!eng) fail('Transcription mate --srt file aapo, ELEVENLABS_API_KEY / OPENAI_API_KEY set karo, athva offline: bash scripts/setup.sh --whisper', { needs: 'srt' });
  const work = path.resolve(args.work);
  fs.mkdirSync(work, { recursive: true });
  const given = eng === 'whisper'
    ? await whisperWords({ input: path.resolve(args.input), lang: args.lang || 'gu', model: args.model, work })
    : null;
  const r = await e.runJob({
    rawWords: given,
    input: path.resolve(args.input), srtFile: args.srt ? path.resolve(args.srt) : null,
    outputDir: path.join(work, 'scratch'), styleId: style.id, language: args.lang || 'gu', engine: eng,
    cutSilence: args.cut !== false, settings, fontsDir: FONTS, cacheDir: path.join(work, 'cache'),
    stopAfter: 'words', onProgress: progressPrinter(), onLog: () => {},
  });
  fs.rmSync(path.join(work, 'scratch'), { recursive: true, force: true });
  fs.writeFileSync(path.join(work, 'words.raw.json'), JSON.stringify(r.rawWords));
  fs.writeFileSync(path.join(work, 'words.json'), JSON.stringify(r.words));
  const listing = r.words.map((w, i) => `${i}\t${w.start.toFixed(2)}\t${w.text}`).join('\n');
  fs.writeFileSync(path.join(work, 'words.txt'), `${listing}\n`);
  fs.writeFileSync(path.join(work, 'job.json'), JSON.stringify({
    input: path.resolve(args.input), style: style.id, lang: args.lang || 'gu', cut: args.cut !== false, engine: eng,
  }, null, 2));
  const guide = e.plan.SYSTEM_PROMPT.replace('{MAXW}', String(style.caption.maxWords)).replace('{MAXC}', String(style.caption.maxChars));
  fs.writeFileSync(path.join(work, 'plan-guide.md'), `# Plan rules for style "${style.id}"\n\n${guide}\n\n` +
    `Write plan.json with exactly these keys: hook, captions[{first_word,last_word,keyword_word}], broll[{first_word,last_word,query}], zooms[int], music_mood.\n` +
    `Word count: ${r.words.length} (indices 0..${r.words.length - 1}). Video length after cuts: ~${r.words[r.words.length - 1].end.toFixed(1)} s.\n`);
  console.log(`Words: ${r.words.length} (after silence cut). Files: words.txt, plan-guide.md in ${work}`);
  result({ ok: true, work, words: r.words.length, style: style.id, maxWords: style.caption.maxWords, maxChars: style.caption.maxChars,
    lengthSeconds: Number(r.words[r.words.length - 1].end.toFixed(2)) });
}

function loadWork(work) {
  const dir = path.resolve(work);
  const job = fs.existsSync(path.join(dir, 'job.json')) ? readJson(path.join(dir, 'job.json'), 'job.json') : null;
  const w = fs.existsSync(path.join(dir, 'words.json')) ? readJson(path.join(dir, 'words.json'), 'words.json') : null;
  const raw = fs.existsSync(path.join(dir, 'words.raw.json')) ? readJson(path.join(dir, 'words.raw.json'), 'words.raw.json') : null;
  return { dir, job, words: w, rawWords: raw };
}

async function check(args) {
  need(args, 'work', 'plan');
  const e = engine();
  const { job, words: ws } = loadWork(args.work);
  if (!ws) fail('words.json nathi; pehla "words" command chalavo.');
  const style = e.styles.getStyle(args.style || (job && job.style) || 'lime');
  const plan = readJson(path.resolve(args.plan), 'plan.json');
  const problems = e.plan.checkPlan(plan, ws, style);
  if (problems.length) {
    for (const p of problems) console.log(`FIX  ${p}`);
    result({ ok: false, problems }, 1);
  }
  console.log(`OK   plan: ${plan.captions.length} captions, ${plan.broll.length} B-roll, ${plan.zooms.length} zooms, mood ${plan.music_mood}`);
  result({ ok: true, problems: [] });
}

async function render(args) {
  need(args, 'input', 'work');
  const e = engine();
  const { dir, job, words: ws, rawWords } = loadWork(args.work);
  const styleId = args.style || (job && job.style) || 'lime';
  const style = e.styles.getStyle(styleId);
  const settings = settingsFromEnv(args);
  let rawPlan = null;
  if (args.plan) {
    rawPlan = readJson(path.resolve(args.plan), 'plan.json');
    if (!ws) fail('--plan mate pehla "words" command chalavo (word numbers teni sathe male).');
    const problems = e.plan.checkPlan(rawPlan, ws, style);
    if (problems.length) {
      for (const p of problems) console.log(`FIX  ${p}`);
      result({ ok: false, stage: 'plan', problems }, 1);
    }
  }
  const sameInput = job && path.resolve(args.input) === job.input;
  if (rawPlan && !sameInput) fail('--input ane words vado video ek j hova joie.');
  if (rawPlan && job && job.style !== styleId) {
    console.log(`Note: words were cut for style "${job.style}"; captions limits of "${styleId}" checked above.`);
  }
  const eng = rawWords && sameInput ? 'saved' : pickEngine(args, settings);
  if (!eng) fail('Transcription mate --srt aapo athva key set karo, athva pehla "words" chalavo.', { needs: 'srt' });
  const out = path.resolve(args.out || path.join(dir, 'out'));
  fs.mkdirSync(out, { recursive: true });
  let useWords = rawWords && sameInput ? rawWords : null;
  if (!useWords && eng === 'whisper') {
    useWords = await whisperWords({ input: path.resolve(args.input), lang: args.lang || 'gu', model: args.model, work: dir });
  }
  const r = await e.runJob({
    input: path.resolve(args.input),
    srtFile: args.srt ? path.resolve(args.srt) : null,
    rawWords: useWords,
    rawPlan,
    outputDir: out, styleId, language: args.lang || (job && job.lang) || 'gu', engine: eng,
    cutSilence: job && sameInput ? job.cut : args.cut !== false,
    brollOn: args.broll !== false,
    brollKeywords: typeof args.broll === 'string' ? args.broll : '',
    musicOn: args.music !== false,
    customMusic: typeof args.music === 'string' ? path.resolve(args.music) : null,
    sfxOn: args.sfx !== false,
    musicVolume: args['music-volume'] !== undefined ? Number(args['music-volume']) : 0.5,
    framing: args.framing === 'blur' ? 'blur' : 'crop',
    watermark: typeof args.watermark === 'string' ? args.watermark : null,
    settings, fontsDir: FONTS, cacheDir: path.join(dir, 'cache'),
    onProgress: progressPrinter(), onLog: (l) => { if (/^(Plan|Silence|Done)/.test(l)) console.log(`  ${l}`); },
  });
  for (const w of r.warnings) console.log(`WARN ${w}`);
  console.log(`Reel: ${r.output}`);
  const qaRes = await qaVideo(e, r.output, r.duration);
  result({ ok: qaRes.ok, output: r.output, jobDir: r.jobDir, planSource: r.plan.source, warnings: r.warnings, qa: qaRes,
    counts: { captions: r.plan.chunks.length, broll: r.plan.broll.length, zooms: r.plan.zooms.length } }, qaRes.ok ? 0 : 1);
}

/** Automatic checks on a finished reel plus a contact sheet image to look at. */
async function qaVideo(e, file, expectDuration) {
  const problems = [];
  const info = await e.ff.probe(file);
  if (info.width !== 1080 || info.height !== 1920) problems.push(`size ${info.width}x${info.height}, 1080x1920 joie`);
  if (!info.hasAudio) problems.push('audio nathi');
  if (expectDuration && Math.abs(info.duration - expectDuration) > 0.6) problems.push(`length ${info.duration.toFixed(2)} s, expected ${Number(expectDuration).toFixed(2)} s`);
  if (info.duration < 1) problems.push('video 1 second thi nano');
  const d = info.duration;
  // Loudness (target -14 LUFS) and black / frozen picture.
  const { stderr } = await e.ff.ffmpeg(['-i', file, '-vf', 'blackdetect=d=0.5:pic_th=0.97,freezedetect=n=0.001:d=2', '-af', 'ebur128', '-f', 'null', '-']);
  const lufsM = /I:\s+(-?[\d.]+) LUFS\s*\n\s*Threshold/.exec(stderr) || [...stderr.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].pop();
  const lufs = lufsM ? Number(lufsM[1]) : null;
  if (lufs === null) problems.push('loudness mapi na shakayu');
  else if (lufs < -18 || lufs > -10) problems.push(`loudness ${lufs} LUFS (-14 aaspas joie)`);
  const black = [...stderr.matchAll(/black_duration:([\d.]+)/g)].reduce((a, m) => a + Number(m[1]), 0);
  if (black > Math.max(1, d * 0.1)) problems.push(`${black.toFixed(1)} s kalu (black) screen`);
  const frozen = [...stderr.matchAll(/freeze_duration: ([\d.]+)/g)].reduce((a, m) => a + Number(m[1]), 0);
  if (frozen > Math.max(3, d * 0.3)) problems.push(`${frozen.toFixed(1)} s picture atki gayu (frozen)`);
  // Contact sheet: 8 frames across the reel.
  const sheet = file.replace(/\.mp4$/i, '') + '-qa-sheet.jpg';
  const rate = Math.max(0.01, 8 / Math.max(1, d));
  await e.ff.ffmpeg(['-i', file, '-vf', `fps=${rate.toFixed(4)},scale=270:480,tile=4x2:padding=6:color=white`, '-frames:v', '1', '-q:v', '3', sheet]);
  const ok = problems.length === 0;
  for (const p of problems) console.log(`FIX  QA: ${p}`);
  console.log(`${ok ? 'OK  ' : 'FIX '} QA: ${info.width}x${info.height}, ${d.toFixed(2)} s, ${lufs} LUFS, black ${black.toFixed(1)} s. Look at ${sheet}`);
  return { ok, problems, width: info.width, height: info.height, duration: d, lufs, blackSeconds: black, frozenSeconds: frozen, sheet };
}

async function qa(args) {
  need(args, 'video');
  const e = engine();
  const r = await qaVideo(e, path.resolve(args.video), args['expect-duration'] ? Number(args['expect-duration']) : null);
  result(r, r.ok ? 0 : 1);
}

function loadJob(jobDir) {
  const file = path.join(path.resolve(jobDir), 'plan.json');
  if (!fs.existsSync(file)) fail(`${file} nathi; --job ma render vadu folder aapo (RESULT.jobDir).`);
  return readJson(file, 'plan.json');
}

async function captions(args) {
  need(args, 'job');
  const e = engine();
  const job = loadJob(args.job);
  const lines = job.plan.chunks.map(e.edit.chunkToText);
  const file = path.join(path.resolve(args.job), 'captions.txt');
  fs.writeFileSync(file, `${lines.join('\n')}\n`);
  console.log(`Hook: ${job.plan.hook.text}\n${lines.map((l, i) => `${i}: ${l}`).join('\n')}`);
  result({ ok: true, file, hook: job.plan.hook.text, count: lines.length });
}

async function rerender(args) {
  need(args, 'job');
  const e = engine();
  const jobDir = path.resolve(args.job);
  const job = loadJob(jobDir);
  let caps;
  if (args.captions) {
    caps = fs.readFileSync(path.resolve(args.captions), 'utf8').replace(/\r/g, '').split('\n');
    if (caps.length && caps[caps.length - 1] === '') caps.pop();
    if (caps.length !== job.plan.chunks.length) {
      fail(`captions.txt ma ${caps.length} line che, ${job.plan.chunks.length} joie (dar caption ek line; kadhvi hoy to line khali rakho).`);
    }
  }
  const edited = { ...job, jobDir, plan: e.edit.applyCaptionEdits(job.plan, { captions: caps, hook: typeof args.hook === 'string' ? args.hook : undefined }) };
  const output = await e.renderJob(edited, { cacheDir: path.join(jobDir, '..', '..', 'cache'), onProgress: progressPrinter() });
  const qaRes = await qaVideo(e, output, job.duration);
  result({ ok: qaRes.ok, output, jobDir, qa: qaRes }, qaRes.ok ? 0 : 1);
}

const COMMANDS = { doctor, words, check, render, qa, captions, rerender };

(async () => {
  const args = parseArgs(process.argv.slice(2));
  const cmd = COMMANDS[args._[0]];
  if (!cmd) {
    console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(2, 15).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
    result({ ok: false, error: 'command aapo: doctor | words | check | render | qa | captions | rerender' }, 2);
  }
  try {
    await cmd(args);
  } catch (err) {
    const msg = String((err && err.message) || err);
    const tail = err && err.log ? String(err.log).split(/[\r\n]+/).filter(Boolean).slice(-6).join('\n') : '';
    if (tail) console.error(tail);
    fail(friendly(msg, err && err.log), { detail: msg.split('\n').slice(1, 6).join('\n') || undefined });
  }
})();
