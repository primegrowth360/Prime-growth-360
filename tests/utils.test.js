// Run with: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const U = require('../js/utils.js');

test('invoiceTotals computes subtotal, discount, tax and total', () => {
  const t = U.invoiceTotals([{ qty: 2, rate: 500 }, { qty: 1, rate: 250.5 }], 18, 50.5);
  assert.deepEqual(t, { subtotal: 1250.5, discount: 50.5, taxable: 1200, tax: 216, total: 1416 });
});

test('invoiceTotals caps discount at subtotal and handles empty input', () => {
  assert.equal(U.invoiceTotals([{ qty: 1, rate: 100 }], 18, 500).total, 0);
  assert.equal(U.invoiceTotals([], 18, 0).total, 0);
  assert.equal(U.invoiceTotals(null).total, 0);
});

test('escapeHtml escapes dangerous characters', () => {
  assert.equal(U.escapeHtml('<img src=x onerror="a">&\''), '&lt;img src=x onerror=&quot;a&quot;&gt;&amp;&#39;');
  assert.equal(U.escapeHtml(null), '');
});

test('CSV round trip keeps commas, quotes and newlines', () => {
  const rows = [{ name: 'Rahul, Sr.', notes: 'Said "yes"\nCall back' }, { name: 'Priya', notes: '' }];
  const csv = U.toCSV(rows, ['name', 'notes']);
  assert.deepEqual(U.parseCSV(csv), rows);
});

test('parseCSV handles BOM, CRLF and blank lines', () => {
  const out = U.parseCSV('﻿Name,Phone\r\nAmit,98765\r\n\r\nSneha,90011\r\n');
  assert.deepEqual(out, [{ Name: 'Amit', Phone: '98765' }, { Name: 'Sneha', Phone: '90011' }]);
});

test('waPhone adds country code to 10 digit numbers', () => {
  assert.equal(U.waPhone('98765 43210', '91'), '919876543210');
  assert.equal(U.waPhone('+91-98765-43210', '91'), '919876543210');
  assert.equal(U.waPhone('', '91'), '');
});

test('nextInvoiceNumber increments the highest existing number', () => {
  assert.equal(U.nextInvoiceNumber([], 'INV-'), 'INV-0001');
  assert.equal(U.nextInvoiceNumber(['INV-0002', 'INV-0010', 'X'], 'INV-'), 'INV-0011');
});

test('date helpers', () => {
  assert.equal(U.addDays('2026-01-30', 3), '2026-02-02');
  assert.equal(U.isOverdue('2026-01-01', '2026-01-02'), true);
  assert.equal(U.isOverdue('2026-01-02', '2026-01-02'), false);
  assert.equal(U.isOverdue('', '2026-01-02'), false);
});

test('formatMoney uses Indian grouping for INR', () => {
  assert.match(U.formatMoney(150000, 'INR'), /1,50,000/);
});

/* ---------- payments, dates, repeat customers, onboarding ---------- */

const inv = (id, customerId, date, rate, extra) => Object.assign({ id, customerId, date, dueDate: U.addDays(date, 15), status: 'Sent', taxRate: 0, discount: 0, items: [{ desc: 'x', qty: 1, rate }] }, extra || {});

test('invoiceState derives Paid, Partly Paid, Unpaid and Overdue from payments', () => {
  const i = inv('a', 'c', '2026-11-01', 1000);
  assert.equal(U.invoiceState(i, [], '2026-11-05').status, 'Unpaid');
  assert.equal(U.invoiceState(i, [{ invoiceId: 'a', amount: 400 }], '2026-11-05').status, 'Partly Paid');
  assert.deepEqual(U.invoiceState(i, [{ invoiceId: 'a', amount: 400 }], '2026-11-05').balance, 600);
  assert.equal(U.invoiceState(i, [{ invoiceId: 'a', amount: 400 }, { invoiceId: 'a', amount: 600 }], '2026-12-30').status, 'Paid');
  assert.equal(U.invoiceState(i, [{ invoiceId: 'a', amount: 100 }], '2026-12-30').status, 'Overdue');
  assert.equal(U.invoiceState(i, [{ invoiceId: 'other', amount: 1000 }], '2026-11-05').status, 'Unpaid');
  const q = inv('q', 'c', '2026-11-01', 500, { status: 'Quotation' });
  assert.deepEqual(U.invoiceState(q, [], '2026-12-30'), { total: 500, paid: 0, balance: 0, status: 'Quotation' });
  assert.equal(U.isSale(q), false);
});

test('dateRange covers today, week from Monday, month, last month and Indian FY', () => {
  assert.deepEqual([U.dateRange('today', '2026-12-02').from, U.dateRange('today', '2026-12-02').to], ['2026-12-02', '2026-12-02']);
  assert.equal(U.dateRange('week', '2026-12-02').from, '2026-11-30'); // Wednesday → Monday
  assert.equal(U.dateRange('week', '2026-11-29').from, '2026-11-23'); // Sunday → previous Monday
  assert.deepEqual([U.dateRange('lastmonth', '2026-03-15').from, U.dateRange('lastmonth', '2026-03-15').to], ['2026-02-01', '2026-02-28']);
  assert.deepEqual([U.dateRange('fy', '2026-02-10').from, U.dateRange('fy', '2026-02-10').to], ['2025-04-01', '2026-02-10']);
  assert.deepEqual([U.dateRange('lastfy', '2026-12-02').from, U.dateRange('lastfy', '2026-12-02').to], ['2025-04-01', '2026-03-31']);
  assert.equal(U.dateRange('quarter', '2026-12-02').from, '2026-10-01');
  assert.equal(U.inRange('2026-12-02T10:00:00Z', { from: '2026-12-01', to: '2026-12-02' }), true);
  assert.equal(U.inRange('', { from: '2026-12-01', to: '2026-12-02' }), false);
});

test('previousRange compares like with like', () => {
  assert.deepEqual(U.previousRange({ key: '7d', from: '2026-11-26', to: '2026-12-02' }), { from: '2026-11-19', to: '2026-11-25' });
  assert.deepEqual(U.previousRange(U.dateRange('month', '2026-03-31')), { from: '2026-02-01', to: '2026-02-28' });
  assert.equal(U.previousRange(U.dateRange('all')), null);
});

test('buckets are daily up to 62 days and monthly beyond', () => {
  assert.equal(U.buckets('2026-11-01', '2026-11-30').length, 30);
  const months = U.buckets('2026-01-15', '2026-12-02');
  assert.equal(months.length, 12);
  assert.deepEqual(months[0], { key: '2026-01', from: '2026-01-15', to: '2026-01-31' });
  assert.equal(months[11].to, '2026-12-02');
});

test('percentChange handles zero bases', () => {
  assert.equal(U.percentChange(150, 100), 50);
  assert.equal(U.percentChange(50, 100), -50);
  assert.equal(U.percentChange(10, 0), null);
  assert.equal(U.percentChange(0, 0), 0);
});

test('customerStats and segments: loyal, repeat, new, at risk, lost, prospect', () => {
  const today = '2026-12-02';
  const invoices = [
    inv('1', 'r', '2026-10-01', 100), inv('2', 'r', '2026-10-21', 300), inv('3', 'r', '2026-11-30', 600),
    inv('4', 'n', '2026-11-20', 50), inv('5', 'old', '2026-01-10', 900), inv('6', 'risk', '2026-08-01', 10),
    inv('7', 'r', '2026-11-30', 999, { status: 'Draft' }),
  ];
  const payments = [{ customerId: 'r', invoiceId: '1', amount: 100 }, { customerId: 'r', invoiceId: '2', amount: 300 }];
  const r = U.customerStats('r', invoices, payments, today);
  assert.equal(r.orders, 3);
  assert.equal(r.billed, 1000);
  assert.equal(r.collected, 400);
  assert.equal(r.due, 600);
  assert.equal(r.avgGap, 30); // 20 and 40 days
  assert.equal(r.segment, 'Repeat');
  assert.equal(U.customerStats('n', invoices, [], today).segment, 'New');
  assert.equal(U.customerStats('old', invoices, [], today).segment, 'Lost');
  assert.equal(U.customerStats('risk', invoices, [], today).segment, 'At risk');
  assert.equal(U.customerStats('none', invoices, [], today).segment, 'Prospect');
  assert.equal(U.segmentFor(5, 10), 'Loyal');
  assert.equal(U.repeatRate([{ orders: 3 }, { orders: 1 }, { orders: 0 }, { orders: 2 }]), 66.7);
  assert.equal(U.repeatRate([]), 0);
});

test('onboarding: new, progress, delay, move forward and back, complete', () => {
  const o = U.newOnboarding(['A', 'B', 'C'], '2026-11-01', 3);
  assert.equal(o.stages[0].status, 'In progress');
  assert.equal(o.stages[2].target, '2026-11-10');
  assert.equal(o.targetEnd, '2026-11-10');
  let p = U.onboardingProgress(o, '2026-11-02');
  assert.equal(p.current, 'A');
  assert.equal(p.pct, 0);
  assert.equal(p.delayed, false);
  assert.equal(U.onboardingProgress(o, '2026-11-08').delayed, true);
  assert.equal(U.onboardingProgress(o, '2026-11-08').delayDays, 4);
  const moved = U.moveOnboarding(o, 2, '2026-11-05');
  assert.deepEqual(moved.stages.map((s) => s.status), ['Done', 'Done', 'In progress']);
  assert.equal(moved.stages[1].end, '2026-11-05');
  assert.equal(o.stages[1].status, 'Not started'); // original untouched
  const back = U.moveOnboarding(moved, 1, '2026-11-06');
  assert.deepEqual(back.stages.map((s) => s.status), ['Done', 'In progress', 'Not started']);
  const done = U.moveOnboarding(moved, 3, '2026-11-09');
  p = U.onboardingProgress(done, '2026-11-20');
  assert.equal(p.complete, true);
  assert.equal(p.pct, 100);
  assert.equal(done.status, 'Completed');
  assert.equal(done.endDate, '2026-11-09');
  assert.equal(p.totalDays, 8);
});
