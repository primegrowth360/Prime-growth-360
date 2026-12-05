'use strict';
// Finds a clip for each B-roll moment: the user's own B-roll folder first
// (file names are matched against the query), then Pexels, then Pixabay.
// A moment with no clip is dropped; it never stops the render.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const VIDEO_EXT = new Set(['.mp4', '.mov', '.m4v', '.webm', '.mkv']);

function tokens(s) {
  return String(s).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((t) => t.length > 2);
}

function listLocal(dir) {
  if (!dir || !fs.existsSync(dir)) return [];
  const out = [];
  const walk = (d, depth) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory() && depth < 2) walk(p, depth + 1);
      else if (e.isFile() && VIDEO_EXT.has(path.extname(e.name).toLowerCase())) out.push(p);
    }
  };
  walk(dir, 0);
  return out;
}

function bestLocal(files, query, used) {
  const q = tokens(query);
  let best = null;
  let score = 0;
  for (const f of files) {
    if (used.has(f)) continue;
    const name = tokens(path.relative(path.dirname(path.dirname(f)), f));
    const s = q.filter((t) => name.some((n) => n.startsWith(t) || t.startsWith(n))).length;
    if (s > score) { score = s; best = f; }
  }
  return best;
}

async function download(url, file, signal) {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`download HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 10_000) throw new Error('download too small');
  await fs.promises.writeFile(file, buf);
  return file;
}

async function searchPexels(query, key, signal) {
  const u = `https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&orientation=portrait&size=medium&per_page=8`;
  const res = await fetch(u, { headers: { Authorization: key }, signal });
  if (!res.ok) throw new Error(`Pexels HTTP ${res.status}`);
  const j = await res.json();
  const urls = [];
  for (const v of j.videos || []) {
    if (v.duration && v.duration < 3) continue;
    const files = (v.video_files || [])
      .filter((f) => f.link && (f.file_type || '').includes('mp4') && f.height >= 960)
      .sort((a, b) => Math.abs(a.height - 1920) - Math.abs(b.height - 1920));
    if (files[0]) urls.push(files[0].link);
  }
  return urls;
}

async function searchPixabay(query, key, signal) {
  const u = `https://pixabay.com/api/videos/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(query)}&per_page=8&safesearch=true`;
  const res = await fetch(u, { signal });
  if (!res.ok) throw new Error(`Pixabay HTTP ${res.status}`);
  const j = await res.json();
  const urls = [];
  for (const h of j.hits || []) {
    if (h.duration && h.duration < 3) continue;
    const v = h.videos || {};
    const pick = [v.large, v.medium, v.small].find((x) => x && x.url && x.width >= 960);
    if (pick) urls.push(pick.url);
  }
  return urls;
}

/**
 * Attach a local file to every B-roll item that can get one.
 * Returns { broll, warnings }.
 */
async function resolveBroll(items, { settings, cacheDir, signal, log = () => {} }) {
  const warnings = [];
  const out = [];
  const local = listLocal(settings.brollFolder && path.resolve(settings.brollFolder));
  const used = new Set();
  fs.mkdirSync(cacheDir, { recursive: true });
  for (const item of items) {
    if (item.file && fs.existsSync(item.file)) { item.file = path.resolve(item.file); }
    if (item.file && fs.existsSync(item.file)) { out.push(item); used.add(item.file); continue; }
    const loc = bestLocal(local, item.query, used);
    if (loc) { used.add(loc); out.push({ ...item, file: loc, source: 'local' }); continue; }
    const hash = crypto.createHash('sha1').update(item.query).digest('hex').slice(0, 12);
    const cached = path.join(cacheDir, `${hash}.mp4`);
    if (fs.existsSync(cached) && !used.has(cached)) { used.add(cached); out.push({ ...item, file: cached, source: 'cache' }); continue; }
    let urls = [];
    let source = null;
    try {
      if (settings.pexelsKey) { urls = await searchPexels(item.query, settings.pexelsKey, signal); source = 'pexels'; }
    } catch (e) { if (signal && signal.aborted) throw e; warnings.push(`Pexels: ${e.message}`); }
    try {
      if (!urls.length && settings.pixabayKey) { urls = await searchPixabay(item.query, settings.pixabayKey, signal); source = 'pixabay'; }
    } catch (e) { if (signal && signal.aborted) throw e; warnings.push(`Pixabay: ${e.message}`); }
    let got = null;
    for (const u of urls.slice(0, 3)) {
      try { got = await download(u, cached, signal); break; } catch (e) { if (signal && signal.aborted) throw e; }
    }
    if (got) {
      used.add(got);
      log(`B-roll "${item.query}" (${source})`);
      out.push({ ...item, file: got, source });
    } else if (settings.pexelsKey || settings.pixabayKey || local.length) {
      warnings.push(`"${item.query}" mate B-roll na malyo, skip karyo.`);
    }
  }
  if (items.length && !out.length && !settings.pexelsKey && !settings.pixabayKey && !local.length) {
    warnings.push('B-roll mate Settings ma Pexels/Pixabay key athva B-roll folder aapo.');
  }
  return { broll: out, warnings: [...new Set(warnings)] };
}

module.exports = { resolveBroll, bestLocal, tokens };
