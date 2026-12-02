// Generates the placeholder illustrations in ../assets/img.
// Run: node website/tools/make-art.mjs
// Replace any generated file with a real render of the same name (any format,
// then update the path in index.html) when final artwork is ready.
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'img');
mkdirSync(OUT, { recursive: true });

// Deterministic random so output is stable between runs.
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const r = (a, b) => a + rnd() * (b - a);
const save = (name, w, h, body, defs = '') =>
  writeFileSync(join(OUT, name), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice"><defs>${defs}</defs>${body}</svg>`);

const grad = (id, stops, x2 = 0, y2 = 1) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map(([o, c, op = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${op}"/>`).join('')}</linearGradient>`;
const rgrad = (id, stops, cx = 0.5, cy = 0.5, rr = 0.5) =>
  `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${rr}">${stops.map(([o, c, op = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${op}"/>`).join('')}</radialGradient>`;
const grain = `<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .07 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>`;
const grainRect = (w, h) => `<rect width="${w}" height="${h}" filter="url(#grain)"/>`;

// ---------------------------------------------------------------- skyline
function skyline(w, base, minH, maxH, color, count, op = 1) {
  let s = '', x = -20;
  for (let i = 0; i < count && x < w; i++) {
    const bw = r(26, 70), bh = r(minH, maxH);
    s += `<rect x="${x.toFixed(1)}" y="${(base - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" fill="${color}" opacity="${op}"/>`;
    if (rnd() > 0.7) s += `<rect x="${(x + bw / 2 - 1).toFixed(1)}" y="${(base - bh - 18).toFixed(1)}" width="2" height="18" fill="${color}" opacity="${op}"/>`;
    x += bw + r(2, 14);
  }
  return s;
}

function seaLink(x0, x1, deck, color) {
  // cable-stayed bridge silhouette
  const pyl = x0 + (x1 - x0) * 0.62, top = deck - 120;
  let s = `<rect x="${x0}" y="${deck}" width="${x1 - x0}" height="5" fill="${color}"/>`;
  for (let x = x0; x < x1; x += 46) s += `<rect x="${x}" y="${deck}" width="3" height="40" fill="${color}" opacity=".8"/>`;
  s += `<path d="M${pyl - 16} ${deck} L${pyl - 3} ${top} L${pyl + 3} ${top} L${pyl + 16} ${deck}Z" fill="${color}"/>`;
  for (let i = 1; i <= 14; i++) {
    s += `<line x1="${pyl}" y1="${top + i * 5}" x2="${pyl - i * 22}" y2="${deck}" stroke="${color}" stroke-width=".8" opacity=".7"/>`;
    s += `<line x1="${pyl}" y1="${top + i * 5}" x2="${pyl + i * 22}" y2="${deck}" stroke="${color}" stroke-width=".8" opacity=".7"/>`;
  }
  return s;
}

function palm(x, y, s, c) {
  let p = `<path d="M${x} ${y} q${4 * s} ${-60 * s} ${-2 * s} ${-120 * s}" stroke="${c}" stroke-width="${4 * s}" fill="none"/>`;
  const tx = x - 2 * s, ty = y - 120 * s;
  for (let a = 0; a < 8; a++) {
    const ang = (a / 8) * Math.PI * 2, dx = Math.cos(ang) * 46 * s, dy = Math.sin(ang) * 18 * s + 14 * s;
    p += `<path d="M${tx} ${ty} q${dx * 0.5} ${-20 * s} ${dx} ${dy}" stroke="${c}" stroke-width="${5 * s}" fill="none" stroke-linecap="round"/>`;
  }
  return p;
}

// Signature tower: slender shaft with alternating cantilevered balconies.
function tower(cx, base, tw, th, floors, { lit = 0.55, body = '#cfc6b8', shade = '#8d8577', glass = '#2b3540', warm = '#ffcf8a' } = {}) {
  const fh = th / floors, x0 = cx - tw / 2;
  let s = `<rect x="${x0}" y="${base - th}" width="${tw}" height="${th}" fill="${glass}"/>`;
  s += `<rect x="${x0 + tw * 0.72}" y="${base - th}" width="${tw * 0.28}" height="${th}" fill="#000" opacity=".22"/>`;
  for (let f = 0; f < floors; f++) {
    const y = base - th + f * fh;
    const off = (f % 4 < 2 ? -1 : 1) * tw * 0.09;
    // window glow
    for (let k = 0; k < 6; k++) {
      if (rnd() < lit) s += `<rect x="${(x0 + 3 + k * (tw - 6) / 6).toFixed(1)}" y="${(y + fh * 0.18).toFixed(1)}" width="${((tw - 6) / 6 - 2).toFixed(1)}" height="${(fh * 0.66).toFixed(1)}" fill="${warm}" opacity="${r(0.45, 0.95).toFixed(2)}"/>`;
    }
    // slab + balcony
    s += `<rect x="${(x0 - tw * 0.05 + off).toFixed(1)}" y="${(y + fh * 0.86).toFixed(1)}" width="${(tw * 1.1).toFixed(1)}" height="${(fh * 0.16).toFixed(1)}" fill="${body}"/>`;
    s += `<rect x="${(x0 - tw * 0.05 + off).toFixed(1)}" y="${(y + fh * 0.96).toFixed(1)}" width="${(tw * 1.1).toFixed(1)}" height="${(fh * 0.06).toFixed(1)}" fill="${shade}"/>`;
  }
  // crown
  s += `<rect x="${x0 - 4}" y="${base - th - fh * 2.4}" width="${tw + 8}" height="${fh * 2.4}" fill="${body}"/>`;
  s += `<rect x="${x0 + 6}" y="${base - th - fh * 2}" width="${tw - 12}" height="${fh * 1.4}" fill="${warm}" opacity=".55"/>`;
  return s;
}

function podium(cx, base, w, h, c = '#d8cfc0') {
  let s = `<rect x="${cx - w / 2}" y="${base - h}" width="${w}" height="${h}" fill="#3a2e22"/>`;
  s += `<rect x="${cx - w / 2}" y="${base - h}" width="${w}" height="${h}" fill="#ffb867" opacity=".35"/>`;
  for (let x = cx - w / 2; x < cx + w / 2; x += 9) s += `<rect x="${x}" y="${base - h}" width="4" height="${h}" fill="${c}"/>`;
  s += `<rect x="${cx - w / 2 - 10}" y="${base - h - 8}" width="${w + 20}" height="8" fill="${c}"/>`;
  return s;
}

// ---------------------------------------------------------------- hero / tower scenes
function towerScene(name, W, H, { towerW, towerH, floors, horizon }) {
  seed = 11;
  const defs = grad('sky', [[0, '#1d2433'], [0.45, '#5d5566'], [0.78, '#d79a76'], [1, '#f2c48f']]) +
    grad('sea', [[0, '#c48a6c'], [0.25, '#4d4f5c'], [1, '#1a1e26']]) +
    rgrad('sun', [[0, '#ffe2b0', 0.9], [1, '#ffe2b0', 0]], 0.5, 0.5, 0.5) + grain;
  let b = `<rect width="${W}" height="${H}" fill="url(#sky)"/>`;
  b += `<ellipse cx="${W * 0.72}" cy="${horizon - 10}" rx="${W * 0.35}" ry="${H * 0.18}" fill="url(#sun)"/>`;
  b += skyline(W, horizon, 30, 110, '#4a4552', 60, 0.55);
  b += skyline(W, horizon, 20, 70, '#3a3843', 60, 0.8);
  b += seaLink(W * 0.04, W * 0.42, horizon - 4, '#2d2b33');
  b += `<rect y="${horizon}" width="${W}" height="${H - horizon}" fill="url(#sea)"/>`;
  for (let i = 0; i < 70; i++) b += `<rect x="${r(0, W)}" y="${r(horizon + 4, H)}" width="${r(20, 140)}" height="1.4" fill="#f6c28e" opacity="${r(0.08, 0.3).toFixed(2)}"/>`;
  const cx = W * 0.58, base = horizon + (H - horizon) * 0.55;
  // promenade ground
  b += `<path d="M0 ${base} L${W} ${base - 20} L${W} ${H} L0 ${H}Z" fill="#1b1a1c"/>`;
  b += tower(cx, base - towerH * 0.06, towerW, towerH, floors);
  b += podium(cx, base, towerW * 3.4, towerH * 0.07);
  for (let i = 0; i < 9; i++) b += palm(cx - towerW * 2.4 + i * towerW * 0.62 + r(-10, 10), base + 6, r(0.7, 1.05) * (H / 1000), '#141414');
  b += `<rect y="${base + 4}" width="${W}" height="${H - base}" fill="#121214" opacity=".85"/>`;
  for (let i = 0; i < 14; i++) b += `<circle cx="${r(0, W)}" cy="${base + r(10, 40)}" r="2" fill="#ffd49a" opacity=".8"/>`;
  b += grainRect(W, H);
  save(name, W, H, b, defs);
}

towerScene('tower-dusk.svg', 1600, 1000, { towerW: 130, towerH: 660, floors: 54, horizon: 560 });
towerScene('tower-portrait.svg', 1000, 1400, { towerW: 120, towerH: 900, floors: 54, horizon: 760 });

// ---------------------------------------------------------------- aerial city / map
function aerial(name, W, H, dark) {
  seed = 23;
  const land = dark ? '#1b1f1c' : '#e7e0d3', block = dark ? '#262b27' : '#d8cfbf', road = dark ? '#343a35' : '#f4f0e8';
  const defs = grad('water', dark ? [[0, '#121a1f'], [1, '#0b1114']] : [[0, '#c9d4d3'], [1, '#b6c4c4']], 1, 0) + grain;
  let b = `<rect width="${W}" height="${H}" fill="url(#water)"/>`;
  // coastline: peninsula shape (land to the right)
  const coast = [];
  for (let y = -20; y <= H + 20; y += 40) coast.push([W * 0.34 + Math.sin(y / 170) * 60 + Math.sin(y / 61) * 18 + (y > H * 0.55 ? -40 : 0), y]);
  b += `<path d="M${coast.map(p => p.join(' ')).join(' L')} L${W + 20} ${H + 20} L${W + 20} -20Z" fill="${land}"/>`;
  // blocks
  for (let gx = W * 0.3; gx < W; gx += 46) for (let gy = 0; gy < H; gy += 40) {
    const cxl = W * 0.34 + Math.sin(gy / 170) * 60 + Math.sin(gy / 61) * 18 + (gy > H * 0.55 ? -40 : 0);
    if (gx < cxl + 30) continue;
    if (rnd() < 0.12) { b += `<rect x="${gx}" y="${gy}" width="40" height="34" fill="${dark ? '#1f2d22' : '#c9d3bf'}"/>`; continue; }
    const n = 1 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) b += `<rect x="${(gx + r(0, 18)).toFixed(1)}" y="${(gy + r(0, 14)).toFixed(1)}" width="${r(10, 24).toFixed(1)}" height="${r(10, 20).toFixed(1)}" fill="${block}"/>`;
  }
  // arterial roads
  b += `<path d="M${W * 0.45} 0 C ${W * 0.5} ${H * 0.4}, ${W * 0.42} ${H * 0.6}, ${W * 0.48} ${H}" stroke="${road}" stroke-width="7" fill="none"/>`;
  b += `<path d="M${W * 0.3} ${H * 0.52} L${W} ${H * 0.44}" stroke="${road}" stroke-width="6" fill="none"/>`;
  b += `<path d="M${W * 0.72} 0 L${W * 0.66} ${H}" stroke="${road}" stroke-width="5" fill="none"/>`;
  // sea link & coastal road over water
  b += `<path d="M${W * 0.33} ${H * 0.18} C ${W * 0.2} ${H * 0.3}, ${W * 0.2} ${H * 0.42}, ${W * 0.31} ${H * 0.55}" stroke="${dark ? '#b08d57' : '#9a7b4a'}" stroke-width="3" fill="none" stroke-dasharray="1 0"/>`;
  b += `<path d="M${W * 0.31} ${H * 0.6} C ${W * 0.26} ${H * 0.75}, ${W * 0.27} ${H * 0.9}, ${W * 0.3} ${H}" stroke="${dark ? '#8a7454' : '#b9a27c'}" stroke-width="2.5" fill="none" stroke-dasharray="6 5"/>`;
  b += grainRect(W, H);
  save(name, W, H, b, defs);
}
aerial('aerial-dark.svg', 1600, 1000, true);
aerial('map-light.svg', 1600, 900, false);

// ---------------------------------------------------------------- interiors
const PAL = {
  day: { ceil: '#efe9df', wallL: '#e2d9cb', wallR: '#d9cfbf', back: '#ebe4d8', floor: '#c9b79c', plank: '#b8a486', skyA: '#bcd0da', skyB: '#e9e2d4', seaA: '#8fa7ae', seaB: '#6f8890' },
  warm: { ceil: '#e8dccb', wallL: '#d6c4ab', wallR: '#cbb79c', back: '#e1d2bc', floor: '#a88a68', plank: '#977a5a', skyA: '#e7b996', skyB: '#f4dcc0', seaA: '#c59a80', seaB: '#8a7a78' },
  night: { ceil: '#1c1b1a', wallL: '#2a2622', wallR: '#24211e', back: '#2f2a25', floor: '#3a3028', plank: '#30271f', skyA: '#141a26', skyB: '#3b3346', seaA: '#1f2430', seaB: '#141821' },
  stone: { ceil: '#dcd6cc', wallL: '#bfb6a8', wallR: '#b3aa9b', back: '#c9c0b2', floor: '#9e9486', plank: '#8f8576', skyA: '#c6d3d6', skyB: '#e6e3dc', seaA: '#97aab0', seaB: '#7c9096' },
};

function room(name, palName, furnish, { W = 1600, H = 1000, win = 'wide' } = {}) {
  const p = PAL[palName];
  const bx0 = W * 0.2, bx1 = W * 0.8, by0 = H * 0.16, by1 = H * 0.68, vx = W / 2, vy = H * 0.45;
  const defs = grad('wsky', [[0, p.skyA], [1, p.skyB]]) + grad('wsea', [[0, p.seaA], [1, p.seaB]]) +
    grad('light', [[0, '#fff', 0.35], [1, '#fff', 0]], 0, 1) + grad('shadeL', [[0, '#000', 0.18], [1, '#000', 0]], 1, 0) +
    grad('flr', [[0, p.floor], [1, p.plank]]) + rgrad('glow', [[0, '#ffd9a0', 0.55], [1, '#ffd9a0', 0]]) + grain;
  let b = `<rect width="${W}" height="${H}" fill="${p.back}"/>`;
  b += `<polygon points="0,0 ${W},0 ${bx1},${by0} ${bx0},${by0}" fill="${p.ceil}"/>`;
  b += `<polygon points="0,0 ${bx0},${by0} ${bx0},${by1} 0,${H}" fill="${p.wallL}"/>`;
  b += `<polygon points="${W},0 ${bx1},${by0} ${bx1},${by1} ${W},${H}" fill="${p.wallR}"/>`;
  b += `<polygon points="0,${H} ${bx0},${by1} ${bx1},${by1} ${W},${H}" fill="url(#flr)"/>`;
  for (let i = -8; i <= 8; i++) b += `<line x1="${vx + i * 26}" y1="${by1}" x2="${vx + i * 210}" y2="${H}" stroke="${p.plank}" stroke-width="1.2" opacity=".55"/>`;
  b += `<rect x="0" y="0" width="${W * 0.2}" height="${H}" fill="url(#shadeL)"/>`;
  // window on back wall
  const wx0 = win === 'wide' ? bx0 + 40 : vx - 150, wx1 = win === 'wide' ? bx1 - 40 : vx + 150, wy0 = by0 + 30, wy1 = by1 - 6;
  if (win !== 'none') {
    const hz = wy0 + (wy1 - wy0) * 0.58;
    b += `<rect x="${wx0}" y="${wy0}" width="${wx1 - wx0}" height="${hz - wy0}" fill="url(#wsky)"/>`;
    b += `<rect x="${wx0}" y="${hz}" width="${wx1 - wx0}" height="${wy1 - hz}" fill="url(#wsea)"/>`;
    b += skyline(wx1, hz, 6, 26, palName === 'night' ? '#2a2c38' : '#a9b3b6', 40, 0.9).replace(/x="(-?[\d.]+)"/g, (m, x) => `x="${Math.max(wx0, +x)}"`);
    if (palName === 'night') for (let i = 0; i < 40; i++) b += `<circle cx="${r(wx0, wx1)}" cy="${r(hz - 24, hz)}" r="1.2" fill="#ffcf8a" opacity=".8"/>`;
    for (let x = wx0; x <= wx1; x += (wx1 - wx0) / 4) b += `<rect x="${x - 3}" y="${wy0}" width="6" height="${wy1 - wy0}" fill="${palName === 'night' ? '#111' : '#3b3631'}"/>`;
    b += `<rect x="${wx0 - 3}" y="${wy0 - 3}" width="${wx1 - wx0 + 6}" height="6" fill="${palName === 'night' ? '#111' : '#3b3631'}"/>`;
    // light spill on floor
    b += `<polygon points="${wx0},${by1} ${wx1},${by1} ${wx1 + 260},${H} ${wx0 - 260},${H}" fill="url(#light)" opacity="${palName === 'night' ? 0.15 : 0.9}"/>`;
  }
  b += furnish({ W, H, bx0, bx1, by0, by1, vx, p });
  b += grainRect(W, H);
  save(name, W, H, b, defs);
}

const pendant = (x, y0, y1, c = '#2a2520', glow = true) =>
  `<line x1="${x}" y1="${y0}" x2="${x}" y2="${y1}" stroke="${c}" stroke-width="1.5"/>` +
  (glow ? `<circle cx="${x}" cy="${y1 + 18}" r="70" fill="url(#glow)"/>` : '') +
  `<path d="M${x - 22} ${y1 + 22} Q${x} ${y1 - 14} ${x + 22} ${y1 + 22}Z" fill="${c}"/>`;
const plant = (x, y, s = 1) => `<rect x="${x - 22 * s}" y="${y - 50 * s}" width="${44 * s}" height="${50 * s}" rx="6" fill="#8a7a66"/>` +
  Array.from({ length: 9 }, (_, i) => `<ellipse cx="${x + Math.cos(i) * 34 * s}" cy="${y - 80 * s - Math.sin(i * 2) * 40 * s}" rx="${14 * s}" ry="${38 * s}" transform="rotate(${i * 40 - 160} ${x + Math.cos(i) * 34 * s} ${y - 80 * s - Math.sin(i * 2) * 40 * s})" fill="${i % 2 ? '#4f6142' : '#3d4f35'}"/>`).join('');

room('interior-living.svg', 'day', ({ W, H, vx, by1 }) =>
  `<ellipse cx="${vx}" cy="${H * 0.86}" rx="460" ry="80" fill="#e8dfd1"/>` +
  `<rect x="${vx - 380}" y="${H * 0.66}" width="760" height="120" rx="26" fill="#b9a991"/>` +
  `<rect x="${vx - 400}" y="${H * 0.6}" width="800" height="70" rx="30" fill="#cdbfa9"/>` +
  [0, 1, 2].map(i => `<rect x="${vx - 360 + i * 250}" y="${H * 0.63}" width="220" height="70" rx="22" fill="#e2d7c5"/>`).join('') +
  `<rect x="${vx - 150}" y="${H * 0.84}" width="300" height="22" rx="11" fill="#5b4a3a"/><rect x="${vx - 120}" y="${H * 0.86}" width="12" height="60" fill="#4a3c2f"/><rect x="${vx + 108}" y="${H * 0.86}" width="12" height="60" fill="#4a3c2f"/>` +
  `<circle cx="${vx - 60}" cy="${H * 0.835}" r="18" fill="#c7a77a"/>` +
  plant(W * 0.12, H * 0.92, 1.3) + pendant(vx + 300, 0, H * 0.3, '#3a3029'));

room('interior-kitchen.svg', 'stone', ({ W, H, vx, bx0, bx1, by0, by1 }) =>
  `<polygon points="${bx1},${by1 - 120} ${W},${H * 0.66} ${W},${H} ${bx1},${by1}" fill="#5c5348"/>` +
  `<polygon points="${bx1},${by1 - 126} ${W},${H * 0.655} ${W},${H * 0.68} ${bx1},${by1 - 118}" fill="#f3efe8"/>` +
  `<rect x="${vx - 420}" y="${H * 0.62}" width="840" height="28" fill="#f3efe8"/><rect x="${vx - 410}" y="${H * 0.65}" width="820" height="210" fill="#6a5d4f"/>` +
  Array.from({ length: 4 }, (_, i) => `<rect x="${vx - 330 + i * 200}" y="${H * 0.72}" width="80" height="16" rx="8" fill="#2b2622"/><rect x="${vx - 294 + i * 200}" y="${H * 0.735}" width="8" height="130" fill="#2b2622"/>`).join('') +
  [-200, 0, 200].map(dx => pendant(vx + dx, 0, H * 0.34, '#b08d57')).join('') + plant(W * 0.1, H * 0.95, 1.1));

room('interior-bedroom.svg', 'warm', ({ W, H, vx }) =>
  `<rect x="${vx - 330}" y="${H * 0.4}" width="660" height="230" rx="16" fill="#7a6148"/>` +
  `<rect x="${vx - 360}" y="${H * 0.6}" width="720" height="140" rx="20" fill="#efe6d8"/>` +
  `<rect x="${vx - 360}" y="${H * 0.7}" width="720" height="90" rx="10" fill="#b9a183"/>` +
  `<rect x="${vx - 300}" y="${H * 0.54}" width="260" height="80" rx="30" fill="#f7f1e7"/><rect x="${vx + 40}" y="${H * 0.54}" width="260" height="80" rx="30" fill="#f7f1e7"/>` +
  [-1, 1].map(s => `<rect x="${vx + s * 470 - 70}" y="${H * 0.64}" width="140" height="110" fill="#5a4636"/>` + pendant(vx + s * 470, 0, H * 0.46, '#2b221b')).join('') +
  `<rect x="${W * 0.2 + 20}" y="${H * 0.18}" width="70" height="${H * 0.5}" fill="#d9c5a8" opacity=".9"/><rect x="${W * 0.8 - 90}" y="${H * 0.18}" width="70" height="${H * 0.5}" fill="#d9c5a8" opacity=".9"/>`);

room('interior-bath.svg', 'stone', ({ W, H, vx }) =>
  `<rect x="${W * 0.08}" y="${H * 0.22}" width="180" height="280" rx="90" fill="#d7dcdc" stroke="#9a8f80" stroke-width="6"/>` +
  `<rect x="${W * 0.05}" y="${H * 0.6}" width="260" height="34" fill="#efebe4"/><rect x="${W * 0.055}" y="${H * 0.63}" width="250" height="110" fill="#7d6f60"/>` +
  `<path d="M${vx - 300} ${H * 0.66} Q${vx - 300} ${H * 0.9} ${vx - 160} ${H * 0.9} L${vx + 160} ${H * 0.9} Q${vx + 300} ${H * 0.9} ${vx + 300} ${H * 0.66}Z" fill="#f7f5f1"/>` +
  `<ellipse cx="${vx}" cy="${H * 0.665}" rx="300" ry="26" fill="#e3e6e4"/>` + plant(W * 0.88, H * 0.95, 1));

room('amenity-lounge.svg', 'night', ({ W, H, vx }) =>
  `<rect x="${vx - 460}" y="${H * 0.66}" width="920" height="30" fill="#b08d57"/><rect x="${vx - 450}" y="${H * 0.69}" width="900" height="220" fill="#1a1714"/>` +
  Array.from({ length: 6 }, (_, i) => `<rect x="${vx - 380 + i * 150}" y="${H * 0.76}" width="70" height="14" rx="7" fill="#6b5640"/><rect x="${vx - 349 + i * 150}" y="${H * 0.77}" width="8" height="110" fill="#6b5640"/>`).join('') +
  [-300, -100, 100, 300].map(dx => pendant(vx + dx, 0, H * 0.3, '#b08d57')).join(''));

room('amenity-spa.svg', 'stone', ({ W, H, vx, by1 }) =>
  `<polygon points="${vx - 420},${by1 + 40} ${vx + 420},${by1 + 40} ${vx + 560},${H * 0.92} ${vx - 560},${H * 0.92}" fill="#7fa3a6"/>` +
  `<polygon points="${vx - 400},${by1 + 52} ${vx + 400},${by1 + 52} ${vx + 520},${H * 0.88} ${vx - 520},${H * 0.88}" fill="#9cc0c0" opacity=".8"/>` +
  Array.from({ length: 10 }, (_, i) => `<path d="M${vx - 400 + i * 80} ${H * 0.8} q20 -8 40 0" stroke="#e8f1ef" stroke-width="2" fill="none" opacity=".6"/>`).join('') +
  [0.12, 0.88].map(x => plant(W * x, H * 0.98, 1.2)).join(''), { win: 'narrow' });

room('amenity-gym.svg', 'day', ({ W, H, vx }) =>
  Array.from({ length: 3 }, (_, i) => {
    const x = vx - 420 + i * 300;
    return `<rect x="${x}" y="${H * 0.78}" width="200" height="40" rx="8" fill="#2c2a28"/><path d="M${x + 170} ${H * 0.78} L${x + 200} ${H * 0.56} L${x + 230} ${H * 0.56}" stroke="#2c2a28" stroke-width="10" fill="none"/><rect x="${x + 200}" y="${H * 0.53}" width="60" height="26" rx="4" fill="#3d3a36"/>`;
  }).join('') +
  `<rect x="${W * 0.04}" y="${H * 0.5}" width="220" height="12" fill="#3d3a36"/>` + Array.from({ length: 6 }, (_, i) => `<rect x="${W * 0.04 + 10 + i * 34}" y="${H * 0.46}" width="24" height="40" rx="6" fill="#1f1d1b"/>`).join('') +
  plant(W * 0.92, H * 0.95, 1.2));

room('amenity-cinema.svg', 'night', ({ W, H, vx, bx0, bx1, by0, by1 }) =>
  `<rect x="${bx0 + 30}" y="${by0 + 30}" width="${bx1 - bx0 - 60}" height="${by1 - by0 - 100}" fill="#b9c4d6"/>` +
  `<rect x="${bx0 + 30}" y="${by0 + 30}" width="${bx1 - bx0 - 60}" height="${by1 - by0 - 100}" fill="url(#wsky)" opacity=".7"/>` +
  [0, 1, 2].map(row => Array.from({ length: 5 + row }, (_, i) => {
    const w = 150 + row * 30, y = H * (0.64 + row * 0.12), x = vx - ((5 + row) * w) / 2 + i * w;
    return `<rect x="${x + 8}" y="${y}" width="${w - 16}" height="${70 + row * 14}" rx="18" fill="${row % 2 ? '#5a2f2a' : '#4a2723'}"/>`;
  }).join('')).join(''), { win: 'none' });

room('amenity-kids.svg', 'day', ({ W, H, vx }) =>
  `<circle cx="${vx - 260}" cy="${H * 0.82}" r="90" fill="#d9a77a"/><rect x="${vx - 40}" y="${H * 0.7}" width="200" height="160" rx="30" fill="#9bb09a"/>` +
  `<path d="M${vx + 220} ${H * 0.9} L${vx + 320} ${H * 0.55} L${vx + 420} ${H * 0.9}" fill="#e7c98f"/><circle cx="${vx + 80}" cy="${H * 0.66}" r="40" fill="#c97f63"/>` +
  plant(W * 0.1, H * 0.95, 1.1));

room('amenity-club.svg', 'warm', ({ W, H, vx }) =>
  `<rect x="${vx - 420}" y="${H * 0.7}" width="840" height="34" rx="6" fill="#5b4433"/>` +
  Array.from({ length: 8 }, (_, i) => `<rect x="${vx - 400 + i * 108}" y="${H * 0.62}" width="70" height="90" rx="14" fill="#e9dcc6"/><rect x="${vx - 400 + i * 108 + 10}" y="${H * 0.76}" width="6" height="120" fill="#3a2b20"/>`).join('') +
  `<ellipse cx="${vx}" cy="${H * 0.3}" rx="170" ry="30" fill="#b08d57"/>` + Array.from({ length: 9 }, (_, i) => `<line x1="${vx - 160 + i * 40}" y1="${H * 0.3}" x2="${vx - 160 + i * 40}" y2="${H * 0.36 + (i % 3) * 14}" stroke="#e8cf9a" stroke-width="2"/>`).join('') +
  `<circle cx="${vx}" cy="${H * 0.35}" r="140" fill="url(#glow)"/>`);

// ---------------------------------------------------------------- infinity pool
(function pool() {
  seed = 31;
  const W = 1600, H = 1000, hz = 430;
  const defs = grad('psky', [[0, '#9fb9c6'], [1, '#efe6d6']]) + grad('psea', [[0, '#7d98a0'], [1, '#5d7a84']]) +
    grad('water', [[0, '#79aeb4'], [1, '#3f7e88']]) + grain;
  let b = `<rect width="${W}" height="${hz}" fill="url(#psky)"/>`;
  b += skyline(W, hz, 8, 40, '#a7b2b4', 90, 0.8);
  b += `<rect y="${hz}" width="${W}" height="140" fill="url(#psea)"/>`;
  b += `<rect y="${hz + 120}" width="${W}" height="${H - hz - 120}" fill="url(#water)"/>`;
  for (let i = 0; i < 120; i++) b += `<path d="M${r(0, W)} ${r(hz + 130, H - 160)} q${r(10, 30)} -6 ${r(30, 70)} 0" stroke="#d9f0ee" stroke-width="1.6" fill="none" opacity="${r(0.2, 0.6).toFixed(2)}"/>`;
  b += `<rect y="${hz + 118}" width="${W}" height="4" fill="#e9f3f1" opacity=".8"/>`;
  b += `<polygon points="0,${H - 150} ${W},${H - 190} ${W},${H} 0,${H}" fill="#d6c8b2"/>`;
  for (let i = 0; i < 4; i++) b += `<rect x="${200 + i * 330}" y="${H - 150 - i * 10}" width="220" height="30" rx="10" fill="#f3eee5"/><rect x="${210 + i * 330}" y="${H - 180 - i * 10}" width="80" height="40" rx="10" fill="#f3eee5" transform="rotate(-24 ${250 + i * 330} ${H - 160 - i * 10})"/>`;
  b += `<path d="M0 ${H} L0 ${H - 400} Q 120 ${H - 380} 220 ${H - 300} L 160 ${H}Z" fill="#000" opacity=".12"/>`;
  b += palm(1500, H - 160, 1.6, '#2e3a2c');
  b += grainRect(W, H);
  save('amenity-pool.svg', W, H, b, defs);
})();

console.log('art written to', OUT);
