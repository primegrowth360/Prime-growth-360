/* Prime Growth 360 — Google Sheets sync.
 * The owner pastes a small Apps Script (generated below, with a private token)
 * into their own Google Sheet and deploys it as a web app. The CRM then pushes
 * every table to that sheet. Data goes only to the owner's Google account. */
(function (root) {
  'use strict';
  var U = root.CRM.utils;

  /** Turn the database into sheet tables: { SheetName: [[header...], [row...]] }. */
  function buildTables(db, today) {
    today = today || U.todayISO();
    var s = db.settings;
    var cname = {};
    db.customers.forEach(function (c) { cname[c.id] = c.name + (c.company ? ' (' + c.company + ')' : ''); });
    var invNo = {};
    db.invoices.forEach(function (i) { invNo[i.id] = i.number; });
    var opts = { atRiskDays: s.atRiskDays, lostDays: s.lostDays };

    var customers = [['Name', 'Company', 'Phone', 'Email', 'City', 'Type', 'Source', 'Segment', 'Orders', 'Billed', 'Collected', 'Due', 'First purchase', 'Last purchase', 'Avg days between orders', 'Tags', 'Added on']];
    db.customers.forEach(function (c) {
      var st = U.customerStats(c.id, db.invoices, db.payments, today, opts);
      customers.push([c.name, c.company || '', c.phone || '', c.email || '', c.city || '', c.type || '', c.source || '', st.segment, st.orders, st.billed, st.collected, st.due, st.first, st.last, st.avgGap == null ? '' : st.avgGap, c.tags || '', String(c.createdAt || '').slice(0, 10)]);
    });

    var payments = [['Date', 'Customer', 'Invoice', 'Amount', 'Mode', 'Reference', 'Note']];
    db.payments.slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); }).forEach(function (p) {
      payments.push([p.date, cname[p.customerId] || '', invNo[p.invoiceId] || '', Number(p.amount) || 0, p.mode || '', p.reference || '', p.note || '']);
    });

    var invoices = [['Number', 'Date', 'Due date', 'Customer', 'Status', 'Subtotal', 'Discount', 'Tax', 'Total', 'Paid', 'Balance']];
    db.invoices.slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); }).forEach(function (i) {
      var t = U.invoiceTotals(i.items, i.taxRate, i.discount);
      var st = U.invoiceState(i, db.payments, today);
      invoices.push([i.number, i.date, i.dueDate || '', cname[i.customerId] || '', st.status, t.subtotal, t.discount, t.tax, t.total, st.paid, st.balance]);
    });

    var onboarding = [['Customer', 'Status', 'Current stage', 'Progress %', 'Start date', 'Target end', 'End date', 'Delayed', 'Stage', 'Stage status', 'Stage start', 'Stage end', 'Stage target']];
    db.onboardings.forEach(function (o) {
      var pr = U.onboardingProgress(o, today);
      (o.stages || []).forEach(function (sg) {
        onboarding.push([cname[o.customerId] || '', o.status, pr.current, pr.pct, o.startDate || '', o.targetEnd || '', o.endDate || '', pr.delayed ? 'Yes' : 'No', sg.name, sg.status, sg.start || '', sg.end || '', sg.target || '']);
      });
    });

    // Day-by-day sales and collections, from the first record to today.
    var dates = db.invoices.filter(U.isSale).map(function (i) { return i.date; }).concat(db.payments.map(function (p) { return p.date; })).filter(Boolean).sort();
    var daily = [['Date', 'Invoices', 'Billed', 'Collected', 'Payments']];
    if (dates.length) {
      var byDay = {};
      db.invoices.filter(U.isSale).forEach(function (i) {
        var k = i.date; byDay[k] = byDay[k] || [0, 0, 0, 0];
        byDay[k][0]++; byDay[k][1] += U.invoiceTotals(i.items, i.taxRate, i.discount).total;
      });
      db.payments.forEach(function (p) {
        var k = p.date; byDay[k] = byDay[k] || [0, 0, 0, 0];
        byDay[k][2] += Number(p.amount) || 0; byDay[k][3]++;
      });
      Object.keys(byDay).sort().forEach(function (k) { var r = byDay[k]; daily.push([k, r[0], U.round2(r[1]), U.round2(r[2]), r[3]]); });
    }

    var deals = [['Title', 'Customer', 'Stage', 'Value', 'Expected close', 'Won on']];
    db.deals.forEach(function (d) { deals.push([d.title, cname[d.customerId] || '', d.stage, Number(d.value) || 0, d.expectedClose || '', d.wonAt || '']); });

    var tasks = [['Task', 'Customer', 'Due', 'Priority', 'Done']];
    db.tasks.forEach(function (t) { tasks.push([t.title, cname[t.customerId] || '', t.due || '', t.priority || '', t.done ? 'Yes' : 'No']); });

    return { Customers: customers, Payments: payments, Invoices: invoices, 'Daily Sales': daily, Onboarding: onboarding, Deals: deals, Tasks: tasks };
  }

  /** Apps Script the owner pastes into Extensions → Apps Script of their sheet. */
  function appsScript(token) {
    return [
      '// Prime Growth 360 → Google Sheets sync',
      '// 1. Paste this into Extensions → Apps Script and Save.',
      '// 2. Deploy → New deployment → Web app. Execute as: Me. Who has access: Anyone.',
      '// 3. Copy the Web app URL into Prime Growth 360 → Settings → Google Sheets.',
      "var TOKEN = '" + String(token).replace(/[^a-f0-9]/gi, '') + "'; // keep this private",
      '',
      'function doPost(e) {',
      '  var body = JSON.parse(e.postData.contents);',
      "  if (body.token !== TOKEN) return reply({ ok: false, error: 'Wrong token' });",
      '  var book = SpreadsheetApp.getActiveSpreadsheet();',
      '  var counts = {};',
      '  Object.keys(body.tables).forEach(function (name) {',
      '    var rows = body.tables[name];',
      '    var sheet = book.getSheetByName(name) || book.insertSheet(name);',
      '    sheet.clearContents();',
      '    if (!rows.length) return;',
      '    var width = rows[0].length;',
      '    rows = rows.map(function (r) { while (r.length < width) r.push(""); return r.slice(0, width); });',
      '    sheet.getRange(1, 1, rows.length, width).setValues(rows);',
      "    sheet.getRange(1, 1, 1, width).setFontWeight('bold').setBackground('#0b2e22').setFontColor('#ffffff');",
      '    sheet.setFrozenRows(1);',
      '    counts[name] = rows.length - 1;',
      '  });',
      "  var info = book.getSheetByName('Sync') || book.insertSheet('Sync');",
      "  info.getRange(1, 1, 3, 2).setValues([['Business', body.business], ['Last sync', new Date()], ['Rows', JSON.stringify(counts)]]);",
      '  return reply({ ok: true, counts: counts });',
      '}',
      '',
      'function reply(obj) {',
      '  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);',
      '}',
    ].join('\n');
  }

  function validUrl(url) {
    return /^https:\/\/script\.google(usercontent)?\.com\/macros\/s\/[\w-]+\/exec(\?.*)?$/.test(String(url || '').trim());
  }

  /** Push all tables. Resolves { ok, counts, opaque } or rejects with a readable message. */
  function sync(db) {
    var s = db.settings;
    if (!validUrl(s.sheetsUrl)) return Promise.reject(new Error('Add your Apps Script web app URL first.'));
    var payload = JSON.stringify({ token: s.sheetsToken, business: s.businessName, sentAt: new Date().toISOString(), tables: buildTables(db) });
    // text/plain avoids a CORS preflight, which Apps Script does not answer.
    var req = { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: payload, redirect: 'follow' };
    return fetch(s.sheetsUrl.trim(), req).then(function (res) { return res.json(); }).then(function (out) {
      if (!out || !out.ok) throw new Error(out && out.error ? out.error : 'Google Sheets did not accept the data.');
      return out;
    }, function (err) {
      if (err && err.message && /token|accept/i.test(err.message)) throw err;
      // Some browsers block reading the reply; send blind and trust the sheet.
      return fetch(s.sheetsUrl.trim(), Object.assign({}, req, { mode: 'no-cors' })).then(function () { return { ok: true, opaque: true }; }, function () {
        throw new Error('Could not reach Google. Check your internet connection and the web app URL.');
      });
    });
  }

  var api = { buildTables: buildTables, appsScript: appsScript, validUrl: validUrl, sync: sync };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CRM = root.CRM || {};
  root.CRM.sheets = api;
})(typeof window !== 'undefined' ? window : globalThis);
