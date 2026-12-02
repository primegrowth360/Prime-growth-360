/* Prime Growth 360 CRM — pure helper functions (no DOM access).
 * Works in the browser (window.CRM.utils) and in Node (module.exports) for tests. */
(function (root) {
  'use strict';

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  var LOCALES = { INR: 'en-IN', USD: 'en-US', EUR: 'de-DE', GBP: 'en-GB', AED: 'en-AE' };

  function formatMoney(amount, currency) {
    currency = currency || 'INR';
    var n = Number(amount) || 0;
    try {
      return new Intl.NumberFormat(LOCALES[currency] || 'en-US', {
        style: 'currency',
        currency: currency,
        maximumFractionDigits: 2,
      }).format(n);
    } catch (e) {
      return currency + ' ' + n.toFixed(2);
    }
  }

  function round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }

  /** Compute subtotal, discount, tax and total for invoice line items. */
  function invoiceTotals(items, taxRate, discount) {
    var subtotal = 0;
    (items || []).forEach(function (it) {
      subtotal += (Number(it.qty) || 0) * (Number(it.rate) || 0);
    });
    subtotal = round2(subtotal);
    var disc = Math.min(round2(discount), subtotal);
    var taxable = round2(subtotal - disc);
    var tax = round2((taxable * (Number(taxRate) || 0)) / 100);
    return { subtotal: subtotal, discount: disc, taxable: taxable, tax: tax, total: round2(taxable + tax) };
  }

  function todayISO(date) {
    var d = date || new Date();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function addDays(iso, days) {
    var d = new Date(iso + 'T00:00:00');
    d.setDate(d.getDate() + days);
    return todayISO(d);
  }

  function formatDate(iso) {
    if (!iso) return '';
    var d = new Date(String(iso).length === 10 ? iso + 'T00:00:00' : iso);
    if (isNaN(d)) return iso;
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function isOverdue(dueISO, today) {
    return !!dueISO && dueISO < (today || todayISO());
  }

  function csvCell(v) {
    var s = String(v == null ? '' : v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  /** rows: array of objects; columns: array of keys. */
  function toCSV(rows, columns) {
    var lines = [columns.map(csvCell).join(',')];
    rows.forEach(function (r) {
      lines.push(columns.map(function (c) { return csvCell(r[c]); }).join(','));
    });
    return lines.join('\n');
  }

  /** Parse CSV text into an array of objects keyed by the header row. */
  function parseCSV(text) {
    var rows = [];
    var row = [];
    var cell = '';
    var inQuotes = false;
    text = String(text || '').replace(/^﻿/, '');
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') { cell += '"'; i++; } else { inQuotes = false; }
        } else {
          cell += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cell); cell = '';
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else {
        cell += ch;
      }
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    rows = rows.filter(function (r) { return r.some(function (c) { return c.trim() !== ''; }); });
    if (!rows.length) return [];
    var header = rows[0].map(function (h) { return h.trim(); });
    return rows.slice(1).map(function (r) {
      var o = {};
      header.forEach(function (h, idx) { o[h] = (r[idx] || '').trim(); });
      return o;
    });
  }

  /** Digits-only phone for WhatsApp links; prefixes country code for 10-digit numbers. */
  function waPhone(phone, countryCode) {
    var digits = String(phone || '').replace(/\D/g, '');
    if (!digits) return '';
    if (digits.length === 10 && countryCode) digits = String(countryCode).replace(/\D/g, '') + digits;
    return digits;
  }

  /** Next invoice number e.g. INV-0007 given existing numbers. */
  function nextInvoiceNumber(existing, prefix) {
    prefix = prefix || 'INV-';
    var max = 0;
    (existing || []).forEach(function (num) {
      var m = String(num || '').match(/(\d+)\s*$/);
      if (m) max = Math.max(max, parseInt(m[1], 10));
    });
    return prefix + String(max + 1).padStart(4, '0');
  }


  /* ---------- dates ---------- */

  function parseISO(iso) { return new Date(String(iso).slice(0, 10) + 'T00:00:00'); }

  /** Whole days from a to b (b - a). */
  function daysBetween(a, b) {
    if (!a || !b) return 0;
    return Math.round((parseISO(b) - parseISO(a)) / 86400000);
  }

  function monthStart(iso) { return String(iso).slice(0, 7) + '-01'; }
  function monthEnd(iso) {
    var d = parseISO(monthStart(iso));
    d.setMonth(d.getMonth() + 1); d.setDate(0);
    return todayISO(d);
  }
  function addMonths(iso, n) {
    var d = parseISO(monthStart(iso));
    d.setMonth(d.getMonth() + n);
    return todayISO(d);
  }

  var RANGE_LABELS = {
    today: 'Today', yesterday: 'Yesterday', '7d': 'Last 7 days', week: 'This week', month: 'This month',
    lastmonth: 'Last month', '30d': 'Last 30 days', quarter: 'This quarter', fy: 'This FY', lastfy: 'Last FY', all: 'All time',
  };

  /** Named date range relative to today. Indian financial year runs April to March. */
  function dateRange(key, today) {
    today = today || todayISO();
    var d = parseISO(today);
    var r;
    switch (key) {
      case 'today': r = { from: today, to: today }; break;
      case 'yesterday': var y = addDays(today, -1); r = { from: y, to: y }; break;
      case '7d': r = { from: addDays(today, -6), to: today }; break;
      case '30d': r = { from: addDays(today, -29), to: today }; break;
      case 'week': r = { from: addDays(today, -((d.getDay() + 6) % 7)), to: today }; break;
      case 'month': r = { from: monthStart(today), to: today }; break;
      case 'lastmonth': var lm = addMonths(today, -1); r = { from: lm, to: monthEnd(lm) }; break;
      case 'quarter':
        var qm = Math.floor(d.getMonth() / 3) * 3;
        r = { from: todayISO(new Date(d.getFullYear(), qm, 1)), to: today }; break;
      case 'fy': case 'lastfy':
        var fyYear = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
        if (key === 'lastfy') r = { from: (fyYear - 1) + '-04-01', to: fyYear + '-03-31' };
        else r = { from: fyYear + '-04-01', to: today };
        break;
      default: r = { from: '0000-01-01', to: '9999-12-31' }; key = 'all';
    }
    r.key = key;
    r.label = RANGE_LABELS[key];
    return r;
  }

  /** The range of equal length immediately before r (for "vs previous period"). */
  function previousRange(r) {
    if (r.key === 'all') return null;
    if (r.key === 'month' || r.key === 'lastmonth') {
      var pm = addMonths(r.from, -1);
      var len = daysBetween(r.from, r.to);
      var to = addDays(pm, len);
      return { from: pm, to: to > monthEnd(pm) ? monthEnd(pm) : to };
    }
    var n = daysBetween(r.from, r.to) + 1;
    return { from: addDays(r.from, -n), to: addDays(r.from, -1) };
  }

  function inRange(iso, r) {
    if (!iso) return false;
    var d = String(iso).slice(0, 10);
    return d >= r.from && d <= r.to;
  }

  /** Buckets between from and to: daily up to 62 days, else monthly. */
  function buckets(from, to) {
    var out = [];
    if (daysBetween(from, to) <= 62) {
      for (var d = from; d <= to; d = addDays(d, 1)) out.push({ key: d, from: d, to: d });
    } else {
      for (var m = monthStart(from); m <= to; m = addMonths(m, 1)) {
        out.push({ key: m.slice(0, 7), from: m < from ? from : m, to: monthEnd(m) > to ? to : monthEnd(m) });
      }
    }
    return out;
  }

  function percentChange(cur, prev) {
    cur = Number(cur) || 0; prev = Number(prev) || 0;
    if (!prev) return cur ? null : 0;
    return Math.round(((cur - prev) / Math.abs(prev)) * 1000) / 10;
  }

  /* ---------- payments ---------- */

  function sumBy(list, fn) {
    var t = 0;
    (list || []).forEach(function (x) { t += Number(fn(x)) || 0; });
    return round2(t);
  }

  var ISSUED = { Sent: 1, Paid: 1, Overdue: 1 };

  /** True for invoices that count as a sale (not draft, quotation or cancelled). */
  function isSale(inv) { return !!ISSUED[inv.status || 'Draft']; }

  /** Total, paid, balance and live status of an invoice from its payments. */
  function invoiceState(inv, payments, today) {
    var total = invoiceTotals(inv.items, inv.taxRate, inv.discount).total;
    var paid = sumBy((payments || []).filter(function (p) { return p.invoiceId === inv.id; }), function (p) { return p.amount; });
    var balance = round2(Math.max(0, total - paid));
    var status = inv.status || 'Draft';
    if (isSale(inv)) {
      if (total > 0 && paid >= total - 0.005) status = 'Paid';
      else if (isOverdue(inv.dueDate, today)) status = 'Overdue';
      else if (paid > 0) status = 'Partly Paid';
      else status = 'Unpaid';
    }
    return { total: total, paid: paid, balance: isSale(inv) ? balance : 0, status: status };
  }

  /* ---------- customers & repeat business ---------- */

  /** Purchase history for one customer. */
  function customerStats(customerId, invoices, payments, today, opts) {
    opts = opts || {};
    today = today || todayISO();
    var sales = (invoices || []).filter(function (i) { return i.customerId === customerId && isSale(i); })
      .sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
    var pays = (payments || []).filter(function (p) { return p.customerId === customerId; });
    var dates = sales.map(function (i) { return i.date; });
    var gaps = [];
    for (var i = 1; i < dates.length; i++) gaps.push(daysBetween(dates[i - 1], dates[i]));
    var billed = sumBy(sales, function (i) { return invoiceTotals(i.items, i.taxRate, i.discount).total; });
    var collected = sumBy(pays, function (p) { return p.amount; });
    var last = dates[dates.length - 1] || '';
    var since = last ? daysBetween(last, today) : null;
    return {
      orders: sales.length,
      billed: billed,
      collected: collected,
      due: round2(Math.max(0, billed - collected)),
      first: dates[0] || '',
      last: last,
      daysSinceLast: since,
      avgGap: gaps.length ? Math.round(gaps.reduce(function (a, b) { return a + b; }, 0) / gaps.length) : null,
      segment: segmentFor(sales.length, since, opts),
    };
  }

  var SEGMENTS = ['Loyal', 'Repeat', 'New', 'At risk', 'Lost', 'Prospect'];

  function segmentFor(orders, daysSinceLast, opts) {
    opts = opts || {};
    var atRisk = opts.atRiskDays || 60;
    var lost = opts.lostDays || 180;
    if (!orders) return 'Prospect';
    if (daysSinceLast > lost) return 'Lost';
    if (daysSinceLast > atRisk) return 'At risk';
    if (orders >= (opts.loyalOrders || 5)) return 'Loyal';
    if (orders >= 2) return 'Repeat';
    return 'New';
  }

  /** Share of buying customers who bought two or more times (0-100). */
  function repeatRate(statsList) {
    var buyers = statsList.filter(function (s) { return s.orders >= 1; });
    if (!buyers.length) return 0;
    return Math.round((buyers.filter(function (s) { return s.orders >= 2; }).length / buyers.length) * 1000) / 10;
  }

  /* ---------- onboarding ---------- */

  var STAGE_STATES = ['Not started', 'In progress', 'Done', 'Blocked'];

  function newOnboarding(stageNames, startDate, daysPerStage) {
    var per = daysPerStage || 3;
    var target = startDate;
    return {
      startDate: startDate,
      status: 'Active',
      stages: stageNames.map(function (name, i) {
        target = addDays(startDate, per * (i + 1));
        return { name: name, status: i === 0 ? 'In progress' : 'Not started', start: i === 0 ? startDate : '', end: '', target: target };
      }),
      targetEnd: target,
    };
  }

  /** Progress, current stage and delay for an onboarding record. */
  function onboardingProgress(ob, today) {
    today = today || todayISO();
    var stages = ob.stages || [];
    var done = stages.filter(function (s) { return s.status === 'Done'; }).length;
    var idx = stages.findIndex(function (s) { return s.status !== 'Done'; });
    var complete = idx === -1;
    var cur = complete ? null : stages[idx];
    var delayedStages = stages.filter(function (s) { return s.status !== 'Done' && s.target && s.target < today; });
    return {
      done: done,
      total: stages.length,
      pct: stages.length ? Math.round((done / stages.length) * 100) : 0,
      index: complete ? stages.length : idx,
      current: cur ? cur.name : 'Completed',
      currentStatus: cur ? cur.status : 'Done',
      complete: complete,
      blocked: !!cur && cur.status === 'Blocked',
      delayed: delayedStages.length > 0,
      delayDays: delayedStages.length ? daysBetween(delayedStages[0].target, today) : 0,
      daysInStage: cur && cur.start ? daysBetween(cur.start, today) : 0,
      totalDays: daysBetween(ob.startDate, complete ? (ob.endDate || today) : today),
    };
  }

  /** Move an onboarding to stage index `to`: earlier stages Done, `to` In progress. Returns a new object. */
  function moveOnboarding(ob, to, today) {
    today = today || todayISO();
    var copy = JSON.parse(JSON.stringify(ob));
    copy.stages.forEach(function (s, i) {
      if (i < to) {
        if (s.status !== 'Done') { s.status = 'Done'; s.start = s.start || today; s.end = s.end || today; }
      } else if (i === to) {
        if (s.status === 'Done' || s.status === 'Not started') { s.status = 'In progress'; s.end = ''; }
        s.start = s.start || today;
      } else if (s.status === 'Done' || s.status === 'In progress') {
        s.status = 'Not started'; s.end = ''; s.start = '';
      }
    });
    if (to >= copy.stages.length) { copy.status = 'Completed'; copy.endDate = copy.endDate || today; }
    else { if (copy.status === 'Completed') copy.status = 'Active'; copy.endDate = ''; }
    return copy;
  }

  var api = {
    uid: uid,
    escapeHtml: escapeHtml,
    formatMoney: formatMoney,
    round2: round2,
    invoiceTotals: invoiceTotals,
    todayISO: todayISO,
    addDays: addDays,
    formatDate: formatDate,
    isOverdue: isOverdue,
    toCSV: toCSV,
    parseCSV: parseCSV,
    waPhone: waPhone,
    nextInvoiceNumber: nextInvoiceNumber,
    daysBetween: daysBetween,
    monthStart: monthStart,
    monthEnd: monthEnd,
    addMonths: addMonths,
    RANGE_LABELS: RANGE_LABELS,
    dateRange: dateRange,
    previousRange: previousRange,
    inRange: inRange,
    buckets: buckets,
    percentChange: percentChange,
    sumBy: sumBy,
    isSale: isSale,
    invoiceState: invoiceState,
    customerStats: customerStats,
    SEGMENTS: SEGMENTS,
    segmentFor: segmentFor,
    repeatRate: repeatRate,
    STAGE_STATES: STAGE_STATES,
    newOnboarding: newOnboarding,
    onboardingProgress: onboardingProgress,
    moveOnboarding: moveOnboarding,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CRM = root.CRM || {};
  root.CRM.utils = api;
})(typeof window !== 'undefined' ? window : globalThis);
