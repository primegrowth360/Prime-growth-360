// Usage: node render.js <outDir> [fps] [t1,t2,...]   (times list = preview stills only)
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
(async () => {
  const out = process.argv[2]; const fps = +(process.argv[3] || 30);
  const only = process.argv[4] ? process.argv[4].split(',').map(Number) : null;
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2 });
  await page.goto('file://' + path.resolve(__dirname, process.env.SCENE||'scene.html'));
  await page.evaluate(async () => { await document.fonts.load('900 80px MB'); await document.fonts.ready; });
  const times = only || Array.from({ length: Math.round((+process.env.DUR||11.5) * fps) }, (_, i) => i / fps);
  for (let i = 0; i < times.length; i++) {
    await page.evaluate(t => renderFrame(t), times[i]);
    await page.screenshot({ path: path.join(out, String(i).padStart(4, '0') + '.jpg'), type: 'jpeg', quality: 92 });
    if (i % 60 === 0) console.log('frame', i, '/', times.length);
  }
  fs.writeFileSync(path.join(out, 'landings.json'), JSON.stringify(await page.evaluate(() => window.landings)));
  await browser.close();
})();
