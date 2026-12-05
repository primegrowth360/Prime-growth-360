'use strict';
// Builds a small test "talking head" video (tone with pauses), an SRT in
// Gujarati/Hindi/English and a local B-roll clip.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ffmpeg, probe } = require('../../src/pipeline/ffmpeg');

const SRT = `1
00:00:00,000 --> 00:00:02,600
આજે આપણે શીખીશું AI Video Editing

2
00:00:04,000 --> 00:00:06,600
पैसा बचाने का आसान तरीका

3
00:00:08,000 --> 00:00:10,600
તમારા business માટે ખૂબ જરૂરી છે

4
00:00:12,000 --> 00:00:14,000
Follow કરો
`;

async function makeFixtures({ landscape = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-e2e-'));
  const size = landscape ? '1280x720' : '720x1280';
  const video = path.join(dir, 'raw video (test).mp4');
  await ffmpeg(['-f', 'lavfi', '-i', `testsrc2=s=${size}:r=25:d=14`,
    '-f', 'lavfi', '-i', "aevalsrc='0.4*sin(2*PI*220*t)*lt(mod(t\\,4)\\,2.6)':s=44100:d=14",
    '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-shortest', video]);
  const brollDir = path.join(dir, 'broll');
  fs.mkdirSync(brollDir);
  await ffmpeg(['-f', 'lavfi', '-i', 'mandelbrot=s=640x360:r=25', '-t', '6', '-c:v', 'libx264', '-preset', 'ultrafast', path.join(brollDir, 'money-counting.mp4')]);
  const srt = path.join(dir, 'sub.srt');
  fs.writeFileSync(srt, SRT);
  return { dir, video, srt, brollDir, out: path.join(dir, 'out'), cache: path.join(dir, 'cache') };
}

async function grabPixel(file, at, x, y) {
  const tmp = `${file}.${at}.rgb`;
  await ffmpeg(['-ss', String(at), '-i', file, '-frames:v', '1', '-vf', `crop=2:2:${x}:${y},format=rgb24`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', tmp]);
  const b = fs.readFileSync(tmp);
  fs.unlinkSync(tmp);
  return [b[0], b[1], b[2]];
}

module.exports = { makeFixtures, probe, grabPixel, FONTS: path.join(__dirname, '..', '..', 'assets', 'fonts') };
