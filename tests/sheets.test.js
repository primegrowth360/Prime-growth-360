// Google Sheets: table building, script generation and URL checks.
const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.CRM = { utils: require('../js/utils.js') };
const SH = require('../js/sheets.js');

const db = {
  settings: { businessName: 'Demo', atRiskDays: 60, lostDays: 180, sheetsToken: 'abc', sheetsUrl: '' },
  customers: [{ id: 'c1', name: 'Rahul', company: 'Sharma Traders', createdAt: '2026-10-01T00:00:00Z' }],
  invoices: [{ id: 'i1', number: 'INV-0001', customerId: 'c1', date: '2026-11-01', dueDate: '2026-11-16', status: 'Sent', taxRate: 18, discount: 0, items: [{ desc: 'A', qty: 2, rate: 500 }] }],
  payments: [{ id: 'p1', date: '2026-11-03', customerId: 'c1', invoiceId: 'i1', amount: 500, mode: 'UPI', reference: 'UTR1' }],
  onboardings: [{ id: 'o1', customerId: 'c1', startDate: '2026-11-01', status: 'Active', stages: [{ name: 'Welcome', status: 'Done', start: '2026-11-01', end: '2026-11-02', target: '2026-11-04' }, { name: 'KYC', status: 'In progress', start: '2026-11-02', target: '2026-11-07' }] }],
  deals: [], tasks: [],
};

test('buildTables produces one sheet per area with headers and joined names', () => {
  const t = SH.buildTables(db, '2026-11-05');
  assert.deepEqual(Object.keys(t), ['Customers', 'Leads', 'Payments', 'Invoices', 'Daily Sales', 'Onboarding', 'Deals', 'Tasks']);
  assert.deepEqual(t.Payments[1], ['2026-11-03', 'Rahul (Sharma Traders)', 'INV-0001', 500, 'UPI', 'UTR1', '']);
  const invRow = t.Invoices[1];
  assert.equal(invRow[4], 'Partly Paid');
  assert.equal(invRow[8], 1180);
  assert.equal(invRow[10], 680);
  assert.deepEqual(t['Daily Sales'].slice(1), [['2026-11-01', 1, 1180, 0, 0], ['2026-11-03', 0, 0, 500, 1]]);
  assert.equal(t.Onboarding.length, 3);
  assert.equal(t.Onboarding[1][2], 'KYC');
  assert.equal(t.Customers[1][7], 'New');
  t.Customers.forEach((row) => assert.equal(row.length, t.Customers[0].length));
});

test('appsScript embeds a sanitised token and the doPost handler', () => {
  const s = SH.appsScript("ab12'; alert(1); //");
  assert.match(s, /var TOKEN = 'ab12ae1'/);
  assert.match(s, /function doPost\(e\)/);
});

test('validUrl accepts only Apps Script web app URLs', () => {
  assert.equal(SH.validUrl('https://script.google.com/macros/s/AKfycbx-123_abc/exec'), true);
  assert.equal(SH.validUrl('https://evil.example.com/macros/s/x/exec'), false);
  assert.equal(SH.validUrl('http://script.google.com/macros/s/x/exec'), false);
  assert.equal(SH.validUrl(''), false);
});

test('sync refuses without a valid URL', async () => {
  await assert.rejects(SH.sync(db), /web app URL/);
});

test('sheetIdFrom accepts a sheet link or a bare id and rejects anything else', () => {
  const id = '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abc';
  assert.equal(SH.sheetIdFrom('https://docs.google.com/spreadsheets/d/' + id + '/edit#gid=0'), id);
  assert.equal(SH.sheetIdFrom('  ' + id + ' '), id);
  assert.equal(SH.sheetIdFrom('https://example.com/spreadsheets/x'), '');
  assert.equal(SH.sheetIdFrom(''), '');
});

test('cleanRows pads to the header and keeps only plain cell values', () => {
  const out = SH.cleanRows([['A', 'B', 'C'], [1, null], [NaN, true, { x: 1 }]]);
  assert.deepEqual(out, [['A', 'B', 'C'], [1, '', ''], ['', true, '[object Object]']]);
});

test('syncConnector adds missing tabs, clears and writes every table through the connector', async () => {
  const calls = [];
  let tabs = { Sheet1: 0, Customers: 7 };
  const mcp = {
    callTool(server, tool, input) {
      calls.push({ server, tool, input });
      if (tool === 'get_spreadsheet') return Promise.resolve({ payload: { sheets: Object.keys(tabs).map((t, i) => ({ properties: { title: t, sheetId: tabs[t] || 100 + i } })) } });
      if (tool === 'update_spreadsheet') {
        input.requests.forEach((r) => { if (r.addSheet) tabs[r.addSheet.properties.title] = 200 + Object.keys(tabs).length; });
        return Promise.resolve({ payload: {} });
      }
      return Promise.resolve({ payload: {} });
    },
  };
  globalThis.claude = { use: (name) => Promise.resolve(name === 'mcp' ? mcp : null) };
  const id = '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789';
  const out = await SH.syncConnector(db, 'https://docs.google.com/spreadsheets/d/' + id + '/edit');
  assert.equal(out.ok, true);
  assert.ok(calls.every((c) => c.server === 'Google Sheets' && c.input.spreadsheetId === id));
  const add = calls.find((c) => c.tool === 'update_spreadsheet' && c.input.requests[0].addSheet);
  const added = add.input.requests.map((r) => r.addSheet.properties.title);
  assert.ok(!added.includes('Customers') && added.includes('Payments') && added.includes('Sync'));
  const writes = calls.filter((c) => c.tool === 'update_values' && !/^'New /.test(c.input.range));
  assert.equal(writes.length, 9);
  const inboxHeads = calls.filter((c) => c.tool === 'update_values' && /^'New /.test(c.input.range));
  assert.deepEqual(inboxHeads.map((c) => c.input.values[0][0]), ['Date', 'Name']);
  assert.ok(added.indexOf('New Payments') === 0 && add.input.requests[0].addSheet.properties.index === 0);
  assert.ok(!calls.some((c) => c.tool === 'batch_clear_values' && c.input.ranges.some((r) => /^'New /.test(r))));
  const pay = writes.find((w) => w.input.range === "'Payments'!A1");
  assert.equal(pay.input.values[1][3], 500);
  assert.equal(calls.filter((c) => c.tool === 'batch_clear_values')[0].input.ranges.length, 9);
  assert.ok(calls.find((c) => c.tool === 'update_values' && c.input.range === "'Daily Sales'!A1"));
  delete globalThis.claude;
});

test('syncConnector explains connector errors in plain words', async () => {
  // connector() memoises the namespace; a fresh copy of the module gives a fresh state
  delete require.cache[require.resolve('../js/sheets.js')];
  globalThis.claude = { use: () => Promise.resolve({ callTool: () => Promise.reject({ code: 'server_not_connected', message: 'x' }) }) };
  const fresh = require('../js/sheets.js');
  await assert.rejects(fresh.syncConnector(db, '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789'), /Settings → Connectors/);
  delete globalThis.claude;
});

test('syncConnector still writes when the spreadsheet reply has an unexpected shape', async () => {
  delete require.cache[require.resolve('../js/sheets.js')];
  const calls = [];
  globalThis.claude = { use: () => Promise.resolve({ callTool: (srv, tool, input) => { calls.push(tool); if (tool === 'update_spreadsheet' && input.requests[0].addSheet && input.requests[0].addSheet.properties.title === 'Customers') return Promise.reject({ code: 'tool_error', message: 'already exists' }); return Promise.resolve({ payload: 'ok' }); } }) };
  const fresh = require('../js/sheets.js');
  const out = await fresh.syncConnector(db, '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789');
  assert.equal(out.ok, true);
  assert.equal(calls.filter((t) => t === 'update_values').length, 11); // 9 tables + 2 new inbox headers
  delete globalThis.claude;
});

test('planImport adds rows typed into the sheet and ignores rows the app wrote', () => {
  const tables = SH.buildTables(db, '2026-11-20');
  const sheet = {
    Customers: tables.Customers.concat([['Meena Patel', '', '+91 98250 11111', '', 'Surat'], ['rahul', '', '', '', '']]),
    Payments: tables.Payments.concat([
      ['05/11/2026', 'Rahul (Sharma Traders)', 'INV-0001', '1,500', 'gpay', 'UTR9', ''],
      ['06/11/2026', 'Meena Patel', '', '₹2000', 'Cash', '', 'advance'],
      ['07/11/2026', 'New Party', '', 800, '', '', ''],
      ['', 'Missing date', '', 100, '', '', ''],
      ['', '', '', '', '', '', ''],
    ]),
  };
  const plan = SH.planImport(db, sheet, '2026-11-20T10:00:00Z');
  assert.deepEqual(plan.customers.map((c) => c.name), ['Meena Patel', 'New Party']);
  assert.equal(plan.payments.length, 3);
  const [p1, p2, p3] = plan.payments;
  assert.deepEqual([p1.date, p1.customerId, p1.invoiceId, p1.amount, p1.mode, p1.reference], ['2026-11-05', 'c1', 'i1', 1500, 'UPI', 'UTR9']);
  assert.equal(p2.customerId, plan.customers[0].id);
  assert.equal(p2.amount, 2000);
  assert.equal(p2.mode, 'Cash');
  assert.equal(p3.customerId, plan.customers[1].id);
  assert.equal(plan.skipped, 1);
});

test('planImport does not duplicate a payment when the sheet shows the date month-first', () => {
  const sheet = { Payments: [['Date', 'Customer', 'Invoice', 'Amount', 'Mode', 'Reference', 'Note'], ['11/3/2026', 'Rahul (Sharma Traders)', 'INV-0001', '500', 'UPI', 'UTR1', '']] };
  const plan = SH.planImport(db, sheet);
  assert.equal(plan.payments.length, 0);
  assert.equal(plan.customers.length, 0);
});

test('planImport twice in a row adds nothing the second time', () => {
  const sheet = { Payments: [['Date', 'Customer', 'Amount'], ['2026-11-09', 'Rahul', '700']] };
  const first = SH.planImport(db, sheet);
  assert.equal(first.payments.length, 1);
  const db2 = Object.assign({}, db, { payments: db.payments.concat(first.payments) });
  assert.equal(SH.planImport(db2, sheet).payments.length, 0);
});

test('Leads tab: leads are written out, and rows typed into it come back as leads with their date', () => {
  const db2 = Object.assign({}, db, { customers: db.customers.concat([{ id: 'l1', name: 'Asha', type: 'Lead', phone: '9000000001', source: 'Instagram', createdAt: '2026-12-01T10:00:00Z' }]) });
  const t = SH.buildTables(db2, '2026-12-09');
  assert.deepEqual(t.Leads[0].slice(0, 3), ['Name', 'Company', 'Phone']);
  assert.equal(t.Leads.length, 2);
  assert.equal(t.Leads[1][0], 'Asha');
  const sheet = { Leads: t.Leads.concat([['Dev Shah', '', '98765 43210', '', 'Rajkot', 'Walk-in', '', '08/12/2026', ''], ['Today Lead', '', '', '', '', '', '', '', '']]) };
  const plan = SH.planImport(db2, sheet, '2026-12-09T08:00:00.000Z');
  assert.deepEqual(plan.customers.map((c) => [c.name, c.type, c.createdAt.slice(0, 10)]), [['Dev Shah', 'Lead', '2026-12-08'], ['Today Lead', 'Lead', '2026-12-09']]);
  assert.equal(plan.customers[0].source, 'Walk-in');
});

test('inbox rows are imported and reported for clearing; incomplete ones stay', () => {
  const sheet = {
    'New Payments': [['Date', 'Customer', 'Amount', 'Mode', 'Reference', 'Invoice', 'Note'],
      ['', 'Rahul', '1200', 'UPI', 'UTR55', '', ''],
      ['', '', '', '', '', '', ''],
      ['10/12/2026', 'Nobody Yet', '', '', '', '', ''],
      ['2026-11-03', 'Rahul (Sharma Traders)', 500, 'UPI', 'UTR1', '', '']],
    'New Leads': [['Name', 'Phone', 'Company', 'City', 'Source', 'Notes'], ['Kavya', '9000000002', '', 'Vadodara', 'Referral', ''], ['Rahul', '', '', '', '', '']],
  };
  const plan = SH.planImport(db, sheet, '2026-12-09T08:00:00.000Z');
  assert.deepEqual(plan.payments.map((p) => [p.date, p.amount, p.customerId]), [['2026-12-09', 1200, 'c1']]);
  assert.deepEqual(plan.customers.map((c) => [c.name, c.type, c.source]), [['Kavya', 'Lead', 'Referral']]);
  // row 2 imported, row 5 was already in the app: both cleared. Row 4 lacks an amount: kept for fixing.
  assert.deepEqual(plan.consumed, { 'New Leads': [2, 3], 'New Payments': [2, 5] });
  assert.equal(plan.skipped, 1);
});

test('clearConsumed blanks only the consumed inbox rows', async () => {
  delete require.cache[require.resolve('../js/sheets.js')];
  const calls = [];
  globalThis.claude = { use: () => Promise.resolve({ callTool: (srv, tool, input) => { calls.push([tool, input]); return Promise.resolve({ payload: {} }); } }) };
  const fresh = require('../js/sheets.js');
  const n = await fresh.clearConsumed('1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789', { 'New Payments': [2, 5], Payments: [9] });
  assert.equal(n, 2);
  assert.deepEqual(calls[0][1].ranges, ["'New Payments'!A2:Z2", "'New Payments'!A5:Z5"]);
  delete globalThis.claude;
});
