/* Prime Growth 360 — shared UI kit: icons, formatting, modal, dialogs, forms, charts. */
(function (root) {
  'use strict';
  var U = root.CRM.utils;
  var S = root.CRM.store;
  var esc = U.escapeHtml;
  var doc = root.document;

  /* ---------- icons (24px line set) ---------- */
  var P = {
    home: 'M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z',
    users: 'M16 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 17.5V19M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM20 19v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.15a3.5 3.5 0 0 1 0 6.7',
    funnel: 'M3 4h18l-7 8.5V19l-4 2v-8.5z',
    rocket: 'M12 15l-3-3c1-4 4-8 10-9-1 6-5 9-9 10zM9 12H5l3-4h4M12 15v4l4-3v-4M6.5 17.5c-1 1-1.5 3-1.5 3s2-.5 3-1.5',
    wallet: 'M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 7V6a2 2 0 0 1 2-2h11v3M16 13.5h2',
    chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
    repeat: 'M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4',
    check: 'M4 12.5l5 5L20 6.5',
    tasks: 'M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2',
    file: 'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8M8 17h5',
    box: 'M21 8l-9-5-9 5 9 5zM3 8v8l9 5 9-5V8M12 13v8',
    gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
    lock: 'M6 11h12v10H6zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11M12 15v2',
    search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-4.5-4.5',
    plus: 'M12 5v14M5 12h14',
    phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',
    chat: 'M21 12a8.5 8.5 0 0 1-12.6 7.4L3 21l1.6-5.2A8.5 8.5 0 1 1 21 12z',
    mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
    star: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z',
    alert: 'M12 3l10 18H2zM12 10v4M12 17.5v.5',
    eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    eyeoff: 'M3 3l18 18M10.6 5.1A9.7 9.7 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3 3.9M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7a9.6 9.6 0 0 0 4.4-1M9.9 9.9a3 3 0 0 0 4.2 4.2',
    cloud: 'M7 18a5 5 0 0 1-.5-10A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9zM12 11v6M9.5 13.5 12 11l2.5 2.5',
    download: 'M12 4v11M7 10l5 5 5-5M4 20h16',
    upload: 'M12 20V9M7 14l5-5 5 5M4 4h16',
    print: 'M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z',
    edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
    trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
    arrow: 'M5 12h14M13 6l6 6-6 6',
    back: 'M19 12H5M11 18l-6-6 6-6',
    calendar: 'M4 6h16v15H4zM4 10h16M9 3v4M15 3v4',
    sheet: 'M4 3h16v18H4zM4 9h16M4 15h16M10 3v18',
    x: 'M6 6l12 12M18 6 6 18',
    menu: 'M4 7h16M4 12h16M4 17h16',
    clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
    flag: 'M5 21V4h12l-2 4 2 4H5',
    spark: 'M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6',
    receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h4',
    shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4',
  };
  function icon(name, cls) {
    return '<svg class="ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true"><path d="' + (P[name] || P.spark) + '"/></svg>';
  }

  /* ---------- formatting ---------- */
  function money(n) { return U.formatMoney(n, S.settings().currency); }
  /** Compact money for tight spots: ₹1.2L, ₹3.4Cr, $12k */
  function moneyShort(n) {
    var cur = S.settings().currency;
    var v = Number(n) || 0, a = Math.abs(v);
    var sym = U.formatMoney(0, cur).replace(/[\d.,\s]/g, '');
    var out;
    if (cur === 'INR') {
      if (a >= 1e7) out = (v / 1e7).toFixed(a >= 1e8 ? 0 : 1) + 'Cr';
      else if (a >= 1e5) out = (v / 1e5).toFixed(a >= 1e6 ? 0 : 1) + 'L';
      else if (a >= 1e3) out = (v / 1e3).toFixed(a >= 1e4 ? 0 : 1) + 'k';
      else out = String(Math.round(v));
    } else {
      if (a >= 1e6) out = (v / 1e6).toFixed(1) + 'M';
      else if (a >= 1e3) out = (v / 1e3).toFixed(a >= 1e4 ? 0 : 1) + 'k';
      else out = String(Math.round(v));
    }
    return sym + out.replace('.0', '');
  }
  function m(n) { return '<span class="m">' + esc(money(n)) + '</span>'; }
  function date(iso) { return esc(U.formatDate(iso)); }
  function shortDate(iso) {
    if (!iso) return '';
    var d = new Date(String(iso).slice(0, 10) + 'T00:00:00');
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }
  function initials(name) {
    return String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join('');
  }
  function avatar(c, size) {
    var hue = 0; String(c && c.name || '').split('').forEach(function (ch) { hue = (hue * 31 + ch.charCodeAt(0)) % 360; });
    return '<span class="avatar' + (size ? ' avatar-' + size : '') + '" style="--h:' + hue + '">' + esc(initials(c && c.name)) + '</span>';
  }

  var BADGE_KIND = {
    Paid: 'good', 'Partly Paid': 'warn', Unpaid: 'info', Overdue: 'bad', Draft: 'mute', Quotation: 'info', Cancelled: 'mute',
    Loyal: 'brand', Repeat: 'good', New: 'info', 'At risk': 'warn', Lost: 'bad', Prospect: 'mute',
    Lead: 'info', Customer: 'good', Vendor: 'mute', Partner: 'mute',
    'In progress': 'info', Done: 'good', 'Not started': 'mute', Blocked: 'bad', Active: 'info', Completed: 'good', 'On hold': 'warn',
    High: 'bad', Medium: 'warn', Low: 'mute', Won: 'good', Lost_: 'bad', Delayed: 'bad',
  };
  function badge(text, kind) {
    return '<span class="badge b-' + esc(kind || BADGE_KIND[text] || 'mute') + '">' + esc(text) + '</span>';
  }

  function isWon(stage) { return /won|booking|purchase order/i.test(stage || '') && !/lost/i.test(stage || ''); }
  function isLost(stage) { return /lost/i.test(stage || ''); }
  function isOpenDeal(d) { return !isWon(d.stage) && !isLost(d.stage); }

  function customerOptions(includeBlank) {
    var opts = S.list('customers')
      .sort(function (a, b) { return a.name.localeCompare(b.name); })
      .map(function (c) { return { value: c.id, label: c.name + (c.company ? ' — ' + c.company : '') }; });
    return includeBlank ? [{ value: '', label: '— None —' }].concat(opts) : opts;
  }

  function contactLinks(c) {
    var out = [];
    if (c.phone) {
      out.push('<a class="icon-btn" href="tel:' + esc(c.phone) + '" title="Call ' + esc(c.phone) + '">' + icon('phone') + '</a>');
      var wa = U.waPhone(c.phone, S.settings().countryCode);
      if (wa) out.push('<a class="icon-btn" href="https://wa.me/' + esc(wa) + '" target="_blank" rel="noopener noreferrer" title="WhatsApp">' + icon('chat') + '</a>');
    }
    if (c.email) out.push('<a class="icon-btn" href="mailto:' + esc(c.email) + '" title="Email ' + esc(c.email) + '">' + icon('mail') + '</a>');
    return out.join('');
  }

  /* ---------- feedback ---------- */
  function toast(msg, kind) {
    // one message at a time: a new one replaces any still on screen
    Array.prototype.forEach.call(doc.querySelectorAll('.toast'), function (t) { t.remove(); });
    var el = doc.createElement('div');
    el.className = 'toast' + (kind ? ' toast-' + kind : '');
    el.setAttribute('role', 'status');
    el.textContent = msg;
    doc.body.appendChild(el);
    setTimeout(function () { el.classList.add('show'); }, 10);
    setTimeout(function () { el.classList.remove('show'); setTimeout(function () { el.remove(); }, 300); }, 2600);
  }

  // Inside the claude.ai artifact viewer, files go through the platform's downloads capability.
  var hostDownloads = (root.claude && typeof root.claude.use === 'function') ? root.claude.use('downloads').catch(function () { return null; }) : Promise.resolve(null);

  /** Offer a file to save. Resolves true when it was handed to the browser or viewer. */
  function download(filename, text, type) {
    return hostDownloads.then(function (dl) {
      if (dl) {
        return dl.save({ filename: filename, data: text }).then(function () { return true; }, function (e) {
          if (e && e.code !== 'declined') toast(e && e.code === 'rate_limited' ? 'Please wait a moment and try again' : 'Saving files is not available here', 'bad');
          return false;
        });
      }
      try {
        var blob = new Blob([text], { type: type || 'text/plain' });
        var a = doc.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = filename;
        doc.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
        return true;
      } catch (e) {
        toast('Download blocked by this browser', 'bad');
        return false;
      }
    });
  }

  function pickFile(accept, cb) {
    var input = doc.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = function () {
      var f = input.files && input.files[0];
      if (!f) return;
      var r = new FileReader();
      r.onload = function () { cb(String(r.result), f.name); };
      r.readAsText(f);
    };
    input.click();
  }

  function emptyState(ic, title, text, actionHtml) {
    return '<div class="empty"><div class="empty-ic">' + icon(ic) + '</div><h3>' + esc(title) + '</h3><p>' + esc(text) + '</p>' + (actionHtml || '') + '</div>';
  }

  /* ---------- modal ---------- */
  var lastFocus = null;
  function modalRoot() { return doc.getElementById('modal-root'); }
  function closeModal() {
    modalRoot().innerHTML = '';
    doc.body.classList.remove('modal-open');
    if (lastFocus && lastFocus.focus) try { lastFocus.focus(); } catch (e) { /* gone */ }
  }
  function openModal(title, bodyHtml, opts) {
    opts = opts || {};
    lastFocus = doc.activeElement;
    modalRoot().innerHTML =
      '<div class="modal-backdrop" data-action="close-modal"></div>' +
      '<div class="modal' + (opts.wide ? ' modal-wide' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
      '<div class="modal-head"><h2>' + esc(title) + '</h2><button class="icon-btn" data-action="close-modal" aria-label="Close">' + icon('x') + '</button></div>' +
      '<div class="modal-body">' + bodyHtml + '</div></div>';
    doc.body.classList.add('modal-open');
    var first = modalRoot().querySelector('[autofocus], .modal-body input:not([type=hidden]), .modal-body select, .modal-body textarea');
    if (first) first.focus();
  }

  /** In-page confirmation (browser confirm() is blocked in some sandboxes). Resolves true/false. */
  function ask(message, opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      var layer = doc.createElement('div');
      layer.className = 'dialog-layer';
      layer.innerHTML = '<div class="modal-backdrop"></div><div class="dialog" role="alertdialog" aria-modal="true">' +
        '<div class="dialog-ic' + (opts.danger ? ' danger' : '') + '">' + icon(opts.icon || (opts.danger ? 'alert' : 'spark')) + '</div>' +
        '<h3>' + esc(opts.title || 'Are you sure?') + '</h3><p>' + esc(message) + '</p>' +
        (opts.typeToConfirm ? '<label class="field"><span>Type <b>' + esc(opts.typeToConfirm) + '</b> to confirm</span><input id="dlg-type" autocomplete="off"></label>' : '') +
        '<div class="dialog-actions"><button class="btn" data-r="0">' + esc(opts.cancel || 'Cancel') + '</button>' +
        '<button class="btn ' + (opts.danger ? 'btn-danger' : 'btn-primary') + '" data-r="1">' + esc(opts.ok || 'Confirm') + '</button></div></div>';
      doc.body.appendChild(layer);
      var okBtn = layer.querySelector('[data-r="1"]');
      var typed = layer.querySelector('#dlg-type');
      if (typed) { okBtn.disabled = true; typed.addEventListener('input', function () { okBtn.disabled = typed.value.trim() !== opts.typeToConfirm; }); typed.focus(); }
      else okBtn.focus();
      function done(v) { layer.remove(); doc.removeEventListener('keydown', onKey, true); resolve(v); }
      function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); done(false); } }
      doc.addEventListener('keydown', onKey, true);
      layer.addEventListener('click', function (e) {
        var b = e.target.closest('[data-r]');
        if (b && !b.disabled) done(b.getAttribute('data-r') === '1');
        else if (e.target.classList.contains('modal-backdrop')) done(false);
      });
    });
  }

  /** In-page passcode prompt. Resolves the string or null. */
  function askPasscode(title, message) {
    return new Promise(function (resolve) {
      var layer = doc.createElement('div');
      layer.className = 'dialog-layer';
      layer.innerHTML = '<div class="modal-backdrop"></div><form class="dialog" role="dialog" aria-modal="true">' +
        '<div class="dialog-ic">' + icon('lock') + '</div><h3>' + esc(title) + '</h3><p>' + esc(message) + '</p>' +
        '<label class="field"><span>Passcode</span><input id="dlg-pass" type="password" autocomplete="current-password" required></label>' +
        '<div class="dialog-actions"><button type="button" class="btn" data-r="0">Cancel</button><button class="btn btn-primary" type="submit">Unlock</button></div></form>';
      doc.body.appendChild(layer);
      var input = layer.querySelector('#dlg-pass');
      input.focus();
      function done(v) { layer.remove(); resolve(v); }
      layer.querySelector('form').addEventListener('submit', function (e) { e.preventDefault(); done(input.value); });
      layer.querySelector('[data-r="0"]').addEventListener('click', function () { done(null); });
    });
  }

  /* ---------- forms ---------- */
  function fieldHtml(f, value) {
    var id = 'f-' + f.name;
    var req = f.required ? ' required' : '';
    var v = value == null ? (f.default == null ? '' : f.default) : value;
    var input;
    if (f.type === 'select') {
      input = '<select id="' + id + '" name="' + f.name + '"' + req + '>' +
        f.options.map(function (o) {
          var ov = typeof o === 'object' ? o.value : o;
          var ol = typeof o === 'object' ? o.label : o;
          return '<option value="' + esc(ov) + '"' + (String(ov) === String(v) ? ' selected' : '') + '>' + esc(ol) + '</option>';
        }).join('') + '</select>';
    } else if (f.type === 'textarea') {
      input = '<textarea id="' + id + '" name="' + f.name + '" rows="' + (f.rows || 3) + '"' + req + (f.placeholder ? ' placeholder="' + esc(f.placeholder) + '"' : '') + '>' + esc(v) + '</textarea>';
    } else if (f.type === 'checkbox') {
      return '<label class="field field-check' + (f.full ? ' full' : '') + '"><input type="checkbox" id="' + id + '" name="' + f.name + '"' + (v ? ' checked' : '') + '> <span>' + esc(f.label) + '</span></label>';
    } else {
      input = '<input id="' + id + '" type="' + (f.type || 'text') + '" name="' + f.name + '" value="' + esc(v) + '"' + req +
        (f.type === 'number' ? ' inputmode="decimal" step="' + (f.step || 'any') + '"' + (f.min == null ? '' : ' min="' + f.min + '"') : '') +
        (f.placeholder ? ' placeholder="' + esc(f.placeholder) + '"' : '') + (f.autocomplete ? ' autocomplete="' + f.autocomplete + '"' : '') + '>';
    }
    return '<div class="field' + (f.full ? ' full' : '') + '"><label for="' + id + '">' + esc(f.label) + (f.required ? ' <i>*</i>' : '') + '</label>' + input + (f.hint ? '<small>' + esc(f.hint) + '</small>' : '') + '</div>';
  }

  function readForm(form, fields) {
    var out = {};
    fields.forEach(function (f) {
      var el = form.elements[f.name];
      if (!el) return;
      if (f.type === 'checkbox') out[f.name] = el.checked;
      else if (f.type === 'number') out[f.name] = el.value === '' ? '' : Number(el.value);
      else out[f.name] = el.value.trim();
    });
    return out;
  }

  /** Modal form from a field spec. opts: title, fields, values, onSubmit(data) → false to keep open, onDelete, wide, submitLabel, afterOpen(form). */
  function openForm(opts) {
    var values = opts.values || {};
    var html = '<form class="form-grid" id="modal-form" novalidate>' +
      (opts.intro || '') +
      opts.fields.map(function (f) { return fieldHtml(f, values[f.name]); }).join('') +
      '<div class="form-actions full">' +
      (opts.onDelete ? '<button type="button" class="btn btn-ghost-danger" id="form-delete">' + icon('trash') + 'Delete</button>' : '') +
      '<span class="spacer"></span><button type="button" class="btn" data-action="close-modal">Cancel</button>' +
      '<button type="submit" class="btn btn-primary">' + esc(opts.submitLabel || 'Save') + '</button></div></form>';
    openModal(opts.title, html, { wide: opts.wide });
    var form = doc.getElementById('modal-form');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var missing = opts.fields.filter(function (f) { return f.required && !String(form.elements[f.name].value).trim(); });
      if (missing.length) {
        form.elements[missing[0].name].focus();
        toast('Please fill: ' + missing.map(function (f) { return f.label; }).join(', '), 'bad');
        return;
      }
      if (opts.onSubmit(readForm(form, opts.fields), form) === false) return;
      closeModal();
      root.CRM.app.render();
    });
    if (opts.onDelete) {
      doc.getElementById('form-delete').addEventListener('click', function () {
        ask('This record will be deleted. This cannot be undone.', { danger: true, ok: 'Delete', title: 'Delete record?' }).then(function (yes) {
          if (!yes) return;
          opts.onDelete();
          closeModal();
          root.CRM.app.render();
        });
      });
    }
    if (opts.afterOpen) opts.afterOpen(form);
    return form;
  }

  /* ---------- layout pieces ---------- */
  function pageHeader(title, subtitle, actions) {
    return '<header class="page-head"><div class="page-title"><h1>' + esc(title) + '</h1>' + (subtitle ? '<p>' + subtitle + '</p>' : '') + '</div>' + (actions ? '<div class="page-actions">' + actions + '</div>' : '') + '</header>';
  }

  function delta(pct, invert) {
    if (pct === null) return '<span class="delta up">new</span>';
    if (!pct) return '<span class="delta flat">0%</span>';
    var good = invert ? pct < 0 : pct > 0;
    return '<span class="delta ' + (good ? 'up' : 'down') + '">' + (pct > 0 ? '▲ ' : '▼ ') + Math.abs(pct) + '%</span>';
  }

  /** KPI tile. o: { label, value (html), sub (html), href, tone, ic } */
  function kpi(o) {
    var tag = o.href ? 'a' : 'div';
    return '<' + tag + ' class="kpi tilt' + (o.tone ? ' kpi-' + o.tone : '') + '"' + (o.href ? ' href="' + o.href + '"' : '') + '>' +
      '<span class="kpi-label">' + (o.ic ? icon(o.ic) : '') + esc(o.label) + '</span>' +
      '<span class="kpi-value">' + o.value + '</span>' +
      (o.sub ? '<span class="kpi-sub">' + o.sub + '</span>' : '') + '</' + tag + '>';
  }

  var RANGE_KEYS = ['today', 'yesterday', '7d', '30d', 'month', 'lastmonth', 'quarter', 'fy', 'all'];
  /** Date-range chips + custom from/to. Fires data-action="range" with data-key, and change on inputs with data-range-custom. */
  function rangePicker(scope, r) {
    return '<div class="range" data-scope="' + scope + '"><div class="chips">' + RANGE_KEYS.map(function (k) {
      return '<button class="chip' + (r.key === k ? ' active' : '') + '" data-action="range" data-scope="' + scope + '" data-key="' + k + '">' + esc(U.RANGE_LABELS[k]) + '</button>';
    }).join('') + '</div><div class="range-custom' + (r.key === 'custom' ? ' active' : '') + '">' + icon('calendar') +
      '<input type="date" aria-label="From date" data-range-custom="' + scope + '" data-end="from" value="' + esc(r.key === 'all' ? '' : r.from) + '">' +
      '<span>to</span><input type="date" aria-label="To date" data-range-custom="' + scope + '" data-end="to" value="' + esc(r.key === 'all' ? '' : r.to) + '"></div></div>';
  }

  /* ---------- charts ---------- */

  /** Columns (billed) with a line (collected) over date buckets, drawn at real pixel size. */
  function comboChart(el, rows) {
    // rows: [{label, a (bars), b (line)}]
    var draw = function () {
      var W = el.clientWidth, H = el.clientHeight;
      if (!W || !H) return;
      var mL = 56, mR = 12, mT = 14, mB = 28;
      var iw = W - mL - mR, ih = H - mT - mB;
      var max = Math.max.apply(null, rows.map(function (r) { return Math.max(r.a, r.b); }).concat([1]));
      var step = niceStep(max / 4);
      var top = Math.ceil(max / step) * step;
      var n = rows.length || 1;
      var bw = Math.max(2, Math.min(28, (iw / n) * 0.62));
      var x = function (i) { return mL + (i + 0.5) * (iw / n); };
      var y = function (v) { return mT + ih - (v / top) * ih; };
      var svg = '<svg width="' + W + '" height="' + H + '" role="img" aria-label="Billed and collected by date">';
      for (var g = 0; g <= top + 0.0001; g += step) {
        svg += '<line class="grid" x1="' + mL + '" x2="' + (W - mR) + '" y1="' + y(g) + '" y2="' + y(g) + '"/>' +
          '<text class="axis" x="' + (mL - 8) + '" y="' + (y(g) + 4) + '" text-anchor="end">' + esc(moneyShort(g)) + '</text>';
      }
      var every = Math.ceil(n / Math.max(2, Math.floor(iw / 58)));
      rows.forEach(function (r, i) {
        var h = Math.max(r.a ? 1.5 : 0, ih - (y(r.a) - mT));
        svg += '<rect class="bar" x="' + (x(i) - bw / 2) + '" y="' + (mT + ih - h) + '" width="' + bw + '" height="' + h + '" rx="3"><title>' + esc(r.title || r.label) + ' · billed ' + esc(money(r.a)) + ' · collected ' + esc(money(r.b)) + '</title></rect>';
        if (i % every === 0) svg += '<text class="axis" x="' + x(i) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(r.label) + '</text>';
      });
      var line = rows.map(function (r, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(r.b).toFixed(1); }).join(' ');
      var area = line + ' L' + x(n - 1).toFixed(1) + ' ' + (mT + ih) + ' L' + x(0).toFixed(1) + ' ' + (mT + ih) + ' Z';
      svg += '<path class="line-area" d="' + area + '"/><path class="line" d="' + line + '"/>';
      if (n <= 40) rows.forEach(function (r, i) { if (r.b) svg += '<circle class="dot" cx="' + x(i) + '" cy="' + y(r.b) + '" r="3"/>'; });
      svg += '</svg>';
      el.innerHTML = svg;
    };
    observe(el, draw);
  }

  /** Small sparkline for a series of numbers. */
  function sparkline(values, w, h) {
    w = w || 120; h = h || 32;
    var max = Math.max.apply(null, values.concat([1]));
    var pts = values.map(function (v, i) { return (i / Math.max(1, values.length - 1) * w).toFixed(1) + ',' + (h - 2 - (v / max) * (h - 4)).toFixed(1); });
    return '<svg class="spark" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true"><polyline points="' + pts.join(' ') + '"/></svg>';
  }

  /** Horizontal value bars as HTML rows. items: [{label, value, sub, href, tone}] */
  function hbars(items, fmt) {
    var max = Math.max.apply(null, items.map(function (i) { return i.value; }).concat([1]));
    fmt = fmt || money;
    return '<div class="hbars">' + items.map(function (i) {
      var lab = i.href ? '<a href="' + i.href + '">' + esc(i.label) + '</a>' : esc(i.label);
      return '<div class="hbar' + (i.tone ? ' hbar-' + i.tone : '') + '"><span class="hbar-label">' + lab + (i.sub ? '<small>' + esc(i.sub) + '</small>' : '') + '</span>' +
        '<span class="hbar-track"><span style="width:' + Math.max(1.5, (i.value / max) * 100).toFixed(1) + '%"></span></span><span class="hbar-val m">' + esc(fmt(i.value)) + '</span></div>';
    }).join('') + '</div>';
  }

  function niceStep(raw) {
    if (raw <= 0) return 1;
    var p = Math.pow(10, Math.floor(Math.log10(raw)));
    var f = raw / p;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
  }

  var observers = [];
  function observe(el, draw) {
    draw();
    if (root.ResizeObserver) {
      var ro = new ResizeObserver(function () { if (!el.isConnected) { ro.disconnect(); return; } draw(); });
      ro.observe(el);
      observers.push(ro);
    }
  }
  function releaseObservers() { observers.forEach(function (o) { o.disconnect(); }); observers = []; }

  root.CRM.ui = {
    esc: esc, icon: icon, money: money, moneyShort: moneyShort, m: m, date: date, shortDate: shortDate, plural: plural,
    avatar: avatar, badge: badge, isWon: isWon, isLost: isLost, isOpenDeal: isOpenDeal,
    customerOptions: customerOptions, contactLinks: contactLinks, toast: toast, download: download, pickFile: pickFile,
    emptyState: emptyState, openModal: openModal, closeModal: closeModal, ask: ask, askPasscode: askPasscode,
    fieldHtml: fieldHtml, readForm: readForm, openForm: openForm, pageHeader: pageHeader, delta: delta, kpi: kpi,
    rangePicker: rangePicker, comboChart: comboChart, sparkline: sparkline, hbars: hbars, releaseObservers: releaseObservers,
  };
})(window);
