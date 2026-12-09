// End-to-end QC: node tests/e2e/smoke.js [screenshotDir]
// Creates a passcode, loads demo data, visits every screen (desktop, phone, dark),
// records a payment, locks and unlocks, and checks storage is encrypted.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const OUT = process.argv[2] || path.join(__dirname, 'shots');
const URL = 'file://' + path.resolve(__dirname, '../..', process.env.QC_FILE || 'index.html');
const PASS = 'Growth@2026';
const ROUTES = ['dashboard', 'live', 'customers', 'onboarding', 'repeat', 'payments', 'sales', 'invoices', 'pipeline', 'tasks', 'products', 'settings'];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const problems = [];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 960 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)/.test(m.text()) && !/ERR_(TUNNEL|NAME|CONNECTION|INTERNET|PROXY)/.test(m.text())) problems.push('console: ' + m.text()); });

  await page.goto(URL);
  await page.waitForSelector('#lock-form');
  await page.screenshot({ path: path.join(OUT, '00-create-passcode.png') });
  await page.fill('#lock-pass', '12345');
  await page.fill('#lock-pass2', '12345');
  await page.check('#lock-ack');
  await page.click('#lock-go');
  const weak = await page.textContent('#lock-error');
  if (!/6 characters/.test(weak)) problems.push('weak passcode not rejected: ' + weak);
  await page.fill('#lock-pass', PASS);
  await page.fill('#lock-pass2', PASS);
  await page.click('#lock-go');
  await page.waitForFunction(() => !document.body.classList.contains('locked'));
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, '01-empty-dashboard.png') });

  await page.click('[data-action="seed-demo"]');
  await page.waitForTimeout(1300);
  for (const r of ROUTES) {
    await page.evaluate((h) => { location.hash = '#/' + h; }, r);
    await page.waitForTimeout(r === 'dashboard' ? 1400 : 500);
    await page.screenshot({ path: path.join(OUT, 'd-' + r + '.png'), fullPage: r !== 'dashboard' });
    const bad = await page.evaluate(() => document.querySelector('.empty h3') && document.querySelector('.empty h3').textContent === 'Something went wrong');
    if (bad) problems.push('render error on ' + r);
  }
  // journey of the loyal customer
  await page.evaluate(() => { location.hash = '#/customers'; });
  await page.waitForTimeout(400);
  await page.click('tr.clickable >> nth=0');
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(OUT, 'd-journey.png'), fullPage: true });
  for (const tab of ['payments', 'invoices', 'deals', 'tasks']) {
    await page.click('[data-action="journey-tab"][data-tab="' + tab + '"]');
    await page.waitForTimeout(150);
  }
  // onboarding timeline + detail
  await page.evaluate(() => { location.hash = '#/onboarding'; });
  await page.waitForTimeout(300);
  await page.click('[data-action="ob-view"][data-view="timeline"]');
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, 'd-onboarding-timeline.png'), fullPage: true });
  await page.click('[data-action="ob-view"][data-view="board"]');
  await page.click('.ob-card >> nth=0');
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, 'd-onboarding-detail.png'), fullPage: true });

  // record a payment from the dashboard
  await page.evaluate(() => { location.hash = '#/payments'; });
  await page.waitForTimeout(300);
  const before = await page.evaluate(() => CRM.store.list('payments').length);
  await page.click('.page-actions [data-action="new-payment"]');
  await page.waitForSelector('#modal-form');
  await page.selectOption('#f-customerId', { index: 0 });
  await page.waitForTimeout(100);
  const opts = await page.$$eval('#f-invoiceId option', (o) => o.length);
  if (opts > 1) await page.selectOption('#f-invoiceId', { index: 1 });
  await page.fill('#f-amount', '2500');
  await page.fill('#f-reference', 'UTR-TEST-1');
  await page.screenshot({ path: path.join(OUT, 'd-payment-form.png') });
  await page.click('#modal-form button[type=submit]');
  await page.waitForTimeout(400);
  const after = await page.evaluate(() => CRM.store.list('payments').length);
  if (after !== before + 1) problems.push('payment not recorded');
  const rec = await page.evaluate(() => CRM.store.list('payments').slice(-1)[0]);
  if (!rec.receiptNo) problems.push('new payment has no receipt number');

  // receipt page
  await page.evaluate((id) => { location.hash = '#/payments/' + id; }, rec.id);
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, 'd-receipt.png'), fullPage: true });

  // drag a deal to Won → onboarding starts
  await page.evaluate(() => { location.hash = '#/pipeline'; });
  await page.waitForTimeout(300);
  const obBefore = await page.evaluate(() => CRM.store.list('onboardings').length);
  const wonCol = page.locator('.col.col-won').first();
  const firstOpen = page.locator('.col:not(.col-won):not(.col-lost) .card3d').first();
  if (await wonCol.count() && await firstOpen.count()) {
    await firstOpen.dragTo(wonCol);
    await page.waitForTimeout(400);
    const obAfter = await page.evaluate(() => CRM.store.list('onboardings').length);
    if (obAfter !== obBefore + 1) problems.push('winning a deal did not start onboarding (' + obBefore + ' → ' + obAfter + ')');
  }

  // storage holds ciphertext only
  await page.waitForTimeout(400);
  const stored = await page.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
  if (/Rahul|Sharma|UTR-TEST/.test(JSON.stringify(stored))) problems.push('PLAIN TEXT FOUND IN STORAGE');
  if (!stored['pg360-vault'] || !JSON.parse(stored['pg360-vault']).ct) problems.push('no vault in storage');

  // lock, wrong passcode, unlock
  await page.click('.sidebar [data-action="lock"]');
  await page.waitForSelector('#lock-form');
  await page.fill('#lock-pass', 'wrong-pass');
  await page.click('#lock-go');
  await page.waitForFunction(() => /Wrong/.test(document.getElementById('lock-error').textContent));
  await page.screenshot({ path: path.join(OUT, '02-unlock-wrong.png') });
  const leaked = await page.evaluate(() => CRM.store.ready());
  if (leaked) problems.push('data still in memory while locked');
  await page.fill('#lock-pass', PASS);
  await page.click('#lock-go');
  await page.waitForFunction(() => !document.body.classList.contains('locked'));
  const kept = await page.evaluate(() => CRM.store.list('payments').length);
  if (kept !== after) problems.push('data lost after unlock: ' + kept + ' vs ' + after);

  // reload the page entirely and unlock again
  await page.reload();
  await page.waitForSelector('#lock-form');
  await page.fill('#lock-pass', PASS);
  await page.click('#lock-go');
  await page.waitForFunction(() => !document.body.classList.contains('locked'));
  const kept2 = await page.evaluate(() => CRM.store.list('payments').length);
  if (kept2 !== after) problems.push('data lost after reload: ' + kept2);

  // dark mode
  await page.emulateMedia({ colorScheme: 'dark' });
  for (const r of ['dashboard', 'sales', 'repeat']) {
    await page.evaluate((h) => { location.hash = '#/' + h; }, r);
    await page.waitForTimeout(r === 'dashboard' ? 1300 : 500);
    await page.screenshot({ path: path.join(OUT, 'k-' + r + '.png'), fullPage: r !== 'dashboard' });
  }
  const vault = await page.evaluate(() => localStorage.getItem('pg360-vault'));

  // phone
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const p2 = await phone.newPage();
  p2.on('pageerror', (e) => problems.push('phone pageerror: ' + e.message));
  await p2.goto(URL);
  await p2.evaluate((v) => localStorage.setItem('pg360-vault', v), vault);
  await p2.reload();
  await p2.waitForSelector('#lock-form');
  await p2.screenshot({ path: path.join(OUT, 'p-00-lock.png') });
  await p2.fill('#lock-pass', PASS);
  await p2.click('#lock-go');
  await p2.waitForFunction(() => !document.body.classList.contains('locked'));
  for (const r of ROUTES.concat(['customers/' + rec.customerId])) {
    await p2.evaluate((h) => { location.hash = '#/' + h; }, r);
    await p2.waitForTimeout(r === 'dashboard' ? 1300 : 450);
    const over = await p2.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (over > 1) problems.push('phone horizontal overflow on ' + r + ': ' + over + 'px');
    await p2.screenshot({ path: path.join(OUT, 'p-' + r.replace('/', '-') + '.png'), fullPage: true });
  }
  await p2.setViewportSize({ width: 390, height: 844 });
  await p2.evaluate(() => window.scrollTo(0, 0));
  const fabOnTop = await p2.evaluate(() => { const f = document.querySelector('.fab'); const r = f.getBoundingClientRect(); return f.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); });
  if (!fabOnTop) problems.push('payment button is covered on phone');
  await p2.locator('.fab').dispatchEvent('click');
  await p2.waitForTimeout(400);
  await p2.screenshot({ path: path.join(OUT, 'p-payment-sheet.png') });

  // forgot passcode: real clicks prove the dialog sits above the lock screen; erase leads to a fresh setup
  const p3 = await phone.newPage();
  p3.on('pageerror', (e) => problems.push('forgot pageerror: ' + e.message));
  await p3.goto(URL);
  await p3.waitForSelector('#lock-forgot');
  await p3.waitForTimeout(1000); // let the lock card finish its entrance animation
  await p3.click('#lock-forgot', { timeout: 5000 });
  await p3.fill('#dlg-type', 'ERASE', { timeout: 5000 });
  await p3.screenshot({ path: path.join(OUT, 'p-forgot.png') });
  await p3.click('.dialog [data-r="1"]', { timeout: 5000 });
  await p3.waitForSelector('#lock-pass2', { timeout: 5000 });
  if (await p3.evaluate(() => localStorage.getItem('pg360-vault'))) problems.push('forgot passcode did not erase the vault');

  await browser.close();
  if (problems.length) { console.log('QC FAILED\n- ' + problems.join('\n- ')); process.exit(1); }
  console.log('QC PASSED: all screens rendered, no errors, storage encrypted. Screenshots in ' + OUT);
})().catch((e) => { console.error(e); process.exit(1); });
