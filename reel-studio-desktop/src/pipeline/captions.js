'use strict';
// Builds the .ass subtitle file (captions + hook title) for a plan and style.
// Gujarati, Hindi and Latin words each get their own font, because no single
// font covers all three scripts well.
const { scriptOf } = require('./text');

const W = 1080;
const H = 1920;

function assColor(hex, alpha = 0) {
  const h = hex.replace('#', '');
  const r = h.slice(0, 2);
  const g = h.slice(2, 4);
  const b = h.slice(4, 6);
  const a = alpha.toString(16).padStart(2, '0').toUpperCase();
  return `&H${a}${b}${g}${r}`.toUpperCase();
}

/** Inline override colour, e.g. \c&H8CEDE7& */
function c(hex) {
  const h = hex.replace('#', '').toUpperCase();
  return `&H${h.slice(4, 6)}${h.slice(2, 4)}${h.slice(0, 2)}&`;
}

function assTime(t) {
  const cs = Math.max(0, Math.round(t * 100));
  const h = Math.floor(cs / 360000);
  const m = Math.floor((cs % 360000) / 6000);
  const s = Math.floor((cs % 6000) / 100);
  const r = cs % 100;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(r).padStart(2, '0')}`;
}

function esc(text) {
  return String(text).replace(/\\/g, '＼').replace(/[{}]/g, '').replace(/\n/g, ' ');
}

function fontFor(fonts, word) {
  const sc = scriptOf(word);
  if (sc === 'gu' || sc === 'hi' || sc === 'latin') return fonts[sc];
  return fonts.latin; // digits and punctuation
}

function fontTags(f) {
  let t = `\\fn${f.name}\\fs${f.size}\\fscx${f.scaleX}\\b${f.bold ? 1 : 0}\\i${f.italic ? 1 : 0}`;
  t += `\\fax${f.shear || 0}`;
  return t;
}

/** One word as an ASS run with its font and colour. */
function run(word, { fonts, color, outline }) {
  const f = fontFor(fonts, word);
  return `{${fontTags(f)}\\c${c(color)}\\bord${outline}}${esc(word)}`;
}

function header(style) {
  const cap = style.caption;
  const base = cap.fonts.gu;
  return `[Script Info]
ScriptType: v4.00+
PlayResX: ${W}
PlayResY: ${H}
WrapStyle: 0
ScaledBorderAndShadow: yes
YCbCr Matrix: TV.709

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Caption,${base.name},${base.size},${assColor(cap.color)},${assColor(cap.color)},&H00000000,&H99000000,${base.bold ? -1 : 0},0,0,0,${base.scaleX},100,0,0,1,${cap.outline},${cap.shadow},2,70,70,${cap.marginV},1
Style: Hook,${base.name},${style.hook.size},&H00FFFFFF,&H00FFFFFF,&H00000000,&H99000000,0,0,0,0,100,100,0,0,1,4,4,8,80,80,260,1
Style: Pill,${style.caption.fonts.latin.name},${style.hook.size},&H00000000,&H00000000,&H00000000,&H00000000,1,0,0,0,100,100,0,0,3,22,0,8,80,80,250,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;
}

function dialogue(layer, start, end, styleName, text) {
  return `Dialogue: ${layer},${assTime(start)},${assTime(end)},${styleName},,0,0,0,,${text}\n`;
}

/** Caption chunk as one centred line (Lime and Green styles). */
function lineEvent(chunk, style) {
  const cap = style.caption;
  const parts = chunk.words.map((w, i) => {
    const isKey = i === chunk.keyword;
    return run(w.text, {
      fonts: cap.fonts,
      color: isKey ? cap.keyword : cap.color,
      outline: isKey ? cap.keywordOutline : cap.outline,
    });
  });
  const pop = cap.pop && cap.pop.ms
    ? `{\\fscy${cap.pop.fromScaleY}\\alpha&H60&\\t(0,${cap.pop.ms},\\fscy100\\alpha&H00&)}` : '';
  return dialogue(1, chunk.start, chunk.end, 'Caption', pop + parts.join(' '));
}

/** Ribbon layout: small words above, one big accent word, the rest below. */
function accentEvents(chunk, style) {
  const cap = style.caption;
  const { topY, accentY, bottomY } = cap.lines;
  const k = chunk.keyword;
  const small = (ws) => ws.map((w) => run(w.text, { fonts: cap.fonts, color: cap.color, outline: cap.outline })).join(' ');
  const out = [];
  const x = W / 2;
  const slide = Math.round(W * 0.0926);
  const rise = Math.round(H * 0.0521) / 2;
  const fadeIn = '\\alpha&HFF&\\t(0,490,\\alpha&H00&)';
  if (k < 0) {
    const text = small(chunk.words);
    out.push(dialogue(1, chunk.start, chunk.end, 'Caption',
      `{\\an5\\move(${x - slide},${accentY},${x},${accentY},0,670)${fadeIn}\\shad${cap.shadow}}${text}`));
    return out;
  }
  const before = chunk.words.slice(0, k);
  const accent = chunk.words[k];
  const after = chunk.words.slice(k + 1);
  if (before.length) {
    out.push(dialogue(1, chunk.start, chunk.end, 'Caption',
      `{\\an5\\move(${x - slide},${topY},${x},${topY},0,670)${fadeIn}\\shad${cap.shadow}}${small(before)}`));
  }
  const af = fontFor(cap.accentFonts, accent.text);
  const accentStart = Math.max(chunk.start, accent.start - 0.05);
  out.push(dialogue(2, accentStart, chunk.end, 'Caption',
    `{\\an5\\move(${x},${accentY + rise},${x},${accentY},0,890)\\alpha&HFF&\\t(0,660,\\alpha&H00&)` +
    `${fontTags(af)}\\c${c(cap.keyword)}\\bord${cap.keywordOutline}\\shad${cap.shadow}}${esc(accent.text)}`));
  // Underline that draws itself under the accent word.
  const uw = Math.min(700, Math.max(160, [...accent.text].length * af.size * 0.45));
  const uy = accentY + af.size * 0.5;
  out.push(dialogue(2, accentStart + 0.3, chunk.end, 'Caption',
    `{\\an7\\pos(${Math.round(x - uw / 2)},${Math.round(uy)})\\bord0\\shad0\\c${c(cap.keyword)}` +
    `\\clip(${Math.round(x - uw / 2)},0,${Math.round(x - uw / 2)},${H})\\t(0,450,\\clip(${Math.round(x - uw / 2)},0,${Math.round(x + uw / 2)},${H}))\\p1}` +
    `m 0 0 l ${Math.round(uw)} 0 ${Math.round(uw)} 8 0 8{\\p0}`));
  if (after.length) {
    const afterStart = Math.max(chunk.start, after[0].start - 0.1);
    out.push(dialogue(1, afterStart, chunk.end, 'Caption',
      `{\\an5\\move(${x},${bottomY + rise},${x},${bottomY},0,890)${fadeIn}\\shad${cap.shadow}}${small(after)}`));
  }
  return out;
}

function hookEvent(plan, style) {
  const hk = plan.hook;
  if (!hk || !hk.text) return '';
  const h = style.hook;
  const fonts = style.caption.fonts;
  const words = hk.text.split(/\s+/).filter(Boolean);
  const sized = (w, color, extra = '') => {
    const f = fontFor(fonts, w);
    const size = Math.round(h.size * (f.size / fonts.gu.size));
    return `{\\fn${f.name}\\fs${size}\\fscx${f.scaleX}\\b${f.bold ? 1 : 0}\\c${c(color)}${extra}}${esc(w)}`;
  };
  if (h.kind === 'pill') {
    // One run per script, all at the same size, so the pill box has one height.
    const text = words.map((w) => {
      const f = fontFor(fonts, w);
      return `{\\fn${f.name}\\fs${h.size}\\fscx100\\b1\\c${c(h.color)}\\3c${c(h.box)}}${esc(w)}`;
    }).join(' ');
    return dialogue(3, hk.start, hk.end, 'Pill',
      `{\\fad(150,200)\\move(${W / 2 - 80},250,${W / 2},250,0,500)\\an8}${text}`);
  }
  if (h.kind === 'glow') {
    const text = words.map((w) => sized(w, h.color, '\\3c&H1A5E0E&\\bord6\\blur4')).join(' ');
    return dialogue(3, hk.start, hk.end, 'Hook',
      `{\\fad(120,200)\\fscx80\\fscy80\\t(0,220,\\fscx100\\fscy100)}${text}`);
  }
  const text = words.map((w, i) => sized(w, i === words.length - 1 ? h.accent : h.color, '\\bord5')).join(' ');
  return dialogue(3, hk.start, hk.end, 'Hook', `{\\fad(120,200)}${text}`);
}

function buildAss(plan, style) {
  let out = header(style);
  out += hookEvent(plan, style);
  if (plan.watermark) {
    // Free-plan watermark: small, semi-transparent, top right, whole video.
    out += dialogue(5, 0, plan.duration || 36000, 'Caption',
      `{\\an9\\pos(${W - 40},110)\\fnPoppins\\fs34\\b1\\fscx100\\c&HFFFFFF&\\alpha&H50&\\bord2\\shad0}${esc(plan.watermark)}`);
  }
  for (const chunk of plan.chunks) {
    if (!chunk.words || !chunk.words.length) continue;
    const ch = { ...chunk };
    if (style.caption.layout === 'accent') accentEvents(ch, style).forEach((e) => { out += e; });
    else out += lineEvent(ch, style);
  }
  return out;
}

module.exports = { buildAss, assColor, assTime };
