const { chromium } = require('playwright');
(async () => {
  const q = process.argv[2];
  const px = process.env.HTTPS_PROXY || process.env.https_proxy;
  const b = await chromium.launch({ proxy: px ? { server: px } : undefined, args: ['--ignore-certificate-errors'] });
  const p = await b.newPage({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126 Safari/537.36', viewport: { width: 1280, height: 2000 } });
  const vids = new Set();
  p.on('response', r => { const u = r.url(); if (/v1\.pinimg\.com\/videos\//.test(u)) vids.add(u); });
  await p.goto('https://www.pinterest.com/search/videos/?q=' + encodeURIComponent(q), { waitUntil: 'domcontentloaded', timeout: 60000 });
  for (let i = 0; i < 5; i++) { await p.waitForTimeout(2500); await p.mouse.wheel(0, 1800); }
  const html = await p.content();
  (html.match(/https:\/\/v1\.pinimg\.com\/videos\/[^"\\ ]+/g) || []).forEach(u => vids.add(u));
  const pins = [...new Set((html.match(/\/pin\/\d+/g) || []))];
  console.log('PINS', pins.length); console.log([...vids].join('\n'));
  await b.close();
})();
