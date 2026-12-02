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
  assert.deepEqual(Object.keys(t), ['Customers', 'Payments', 'Invoices', 'Daily Sales', 'Onboarding', 'Deals', 'Tasks']);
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
