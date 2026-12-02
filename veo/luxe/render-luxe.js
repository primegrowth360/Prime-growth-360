// Usage: node render-luxe.js <outDir> [t1,t2,...]   (no times = full 10 s at 30 fps)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = __dirname;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.woff': 'font/woff', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
});
(async () => {
  await new Promise(r => server.listen(0, r));
  const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
  const times = process.argv[3] ? process.argv[3].split(',').map(Number) : Array.from({ length: Math.round((+process.env.DUR || 10) * 30) }, (_, i) => i / 30);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  page.on('console', m => console.log('[page]', m.text())); page.on('pageerror', e => console.log('[err]', e.message));
  await page.goto(`http://localhost:${server.address().port}/${process.env.PAGE || "film.html"}${process.env.QS || ""}`);
  await page.waitForFunction(() => window.ready === true, null, { timeout: 300000 });
  const t0 = Date.now();
  for (let i = 0; i < times.length; i++) {
    const url = await page.evaluate(t => renderFrame(t), times[i]);
    fs.writeFileSync(path.join(out, String(i).padStart(4, '0') + '.jpg'), Buffer.from(url.split(',')[1], 'base64'));
    if (i % 30 === 0) console.log('frame', i, '/', times.length, ((Date.now() - t0) / (i + 1) / 1000).toFixed(2) + ' s/frame');
  }
  await browser.close(); server.close();
})();
