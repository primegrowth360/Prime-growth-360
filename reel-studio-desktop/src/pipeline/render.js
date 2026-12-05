'use strict';
// FFmpeg steps: (1) normalise + silence-cut the source, (2) render the final reel.
const fs = require('fs');
const path = require('path');
const { ffmpeg, probe } = require('./ffmpeg');
const { selectExpr } = require('./timeline');

const W = 1080;
const H = 1920;
const FPS = 30;

/** Constant 30 fps video and 48 kHz audio, cut to the keep segments. Audio frames
 * are 1600 samples (exactly one video frame), so cuts keep picture and sound in sync. */
async function prepareSource({ input, output, segs, jobDir, onTime, signal }) {
  const sel = segs ? selectExpr(segs) : null;
  const graph = [
    `[0:v]fps=${FPS},setsar=1${sel ? `,select='${sel}',setpts=N/${FPS}/TB` : ''},settb=1/${FPS * 512}[v]`,
    `[0:a]aresample=48000,aformat=channel_layouts=stereo,asetnsamples=n=1600:p=1${sel ? `,aselect='${sel}',asetpts=N/SR/TB` : ''},aformat=sample_fmts=fltp:channel_layouts=stereo[a]`,
  ].join(';\n');
  const script = path.join(jobDir, 'prep.filter');
  fs.writeFileSync(script, graph);
  await ffmpeg([
    '-i', input,
    '-filter_complex_script', 'prep.filter',
    '-map', '[v]', '-map', '[a]',
    '-r', String(FPS), '-fps_mode', 'cfr',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '256k',
    output,
  ], { cwd: jobDir, onTime, signal });
}

async function extractAudio({ input, output, jobDir, signal }) {
  await ffmpeg(['-i', input, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'libmp3lame', '-b:a', '48k', output], { cwd: jobDir, signal });
}

async function detectSilence({ input, noiseDb = -35, minSilence = 0.45, signal }) {
  const { stderr } = await ffmpeg(['-i', input, '-vn', '-af', `silencedetect=noise=${noiseDb}dB:d=${minSilence}`, '-f', 'null', '-'], { signal });
  return stderr;
}

function f3(x) { return Number(x).toFixed(3); }

/** Finite -stream_loop count so the input covers `need` seconds (no endless inputs). */
function loopsFor(need, have) {
  if (!have || !Number.isFinite(have) || have <= 0) return 0;
  return Math.max(0, Math.ceil((need + 0.5) / have) - 1);
}

/** Video graph for the whole reel. Returns { graph, inputs } where inputs are extra -i args. */
function buildGraph({ plan, style, duration, srcW, srcH, framing, sounds, musicOn, sfxOn, musicVolume }) {
  const lines = [];
  const inputs = [];
  let n = 1; // input 0 is the prepared source
  const portrait = srcW / srcH <= 0.7;

  // 1. Reframe to 1080x1920.
  if (portrait || framing !== 'blur') {
    lines.push(`[0:v]scale=${W}:${H}:force_original_aspect_ratio=increase:flags=lanczos,crop=${W}:${H},setsar=1[base]`);
  } else {
    lines.push(`[0:v]split=2[bga][fga]`);
    lines.push(`[bga]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},boxblur=28:2,eq=brightness=-0.06[bg]`);
    lines.push(`[fga]scale=${W}:-2:flags=lanczos[fg]`);
    lines.push(`[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1[base]`);
  }
  let cur = 'base';

  // 2. Punch-in zooms on key phrases.
  if (plan.zooms && plan.zooms.length && style.zoom > 1) {
    const cond = plan.zooms.map((z) => `between(in,${Math.round(z.start * FPS)},${Math.round(z.end * FPS)})`).join('+');
    lines.push(`[${cur}]zoompan=z='if(${cond},${style.zoom},1)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2.4)':d=1:s=${W}x${H}:fps=${FPS}[zoomed]`);
    cur = 'zoomed';
  }

  // 3. B-roll cutaways, full screen, with a short fade.
  const brollItems = (plan.broll || []).filter((b) => b.file);
  brollItems.forEach((b, i) => {
    const d = b.end - b.start;
    inputs.push('-stream_loop', String(loopsFor(d, b.fileDuration)), '-i', b.file);
    const fd = 0.12;
    lines.push(`[${n}:v]trim=duration=${f3(d)},setpts=PTS-STARTPTS,fps=${FPS},scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,format=yuva420p,` +
      `fade=t=in:st=0:d=${fd}:alpha=1,fade=t=out:st=${f3(d - fd)}:d=${fd}:alpha=1,setpts=PTS+${f3(b.start)}/TB[br${i}]`);
    lines.push(`[${cur}][br${i}]overlay=0:0:enable='between(t,${f3(b.start)},${f3(b.end)})':eof_action=pass[bv${i}]`);
    cur = `bv${i}`;
    n++;
  });

  // 4. Flash on every B-roll cut (Green style).
  if (style.flashOnCut && brollItems.length) {
    const p = style.flashOnCut.peak;
    const w = style.flashOnCut.ms / 1000 / 2;
    const terms = [];
    for (const b of brollItems) for (const t of [b.start, b.end]) terms.push(`max(0,1-abs(t-${f3(t)})/${f3(w)})`);
    lines.push(`[${cur}]eq=brightness='${p}*min(1,${terms.join('+')})':eval=frame[fl]`);
    cur = 'fl';
  }

  // 5. Progress bar and captions.
  const post = [];
  if (style.progressBar) {
    const col = style.progressBar.color.replace('#', '0x');
    post.push(`drawbox=x=0:y=0:w='max(1,iw*t/${f3(duration)})':h=${style.progressBar.height}:color=${col}@1:t=fill`);
  }
  post.push(`subtitles=captions.ass:fontsdir=fonts`);
  post.push('format=yuv420p');
  lines.push(`[${cur}]${post.join(',')}[vout]`);

  // Audio: voice first (amix duration=first), then ducked music, then SFX.
  const mix = ['[voice]'];
  // Every branch is padded/trimmed to exactly `duration`: a voice track that ends
  // before the picture would otherwise stall sidechaincompress/amix on some builds.
  const fit = `apad=whole_dur=${f3(duration)},atrim=0:${f3(duration)},asetpts=PTS-STARTPTS`;
  lines.push(`[0:a]${fit},highpass=f=70,acompressor=threshold=0.125:ratio=3:attack=10:release=250:makeup=1.5,asplit=2[voice][sc]`);
  if (musicOn && sounds.music) {
    inputs.push('-stream_loop', String(loopsFor(duration, sounds.musicDuration)), '-i', sounds.music);
    const vol = Math.max(0, Math.min(1, musicVolume)) * 0.5;
    lines.push(`[${n}:a]aresample=48000,aformat=channel_layouts=stereo,${fit},volume=${vol.toFixed(3)},` +
      `afade=t=in:st=0:d=1.0,afade=t=out:st=${f3(Math.max(0, duration - 1.5))}:d=1.5[mus]`);
    lines.push(`[mus][sc]sidechaincompress=threshold=0.02:ratio=8:attack=20:release=400[duck]`);
    mix.push('[duck]');
    n++;
  } else {
    lines.push('[sc]anullsink');
  }
  if (sfxOn) {
    const events = sfxEvents(plan, style, duration, brollItems);
    const byName = {};
    for (const e of events) (byName[e.name] = byName[e.name] || []).push(e);
    for (const [name, evs] of Object.entries(byName)) {
      if (!sounds[name]) continue;
      inputs.push('-i', sounds[name]);
      const labels = evs.map((_, i) => `[s${n}_${i}]`);
      lines.push(`[${n}:a]aresample=48000,aformat=channel_layouts=stereo${evs.length > 1 ? `,asplit=${evs.length}${labels.join('')}` : `${labels[0]}`}`);
      evs.forEach((e, i) => {
        const ms = Math.max(0, Math.round(e.at * 1000));
        lines.push(`${labels[i]}adelay=${ms}|${ms},volume=${e.gain}[sx${n}_${i}]`);
        mix.push(`[sx${n}_${i}]`);
      });
      n++;
    }
  }
  if (mix.length > 1) {
    lines.push(`${mix.join('')}amix=inputs=${mix.length}:duration=first:normalize=0:dropout_transition=0[mixed]`);
  } else {
    lines.push('[voice]anull[mixed]');
  }
  lines.push('[mixed]aformat=channel_layouts=stereo,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[aout]');
  return { graph: lines.join(';\n'), inputs };
}

const DB = (db) => (10 ** (db / 20)).toFixed(3);

function sfxEvents(plan, style, duration, brollItems) {
  const ev = [];
  const s = style.sfx || {};
  if (s.start) ev.push({ name: s.start, at: 0, gain: DB(-10) });
  if (s.broll) {
    for (const b of brollItems) {
      ev.push({ name: s.broll, at: Math.max(0, b.start - 0.25), gain: DB(-12) });
      ev.push({ name: s.broll, at: Math.max(0, b.end - 0.25), gain: DB(-14) });
    }
  }
  if (s.zoom) for (const z of plan.zooms || []) ev.push({ name: s.zoom, at: z.start, gain: DB(-16) });
  if (s.end && duration > 3) ev.push({ name: s.end, at: Math.max(0, duration - 1.3), gain: DB(-14) });
  return ev.filter((e) => e.at < duration - 0.05);
}

async function renderFinal({ jobDir, source, output, plan, style, duration, srcW, srcH, framing, sounds, musicOn, sfxOn, musicVolume, onTime, signal }) {
  // Know every looped input's length up front, so inputs are finite.
  const withLengths = { ...plan, broll: [] };
  for (const b of plan.broll || []) {
    if (!b.file) continue;
    try { withLengths.broll.push({ ...b, fileDuration: (await probe(b.file)).duration }); } catch { /* unreadable clip: skip it */ }
  }
  const snd = { ...sounds };
  if (musicOn && snd.music) {
    try { snd.musicDuration = (await probeAudio(snd.music)); } catch { snd.music = null; }
  }
  const { graph, inputs } = buildGraph({ plan: withLengths, style, duration, srcW, srcH, framing, sounds: snd, musicOn, sfxOn, musicVolume });
  fs.writeFileSync(path.join(jobDir, 'render.filter'), graph);
  await ffmpeg([
    '-i', source,
    ...inputs,
    '-filter_complex_script', 'render.filter',
    '-map', '[vout]', '-map', '[aout]',
    '-t', f3(duration),
    '-r', String(FPS),
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-profile:v', 'high',
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2',
    '-movflags', '+faststart',
    output,
  ], { cwd: jobDir, onTime, signal });
}

async function probeAudio(file) {
  const { run, ffprobePath } = require('./ffmpeg');
  const { stdout } = await run(ffprobePath(), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file]);
  const d = Number(stdout.trim());
  if (!d) throw new Error('bad audio');
  return d;
}

/** A single still for previews and checks. */
async function grabFrame({ input, at, output, signal }) {
  await ffmpeg(['-ss', f3(at), '-i', input, '-frames:v', '1', '-q:v', '3', output], { signal });
}

module.exports = { loopsFor, prepareSource, extractAudio, detectSilence, renderFinal, buildGraph, sfxEvents, grabFrame, W, H, FPS };
