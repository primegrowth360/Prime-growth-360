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

    var leads = [['Name', 'Company', 'Phone', 'Email', 'City', 'Source', 'Status', 'Added on', 'Notes']];
    db.customers.filter(function (c) { return c.type === 'Lead'; })
      .sort(function (a, b) { return String(b.createdAt || '').localeCompare(String(a.createdAt || '')); })
      .forEach(function (c) { leads.push([c.name, c.company || '', c.phone || '', c.email || '', c.city || '', c.source || '', 'Lead', String(c.createdAt || '').slice(0, 10), c.notes || '']); });

    return { Customers: customers, Leads: leads, Payments: payments, Invoices: invoices, 'Daily Sales': daily, Onboarding: onboarding, Deals: deals, Tasks: tasks };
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

  /* ---------- Direct connection through the viewer's Google Sheets connector (inside claude.ai) ---------- */
  var SERVER = 'Google Sheets';
  var TOOLS = ['get_spreadsheet', 'get_values', 'update_spreadsheet', 'batch_clear_values', 'update_values'];
  var mcpReady = null;
  function connector() {
    if (!mcpReady) mcpReady = (root.claude && typeof root.claude.use === 'function') ? root.claude.use('mcp').catch(function () { return null; }) : Promise.resolve(null);
    return mcpReady;
  }

  /** Accepts a full Google Sheet link or a bare spreadsheet ID. Returns the ID or ''. */
  function sheetIdFrom(input) {
    var t = String(input || '').trim();
    var m = /\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})/.exec(t);
    if (m) return m[1];
    return /^[A-Za-z0-9_-]{25,}$/.test(t) ? t : '';
  }

  function quoteSheet(name) { return "'" + String(name).replace(/'/g, "''") + "'"; }

  /** Rows padded to the header width with only string, number or boolean cells. */
  function cleanRows(rows) {
    var width = rows.length ? rows[0].length : 0;
    return rows.map(function (r) {
      var out = [];
      for (var i = 0; i < width; i++) {
        var v = r[i];
        out.push(typeof v === 'number' ? (isFinite(v) ? v : '') : typeof v === 'boolean' ? v : v == null ? '' : String(v));
      }
      return out;
    });
  }

  function friendly(e) {
    var code = e && e.code;
    var msg = {
      server_not_connected: 'Google Sheets is not connected. Add it in claude.ai → Settings → Connectors, then try again.',
      needs_reauth: 'Your Google Sheets connection expired. Reconnect it in claude.ai → Settings → Connectors.',
      selection_required: 'Choose which Google Sheets connection to use in the prompt Claude shows, then try again.',
      not_in_manifest: 'Google Sheets is turned off for this app. Allow it from the app’s permissions menu, then try again.',
      consent_required: 'Allow Google Sheets for this app when asked, then try again.',
      approval_required: 'Approve the Google Sheets request when asked, then try again.',
      blocked_by_policy: 'Your organisation does not allow Google Sheets here.',
      rate_limited: 'Google is busy. Wait a minute and try again.',
      server_unavailable: 'Google Sheets did not answer. Try again in a minute.',
      tool_error: 'Google could not update that sheet. Check the link, and that your Google account can edit the sheet.',
    }[code];
    var err = new Error(msg || ('Google Sheets sync failed' + (e && e.message ? ': ' + e.message : '.')));
    err.code = code;
    return err;
  }

  function titlesFrom(payload) {
    var p = payload;
    if (typeof p === 'string') { try { p = JSON.parse(p); } catch (x) { return null; } }
    var sheets = p && (p.sheets || (p.spreadsheet && p.spreadsheet.sheets));
    if (!Array.isArray(sheets)) return null;
    var map = {};
    sheets.forEach(function (sh) { var pr = sh && sh.properties; if (pr && pr.title != null) map[pr.title] = pr.sheetId; });
    return map;
  }

  /** Write every table into the spreadsheet through the connector. Resolves { ok, counts }. */
  function syncConnector(db, spreadsheetId) {
    return connector().then(function (mcp) {
      if (!mcp) throw new Error('The Google Sheets connection works inside Claude. Open this app at claude.ai, or use the Apps Script way below.');
      var id = sheetIdFrom(spreadsheetId);
      if (!id) throw new Error('Paste the link of your Google Sheet first.');
      function call(tool, input) { return mcp.callTool(SERVER, tool, input, { cache: false }).then(function (r) { return r && r.payload; }); }
      var tables = buildTables(db);
      var names = Object.keys(tables);
      var counts = {};
      names.forEach(function (n) { counts[n] = tables[n].length - 1; });
      tables.Sync = [['Business', db.settings.businessName || ''], ['Last sync', new Date().toLocaleString('en-IN')], ['Rows', names.map(function (n) { return n + ': ' + counts[n]; }).join(', ')]];
      names.push('Sync');
      var fields = ['sheets.properties.title', 'sheets.properties.sheetId'];

      return call('get_spreadsheet', { spreadsheetId: id, fields: fields }).then(function (payload) {
        var have = titlesFrom(payload);
        if (!have) {
          // Unknown reply shape: add each tab on its own and ignore "already exists".
          var inbox = [INBOX.payments, INBOX.leads].reduce(function (chain, n, i) {
            // a new inbox tab gets its header; an existing one (add fails) is left untouched
            return chain.then(function () {
              return call('update_spreadsheet', { spreadsheetId: id, requests: [{ addSheet: { properties: { title: n, index: i } } }] })
                .then(function () { return call('update_values', { spreadsheetId: id, range: quoteSheet(n) + '!A1', values: [INBOX_HEAD[n]] }); }, function () {});
            });
          }, Promise.resolve());
          return names.reduce(function (chain, n) {
            return chain.then(function () { return call('update_spreadsheet', { spreadsheetId: id, requests: [{ addSheet: { properties: { title: n } } }] }).catch(function () {}); });
          }, inbox).then(function () { return {}; });
        }
        var missing = names.filter(function (n) { return !(n in have); });
        var inboxMissing = [INBOX.payments, INBOX.leads].filter(function (n) { return !(n in have); });
        if (!missing.length && !inboxMissing.length) return have;
        var reqs = inboxMissing.map(function (n, i) { return { addSheet: { properties: { title: n, index: i } } }; })
          .concat(missing.map(function (n) { return { addSheet: { properties: { title: n } } }; }));
        return call('update_spreadsheet', { spreadsheetId: id, requests: reqs })
          .then(function () {
            return inboxMissing.reduce(function (chain, n) {
              return chain.then(function () { return call('update_values', { spreadsheetId: id, range: quoteSheet(n) + '!A1', values: [INBOX_HEAD[n]] }); });
            }, Promise.resolve());
          })
          .then(function () { return call('get_spreadsheet', { spreadsheetId: id, fields: fields }); })
          .then(function (p2) { return titlesFrom(p2) || have; });
      }).then(function (ids) {
        return call('batch_clear_values', { spreadsheetId: id, ranges: names.map(quoteSheet) }).then(function () {
          // one tab at a time keeps each request small
          return names.reduce(function (chain, n) {
            return chain.then(function () { return call('update_values', { spreadsheetId: id, range: quoteSheet(n) + '!A1', values: cleanRows(tables[n]) }); });
          }, Promise.resolve());
        }).then(function () {
          // Bold green header row and frozen first row. Cosmetic, so failures are ignored.
          var reqs = [];
          names.forEach(function (n) {
            if (n === 'Sync' || ids[n] == null) return;
            reqs.push({ repeatCell: { range: { sheetId: ids[n], startRowIndex: 0, endRowIndex: 1 }, cell: { userEnteredFormat: { textFormat: { bold: true, foregroundColorStyle: { rgbColor: { red: 1, green: 1, blue: 1 } } }, backgroundColorStyle: { rgbColor: { red: 0.043, green: 0.18, blue: 0.133 } } } }, fields: 'userEnteredFormat(textFormat,backgroundColorStyle)' } });
            reqs.push({ updateSheetProperties: { properties: { sheetId: ids[n], gridProperties: { frozenRowCount: 1 } }, fields: 'gridProperties.frozenRowCount' } });
          });
          [INBOX.payments, INBOX.leads].forEach(function (n) {
            if (ids[n] == null) return;
            reqs.push({ repeatCell: { range: { sheetId: ids[n], startRowIndex: 0, endRowIndex: 1 }, cell: { userEnteredFormat: { textFormat: { bold: true, foregroundColorStyle: { rgbColor: { red: 1, green: 1, blue: 1 } } }, backgroundColorStyle: { rgbColor: { red: 1, green: 0.416, blue: 0.239 } } } }, fields: 'userEnteredFormat(textFormat,backgroundColorStyle)' } });
            reqs.push({ updateSheetProperties: { properties: { sheetId: ids[n], gridProperties: { frozenRowCount: 1 } }, fields: 'gridProperties.frozenRowCount' } });
          });
          return reqs.length ? call('update_spreadsheet', { spreadsheetId: id, requests: reqs }).catch(function () {}) : null;
        });
      }).then(function () { return { ok: true, counts: counts, via: 'connector' }; }, function (e) { throw friendly(e); });
    });
  }

  /* ---------- Reading new rows typed into the sheet (sheet → app) ---------- */
  var MODES = ['UPI', 'Cash', 'Bank Transfer', 'Cheque', 'Card', 'Other'];
  // Inbox tabs: the owner types new rows here. The app never rewrites them; it only
  // clears the rows it has saved, so a row typed during a sync cannot be lost.
  var INBOX = { payments: 'New Payments', leads: 'New Leads' };
  var INBOX_HEAD = {
    'New Payments': ['Date', 'Customer', 'Amount', 'Mode', 'Reference', 'Invoice', 'Note'],
    'New Leads': ['Name', 'Phone', 'Company', 'City', 'Source', 'Notes'],
  };
  var ALIASES = {
    name: ['name', 'customer name', 'party', 'party name', 'client', 'client name'],
    company: ['company', 'firm', 'business'],
    phone: ['phone', 'mobile', 'mobile no', 'phone no', 'contact', 'whatsapp'],
    email: ['email', 'e-mail', 'mail'],
    city: ['city', 'town', 'location'],
    type: ['type'], source: ['source', 'lead source'], tags: ['tags'], notes: ['notes', 'note', 'remarks'],
    added: ['added on', 'date', 'lead date', 'created', 'created on'],
    date: ['date', 'payment date', 'paid on'],
    customer: ['customer', 'customer name', 'party', 'party name', 'client', 'name'],
    invoice: ['invoice', 'invoice no', 'invoice number', 'bill', 'bill no'],
    amount: ['amount', 'amt', 'paid', 'amount paid', 'received'],
    mode: ['mode', 'payment mode', 'method'],
    reference: ['reference', 'ref', 'utr', 'transaction id', 'cheque no'],
    note: ['note', 'notes', 'remarks', 'remark'],
  };

  function headerIndex(header, fields) {
    var h = header.map(function (x) { return String(x == null ? '' : x).trim().toLowerCase(); });
    var idx = {};
    fields.forEach(function (f) {
      var i = -1;
      ALIASES[f].some(function (a) { i = h.indexOf(a); return i >= 0; });
      idx[f] = i;
    });
    return idx;
  }
  function cell(row, i) { return i >= 0 && row[i] != null ? String(row[i]).trim() : ''; }
  function digits(x) { return String(x || '').replace(/\D/g, '').slice(-10); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function validDate(y, m, d) { var t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? y + '-' + pad(m) + '-' + pad(d) : null; }

  /** Every date a cell could mean, Indian day/month order first. */
  function dateCandidates(v) {
    var t = String(v == null ? '' : v).trim();
    var m, out = [];
    if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t))) out.push(validDate(+m[1], +m[2], +m[3]));
    else if ((m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/.exec(t))) {
      var y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
      out.push(validDate(y, +m[2], +m[1]), validDate(y, +m[1], +m[2]));
    } else if (/^\d{5}(\.\d+)?$/.test(t)) {
      var d = new Date(Date.UTC(1899, 11, 30) + Math.floor(+t) * 86400000);
      out.push(d.toISOString().slice(0, 10));
    } else if (t) {
      var p = new Date(t + ' UTC');
      if (!isNaN(p)) out.push(p.toISOString().slice(0, 10));
    }
    return out.filter(function (x, i, a) { return x && a.indexOf(x) === i; });
  }
  function amountOf(v) {
    if (typeof v === 'number') return v;
    var n = parseFloat(String(v || '').replace(/[^0-9.\-]/g, ''));
    return isFinite(n) ? n : NaN;
  }

  /**
   * Work out what in the sheet is new. Pure: returns
   * { customers: [new customer records], payments: [new payment records], skipped }.
   * Rows the app wrote itself match existing records and are left alone.
   */
  function planImport(db, tables, now) {
    now = now || new Date().toISOString();
    var plan = { customers: [], payments: [], skipped: 0, consumed: {} };
    var byName = {}, byPhone = {}, byLabel = {};
    function index(c) {
      byName[c.name.trim().toLowerCase()] = c.id;
      byLabel[(c.name + (c.company ? ' (' + c.company + ')' : '')).trim().toLowerCase()] = c.id;
      var ph = digits(c.phone); if (ph.length === 10) byPhone[ph] = c.id;
    }
    db.customers.forEach(index);
    function findCustomer(label, phone) {
      var l = String(label || '').trim().toLowerCase();
      if (l && byLabel[l]) return byLabel[l];
      if (l && byName[l]) return byName[l];
      var bare = l.replace(/\s*\(.*\)\s*$/, '');
      if (bare && byName[bare]) return byName[bare];
      var ph = digits(phone);
      return ph.length === 10 ? byPhone[ph] || null : null;
    }
    function addCustomer(fields) {
      var c = Object.assign({ id: U.uid(), type: 'Customer', source: 'Google Sheet', createdAt: now, updatedAt: now }, fields);
      plan.customers.push(c); index(c);
      return c.id;
    }

    function consume(tab, i) { if (!tab) return; (plan.consumed[tab] = plan.consumed[tab] || []).push(i + 2); }
    function contacts(rows, forceLead, inbox) {
      if (!rows || rows.length < 2) return;
      var ci = headerIndex(rows[0], ['name', 'company', 'phone', 'email', 'city', 'type', 'source', 'tags', 'notes', 'added']);
      rows.slice(1).forEach(function (r, i) {
        var name = cell(r, ci.name);
        if (!name) return;
        consume(inbox, i);
        if (findCustomer(name, cell(r, ci.phone))) return;
        var f = { name: name, company: cell(r, ci.company), phone: cell(r, ci.phone), email: cell(r, ci.email), city: cell(r, ci.city), tags: cell(r, ci.tags), notes: cell(r, ci.notes) };
        if (forceLead) f.type = 'Lead';
        else if (cell(r, ci.type)) f.type = cell(r, ci.type);
        if (cell(r, ci.source)) f.source = cell(r, ci.source);
        var day = dateCandidates(ci.added >= 0 ? r[ci.added] : '')[0];
        if (day && day <= now.slice(0, 10)) f.createdAt = day === now.slice(0, 10) ? now : day + 'T12:00:00.000Z';
        addCustomer(f);
      });
    }
    contacts(tables.Customers, false);
    contacts(tables.Leads, true);
    contacts(tables[INBOX.leads], true, INBOX.leads);

    var invByNo = {};
    db.invoices.forEach(function (i) { invByNo[String(i.number).toLowerCase()] = i; });
    var seen = {};
    function key(date, cid, amt, ref) { return date + '|' + cid + '|' + U.round2(amt) + '|' + String(ref || '').trim().toLowerCase(); }
    db.payments.forEach(function (p) { seen[key(p.date, p.customerId, p.amount, p.reference)] = 1; });
    function payRows(pt, inbox) {
      if (!pt || pt.length < 2) return;
      var pi = headerIndex(pt[0], ['date', 'customer', 'invoice', 'amount', 'mode', 'reference', 'note']);
      pt.slice(1).forEach(function (r, i) {
        var dates = dateCandidates(pi.date >= 0 ? r[pi.date] : '');
        var amt = amountOf(pi.amount >= 0 ? r[pi.amount] : '');
        var label = cell(r, pi.customer);
        if (!label && !(amt > 0) && !dates.length) return; // empty row
        if (inbox && !dates.length && !cell(r, pi.date)) dates = [now.slice(0, 10)]; // blank date in the inbox means today
        if (!dates.length || !(amt > 0) || !label) { plan.skipped++; return; }
        consume(inbox, i);
        var inv = invByNo[cell(r, pi.invoice).toLowerCase()] || null;
        var cid = findCustomer(label) || (inv && inv.customerId) || addCustomer({ name: label.replace(/\s*\(.*\)\s*$/, '') || label });
        var ref = cell(r, pi.reference);
        if (dates.some(function (d) { return seen[key(d, cid, amt, ref)]; })) return;
        seen[key(dates[0], cid, amt, ref)] = 1;
        var modeRaw = cell(r, pi.mode).toLowerCase();
        var mode = MODES.filter(function (m) { return m.toLowerCase() === modeRaw; })[0] || (/upi|gpay|phonepe|paytm/.test(modeRaw) ? 'UPI' : /bank|neft|rtgs|imps/.test(modeRaw) ? 'Bank Transfer' : modeRaw ? 'Other' : 'UPI');
        plan.payments.push({ id: U.uid(), date: dates[0], customerId: cid, invoiceId: inv && inv.customerId === cid ? inv.id : '', amount: U.round2(amt), mode: mode, reference: ref, note: cell(r, pi.note) || 'From Google Sheet', createdAt: now, updatedAt: now });
      });
    }
    payRows(tables.Payments);
    payRows(tables[INBOX.payments], INBOX.payments);
    return plan;
  }

  function valuesFrom(payload) {
    var p = payload;
    if (typeof p === 'string') { try { p = JSON.parse(p); } catch (x) { return []; } }
    var v = p && (p.values || (p.valueRange && p.valueRange.values));
    return Array.isArray(v) ? v : [];
  }

  /** Read the Customers and Payments tabs and plan what to add. A missing tab counts as empty. */
  function pullConnector(db, spreadsheetId) {
    return connector().then(function (mcp) {
      var id = sheetIdFrom(spreadsheetId);
      if (!mcp || !id) return { customers: [], payments: [], skipped: 0, consumed: {} };
      function read(tab) {
        return mcp.callTool(SERVER, 'get_values', { spreadsheetId: id, range: quoteSheet(tab) + '!A1:Z5000' }, { cache: false })
          .then(function (r) { return valuesFrom(r && r.payload); }, function (e) {
            if (e && e.code === 'tool_error') return []; // tab not there yet
            throw friendly(e);
          });
      }
      var got = {};
      return ['Customers', 'Leads', 'Payments', INBOX.payments, INBOX.leads].reduce(function (chain, tab) {
        return chain.then(function () { return read(tab).then(function (v) { got[tab] = v; }); });
      }, Promise.resolve()).then(function () { return planImport(db, got); });
    });
  }

  /** After the app has saved imported rows, blank exactly those rows in the inbox tabs. */
  function clearConsumed(spreadsheetId, consumed) {
    var id = sheetIdFrom(spreadsheetId);
    var ranges = [];
    Object.keys(consumed || {}).forEach(function (tab) {
      if (tab !== INBOX.payments && tab !== INBOX.leads) return;
      consumed[tab].forEach(function (row) { ranges.push(quoteSheet(tab) + '!A' + row + ':Z' + row); });
    });
    if (!id || !ranges.length) return Promise.resolve(0);
    return connector().then(function (mcp) {
      if (!mcp) return 0;
      return mcp.callTool(SERVER, 'batch_clear_values', { spreadsheetId: id, ranges: ranges }, { cache: false }).then(function () { return ranges.length; }, function (e) { throw friendly(e); });
    });
  }

  /** Sync using whichever link is set: the connector (sheet link) first, else the Apps Script URL. */
  function syncAny(db) {
    var s = db.settings;
    if (sheetIdFrom(s.sheetId)) return syncConnector(db, s.sheetId);
    return sync(db);
  }

  function linked(s) { return !!(sheetIdFrom(s.sheetId) || validUrl(s.sheetsUrl)); }

  var api = { buildTables: buildTables, appsScript: appsScript, validUrl: validUrl, sync: sync, sheetIdFrom: sheetIdFrom, syncConnector: syncConnector, syncAny: syncAny, linked: linked, connector: connector, SERVER: SERVER, TOOLS: TOOLS, cleanRows: cleanRows, planImport: planImport, pullConnector: pullConnector, dateCandidates: dateCandidates, clearConsumed: clearConsumed, INBOX: INBOX, INBOX_HEAD: INBOX_HEAD };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.CRM = root.CRM || {};
  root.CRM.sheets = api;
})(typeof window !== 'undefined' ? window : globalThis);
