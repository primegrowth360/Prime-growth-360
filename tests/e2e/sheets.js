// Two-way Google Sheets sync through a fake connector: app → sheet, sheet → app, no duplicates.
// Run: node tests/e2e/sheets.js   (QC_FILE picks the HTML file, default index.html)
const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(process.env.QC_FILE || 'index.html');
const PASS = 'Kd93!xq7';
const LINK = 'https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789/edit#gid=0';

function fakeConnector() {
  const book = { Sheet1: [] };
  const calls = [];
  const name = (range) => range.split('!')[0].replace(/^'|'$/g, '').replace(/''/g, "'");
  window.__sheet = book;
  window.__calls = calls;
  const mcp = {
    callTool(server, tool, input) {
      calls.push(tool);
      if (server !== 'Google Sheets') return Promise.reject({ code: 'not_in_manifest' });
      if (tool === 'get_spreadsheet') return Promise.resolve({ payload: { sheets: Object.keys(book).map((t, i) => ({ properties: { title: t, sheetId: i } })) } });
      if (tool === 'get_values') {
        const t = name(input.range);
        if (!(t in book)) return Promise.reject({ code: 'tool_error', message: 'Unable to parse range' });
        return Promise.resolve({ payload: { range: input.range, values: book[t] } });
      }
      if (tool === 'update_spreadsheet') { input.requests.forEach((r) => { if (r.addSheet) book[r.addSheet.properties.title] = []; }); return Promise.resolve({ payload: {} }); }
      if (tool === 'batch_clear_values') { input.ranges.forEach((r) => { book[name(r)] = []; }); return Promise.resolve({ payload: {} }); }
      if (tool === 'update_values') { book[name(input.range)] = JSON.parse(JSON.stringify(input.values)); return Promise.resolve({ payload: {} }); }
      return Promise.reject({ code: 'bad_request' });
    },
  };
  window.claude = { use: (n) => Promise.resolve(n === 'mcp' ? mcp : null) };
}

(async () => {
  const problems = [];
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  await page.addInitScript(fakeConnector);
  await page.goto(URL);
  await page.fill('#lock-pass', PASS); await page.fill('#lock-pass2', PASS); await page.check('#lock-ack'); await page.click('#lock-go');
  await page.waitForFunction(() => !document.body.classList.contains('locked'));
  await page.evaluate(() => CRM.store.seedDemo());
  const before = await page.evaluate(() => ({ p: CRM.store.list('payments').length, c: CRM.store.list('customers').length }));

  // 1. app → sheet
  await page.evaluate(() => { location.hash = '#/settings'; });
  await page.waitForSelector('#f-sheetId');
  await page.fill('#f-sheetId', LINK);
  await page.check('#f-sheetsAuto');
  await page.click('[data-sync="1"]');
  await page.waitForFunction(() => window.__sheet.Payments && window.__sheet.Payments.length > 1, null, { timeout: 10000 });
  const tabs = await page.evaluate(() => Object.keys(window.__sheet));
  ['Customers', 'Payments', 'Invoices', 'Daily Sales', 'Onboarding', 'Deals', 'Tasks', 'Sync'].forEach((t) => { if (!tabs.includes(t)) problems.push('missing tab ' + t); });
  const rows = await page.evaluate(() => window.__sheet.Payments.length - 1);
  if (rows !== before.p) problems.push('sheet has ' + rows + ' payments, app has ' + before.p);
  await page.waitForTimeout(500);
  const afterFirst = await page.evaluate(() => CRM.store.list('payments').length);
  if (afterFirst !== before.p) problems.push('first sync changed app payments: ' + afterFirst);

  // 2. sheet → app: a payment for a new party and a new customer typed into the sheet
  await page.evaluate(() => {
    window.__sheet.Payments.push(['09/12/2026', 'Kiran Stores', '', '4,250', 'PhonePe', 'UTR777', '']);
    window.__sheet.Customers.push(['Meena Patel', 'Patel Foods', '+91 98250 11111', '', 'Surat']);
  });
  await page.click('[data-sync="1"]');
  await page.waitForFunction((n) => CRM.store.list('payments').length === n + 1, before.p, { timeout: 10000 });
  // toasts stack, so look at all of them
  const toastText = () => Array.from(document.querySelectorAll('.toast')).map((t) => t.textContent).join(' | ');
  await page.waitForFunction((f) => /From your Google Sheet/.test(new Function('return (' + f + ')()')()), toastText.toString(), { timeout: 10000 }).catch(() => {});
  const toast = await page.evaluate(toastText);
  if (!/2 new customers and 1 new payment added/.test(toast)) problems.push('toast: ' + toast);
  const got = await page.evaluate(() => {
    const p = CRM.store.list('payments').find((x) => x.reference === 'UTR777');
    const c = CRM.store.get('customers', p.customerId);
    return { date: p.date, amount: p.amount, mode: p.mode, name: c.name, receipt: p.receiptNo, meena: !!CRM.store.list('customers').find((x) => x.name === 'Meena Patel') };
  });
  if (got.date !== '2026-12-09' || got.amount !== 4250 || got.mode !== 'UPI' || got.name !== 'Kiran Stores' || !got.receipt || !got.meena) problems.push('imported wrong: ' + JSON.stringify(got));
  const sheetNow = await page.evaluate(() => window.__sheet.Payments.filter((r) => r[5] === 'UTR777').length);
  if (sheetNow !== 1) problems.push('sheet should hold the imported payment once, has ' + sheetNow);

  // 3. syncing again adds nothing; unlock pulls automatically
  await page.click('[data-sync="1"]');
  await page.waitForTimeout(1200);
  const count3 = await page.evaluate(() => [CRM.store.list('payments').length, CRM.store.list('customers').length]);
  if (count3[0] !== before.p + 1 || count3[1] !== before.c + 2) problems.push('duplicates after resync: ' + count3);
  await page.evaluate(() => window.__sheet.Payments.push(['2026-12-09', 'Meena Patel (Patel Foods)', '', 900, 'Cash', '', '']));
  await page.evaluate(() => CRM.app.lock());
  await page.waitForSelector('#lock-pass');
  await page.fill('#lock-pass', PASS); await page.click('#lock-go');
  await page.waitForFunction((n) => CRM.store.ready() && CRM.store.list('payments').length === n + 2, before.p, { timeout: 10000 }).catch(() => problems.push('unlock did not pull the new sheet row'));

  await browser.close();
  if (problems.length) { console.error('SHEETS QC FAILED\n- ' + problems.join('\n- ')); process.exit(1); }
  console.log('SHEETS QC PASSED: app → sheet, sheet → app, no duplicates, pull on unlock.');
})();
