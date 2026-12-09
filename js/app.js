/* Prime Growth 360 — app shell: lock screen, encrypted persistence, router and actions. */
(function (root) {
  'use strict';
  var U = root.CRM.utils;
  var S = root.CRM.store;
  var SEC = root.CRM.secure;
  var SH = root.CRM.sheets;
  var ui = root.CRM.ui;
  var F = root.CRM.forms;
  var V = root.CRM.views;
  var FX = root.CRM.fx;
  var esc = ui.esc, icon = ui.icon;
  var doc = root.document;
  var state = V.state;

  var VAULT_KEY = 'pg360-vault';
  var LEGACY_KEY = 'pg360-crm-v1';
  var view = doc.getElementById('view');

  /* ---------- local storage (never holds readable business data) ---------- */
  var storageOK = true;
  function lsGet(k) { try { return root.localStorage.getItem(k); } catch (e) { storageOK = false; return null; } }
  function lsSet(k, v) { try { root.localStorage.setItem(k, v); return true; } catch (e) { storageOK = false; return false; } }
  function lsDel(k) { try { root.localStorage.removeItem(k); } catch (e) { /* ignore */ } }
  function readVault() { var raw = lsGet(VAULT_KEY); try { return raw ? JSON.parse(raw) : null; } catch (e) { return null; } }

  var session = null;
  var saveTimer = null;
  var saving = Promise.resolve();

  function persist() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 150);
    scheduleSync();
  }
  function flush() {
    clearTimeout(saveTimer);
    saveTimer = null;
    if (!session || !S.ready()) return saving;
    var snap = S.snapshot();
    var sess = session;
    saving = saving.then(function () { return SEC.seal(sess, snap); }).then(function (vault) {
      if (!lsSet(VAULT_KEY, JSON.stringify(vault)) && storageOK) ui.toast('Could not save: storage is full. Download a backup.', 'bad');
    }).catch(function (e) { console.error(e); ui.toast('Could not save your changes', 'bad'); });
    return saving;
  }
  S.setPersist(persist);

  /* ---------- theme & privacy ---------- */
  function theme() { return lsGet('pg360-theme') || 'auto'; }
  function applyTheme(t) {
    if (t === 'light' || t === 'dark') doc.documentElement.setAttribute('data-theme', t);
    else if (lsGet('pg360-theme')) doc.documentElement.removeAttribute('data-theme');
  }
  applyTheme(theme());
  if (lsGet('pg360-privacy') === '1') doc.body.classList.add('privacy');

  /* ---------- lock screen ---------- */
  var failed = 0, waitUntil = 0;

  function showLock(mode, legacyData) {
    doc.body.classList.add('locked');
    var old = doc.getElementById('lock');
    if (old) old.remove();
    var el = doc.createElement('div');
    el.id = 'lock';
    var create = mode === 'create';
    el.innerHTML = '<canvas id="orb" aria-hidden="true"></canvas><div class="lock-card">' +
      '<div class="brand brand-lg"><span class="logo">' + logoSvg() + '</span><span><b>Prime Growth 360</b><small>Private business cockpit</small></span></div>' +
      '<h1>' + (create ? 'Create your passcode' : 'Welcome back') + '</h1>' +
      '<p class="lock-sub">' + (create ? 'Your passcode encrypts every customer, payment and invoice on this device. Only you can open it.' : 'Enter your passcode to unlock your data.') + '</p>' +
      '<form id="lock-form" autocomplete="off" novalidate>' +
      '<label class="field"><span>Passcode</span><input id="lock-pass" type="password" autocomplete="' + (create ? 'new-password' : 'current-password') + '" required autofocus></label>' +
      (create ? '<label class="field"><span>Repeat passcode</span><input id="lock-pass2" type="password" autocomplete="new-password" required></label>' +
        '<label class="field-check"><input type="checkbox" id="lock-ack" required> <span>I understand that if I forget it, my data cannot be recovered.</span></label>' : '') +
      '<p class="lock-error" id="lock-error" role="alert"></p>' +
      '<button class="btn btn-primary btn-lg" type="submit" id="lock-go">' + icon(create ? 'shield' : 'lock') + (create ? 'Encrypt & start' : 'Unlock') + '</button></form>' +
      (create ? '' : '<button class="btn-link" id="lock-forgot">Forgot passcode?</button>') +
      (legacyData ? '<p class="lock-note">Your existing data will be moved into the encrypted vault.</p>' : '') +
      (!storageOK ? '<p class="lock-note">This browser blocks storage here, so data lasts only until you close this page.</p>' : '') +
      '<ul class="lock-facts"><li>' + icon('shield') + 'AES-256 encryption</li><li>' + icon('lock') + 'Auto-locks when idle</li><li>' + icon('cloud') + 'No server, no tracking</li></ul>' +
      '</div>';
    doc.body.appendChild(el);
    FX.orb(doc.getElementById('orb'));
    var form = doc.getElementById('lock-form');
    var err = doc.getElementById('lock-error');
    var btn = doc.getElementById('lock-go');
    doc.getElementById('lock-pass').focus();

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var pass = doc.getElementById('lock-pass').value;
      err.textContent = '';
      if (create) {
        var bad = SEC.checkPasscode(pass);
        if (bad) { err.textContent = bad; return; }
        if (pass !== doc.getElementById('lock-pass2').value) { err.textContent = 'The two passcodes do not match.'; return; }
        if (!doc.getElementById('lock-ack').checked) { err.textContent = 'Please tick the box to confirm.'; return; }
        busy(true);
        SEC.createSession(pass).then(function (sess) {
          session = sess;
          S.init(legacyData || null);
          return flush().then(function () { if (legacyData && readVault()) lsDel(LEGACY_KEY); });
        }).then(enterApp).catch(function (x) { busy(false); err.textContent = 'Could not set up encryption: ' + x.message; });
        return;
      }
      if (Date.now() < waitUntil) { err.textContent = 'Too many tries. Wait ' + Math.ceil((waitUntil - Date.now()) / 1000) + ' seconds.'; return; }
      busy(true);
      SEC.open(readVault(), pass).then(function (res) {
        failed = 0;
        session = res.session;
        S.init(res.data);
        enterApp();
      }).catch(function (x) {
        busy(false);
        failed++;
        if (failed >= 5) { waitUntil = Date.now() + Math.min(300, 15 * Math.pow(2, failed - 5)) * 1000; }
        err.textContent = x.code === 'BAD_PASSCODE' ? 'Wrong passcode.' + (failed >= 3 ? ' ' + failed + ' failed tries.' : '') : x.message;
        var input = doc.getElementById('lock-pass'); input.select();
        el.querySelector('.lock-card').classList.remove('shake'); void el.offsetWidth; el.querySelector('.lock-card').classList.add('shake');
      });
    });
    var forgot = doc.getElementById('lock-forgot');
    if (forgot) forgot.addEventListener('click', function () {
      ui.ask('Without the passcode the encrypted data cannot be opened. You can erase it from this device and start fresh, or restore an encrypted backup later with its passcode.', { title: 'Forgot your passcode?', danger: true, ok: 'Erase and start fresh', typeToConfirm: 'ERASE' }).then(function (yes) {
        if (!yes) return;
        lsDel(VAULT_KEY);
        showLock('create');
      });
    });
    function busy(on) { btn.disabled = on; btn.classList.toggle('loading', on); }
  }

  function enterApp() {
    var el = doc.getElementById('lock');
    if (el) { el.classList.add('leaving'); setTimeout(function () { el.remove(); }, 420); }
    doc.body.classList.remove('locked');
    lastActive = Date.now();
    render();
    var st = S.settings();
    if (st.sheetsAuto && SH.sheetIdFrom(st.sheetId)) setTimeout(function () { runSync(true); }, 2500);
  }

  function lock() {
    ui.closeModal();
    return flush().then(function () {
      session = null;
      S.clear();
      view.innerHTML = '';
      showLock('unlock');
    });
  }

  /* ---------- auto-lock ---------- */
  var lastActive = Date.now();
  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(function (ev) { doc.addEventListener(ev, function () { lastActive = Date.now(); }, { passive: true }); });
  function idleCheck() {
    if (!session || !S.ready()) return;
    var mins = Number(S.settings().autoLockMin) || 5;
    if (Date.now() - lastActive > mins * 60000) lock();
  }
  setInterval(idleCheck, 15000);
  doc.addEventListener('visibilitychange', function () { if (doc.hidden) flush(); else idleCheck(); });
  root.addEventListener('pagehide', function () { flush(); });

  /* ---------- Google Sheets auto sync ---------- */
  var syncTimer = null, syncing = false;
  function scheduleSync() {
    if (!S.ready()) return;
    var s = S.settings();
    if (!s.sheetsAuto || !SH.linked(s)) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(function () { runSync(true); }, 30000);
  }
  function setSyncStatus(text, kind) {
    var b = doc.getElementById('sync-pill');
    if (b) { b.textContent = text; b.className = 'sync-pill' + (kind ? ' ' + kind : ''); b.hidden = !text; }
    var st = doc.getElementById('sync-status');
    if (st) st.textContent = text;
  }
  function runSync(quiet) {
    if (syncing || !S.ready()) return Promise.resolve();
    syncing = true;
    setSyncStatus('Syncing to Google Sheets…', 'busy');
    var link = S.settings().sheetId;
    var pull = SH.sheetIdFrom(link) ? SH.pullConnector(S.snapshot(), link) : Promise.resolve(null);
    return pull.then(function (plan) {
      var added = applyImport(plan);
      return SH.syncAny(S.snapshot()).then(function (out) {
        out.added = added;
        // Only after the new rows are saved on this device, remove them from the inbox tabs.
        if (!plan || !Object.keys(plan.consumed || {}).length) return out;
        return flush().then(function () { return SH.clearConsumed(link, plan.consumed); }).then(function () { return out; });
      });
    }).then(function (out) {
      syncing = false;
      var now = new Date().toISOString();
      // write lastSync without triggering another sync
      S.settings().lastSync = now;
      clearTimeout(saveTimer); saveTimer = setTimeout(flush, 150);
      setSyncStatus('Synced ' + new Date(now).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }), 'ok');
      var a = out.added;
      if (a && (a.customers || a.payments)) {
        ui.toast('From your Google Sheet: ' + [a.customers ? a.customers + ' new customer' + (a.customers > 1 ? 's' : '') : '', a.payments ? a.payments + ' new payment' + (a.payments > 1 ? 's' : '') : ''].filter(Boolean).join(' and ') + ' added' + (a.skipped ? '. ' + a.skipped + ' incomplete row' + (a.skipped > 1 ? 's' : '') + ' skipped' : ''), 'good');
        render();
      } else if (!quiet) ui.toast(out.opaque ? 'Sent to Google Sheets' : 'Google Sheets updated: ' + Object.keys(out.counts || {}).length + ' tabs' + (a && a.skipped ? '. ' + a.skipped + ' incomplete payment row' + (a.skipped > 1 ? 's' : '') + ' skipped (needs date, customer and amount)' : ''), 'good');
    }, function (e) {
      syncing = false;
      setSyncStatus('Sync failed', 'bad');
      if (!quiet) ui.toast(e.message, 'bad');
    });
  }

  /** Add the new rows found in the sheet. Returns counts. */
  function applyImport(plan) {
    var res = { customers: 0, payments: 0, skipped: plan ? plan.skipped : 0 };
    if (!plan || !S.ready()) return res;
    if (plan.customers.length) { S.bulkInsert('customers', plan.customers); res.customers = plan.customers.length; }
    if (plan.payments.length) {
      var nos = S.list('payments').map(function (x) { return x.receiptNo; }).filter(Boolean);
      var prefix = S.settings().receiptPrefix || 'RCPT-';
      plan.payments.forEach(function (p) { p.receiptNo = U.nextInvoiceNumber(nos, prefix); nos.push(p.receiptNo); });
      S.bulkInsert('payments', plan.payments);
      res.payments = plan.payments.length;
    }
    return res;
  }
  // The Live screen refreshes every minute and, with a sheet linked, checks it for new rows.
  setInterval(function () {
    if (!S.ready() || doc.hidden || location.hash !== '#/live') return;
    if (doc.querySelector('.modal, .dialog-layer') || (doc.activeElement && /INPUT|TEXTAREA|SELECT/.test(doc.activeElement.tagName))) return;
    if (SH.sheetIdFrom(S.settings().sheetId)) runSync(true).then(function () { if (location.hash === '#/live' && !doc.querySelector('.modal, .dialog-layer')) render(); });
    else render();
  }, 60 * 1000);
  // With auto-sync on, pick up rows typed into the sheet every few minutes.
  setInterval(function () {
    if (!S.ready() || doc.hidden) return;
    var s = S.settings();
    if (s.sheetsAuto && SH.sheetIdFrom(s.sheetId)) runSync(true);
  }, 5 * 60 * 1000);

  /* ---------- router ---------- */
  var ROUTES = [
    { re: /^#\/live$/, nav: 'live', fn: V.live, title: 'Live' },
    { re: /^#\/customers\/(.+)$/, nav: 'customers', fn: V.journey, title: 'Customer' },
    { re: /^#\/customers$/, nav: 'customers', fn: V.customers, title: 'Customers' },
    { re: /^#\/onboarding\/(.+)$/, nav: 'onboarding', fn: V.onboardingDetail, title: 'Onboarding' },
    { re: /^#\/onboarding$/, nav: 'onboarding', fn: V.onboarding, title: 'Onboarding' },
    { re: /^#\/repeat$/, nav: 'repeat', fn: V.repeat, title: 'Repeat customers' },
    { re: /^#\/payments\/(.+)$/, nav: 'payments', fn: V.receipt, title: 'Receipt' },
    { re: /^#\/payments$/, nav: 'payments', fn: V.payments, title: 'Payments' },
    { re: /^#\/sales$/, nav: 'sales', fn: V.sales, title: 'Sales' },
    { re: /^#\/pipeline$/, nav: 'pipeline', fn: V.pipeline, title: 'Pipeline' },
    { re: /^#\/tasks$/, nav: 'tasks', fn: V.tasks, title: 'Follow-ups' },
    { re: /^#\/invoices\/(.+)$/, nav: 'invoices', fn: V.invoiceDetail, title: 'Invoice' },
    { re: /^#\/invoices$/, nav: 'invoices', fn: V.invoices, title: 'Invoices' },
    { re: /^#\/products$/, nav: 'products', fn: V.products, title: 'Products' },
    { re: /^#\/settings$/, nav: 'settings', fn: V.settings, title: 'Settings' },
    { re: /^.*$/, nav: 'dashboard', fn: V.dashboard, title: 'Dashboard' },
  ];
  var lastJourney = null;

  function render() {
    if (!S.ready()) return;
    var hash = location.hash || '#/dashboard';
    for (var i = 0; i < ROUTES.length; i++) {
      var mt = hash.match(ROUTES[i].re);
      if (!mt) continue;
      var arg = mt[1] ? decodeURIComponent(mt[1]) : undefined;
      if (ROUTES[i].fn === V.journey && arg !== lastJourney) { state.journeyTab = 'timeline'; lastJourney = arg; }
      var scrollY = root.scrollY;
      ui.releaseObservers();
      V.mounts.length = 0;
      var html;
      try { html = ROUTES[i].fn(arg); } catch (e) { console.error(e); html = ui.emptyState('alert', 'Something went wrong', e.message, '<a class="btn" href="#/dashboard">Go to dashboard</a>'); }
      view.innerHTML = '<div class="view-in">' + html + '</div>';
      V.mounts.forEach(function (fn) { try { fn(); } catch (e) { console.error(e); } });
      doc.querySelectorAll('.nav a').forEach(function (a) { a.classList.toggle('active', a.getAttribute('data-nav') === ROUTES[i].nav); });
      doc.title = ROUTES[i].title + ' · ' + S.settings().businessName;
      doc.getElementById('brand-name').textContent = S.settings().businessName;
      updateBadges();
      afterRender(scrollY);
      return;
    }
  }
  function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }

  function updateBadges() {
    var today = U.todayISO();
    var n = S.list('tasks').filter(function (t) { return !t.done && t.due && t.due <= today; }).length;
    setCount('nav-task-count', n);
    var late = S.list('onboardings').filter(function (o) { if (o.status === 'Completed') return false; var p = U.onboardingProgress(o, today); return p.delayed || p.blocked; }).length;
    setCount('nav-ob-count', late);
  }
  function setCount(id, n) { var b = doc.getElementById(id); if (b) { b.textContent = n || ''; b.hidden = !n; } }

  function bindSearch(id, key) {
    var el = doc.getElementById(id);
    if (!el) return;
    el.addEventListener('input', function () {
      state[key] = el.value;
      var pos = el.selectionStart;
      render();
      var again = doc.getElementById(id);
      again.focus();
      try { again.setSelectionRange(pos, pos); } catch (e) { /* search inputs in some browsers */ }
    });
  }

  function afterRender(scrollY) {
    bindSearch('customer-search', 'customerSearch');
    bindSearch('product-search', 'productSearch');
    bindSearch('pay-search', 'paySearch');
    doc.querySelectorAll('[data-range-custom]').forEach(function (inp) {
      inp.addEventListener('change', function () {
        var scope = inp.getAttribute('data-range-custom');
        var box = inp.closest('.range');
        var from = box.querySelector('[data-end="from"]').value, to = box.querySelector('[data-end="to"]').value;
        if (!from || !to) return;
        if (from > to) { var t = from; from = to; to = t; }
        state.ranges[scope] = { key: 'custom', label: 'Custom', from: from, to: to };
        render();
      });
    });
    var sf = doc.getElementById('settings-form');
    if (sf) sf.addEventListener('submit', function (e) {
      e.preventDefault();
      var lines = function (name) { return sf.elements[name].value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean); };
      var stages = lines('stages'), obs = lines('onboardingStages');
      if (!stages.length || !obs.length) { ui.toast('Add at least one stage in each list', 'bad'); return; }
      var num = function (name, d) { var v = Number(sf.elements[name].value); return v > 0 ? v : d; };
      S.updateSettings({
        businessName: sf.elements.businessName.value.trim() || 'My Business', ownerName: sf.elements.ownerName.value.trim(),
        phone: sf.elements.phone.value.trim(), email: sf.elements.email.value.trim(), gstin: sf.elements.gstin.value.trim().toUpperCase(),
        industry: sf.elements.industry.value, address: sf.elements.address.value.trim(), currency: sf.elements.currency.value,
        countryCode: sf.elements.countryCode.value.trim(), taxRate: Number(sf.elements.taxRate.value) || 0,
        invoicePrefix: sf.elements.invoicePrefix.value.trim(), receiptPrefix: sf.elements.receiptPrefix.value.trim(),
        invoiceTerms: sf.elements.invoiceTerms.value.trim(), stages: stages, onboardingStages: obs,
        onboardingDays: num('onboardingDays', 3), atRiskDays: num('atRiskDays', 60), lostDays: num('lostDays', 180),
      });
      ui.toast('Settings saved', 'good');
      render();
    });
    var shf = doc.getElementById('sheets-form');
    if (shf) shf.addEventListener('submit', function (e) {
      e.preventDefault();
      var link = shf.elements.sheetId.value.trim();
      var url = shf.elements.sheetsUrl ? shf.elements.sheetsUrl.value.trim() : S.settings().sheetsUrl;
      if (link && !SH.sheetIdFrom(link)) { ui.toast('That is not a Google Sheet link. Copy it from the address bar of your sheet.', 'bad'); return; }
      if (url && !SH.validUrl(url)) { ui.toast('That is not an Apps Script web app URL. It should end with /exec', 'bad'); return; }
      S.updateSettings({ sheetId: link ? SH.sheetIdFrom(link) : '', sheetsUrl: url, sheetsAuto: shf.elements.sheetsAuto.checked });
      ui.toast('Google Sheets link saved', 'good');
      render();
      if ((link || url) && e.submitter && e.submitter.getAttribute('data-sync')) runSync(false);
    });
    var al = doc.getElementById('f-autolock');
    if (al) al.addEventListener('change', function () { S.updateSettings({ autoLockMin: Number(al.value) }); ui.toast('Auto-lock set to ' + al.value + ' minutes'); });
    var th = doc.getElementById('f-theme');
    if (th) th.addEventListener('change', function () { lsSet('pg360-theme', th.value); applyTheme(th.value); if (th.value === 'auto') doc.documentElement.removeAttribute('data-theme'); render(); });
    setupDragAndDrop();
    root.scrollTo(0, scrollY || 0);
  }

  function setupDragAndDrop() {
    var drag = null;
    doc.querySelectorAll('[data-drag]').forEach(function (card) {
      card.addEventListener('dragstart', function (e) {
        drag = { kind: card.getAttribute('data-drag'), id: card.getAttribute('data-id') };
        card.classList.add('dragging');
        try { e.dataTransfer.setData('text/plain', drag.id); e.dataTransfer.effectAllowed = 'move'; } catch (x) { /* old browsers */ }
      });
      card.addEventListener('dragend', function () { card.classList.remove('dragging'); });
    });
    doc.querySelectorAll('[data-drop]').forEach(function (col) {
      col.addEventListener('dragover', function (e) { if (drag && drag.kind === col.getAttribute('data-drop')) { e.preventDefault(); col.classList.add('drop'); } });
      col.addEventListener('dragleave', function () { col.classList.remove('drop'); });
      col.addEventListener('drop', function (e) {
        e.preventDefault();
        col.classList.remove('drop');
        if (!drag) return;
        if (drag.kind === 'deal') {
          var stage = col.getAttribute('data-stage');
          var d = S.get('deals', drag.id);
          if (d && stage !== 'Other' && d.stage !== stage) {
            var was = d.stage;
            S.upsert('deals', { id: d.id, stage: stage });
            if (ui.isWon(stage) && !ui.isWon(was)) F.dealWon(d.id); else ui.toast('Moved to ' + stage);
            render();
          }
        } else if (drag.kind === 'ob') {
          F.moveOnboarding(drag.id, Number(col.getAttribute('data-index')) >= S.settings().onboardingStages.length ? S.settings().onboardingStages.length : Number(col.getAttribute('data-index')));
        }
        drag = null;
      });
    });
  }

  /* ---------- quick search (Ctrl/Cmd + K) ---------- */
  function quickSearch() {
    if (!S.ready()) return;
    ui.openModal('Find anything', '<label class="search search-lg">' + icon('search') + '<input id="qs-input" type="search" placeholder="Customer name, phone, invoice or receipt number" autocomplete="off" aria-label="Search"></label><ul class="qs-results" id="qs-results"></ul>');
    var input = doc.getElementById('qs-input');
    var box = doc.getElementById('qs-results');
    function draw() {
      var q = input.value.trim().toLowerCase();
      var items = [];
      S.list('customers').forEach(function (c) {
        if (!q || [c.name, c.company, c.phone, c.city].join(' ').toLowerCase().indexOf(q) !== -1) items.push({ href: '#/customers/' + c.id, html: ui.avatar(c, 'xs') + '<span><b>' + esc(c.name) + '</b><small>' + esc([c.company, c.city, c.phone].filter(Boolean).join(' · ')) + '</small></span><em>Journey</em>' });
      });
      if (q) S.list('invoices').forEach(function (i) {
        if (String(i.number).toLowerCase().indexOf(q) !== -1) items.push({ href: '#/invoices/' + i.id, html: '<span class="pay-ic">' + icon('file') + '</span><span><b>' + esc(i.number) + '</b><small>' + esc(S.customerName(i.customerId)) + '</small></span><em>Invoice</em>' });
      });
      box.innerHTML = items.slice(0, 8).map(function (it, k) { return '<li><a href="' + it.href + '" class="' + (k === 0 ? 'first' : '') + '">' + it.html + '</a></li>'; }).join('') || '<li class="muted pad">No match.</li>';
    }
    input.addEventListener('input', draw);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { var a = box.querySelector('a'); if (a) { e.preventDefault(); ui.closeModal(); go(a.getAttribute('href')); } }
    });
    box.addEventListener('click', function (e) { if (e.target.closest('a')) ui.closeModal(); });
    draw();
  }

  /* ---------- helpers for actions ---------- */
  function openLink(url) {
    var a = doc.createElement('a');
    a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    doc.body.appendChild(a); a.click(); a.remove();
  }
  function csv(name, rows, cols) { ui.download(name + '-' + U.todayISO() + '.csv', '﻿' + U.toCSV(rows, cols), 'text/csv'); }

  function changePasscode() {
    var html = '<form id="pc-form" class="form-grid">' +
      ui.fieldHtml({ name: 'cur', label: 'Current passcode', type: 'password', required: true, full: true, autocomplete: 'current-password' }) +
      ui.fieldHtml({ name: 'next', label: 'New passcode', type: 'password', required: true, autocomplete: 'new-password' }) +
      ui.fieldHtml({ name: 'next2', label: 'Repeat new passcode', type: 'password', required: true, autocomplete: 'new-password' }) +
      '<p class="full lock-error" id="pc-err" role="alert"></p><div class="form-actions full"><span class="spacer"></span><button type="button" class="btn" data-action="close-modal">Cancel</button><button class="btn btn-primary" type="submit">Change passcode</button></div></form>';
    ui.openModal('Change passcode', html);
    var f = doc.getElementById('pc-form');
    var err = doc.getElementById('pc-err');
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var bad = SEC.checkPasscode(f.elements.next.value);
      if (bad) { err.textContent = bad; return; }
      if (f.elements.next.value !== f.elements.next2.value) { err.textContent = 'New passcodes do not match.'; return; }
      err.textContent = 'Checking…';
      SEC.seal(session, { check: 1 }).then(function (probe) { return SEC.open(probe, f.elements.cur.value); }).then(function () {
        return SEC.createSession(f.elements.next.value);
      }).then(function (sess) {
        session = sess;
        return flush();
      }).then(function () {
        ui.closeModal();
        ui.toast('Passcode changed. Download a fresh backup.', 'good');
      }).catch(function (x) { err.textContent = x.code === 'BAD_PASSCODE' ? 'Current passcode is wrong.' : x.message; });
    });
  }

  function importBackup() {
    ui.pickFile('.json,application/json', function (text) {
      var data;
      try { data = JSON.parse(text); } catch (e) { ui.toast('This file is not a backup', 'bad'); return; }
      var open = SEC.isVault(data)
        ? ui.askPasscode('Encrypted backup', 'Enter the passcode that was in use when this backup was made.').then(function (p) {
          if (p == null) return null;
          return SEC.open(data, p).then(function (r) { return r.data; });
        })
        : Promise.resolve(data);
      open.then(function (plain) {
        if (!plain) return;
        if (!plain.settings) throw new Error('This file is not a Prime Growth 360 backup.');
        return ui.ask('Restoring replaces ALL current data with the backup. It will be protected by your current passcode.', { title: 'Restore backup?', danger: true, ok: 'Restore' }).then(function (yes) {
          if (!yes) return;
          S.replaceAll(plain);
          ui.toast('Backup restored', 'good');
          go('#/dashboard');
        });
      }).catch(function (x) { ui.toast(x.code === 'BAD_PASSCODE' ? 'Wrong passcode for this backup' : x.message, 'bad'); });
    });
  }

  /* ---------- actions ---------- */
  var A = {
    'close-modal': ui.closeModal,
    'new-customer': function () { F.editCustomer(null, function (rec) { go('#/customers/' + rec.id); }); },
    'edit-customer': function (el) { F.editCustomer(el.dataset.id); },
    'new-deal': function (el) { F.editDeal(null, el.dataset.customer ? { customerId: el.dataset.customer } : {}); },
    'edit-deal': function (el) { F.editDeal(el.dataset.id); },
    'new-task': function (el) { F.editTask(null, el.dataset.customer ? { customerId: el.dataset.customer } : {}); },
    'edit-task': function (el, e) { if (e.target.closest('a')) return false; F.editTask(el.dataset.id); },
    'toggle-task': function (el) { S.upsert('tasks', { id: el.dataset.id, done: el.checked }); ui.toast(el.checked ? 'Follow-up done' : 'Follow-up reopened', 'good'); render(); },
    'new-invoice': function (el) { F.editInvoice(null, el.dataset.customer ? { customerId: el.dataset.customer } : {}); },
    'edit-invoice': function (el) { F.editInvoice(el.dataset.id); },
    'mark-sent': function (el) { S.upsert('invoices', { id: el.dataset.id, status: 'Sent' }); ui.toast('Now an issued invoice', 'good'); render(); },
    'new-payment': function (el) { F.editPayment(null, { customerId: el.dataset.customer || '', invoiceId: el.dataset.invoice || '' }); },
    'edit-payment': function (el) { F.editPayment(el.dataset.id); },
    'share-invoice': function (el) {
      var inv = S.get('invoices', el.dataset.id);
      var c = S.get('customers', inv.customerId) || {};
      var s = S.settings();
      var st = U.invoiceState(inv, S.list('payments'));
      var msg = 'Hello ' + (c.name || '') + ',\n\n' + (inv.status === 'Quotation' ? 'Quotation ' : 'Invoice ') + inv.number + ' from ' + s.businessName +
        '\nAmount: ' + ui.money(st.total) + (st.paid ? '\nPaid: ' + ui.money(st.paid) + '\nBalance: ' + ui.money(st.balance) : '') + (inv.dueDate ? '\nDue date: ' + U.formatDate(inv.dueDate) : '') + '\n\nThank you!';
      openLink('https://wa.me/' + U.waPhone(c.phone, s.countryCode) + '?text=' + encodeURIComponent(msg));
      S.upsert('activities', { customerId: inv.customerId, type: 'WhatsApp', note: 'Shared ' + inv.number + ' (' + ui.money(st.total) + ')', date: U.todayISO() });
    },
    'share-receipt': function (el) {
      var p = S.get('payments', el.dataset.id);
      var c = S.get('customers', p.customerId) || {};
      var s = S.settings();
      var inv = p.invoiceId && S.get('invoices', p.invoiceId);
      var msg = 'Hello ' + (c.name || '') + ',\n\nWe have received ' + ui.money(p.amount) + ' on ' + U.formatDate(p.date) + ' by ' + p.mode + (p.reference ? ' (ref ' + p.reference + ')' : '') +
        (inv ? ' against ' + inv.number + '. Balance now ' + ui.money(U.invoiceState(inv, S.list('payments')).balance) : '') + '.\n\nThank you,\n' + s.businessName;
      openLink('https://wa.me/' + U.waPhone(c.phone, s.countryCode) + '?text=' + encodeURIComponent(msg));
    },
    print: function () { try { root.print(); } catch (e) { ui.toast('Printing is not available here'); } },
    'new-product': function () { F.editProduct(null); },
    'edit-product': function (el) { F.editProduct(el.dataset.id); },
    'log-activity': function (el) { F.logActivity(el.dataset.customer); },
    'delete-activity': function (el) { ui.ask('Delete this interaction?', { danger: true, ok: 'Delete' }).then(function (y) { if (y) { S.remove('activities', el.dataset.id); render(); } }); },
    'customer-seg': function (el) { state.customerSeg = el.dataset.seg; render(); },
    'task-filter': function (el) { state.taskFilter = el.dataset.filter; render(); },
    'invoice-filter': function (el) { state.invoiceFilter = el.dataset.filter; render(); },
    'pay-mode': function (el) { state.payMode = el.dataset.mode; render(); },
    'journey-tab': function (el) { state.journeyTab = el.dataset.tab; render(); },
    'ob-view': function (el) { state.obView = el.dataset.view; render(); },
    range: function (el) { state.ranges[el.dataset.scope] = U.dateRange(el.dataset.key); render(); },
    'start-onboarding': function (el) { F.startOnboarding(el.dataset.customer || ''); },
    'edit-onboarding': function (el) { F.editOnboarding(el.dataset.id); },
    'ob-next': function (el) { F.moveOnboarding(el.dataset.id); },
    'ob-block': function (el) {
      var o = S.get('onboardings', el.dataset.id);
      var p = U.onboardingProgress(o);
      if (p.complete) return;
      var copy = JSON.parse(JSON.stringify(o));
      var sg = copy.stages[p.index];
      sg.status = sg.status === 'Blocked' ? 'In progress' : 'Blocked';
      sg.start = sg.start || U.todayISO();
      S.upsert('onboardings', copy);
      ui.toast(sg.status === 'Blocked' ? sg.name + ' marked blocked' : sg.name + ' unblocked');
      render();
    },
    'export-customers': function () {
      var c = V.ctx();
      csv('customers', c.customers.map(function (cu) { var st = c.stats[cu.id]; return Object.assign({}, cu, { segment: st.segment, orders: st.orders, billed: st.billed, collected: st.collected, due: st.due, lastPurchase: st.last }); }),
        ['name', 'company', 'phone', 'email', 'type', 'source', 'city', 'gstin', 'address', 'tags', 'notes', 'segment', 'orders', 'billed', 'collected', 'due', 'lastPurchase']);
    },
    'export-invoices': function () {
      var pays = S.list('payments');
      csv('invoices', S.list('invoices').map(function (i) {
        var t = U.invoiceTotals(i.items, i.taxRate, i.discount), st = U.invoiceState(i, pays);
        return { number: i.number, customer: S.customerName(i.customerId), date: i.date, dueDate: i.dueDate, status: st.status, subtotal: t.subtotal, discount: t.discount, taxRate: i.taxRate, tax: t.tax, total: t.total, paid: st.paid, balance: st.balance };
      }), ['number', 'customer', 'date', 'dueDate', 'status', 'subtotal', 'discount', 'taxRate', 'tax', 'total', 'paid', 'balance']);
    },
    'new-lead': function () { F.editCustomer(null); },
    'live-view': function (el) { state.liveView = el.dataset.view; if (state.liveView === 'month' && !state.liveMonth) state.liveMonth = U.todayISO().slice(0, 7); render(); },
    'live-month': function (el) {
      var cur = (state.liveMonth || U.todayISO().slice(0, 7)) + '-01';
      var next = U.addMonths(cur, Number(el.dataset.step)).slice(0, 7);
      if (next > U.todayISO().slice(0, 7)) return;
      state.liveMonth = next; render();
    },
    'export-live': function () {
      var rows = state._liveRows || [];
      csv('day-by-day-' + (state.liveMonth || U.todayISO().slice(0, 7)), rows.slice(1).map(function (r) { return { date: r[0], payments: r[1], collected: r[2], new_leads: r[3] }; }), ['date', 'payments', 'collected', 'new_leads']);
    },
    'export-payments': function () {
      var r = state.ranges.pay;
      csv('payments', S.list('payments').filter(function (p) { return U.inRange(p.date, r); }).sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); }).map(function (p) {
        var inv = p.invoiceId && S.get('invoices', p.invoiceId);
        return { date: p.date, customer: S.customerName(p.customerId), invoice: inv ? inv.number : 'Advance', amount: p.amount, mode: p.mode, reference: p.reference, note: p.note };
      }), ['date', 'customer', 'invoice', 'amount', 'mode', 'reference', 'note']);
    },
    'export-sales': function () {
      var rows = (state._salesRows || []).map(function (x) { return { period: x.title, invoices: x.n, billed: x.a, payments: x.np, collected: x.b }; });
      csv('sales-register', rows, ['period', 'invoices', 'billed', 'payments', 'collected']);
    },
    'import-customers': function () {
      ui.pickFile('.csv,text/csv', function (text) {
        var rows = U.parseCSV(text);
        var map = { name: ['name', 'full name', 'customer name', 'contact name'], company: ['company', 'business', 'organization', 'firm'], phone: ['phone', 'mobile', 'phone number', 'contact', 'mobile number'], email: ['email', 'e-mail', 'email address'], city: ['city', 'location'], type: ['type'], source: ['source', 'lead source'], gstin: ['gstin', 'gst', 'gst no'], address: ['address'], tags: ['tags', 'labels'], notes: ['notes', 'remarks'] };
        var recs = rows.map(function (r) {
          var lower = {};
          Object.keys(r).forEach(function (k) { lower[k.toLowerCase()] = r[k]; });
          var o = {};
          Object.keys(map).forEach(function (k) { for (var i = 0; i < map[k].length; i++) if (lower[map[k][i]]) { o[k] = lower[map[k][i]]; break; } });
          if (F.CUSTOMER_TYPES.indexOf(o.type) === -1) o.type = 'Lead';
          return o;
        }).filter(function (o) { return o.name; });
        if (!recs.length) { ui.toast('No rows with a "Name" column were found', 'bad'); return; }
        S.bulkInsert('customers', recs);
        ui.toast('Imported ' + recs.length + ' contacts', 'good');
        render();
      });
    },
    'export-backup': function () {
      flush().then(function () { return SEC.seal(session, S.snapshot()); }).then(function (v) {
        return ui.download('prime-growth-360-backup-' + U.todayISO() + '.json', JSON.stringify(v), 'application/json').then(function (ok) { if (ok) ui.toast('Encrypted backup saved', 'good'); });
      });
    },
    'import-backup': importBackup,
    'seed-demo': function () {
      var go2 = function () { S.seedDemo(); ui.toast('Demo data loaded', 'good'); go('#/dashboard'); };
      if (S.isEmpty()) go2();
      else ui.ask('Demo records will be added next to your own data.', { title: 'Add demo data?', ok: 'Add demo data' }).then(function (y) { if (y) go2(); });
    },
    'reset-data': function () {
      ui.ask('Every customer, payment, invoice and setting on this device will be erased. Your passcode stays the same.', { title: 'Erase all data?', danger: true, ok: 'Erase everything', typeToConfirm: 'ERASE' }).then(function (y) {
        if (!y) return;
        S.reset(); ui.toast('All data erased'); go('#/dashboard');
      });
    },
    'apply-industry': function () {
      var f = doc.getElementById('settings-form');
      var sel = f.elements.industry.value;
      f.elements.stages.value = S.INDUSTRY_PRESETS[sel].join('\n');
      f.elements.onboardingStages.value = (S.ONBOARDING_PRESETS[sel] || S.ONBOARDING_PRESETS.General).join('\n');
      ui.toast('Stages for ' + sel + ' filled in. Click Save.');
    },
    'toggle-nav': function () { doc.body.classList.toggle('nav-open'); },
    lock: function () { lock(); },
    'change-passcode': changePasscode,
    privacy: function () {
      var on = doc.body.classList.toggle('privacy');
      lsSet('pg360-privacy', on ? '1' : '0');
      ui.toast(on ? 'Amounts hidden' : 'Amounts visible');
    },
    'copy-script': function () {
      var ta = doc.getElementById('sheets-script');
      var done = function () { ui.toast('Script copied', 'good'); };
      if (root.navigator.clipboard && root.navigator.clipboard.writeText) root.navigator.clipboard.writeText(ta.value).then(done, function () { ta.select(); ui.toast('Press Ctrl+C to copy'); });
      else { ta.select(); try { doc.execCommand('copy'); done(); } catch (e) { ui.toast('Press Ctrl+C to copy'); } }
    },
    'new-token': function () {
      ui.ask('The old token stops working. You will need to paste the new script into Apps Script and deploy again.', { title: 'Create a new token?', ok: 'New token' }).then(function (y) {
        if (y) { S.updateSettings({ sheetsToken: SEC.token() }); render(); }
      });
    },
    'sync-now': function () { runSync(false); },
    jump: function (el) { var t = doc.getElementById(el.dataset.to); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
    'quick-search': quickSearch,
  };

  doc.addEventListener('click', function (e) {
    var el = e.target.closest('[data-action]');
    if (el && A[el.dataset.action]) {
      if (el.type === 'checkbox') { A[el.dataset.action](el, e); return; }
      if (A[el.dataset.action](el, e) !== false) e.preventDefault();
      return;
    }
    if (e.target.closest('a')) { doc.body.classList.remove('nav-open'); return; }
    var row = e.target.closest('[data-href]');
    if (row && !e.target.closest('button, input, select, textarea, label')) go(row.getAttribute('data-href'));
  });

  doc.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && doc.getElementById('modal-root').innerHTML) ui.closeModal();
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); quickSearch(); }
    if (e.key === 'Enter' && e.target.matches && e.target.matches('[data-href][tabindex]')) go(e.target.getAttribute('data-href'));
  });

  root.addEventListener('hashchange', function () { doc.body.classList.remove('nav-open'); ui.closeModal(); root.scrollTo(0, 0); render(); });
  FX.tilt(doc);

  function logoSvg() {
    return '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="12.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-dasharray="62 17" transform="rotate(-60 16 16)"/><path d="M10 21l4.5-5 3 3L23 12" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M19 12h4v4" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }
  doc.querySelectorAll('[data-logo]').forEach(function (n) { n.innerHTML = logoSvg(); });

  /* ---------- boot ---------- */
  root.CRM.app = { render: render, go: go, theme: theme, lock: lock };

  function boot() {
    if (!SEC.available()) {
      doc.body.innerHTML = '<div class="fatal"><h1>Secure storage is not available</h1><p>Please open Prime Growth 360 in an up-to-date Chrome, Edge, Firefox or Safari, over https:// or from a file on your computer.</p></div>';
      return;
    }
    var vault = readVault();
    if (vault && SEC.isVault(vault)) { showLock('unlock'); return; }
    var legacy = null;
    var raw = lsGet(LEGACY_KEY);
    if (raw) { try { legacy = JSON.parse(raw); } catch (e) { legacy = null; } }
    showLock('create', legacy);
  }

  // Make sure a Sheets token exists for new vaults.
  var _init = S.init;
  S.init = function (data) { _init(data); if (!S.settings().sheetsToken) S.settings().sheetsToken = SEC.token(); };

  boot();
})(window);
