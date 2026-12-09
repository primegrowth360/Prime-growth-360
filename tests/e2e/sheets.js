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
      if (tool === 'batch_clear_values') {
        input.ranges.forEach((r) => {
          const row = /!A(\d+):Z\1$/.exec(r);
          if (row) { const t = book[name(r)]; if (t && t[row[1] - 1]) t[row[1] - 1] = t[row[1] - 1].map(() => ''); }
          else book[name(r)] = [];
        });
        return Promise.resolve({ payload: {} });
      }
      if (tool === 'update_values') {
        // simulate the owner typing into the inbox while a sync is half-way through
        if (window.__typeDuringSync && name(input.range) === 'Customers') { book['New Payments'].push(window.__typeDuringSync); window.__typeDuringSync = null; }
        book[name(input.range)] = JSON.parse(JSON.stringify(input.values));
        return Promise.resolve({ payload: {} });
      }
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
  ['New Payments', 'New Leads', 'Customers', 'Leads', 'Payments', 'Invoices', 'Daily Sales', 'Onboarding', 'Deals', 'Tasks', 'Sync'].forEach((t) => { if (!tabs.includes(t)) problems.push('missing tab ' + t); });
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

  // 4. the inbox tabs: a lead and a payment typed there come in, then their rows are cleared;
  //    a row typed while a sync is running survives and comes in on the next sync
  const heads = await page.evaluate(() => [window.__sheet['New Payments'][0], window.__sheet['New Leads'][0]]);
  if (!heads[0] || heads[0][0] !== 'Date' || !heads[1] || heads[1][0] !== 'Name') problems.push('inbox headers: ' + JSON.stringify(heads));
  const p0 = await page.evaluate(() => CRM.store.list('payments').length);
  await page.evaluate(() => {
    window.__sheet['New Leads'].push(['Live Lead Test', '90000 12345', '', 'Rajkot', 'Instagram', '']);
    window.__sheet['New Payments'].push(['', 'Live Lead Test', '3,100', 'GPay', 'UTR-LIVE', '', '']);
    window.__typeDuringSync = ['', 'Kiran Stores', 650, 'Cash', 'TYPED-MID-SYNC', '', ''];
  });
  await page.evaluate(() => { location.hash = '#/settings'; });
  await page.waitForSelector('[data-sync="1"]');
  await page.click('[data-sync="1"]');
  await page.waitForFunction((n) => CRM.store.list('payments').length >= n + 1, p0, { timeout: 10000 }).catch(() => problems.push('inbox payment not imported'));
  await page.waitForFunction(() => !window.__sheet['New Payments'].slice(1).some((r) => r[4] === 'UTR-LIVE'), null, { timeout: 10000 }).catch(() => problems.push('imported inbox row not cleared'));
  const mid = await page.evaluate(() => window.__sheet['New Payments'].some((r) => r[4] === 'TYPED-MID-SYNC'));
  if (!mid) problems.push('row typed during a sync was lost');
  await page.waitForTimeout(400);
  await page.click('[data-sync="1"]');
  await page.waitForFunction(() => CRM.store.list('payments').some((p) => p.reference === 'TYPED-MID-SYNC'), null, { timeout: 10000 }).catch(() => problems.push('row typed during a sync never came in'));
  const lead = await page.evaluate(() => { const c = CRM.store.list('customers').find((x) => x.name === 'Live Lead Test'); const p = CRM.store.list('payments').find((x) => x.reference === 'UTR-LIVE'); return { type: c && c.type, payFor: p && p.customerId === (c && c.id), date: p && p.date }; });
  if (!lead.type || !lead.payFor || lead.date !== new Date().toISOString().slice(0, 10)) problems.push('inbox lead/payment wrong: ' + JSON.stringify(lead));
  await page.evaluate(() => { location.hash = '#/live'; });
  await page.waitForSelector('.lead-list');
  const liveToday = await page.evaluate(() => ({ lead: !!Array.from(document.querySelectorAll('.lead-list b')).find((b) => b.textContent === 'Live Lead Test'), pay: document.querySelectorAll('.pay-list li').length }));
  if (!liveToday.lead) problems.push('Live today does not list the new lead');
  if (liveToday.pay < 1) problems.push('Live today shows no payments');
  await page.click('[data-action="live-view"][data-view="month"]');
  await page.waitForSelector('.day-table');
  const monthRows = await page.evaluate(() => document.querySelectorAll('.day-table tbody tr').length);
  if (monthRows !== Number(new Date().toISOString().slice(8, 10)) && monthRows < 28) problems.push('month table has ' + monthRows + ' rows');
  await page.click('[data-action="live-month"][data-step="-1"]');
  const prevLabel = await page.textContent('.month-nav b');
  if (!/\d{4}/.test(prevLabel)) problems.push('month label: ' + prevLabel);
  await page.screenshot({ path: path.join(process.env.SHOTS || '/tmp', 'live-month.png'), fullPage: true });
  await page.click('[data-action="live-view"][data-view="today"]');
  await page.screenshot({ path: path.join(process.env.SHOTS || '/tmp', 'live-today.png'), fullPage: true });

  await browser.close();
  if (problems.length) { console.error('SHEETS QC FAILED\n- ' + problems.join('\n- ')); process.exit(1); }
  console.log('SHEETS QC PASSED: app → sheet, sheet → app, no duplicates, pull on unlock.');
})();
