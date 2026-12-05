'use strict';
// FFmpeg / FFprobe helpers. Binaries come from ffmpeg-static / ffprobe-static,
// which electron-builder unpacks out of the asar archive (see "asarUnpack").
const { spawn } = require('child_process');

function unpacked(p) {
  return p ? p.replace(/app\.asar([\\/])/, 'app.asar.unpacked$1') : p;
}

function ffmpegPath() {
  if (process.env.REEL_FFMPEG) return process.env.REEL_FFMPEG;
  return unpacked(require('ffmpeg-static'));
}

function ffprobePath() {
  if (process.env.REEL_FFPROBE) return process.env.REEL_FFPROBE;
  return unpacked(require('ffprobe-static').path);
}

class FFmpegError extends Error {
  constructor(message, log) {
    super(message);
    this.name = 'FFmpegError';
    this.log = log;
  }
}

/**
 * Run a binary and collect stderr. onTime(seconds) is called with ffmpeg's
 * progress ("time=00:00:12.34") so the UI can show a percentage.
 */
function run(bin, args, { cwd, onTime, signal, stallMs = 120_000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    let stdout = '';
    // Watchdog: no progress for stallMs means ffmpeg is stuck.
    let stalled = false;
    let timer = null;
    const arm = () => {
      if (!stallMs) return;
      clearTimeout(timer);
      timer = setTimeout(() => { stalled = true; child.kill('SIGKILL'); }, stallMs);
    };
    arm();
    const onAbort = () => child.kill('SIGKILL');
    if (signal) {
      if (signal.aborted) onAbort();
      signal.addEventListener('abort', onAbort, { once: true });
    }
    child.stdout.on('data', (d) => { stdout += d.toString(); arm(); });
    // A stuck ffmpeg keeps printing the same stats line ("time=N/A" or a time
    // that does not move), so only real progress (or other output) re-arms it.
    let lastTime = -1;
    child.stderr.on('data', (d) => {
      const s = d.toString();
      stderr += s;
      if (stderr.length > 2_000_000) stderr = stderr.slice(-1_000_000);
      const m = /time=(\d+):(\d+):(\d+(?:\.\d+)?)/g;
      let last;
      let x;
      while ((x = m.exec(s))) last = x;
      if (last) {
        const t = +last[1] * 3600 + +last[2] * 60 + +last[3];
        if (t > lastTime) { lastTime = t; arm(); }
        if (onTime) onTime(t);
      } else if (!/time=N\/A|speed=N\/A|frame=\s*\d+/.test(s)) {
        arm();
      }
    });
    child.on('error', (e) => clearTimeout(timer) || reject(new FFmpegError(`Could not start ${bin}: ${e.message}`, stderr)));
    child.on('close', (code) => {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onAbort);
      if (stalled) {
        const tail = stderr.split(/[\r\n]/).filter(Boolean).slice(-8).join('\n');
        return reject(new FFmpegError(`Video render atki gayu (FFmpeg ${Math.round(stallMs / 1000)} second thi aagal vadhyu nahi). Pharithi try karo.\n${tail}`, stderr));
      }
      if (signal && signal.aborted) return reject(new FFmpegError('Cancelled', stderr));
      if (code === 0) resolve({ stdout, stderr });
      else {
        const tail = stderr.split('\n').filter(Boolean).slice(-12).join('\n');
        reject(new FFmpegError(`ffmpeg failed (code ${code}):\n${tail}`, stderr));
      }
    });
  });
}

function ffmpeg(args, opts) {
  return run(ffmpegPath(), ['-hide_banner', '-nostdin', '-y', ...args], opts);
}

async function probe(file) {
  const { stdout } = await run(ffprobePath(), [
    '-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file,
  ]);
  const j = JSON.parse(stdout);
  const v = (j.streams || []).find((s) => s.codec_type === 'video');
  const a = (j.streams || []).find((s) => s.codec_type === 'audio');
  if (!v) throw new Error('Aa file ma video stream nathi (no video stream found).');
  let width = v.width;
  let height = v.height;
  // Phone videos often store rotation as metadata.
  const rot = Math.abs(Number(
    (v.tags && v.tags.rotate) ||
    ((v.side_data_list || []).find((s) => s.rotation !== undefined) || {}).rotation || 0,
  ));
  if (rot === 90 || rot === 270) [width, height] = [height, width];
  const duration = Number(j.format.duration || v.duration || 0);
  return { width, height, duration, hasAudio: !!a };
}

const NEEDED_FILTERS = ['subtitles', 'zoompan', 'sidechaincompress', 'silencedetect', 'loudnorm', 'drawbox', 'boxblur'];
let checked = null;

/** Make sure the bundled FFmpeg has everything the reel needs (checked once). */
function checkFfmpeg() {
  if (!checked) {
    checked = (async () => {
      const { stdout } = await run(ffmpegPath(), ['-hide_banner', '-filters']);
      const missing = NEEDED_FILTERS.filter((f) => !new RegExp(`\\s${f}\\s`).test(stdout));
      const { stdout: enc } = await run(ffmpegPath(), ['-hide_banner', '-encoders']);
      if (!/libx264/.test(enc)) missing.push('libx264');
      if (missing.length) throw new Error(`FFmpeg ma aa features nathi: ${missing.join(', ')}. App pharithi install karo.`);
      return true;
    })().catch((e) => { checked = null; throw e; });
  }
  return checked;
}

module.exports = { ffmpeg, probe, run, ffmpegPath, ffprobePath, checkFfmpeg, FFmpegError };
