/* Prime Growth 360 — entity editors (modals). */
(function (root) {
  'use strict';
  var U = root.CRM.utils;
  var S = root.CRM.store;
  var ui = root.CRM.ui;
  var esc = ui.esc, money = ui.money;
  var doc = root.document;
  function render() { root.CRM.app.render(); }
  function go(hash) { root.CRM.app.go(hash); }

  var CUSTOMER_TYPES = ['Lead', 'Customer', 'Vendor', 'Partner'];
  var SOURCES = ['Walk-in', 'Referral', 'Website', 'WhatsApp', 'Instagram', 'Facebook', 'Google', 'IndiaMART', 'JustDial', 'Trade Fair', 'Cold Call', 'Other'];
  var ACT_TYPES = ['Call', 'WhatsApp', 'Meeting', 'Email', 'Visit', 'Note'];

  function needCustomer() {
    if (S.list('customers').length) return false;
    ui.toast('Add a contact first');
    editCustomer(null);
    return true;
  }

  function editCustomer(id, after) {
    var c = id ? S.get('customers', id) : null;
    ui.openForm({
      title: c ? 'Edit contact' : 'Add contact',
      values: c || { type: 'Lead', source: 'Walk-in' },
      fields: [
        { name: 'name', label: 'Full name', required: true },
        { name: 'company', label: 'Company / business' },
        { name: 'phone', label: 'Mobile', type: 'tel', autocomplete: 'off' },
        { name: 'email', label: 'Email', type: 'email', autocomplete: 'off' },
        { name: 'type', label: 'Type', type: 'select', options: CUSTOMER_TYPES },
        { name: 'source', label: 'Lead source', type: 'select', options: SOURCES },
        { name: 'city', label: 'City' },
        { name: 'gstin', label: 'GSTIN' },
        { name: 'address', label: 'Address', type: 'textarea', rows: 2, full: true },
        { name: 'tags', label: 'Tags', placeholder: 'e.g. wholesale, priority', full: true },
        { name: 'notes', label: 'Notes', type: 'textarea', full: true },
      ],
      onSubmit: function (data) {
        data.gstin = String(data.gstin || '').toUpperCase();
        var rec = S.upsert('customers', Object.assign({ id: id }, data));
        ui.toast(c ? 'Contact updated' : 'Contact added', 'good');
        if (after) setTimeout(function () { after(rec); }, 0);
      },
      onDelete: c ? function () { S.remove('customers', id); ui.toast('Contact deleted'); go('#/customers'); } : null,
    });
  }

  /** Called whenever a deal enters a Won stage: date it, promote the contact, start onboarding. */
  function dealWon(dealId) {
    var d = S.get('deals', dealId);
    if (!d) return;
    if (!d.wonAt) S.upsert('deals', { id: d.id, wonAt: U.todayISO() });
    var c = d.customerId && S.get('customers', d.customerId);
    if (!c) return;
    if (c.type === 'Lead') S.upsert('customers', { id: c.id, type: 'Customer' });
    var active = S.list('onboardings').some(function (o) { return o.customerId === c.id && o.status !== 'Completed'; });
    if (!active) {
      startOnboarding(c.id, d.id, true);
      ui.toast('Deal won. Onboarding started for ' + c.name, 'good');
    } else {
      ui.toast('Deal won', 'good');
    }
  }

  function editDeal(id, defaults) {
    var d = id ? S.get('deals', id) : null;
    var stages = S.settings().stages;
    var prev = d ? d.stage : '';
    ui.openForm({
      title: d ? 'Edit deal' : 'New deal',
      values: d || Object.assign({ stage: stages[0], expectedClose: U.addDays(U.todayISO(), 14) }, defaults),
      fields: [
        { name: 'title', label: 'Deal title', required: true, full: true },
        { name: 'customerId', label: 'Contact', type: 'select', options: ui.customerOptions(true) },
        { name: 'value', label: 'Value (' + S.settings().currency + ')', type: 'number', min: 0 },
        { name: 'stage', label: 'Stage', type: 'select', options: d && stages.indexOf(d.stage) === -1 ? stages.concat([d.stage]) : stages },
        { name: 'expectedClose', label: 'Expected close', type: 'date' },
        { name: 'notes', label: 'Notes', type: 'textarea', full: true },
      ],
      onSubmit: function (data) {
        var rec = S.upsert('deals', Object.assign({ id: id }, data));
        if (ui.isWon(rec.stage) && !ui.isWon(prev)) dealWon(rec.id);
        else ui.toast(d ? 'Deal updated' : 'Deal created', 'good');
      },
      onDelete: d ? function () { S.remove('deals', id); ui.toast('Deal deleted'); } : null,
    });
  }

  function editTask(id, defaults) {
    var t = id ? S.get('tasks', id) : null;
    ui.openForm({
      title: t ? 'Edit follow-up' : 'New follow-up',
      values: t || Object.assign({ due: U.todayISO(), priority: 'Medium' }, defaults),
      fields: [
        { name: 'title', label: 'What needs to be done?', required: true, full: true },
        { name: 'customerId', label: 'Contact', type: 'select', options: ui.customerOptions(true) },
        { name: 'due', label: 'Due date', type: 'date' },
        { name: 'priority', label: 'Priority', type: 'select', options: ['High', 'Medium', 'Low'] },
        { name: 'done', label: 'Completed', type: 'checkbox' },
        { name: 'notes', label: 'Notes', type: 'textarea', full: true },
      ],
      onSubmit: function (data) { S.upsert('tasks', Object.assign({ id: id }, data)); ui.toast(t ? 'Follow-up updated' : 'Follow-up added', 'good'); },
      onDelete: t ? function () { S.remove('tasks', id); ui.toast('Follow-up deleted'); } : null,
    });
  }

  function editProduct(id) {
    var p = id ? S.get('products', id) : null;
    ui.openForm({
      title: p ? 'Edit product / service' : 'Add product / service',
      values: p || { unit: 'pcs' },
      fields: [
        { name: 'name', label: 'Name', required: true, full: true },
        { name: 'sku', label: 'SKU / code' },
        { name: 'hsn', label: 'HSN / SAC' },
        { name: 'price', label: 'Price (' + S.settings().currency + ')', type: 'number', min: 0, required: true },
        { name: 'unit', label: 'Unit', placeholder: 'pcs, kg, hour…' },
        { name: 'stock', label: 'Stock (blank for services)', type: 'number' },
        { name: 'description', label: 'Description', type: 'textarea', full: true },
      ],
      onSubmit: function (data) { S.upsert('products', Object.assign({ id: id }, data)); ui.toast(p ? 'Product updated' : 'Product added', 'good'); },
      onDelete: p ? function () { S.remove('products', id); ui.toast('Product deleted'); } : null,
    });
  }

  function logActivity(customerId) {
    if (needCustomer()) return;
    ui.openForm({
      title: 'Log interaction',
      values: { customerId: customerId || '', type: 'Call', date: U.todayISO() },
      fields: [
        { name: 'customerId', label: 'Contact', type: 'select', options: ui.customerOptions(false), required: true },
        { name: 'type', label: 'Type', type: 'select', options: ACT_TYPES },
        { name: 'date', label: 'Date', type: 'date' },
        { name: 'note', label: 'What happened?', type: 'textarea', required: true, full: true },
      ],
      onSubmit: function (data) { S.upsert('activities', data); ui.toast('Interaction logged', 'good'); },
    });
  }

  /* ---------- payments ---------- */

  function openInvoicesFor(customerId, keepId) {
    var pays = S.list('payments');
    return S.list('invoices').filter(function (i) {
      if (i.customerId !== customerId || !U.isSale(i)) return false;
      return i.id === keepId || U.invoiceState(i, pays).balance > 0;
    }).sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
  }

  /** Record or edit a payment. defaults may hold customerId / invoiceId. */
  function editPayment(id, defaults) {
    if (needCustomer()) return;
    var p = id ? S.get('payments', id) : null;
    var vals = p || Object.assign({ date: U.todayISO(), mode: 'UPI' }, defaults);
    if (!p && vals.invoiceId) {
      var inv0 = S.get('invoices', vals.invoiceId);
      if (inv0) { vals.customerId = inv0.customerId; vals.amount = U.invoiceState(inv0, S.list('payments')).balance || ''; }
    }
    var custs = ui.customerOptions(false);
    if (!vals.customerId) vals.customerId = custs[0].value;

    ui.openForm({
      title: p ? 'Edit payment' : 'Record payment received',
      values: vals,
      fields: [
        { name: 'date', label: 'Payment date', type: 'date', required: true },
        { name: 'customerId', label: 'Received from', type: 'select', options: custs, required: true },
        { name: 'invoiceId', label: 'Against invoice', type: 'select', options: [{ value: '', label: '— Advance / on account —' }], full: true },
        { name: 'amount', label: 'Amount (' + S.settings().currency + ')', type: 'number', min: 0, required: true },
        { name: 'mode', label: 'Mode', type: 'select', options: S.PAYMENT_MODES },
        { name: 'reference', label: 'UTR / cheque / reference no.', full: true },
        { name: 'note', label: 'Note', type: 'textarea', rows: 2, full: true },
      ],
      afterOpen: function (form) {
        var hint = doc.createElement('small');
        hint.className = 'pay-hint';
        form.elements.amount.parentNode.appendChild(hint);
        var auto = '';
        function fillInvoices() {
          var cur = form.elements.invoiceId.value || vals.invoiceId || '';
          var list = openInvoicesFor(form.elements.customerId.value, p ? p.invoiceId : cur);
          var pays = S.list('payments').filter(function (x) { return !p || x.id !== p.id; });
          form.elements.invoiceId.innerHTML = '<option value="">— Advance / on account —</option>' + list.map(function (i) {
            var st = U.invoiceState(i, pays);
            return '<option value="' + esc(i.id) + '" data-bal="' + st.balance + '"' + (i.id === cur ? ' selected' : '') + '>' + esc(i.number + ' · ' + U.formatDate(i.date) + ' · balance ' + money(st.balance)) + '</option>';
          }).join('');
          updateHint();
        }
        function updateHint() {
          var opt = form.elements.invoiceId.selectedOptions[0];
          var bal = opt && opt.getAttribute('data-bal');
          if (bal != null && bal !== '') {
            if (!form.elements.amount.value || form.elements.amount.value === auto) { form.elements.amount.value = bal; auto = bal; }
            var over = Number(form.elements.amount.value) - Number(bal);
            hint.textContent = over > 0.005 ? 'More than the balance of ' + money(bal) + '. The extra stays as advance.' : 'Balance on this invoice: ' + money(bal);
          } else hint.textContent = 'Not linked to an invoice. Counts as advance.';
        }
        form.elements.customerId.addEventListener('change', function () { vals.invoiceId = ''; form.elements.invoiceId.value = ''; fillInvoices(); });
        form.elements.invoiceId.addEventListener('change', updateHint);
        form.elements.amount.addEventListener('input', updateHint);
        fillInvoices();
      },
      onSubmit: function (data) {
        if (!(Number(data.amount) > 0)) { ui.toast('Enter an amount above zero', 'bad'); return false; }
        data.amount = U.round2(data.amount);
        if (!p) data.receiptNo = U.nextInvoiceNumber(S.list('payments').map(function (x) { return x.receiptNo; }).filter(Boolean), S.settings().receiptPrefix || 'RCPT-');
        var rec = S.upsert('payments', Object.assign({ id: id }, data));
        var c = S.get('customers', rec.customerId);
        if (c && c.type === 'Lead') S.upsert('customers', { id: c.id, type: 'Customer' });
        ui.toast((p ? 'Payment updated: ' : 'Payment recorded: ') + money(rec.amount), 'good');
      },
      onDelete: p ? function () { S.remove('payments', id); ui.toast('Payment deleted'); } : null,
    });
  }

  /* ---------- onboarding ---------- */

  function startOnboarding(customerId, dealId, silent) {
    var s = S.settings();
    if (silent) {
      var o = U.newOnboarding(s.onboardingStages, U.todayISO(), s.onboardingDays);
      return S.upsert('onboardings', Object.assign(o, { customerId: customerId, dealId: dealId || '', owner: s.ownerName || 'You' }));
    }
    if (needCustomer()) return null;
    ui.openForm({
      title: 'Start onboarding',
      intro: '<p class="full muted">Stages come from Settings: ' + esc(s.onboardingStages.join(' → ')) + '</p>',
      values: { customerId: customerId || '', startDate: U.todayISO(), days: s.onboardingDays, owner: s.ownerName || '' },
      fields: [
        { name: 'customerId', label: 'Customer', type: 'select', options: ui.customerOptions(false), required: true, full: true },
        { name: 'startDate', label: 'Start date', type: 'date', required: true },
        { name: 'days', label: 'Target days per stage', type: 'number', min: 1 },
        { name: 'owner', label: 'Owner', full: true },
      ],
      onSubmit: function (data) {
        var o2 = U.newOnboarding(s.onboardingStages, data.startDate, Number(data.days) || s.onboardingDays);
        var rec = S.upsert('onboardings', Object.assign(o2, { customerId: data.customerId, owner: data.owner }));
        ui.toast('Onboarding started', 'good');
        setTimeout(function () { go('#/onboarding/' + rec.id); }, 0);
      },
    });
    return null;
  }

  /** Full editor: overall dates plus every stage's status and dates. */
  function editOnboarding(id) {
    var o = S.get('onboardings', id);
    if (!o) return;
    var c = S.get('customers', o.customerId) || {};
    var rows = o.stages.map(function (sg, i) {
      return '<tr data-i="' + i + '"><td><input data-k="name" value="' + esc(sg.name) + '" aria-label="Stage name"></td>' +
        '<td><select data-k="status" aria-label="Status">' + U.STAGE_STATES.map(function (x) { return '<option' + (x === sg.status ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></td>' +
        '<td><input type="date" data-k="start" value="' + esc(sg.start) + '" aria-label="Start"></td>' +
        '<td><input type="date" data-k="end" value="' + esc(sg.end) + '" aria-label="End"></td>' +
        '<td><input type="date" data-k="target" value="' + esc(sg.target) + '" aria-label="Target"></td>' +
        '<td><input data-k="note" value="' + esc(sg.note || '') + '" aria-label="Note" placeholder="Note"></td></tr>';
    }).join('');
    var html = '<form id="ob-form" class="form-grid">' +
      ui.fieldHtml({ name: 'startDate', label: 'Start date', type: 'date' }, o.startDate) +
      ui.fieldHtml({ name: 'targetEnd', label: 'Target end date', type: 'date' }, o.targetEnd) +
      ui.fieldHtml({ name: 'endDate', label: 'Actual end date', type: 'date' }, o.endDate) +
      ui.fieldHtml({ name: 'status', label: 'Status', type: 'select', options: ['Active', 'On hold', 'Completed'] }, o.status) +
      ui.fieldHtml({ name: 'owner', label: 'Owner', full: true }, o.owner) +
      '<div class="full scroll"><table class="table stage-table"><thead><tr><th>Stage</th><th>Status</th><th>Start</th><th>End</th><th>Target</th><th>Note</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      ui.fieldHtml({ name: 'notes', label: 'Notes', type: 'textarea', rows: 2, full: true }, o.notes) +
      '<div class="form-actions full"><button type="button" class="btn btn-ghost-danger" id="ob-delete">' + ui.icon('trash') + 'Delete</button><span class="spacer"></span>' +
      '<button type="button" class="btn" data-action="close-modal">Cancel</button><button class="btn btn-primary" type="submit">Save</button></div></form>';
    ui.openModal('Onboarding · ' + (c.name || ''), html, { wide: true });
    var form = doc.getElementById('ob-form');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var stages = Array.prototype.map.call(form.querySelectorAll('tbody tr'), function (tr) {
        var g = function (k) { return tr.querySelector('[data-k="' + k + '"]').value.trim(); };
        return { name: g('name') || 'Stage', status: g('status'), start: g('start'), end: g('end'), target: g('target'), note: g('note') };
      });
      var status = form.elements.status.value;
      var allDone = stages.every(function (x) { return x.status === 'Done'; });
      if (allDone) status = 'Completed';
      S.upsert('onboardings', {
        id: id, stages: stages, status: status, startDate: form.elements.startDate.value, targetEnd: form.elements.targetEnd.value,
        endDate: status === 'Completed' ? (form.elements.endDate.value || U.todayISO()) : form.elements.endDate.value,
        owner: form.elements.owner.value.trim(), notes: form.elements.notes.value.trim(),
      });
      ui.closeModal();
      ui.toast('Onboarding saved', 'good');
      render();
    });
    doc.getElementById('ob-delete').addEventListener('click', function () {
      ui.ask('Delete this onboarding record?', { danger: true, ok: 'Delete' }).then(function (yes) {
        if (!yes) return;
        S.remove('onboardings', id); ui.closeModal(); go('#/onboarding');
      });
    });
  }

  /** Advance to the next stage (or a given index). */
  function moveOnboarding(id, to) {
    var o = S.get('onboardings', id);
    if (!o) return;
    var pr = U.onboardingProgress(o);
    var target = to == null ? pr.index + 1 : to;
    var next = U.moveOnboarding(o, target);
    S.upsert('onboardings', next);
    var p2 = U.onboardingProgress(next);
    ui.toast(p2.complete ? 'Onboarding completed' : 'Now at: ' + p2.current, 'good');
    render();
  }

  /* ---------- invoices ---------- */

  var INVOICE_STATUS = [
    { value: 'Draft', label: 'Draft' }, { value: 'Quotation', label: 'Quotation' },
    { value: 'Sent', label: 'Issued (counts as sale)' }, { value: 'Cancelled', label: 'Cancelled' },
  ];

  function editInvoice(id, defaults) {
    var s = S.settings();
    var inv = id ? JSON.parse(JSON.stringify(S.get('invoices', id))) : Object.assign({
      number: U.nextInvoiceNumber(S.list('invoices').map(function (i) { return i.number; }), s.invoicePrefix),
      date: U.todayISO(), dueDate: U.addDays(U.todayISO(), 15), taxRate: s.taxRate, discount: 0, status: 'Sent',
      items: [{ desc: '', qty: 1, rate: 0 }], notes: s.invoiceTerms,
    }, defaults);
    if (needCustomer()) return;
    if (inv.status === 'Paid' || inv.status === 'Overdue') inv.status = 'Sent';
    var products = S.list('products');

    var html = '<form id="inv-form" class="form-grid">' +
      ui.fieldHtml({ name: 'number', label: 'Invoice / quote no.', required: true }, inv.number) +
      ui.fieldHtml({ name: 'customerId', label: 'Bill to', type: 'select', options: ui.customerOptions(false), required: true }, inv.customerId) +
      ui.fieldHtml({ name: 'date', label: 'Date', type: 'date' }, inv.date) +
      ui.fieldHtml({ name: 'dueDate', label: 'Due date', type: 'date' }, inv.dueDate) +
      ui.fieldHtml({ name: 'status', label: 'Type', type: 'select', options: INVOICE_STATUS }, inv.status) +
      ui.fieldHtml({ name: 'taxRate', label: 'GST / tax %', type: 'number', min: 0 }, inv.taxRate) +
      '<div class="full scroll"><table class="items-table"><thead><tr><th>Item / description</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Amount</th><th></th></tr></thead><tbody id="inv-items"></tbody></table></div>' +
      '<div class="full items-actions"><button type="button" class="btn btn-sm" id="add-line">' + ui.icon('plus') + 'Add line</button>' +
      (products.length ? '<select id="add-product" class="select-sm" aria-label="Add from products"><option value="">Add from products…</option>' + products.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.name) + ' — ' + esc(money(p.price)) + '</option>'; }).join('') + '</select>' : '') +
      '</div>' +
      ui.fieldHtml({ name: 'discount', label: 'Discount (' + s.currency + ')', type: 'number', min: 0 }, inv.discount) +
      '<div class="field totals-box" id="inv-totals"></div>' +
      ui.fieldHtml({ name: 'notes', label: 'Notes / terms', type: 'textarea', full: true }, inv.notes) +
      '<div class="form-actions full">' + (id ? '<button type="button" class="btn btn-ghost-danger" id="inv-delete">' + ui.icon('trash') + 'Delete</button>' : '') +
      '<span class="spacer"></span><button type="button" class="btn" data-action="close-modal">Cancel</button><button type="submit" class="btn btn-primary">Save</button></div></form>';

    ui.openModal(id ? 'Edit ' + inv.number : 'New invoice / quotation', html, { wide: true });
    var form = doc.getElementById('inv-form');
    var tbody = doc.getElementById('inv-items');

    function drawItems() {
      tbody.innerHTML = inv.items.map(function (it, i) {
        return '<tr data-i="' + i + '"><td><input data-k="desc" value="' + esc(it.desc) + '" placeholder="Item name" aria-label="Item"></td>' +
          '<td class="num"><input data-k="qty" type="number" inputmode="decimal" step="any" min="0" value="' + esc(it.qty) + '" aria-label="Quantity"></td>' +
          '<td class="num"><input data-k="rate" type="number" inputmode="decimal" step="any" min="0" value="' + esc(it.rate) + '" aria-label="Rate"></td>' +
          '<td class="num amt">' + esc(money((Number(it.qty) || 0) * (Number(it.rate) || 0))) + '</td>' +
          '<td><button type="button" class="icon-btn" data-remove="' + i + '" aria-label="Remove line">' + ui.icon('x') + '</button></td></tr>';
      }).join('');
      drawTotals();
    }
    function drawTotals() {
      var t = U.invoiceTotals(inv.items, form.elements.taxRate.value, form.elements.discount.value);
      doc.getElementById('inv-totals').innerHTML =
        '<div><span>Subtotal</span><b>' + esc(money(t.subtotal)) + '</b></div>' +
        (t.discount ? '<div><span>Discount</span><b>− ' + esc(money(t.discount)) + '</b></div>' : '') +
        '<div><span>Tax (' + (Number(form.elements.taxRate.value) || 0) + '%)</span><b>' + esc(money(t.tax)) + '</b></div>' +
        '<div class="grand"><span>Total</span><b>' + esc(money(t.total)) + '</b></div>';
    }
    tbody.addEventListener('input', function (e) {
      var tr = e.target.closest('tr');
      var k = e.target.getAttribute('data-k');
      if (!tr || !k) return;
      var it = inv.items[+tr.getAttribute('data-i')];
      it[k] = e.target.value;
      tr.querySelector('.amt').textContent = money((Number(it.qty) || 0) * (Number(it.rate) || 0));
      drawTotals();
    });
    tbody.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-remove]');
      if (!btn) return;
      inv.items.splice(+btn.getAttribute('data-remove'), 1);
      if (!inv.items.length) inv.items.push({ desc: '', qty: 1, rate: 0 });
      drawItems();
    });
    doc.getElementById('add-line').addEventListener('click', function () { inv.items.push({ desc: '', qty: 1, rate: 0 }); drawItems(); });
    var ap = doc.getElementById('add-product');
    if (ap) ap.addEventListener('change', function () {
      var p = S.get('products', ap.value);
      if (p) {
        var blank = inv.items.length === 1 && !inv.items[0].desc && !Number(inv.items[0].rate);
        var line = { desc: p.name + (p.hsn ? ' (HSN ' + p.hsn + ')' : ''), qty: 1, rate: p.price };
        if (blank) inv.items[0] = line; else inv.items.push(line);
        drawItems();
      }
      ap.value = '';
    });
    form.elements.taxRate.addEventListener('input', drawTotals);
    form.elements.discount.addEventListener('input', drawTotals);
    if (id) doc.getElementById('inv-delete').addEventListener('click', function () {
      ui.ask('Delete ' + inv.number + '? Payments recorded against it are kept as advance.', { danger: true, ok: 'Delete' }).then(function (yes) {
        if (!yes) return;
        S.remove('invoices', id); ui.closeModal(); ui.toast('Invoice deleted'); go('#/invoices');
      });
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!form.elements.number.value.trim()) { ui.toast('Invoice number is required', 'bad'); return; }
      var items = inv.items
        .filter(function (it) { return String(it.desc).trim() || Number(it.rate); })
        .map(function (it) { return { desc: String(it.desc).trim(), qty: Number(it.qty) || 0, rate: Number(it.rate) || 0 }; });
      if (!items.length) { ui.toast('Add at least one line item', 'bad'); return; }
      var rec = S.upsert('invoices', {
        id: id, number: form.elements.number.value.trim(), customerId: form.elements.customerId.value,
        date: form.elements.date.value, dueDate: form.elements.dueDate.value, status: form.elements.status.value,
        taxRate: Number(form.elements.taxRate.value) || 0, discount: Number(form.elements.discount.value) || 0,
        notes: form.elements.notes.value.trim(), items: items,
      });
      ui.closeModal();
      ui.toast('Saved ' + rec.number, 'good');
      go('#/invoices/' + rec.id);
    });
    drawItems();
  }

  root.CRM.forms = {
    CUSTOMER_TYPES: CUSTOMER_TYPES, editCustomer: editCustomer, editDeal: editDeal, dealWon: dealWon, editTask: editTask,
    editProduct: editProduct, logActivity: logActivity, editPayment: editPayment, startOnboarding: startOnboarding,
    editOnboarding: editOnboarding, moveOnboarding: moveOnboarding, editInvoice: editInvoice,
  };
})(window);
