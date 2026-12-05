'use strict';
// The three house styles. Values follow the user's own style skills:
// noto-gujarati-black-lime-caption, green-motion-reel and ribbon-reels-style.

const FONT = {
  guBlack: 'Noto Sans Gujarati Black',
  guBold: 'Noto Sans Gujarati',
  hi: 'Hind',
  anton: 'Anton',
  poppins: 'Poppins',
  playfairItalic: 'Playfair Display',
};

const STYLES = {
  lime: {
    id: 'lime',
    name: 'Lime Caption (Noto Gujarati Black)',
    description: 'Moto white text, ek lime keyword, niche 78% par. Gujarati doctor-reel look.',
    caption: {
      layout: 'line',
      maxWords: 3,
      maxChars: 18,
      marginV: 350,
      color: '#FFFFFF',
      keyword: '#E7ED8C',
      outline: 3,
      shadow: 5,
      keywordOutline: 1,
      fonts: {
        gu: { name: FONT.guBlack, size: 200, scaleX: 76, bold: 0 },
        hi: { name: FONT.hi, size: 170, scaleX: 88, bold: 1 },
        latin: { name: FONT.anton, size: 190, scaleX: 110, bold: 0 },
      },
      pop: { fromScaleY: 82, ms: 120 },
    },
    hook: { kind: 'plain', color: '#FFFFFF', accent: '#E7ED8C', size: 120 },
    progressBar: null,
    flashOnCut: null,
    zoom: 1.12,
    sfx: { start: 'charge', broll: 'whoosh', zoom: 'pop', end: null },
  },
  green: {
    id: 'green',
    name: 'Green Motion Reel',
    description: 'Green keyword subtitles, upar green progress bar, B-roll cut par flash, lo-fi music.',
    caption: {
      layout: 'line',
      maxWords: 4,
      maxChars: 24,
      marginV: 210,
      color: '#FFFFFF',
      keyword: '#8BF34A',
      outline: 4,
      shadow: 3,
      keywordOutline: 4,
      fonts: {
        gu: { name: FONT.guBold, size: 112, scaleX: 100, bold: 1 },
        hi: { name: FONT.hi, size: 112, scaleX: 100, bold: 1 },
        latin: { name: FONT.poppins, size: 104, scaleX: 100, bold: 1 },
      },
      pop: { fromScaleY: 70, ms: 140 },
    },
    hook: { kind: 'glow', color: '#8BF34A', accent: '#FFFFFF', size: 130 },
    progressBar: { color: '#8BF34A', height: 8 },
    flashOnCut: { color: 'white', peak: 0.3, ms: 300 },
    zoom: 1.1,
    sfx: { start: 'charge', broll: 'whoosh', zoom: 'pop', end: 'ding' },
  },
  ribbon: {
    id: 'ribbon',
    name: 'Ribbon Reels (Lime accent)',
    description: 'Nana shabdo upar, ek motu italic accent word lime ma, slide-in motion. Brand lime #D4F51A.',
    caption: {
      layout: 'accent',
      maxWords: 5,
      maxChars: 30,
      marginV: 0,
      color: '#FFFFFF',
      keyword: '#D4F51A',
      outline: 2,
      shadow: 4,
      keywordOutline: 2,
      fonts: {
        gu: { name: FONT.guBold, size: 88, scaleX: 100, bold: 1 },
        hi: { name: FONT.hi, size: 88, scaleX: 100, bold: 1 },
        latin: { name: FONT.poppins, size: 80, scaleX: 97, bold: 1 },
      },
      accentFonts: {
        gu: { name: FONT.guBlack, size: 150, scaleX: 92, bold: 0, shear: -0.18 },
        hi: { name: FONT.hi, size: 150, scaleX: 92, bold: 1, shear: -0.18 },
        latin: { name: FONT.playfairItalic, size: 170, scaleX: 100, bold: 0, italic: 1 },
      },
      lines: { topY: 1300, accentY: 1440, bottomY: 1585 },
      pop: { fromScaleY: 100, ms: 0 },
    },
    hook: { kind: 'pill', color: '#0C0C07', box: '#F3F0E2', size: 64 },
    progressBar: null,
    flashOnCut: null,
    zoom: 1.15,
    sfx: { start: 'charge', broll: 'whoosh', zoom: 'click', end: 'shutter' },
  },
};

function getStyle(id) {
  const s = STYLES[id];
  if (!s) throw new Error(`Unknown style: ${id}`);
  return s;
}

function listStyles() {
  return Object.values(STYLES).map(({ id, name, description }) => ({ id, name, description }));
}

module.exports = { STYLES, getStyle, listStyles, FONT };
