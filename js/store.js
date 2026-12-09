/* Prime Growth 360 — data layer.
 * Holds the unlocked data in memory only. Every change is handed to a persist
 * function (set by the app) that encrypts it before writing to storage. */
(function (root) {
  'use strict';
  var U = root.CRM.utils;

  /* Pipeline stage presets so the same CRM fits any kind of business. */
  var INDUSTRY_PRESETS = {
    General: ['New Lead', 'Contacted', 'Proposal Sent', 'Negotiation', 'Won', 'Lost'],
    'Retail / Shop': ['Enquiry', 'Visited Store', 'Quotation', 'Follow-up', 'Won', 'Lost'],
    'Manufacturing': ['RFQ Received', 'Sample Sent', 'Quotation', 'Negotiation', 'Purchase Order', 'Won', 'Lost'],
    'Services / Agency': ['Lead', 'Discovery Call', 'Proposal', 'Negotiation', 'Won', 'Lost'],
    'Healthcare / Clinic': ['Enquiry', 'Appointment Booked', 'Consulted', 'Treatment Plan', 'Won', 'Lost'],
    'Education / Coaching': ['Enquiry', 'Demo Class', 'Counselling', 'Fee Discussion', 'Won', 'Lost'],
    'Real Estate': ['Lead', 'Site Visit', 'Shortlisted', 'Negotiation', 'Booking', 'Won', 'Lost'],
    'Trading / Wholesale': ['Enquiry', 'Price Shared', 'Sample / Trial', 'Negotiation', 'Won', 'Lost'],
  };

  /* Onboarding stage presets: what happens after a customer says yes. */
  var ONBOARDING_PRESETS = {
    General: ['Welcome Call', 'Documents / KYC', 'Advance Payment', 'Kickoff / Setup', 'Training', 'Go-Live', 'Review & Handover'],
    'Retail / Shop': ['Order Confirmed', 'Advance Payment', 'Dispatch', 'Delivered', 'Feedback Call'],
    'Manufacturing': ['PO Received', 'Advance Payment', 'Production', 'Quality Check', 'Dispatch', 'Installation', 'Sign-off'],
    'Services / Agency': ['Welcome Call', 'Contract Signed', 'Advance Payment', 'Discovery Workshop', 'First Delivery', 'Review', 'Monthly Rhythm'],
    'Healthcare / Clinic': ['Registration', 'Reports Collected', 'Treatment Started', 'Follow-up Visit', 'Recovery Check'],
    'Education / Coaching': ['Admission Form', 'Fee Paid', 'Orientation', 'Batch Started', 'First Assessment'],
    'Real Estate': ['Booking Amount', 'Agreement', 'Loan Processing', 'Registration', 'Possession'],
    'Trading / Wholesale': ['Order Confirmed', 'Credit Check', 'Advance Payment', 'Dispatch', 'Delivered', 'Payment Cleared'],
  };

  var PAYMENT_MODES = ['UPI', 'Cash', 'Bank Transfer', 'Cheque', 'Card', 'Other'];

  var DEFAULT_SETTINGS = {
    businessName: 'My Business',
    ownerName: '',
    industry: 'General',
    phone: '',
    email: '',
    address: '',
    gstin: '',
    currency: 'INR',
    countryCode: '91',
    taxRate: 18,
    invoicePrefix: 'INV-',
    receiptPrefix: 'RCPT-',
    stages: INDUSTRY_PRESETS.General.slice(),
    onboardingStages: ONBOARDING_PRESETS.General.slice(),
    onboardingDays: 3,
    invoiceTerms: 'Payment due within 15 days. Thank you for your business!',
    atRiskDays: 60,
    lostDays: 180,
    autoLockMin: 5,
    sheetsUrl: '',
    sheetId: '',
    sheetsToken: '',
    sheetsAuto: false,
    lastSync: '',
  };

  var COLLECTIONS = ['customers', 'deals', 'tasks', 'invoices', 'products', 'activities', 'payments', 'onboardings'];
  var DATA_VERSION = 2;

  function emptyDB() {
    var db = { version: DATA_VERSION, settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)) };
    COLLECTIONS.forEach(function (c) { db[c] = []; });
    return db;
  }

  /** Fill gaps and upgrade data saved by older versions. */
  function normalize(data) {
    var base = emptyDB();
    if (!data || typeof data !== 'object') return base;
    base.settings = Object.assign(base.settings, data.settings || {});
    if (!Array.isArray(base.settings.stages) || !base.settings.stages.length) base.settings.stages = DEFAULT_SETTINGS.stages.slice();
    if (!Array.isArray(base.settings.onboardingStages) || !base.settings.onboardingStages.length) {
      base.settings.onboardingStages = (ONBOARDING_PRESETS[base.settings.industry] || ONBOARDING_PRESETS.General).slice();
    }
    COLLECTIONS.forEach(function (c) { base[c] = Array.isArray(data[c]) ? data[c] : []; });

    if ((data.version || 1) < 2) {
      // v1 marked invoices "Paid" without recording money. Turn each into a real payment entry.
      base.invoices.forEach(function (inv) {
        if (inv.status === 'Paid') {
          var total = U.invoiceTotals(inv.items, inv.taxRate, inv.discount).total;
          if (!base.payments.some(function (p) { return p.invoiceId === inv.id; }) && total > 0) {
            base.payments.push({ id: U.uid(), createdAt: inv.updatedAt || inv.createdAt, updatedAt: inv.updatedAt || inv.createdAt, date: String(inv.paidOn || inv.date || U.todayISO()).slice(0, 10), customerId: inv.customerId, invoiceId: inv.id, amount: total, mode: 'Other', reference: '', note: 'Recorded before payment tracking' });
          }
          inv.status = 'Sent';
        }
      });
    }
    base.version = DATA_VERSION;
    return base;
  }

  var db = null;
  var persist = function () {};
  var listeners = [];

  function save() {
    persist(db);
    listeners.forEach(function (fn) { fn(); });
  }

  var store = {
    INDUSTRY_PRESETS: INDUSTRY_PRESETS,
    ONBOARDING_PRESETS: ONBOARDING_PRESETS,
    PAYMENT_MODES: PAYMENT_MODES,
    COLLECTIONS: COLLECTIONS,
    normalize: normalize,
    emptyDB: emptyDB,

    /** Load unlocked data into memory. */
    init: function (data) { db = normalize(data); },
    /** Drop all data from memory (used when locking). */
    clear: function () { db = null; },
    ready: function () { return !!db; },
    setPersist: function (fn) { persist = fn || function () {}; },
    onChange: function (fn) { listeners.push(fn); },
    snapshot: function () { return JSON.parse(JSON.stringify(db)); },

    settings: function () { return db.settings; },
    updateSettings: function (patch) { Object.assign(db.settings, patch); save(); },

    list: function (coll) { return db[coll].slice(); },
    get: function (coll, id) { return db[coll].find(function (x) { return x.id === id; }) || null; },
    upsert: function (coll, obj) {
      var now = new Date().toISOString();
      if (obj.id) {
        var idx = db[coll].findIndex(function (x) { return x.id === obj.id; });
        if (idx >= 0) {
          db[coll][idx] = Object.assign({}, db[coll][idx], obj, { updatedAt: now });
          save();
          return db[coll][idx];
        }
      }
      var rec = Object.assign({ createdAt: now }, obj, { updatedAt: now });
      if (!rec.id) rec.id = U.uid();
      db[coll].push(rec);
      save();
      return rec;
    },
    remove: function (coll, id) {
      db[coll] = db[coll].filter(function (x) { return x.id !== id; });
      if (coll === 'customers') {
        db.activities = db.activities.filter(function (a) { return a.customerId !== id; });
        db.onboardings = db.onboardings.filter(function (o) { return o.customerId !== id; });
      }
      if (coll === 'invoices') {
        // Money received stays on record; it just no longer points at the deleted invoice.
        db.payments.forEach(function (p) { if (p.invoiceId === id) p.invoiceId = ''; });
      }
      save();
    },
    bulkInsert: function (coll, rows) {
      var now = new Date().toISOString();
      rows.forEach(function (r) { db[coll].push(Object.assign({ id: U.uid(), createdAt: now, updatedAt: now }, r)); });
      save();
    },

    customerName: function (id) {
      var c = id && store.get('customers', id);
      return c ? (c.company ? c.name + ' (' + c.company + ')' : c.name) : '—';
    },

    /** Replace everything with imported data (already decrypted / parsed). */
    replaceAll: function (data) {
      if (!data || typeof data !== 'object' || !data.settings) throw new Error('This file is not a Prime Growth 360 backup.');
      db = normalize(data);
      save();
    },
    reset: function () { db = emptyDB(); save(); },
    isEmpty: function () { return COLLECTIONS.every(function (c) { return db[c].length === 0; }); },

    /* ---------- demo data: a realistic three-month picture ---------- */
    seedDemo: function () {
      var t = U.todayISO();
      var s = db.settings;
      var st = s.stages;
      var won = st.filter(function (x) { return /won/i.test(x); })[0] || st[st.length - 2];
      var d = function (n) { return U.addDays(t, n); };
      var add = function (coll, o) { return store.upsert(coll, o); };
      var silent = persist; persist = function () {};

      var C = {};
      [
        ['rahul', 'Rahul Sharma', 'Sharma Traders', '9876543210', 'Ahmedabad', 'Customer', 'Referral', 'wholesale, priority', -130],
        ['neha', 'Neha Gupta', 'Gupta Electronics', '9811122233', 'Delhi', 'Customer', 'IndiaMART', 'electronics', -110],
        ['rohan', 'Rohan Desai', 'Desai Logistics', '9822012345', 'Mumbai', 'Customer', 'Google', 'logistics, priority', -95],
        ['amit', 'Amit Verma', 'Verma Clinic', '9123456780', 'Pune', 'Customer', 'Walk-in', 'healthcare', -60],
        ['vikram', 'Vikram Singh', 'Singh Steel Works', '9988776655', 'Ludhiana', 'Customer', 'Trade Fair', 'steel', -170],
        ['farah', 'Farah Khan', 'Khan Interiors', '9090901234', 'Hyderabad', 'Customer', 'Instagram', 'interiors', -230],
        ['arjun', 'Arjun Mehta', 'Mehta Pharma', '9765432109', 'Vadodara', 'Customer', 'Cold Call', 'pharma', -40],
        ['kavita', 'Kavita Joshi', 'Joshi Boutique', '9898123456', 'Jaipur', 'Customer', 'Instagram', 'retail', -20],
        ['deepak', 'Deepak Nair', 'Nair Foods', '9447001122', 'Kochi', 'Customer', 'Referral', 'food, priority', -25],
        ['meera', 'Meera Reddy', 'Reddy Academy', '9000012345', 'Bengaluru', 'Customer', 'Website', 'education', -10],
        ['priya', 'Priya Patel', 'Patel Textiles', '9898989898', 'Surat', 'Lead', 'Website', 'textile', -6],
        ['sneha', 'Sneha Iyer', '', '9001122334', 'Chennai', 'Lead', 'Instagram', 'retail', -3],
      ].forEach(function (r) {
        C[r[0]] = add('customers', { name: r[1], company: r[2], phone: r[3], email: r[1].split(' ')[0].toLowerCase() + '@' + (r[2] || 'gmail').toLowerCase().replace(/[^a-z]/g, '') + '.in', city: r[4], type: r[5], source: r[6], tags: r[7], createdAt: d(r[8]) + 'T10:00:00.000Z' });
      });

      var p1 = add('products', { name: 'Consulting (per hour)', sku: 'SRV-001', hsn: '998311', price: 1500, unit: 'hour', stock: '' });
      var p2 = add('products', { name: 'Premium Cotton Fabric', sku: 'FAB-210', hsn: '5208', price: 320, unit: 'metre', stock: 480 });
      var p3 = add('products', { name: 'Annual Maintenance Contract', sku: 'AMC-01', hsn: '998713', price: 12000, unit: 'year', stock: '' });
      var p4 = add('products', { name: 'Setup & Installation', sku: 'SRV-010', hsn: '998732', price: 8500, unit: 'job', stock: '' });
      var p5 = add('products', { name: 'Steel Rack (Heavy)', sku: 'RCK-90', hsn: '9403', price: 6200, unit: 'pcs', stock: 4 });
      var P = [p1, p2, p3, p4, p5];

      var n = 0;
      var modes = ['UPI', 'Bank Transfer', 'UPI', 'Cash', 'Cheque', 'UPI', 'Card'];
      function inv(c, ago, lines, dueIn, pays) {
        n++;
        var rec = add('invoices', {
          number: s.invoicePrefix + String(n).padStart(4, '0'), customerId: C[c].id, date: d(ago), dueDate: d(ago + (dueIn == null ? 15 : dueIn)),
          taxRate: s.taxRate, discount: 0, status: 'Sent', notes: s.invoiceTerms,
          items: lines.map(function (l) { return { desc: P[l[0]].name, qty: l[1], rate: P[l[0]].price }; }),
        });
        var total = U.invoiceTotals(rec.items, rec.taxRate, rec.discount).total;
        (pays || []).forEach(function (p, i) {
          var day = ago + p[0];
          if (day > 0) day = -((n + i) % 4);
          add('payments', { date: d(day), customerId: C[c].id, invoiceId: rec.id, amount: U.round2(total * p[1]), mode: p[2] || modes[(n + i) % modes.length], reference: 'TXN' + (482100 + n * 7 + i), note: '' });
        });
        return rec;
      }
      var full = [[4, 1]];
      // Loyal wholesale buyer: six orders, the latest part-paid.
      inv('rahul', -118, [[1, 180]], 15, full); inv('rahul', -92, [[1, 240]], 15, [[6, 1]]); inv('rahul', -68, [[1, 150], [4, 1]], 15, [[3, 1]]);
      inv('rahul', -44, [[1, 300]], 15, [[9, 1]]); inv('rahul', -19, [[1, 210]], 15, [[5, 1]]); inv('rahul', -3, [[1, 260]], 15, [[2, 0.5, 'UPI']]);
      // Repeat buyers.
      inv('neha', -97, [[4, 2], [2, 1]], 15, [[2, 1]]); inv('neha', -61, [[3, 1]], 15, [[10, 1]]); inv('neha', -26, [[4, 1], [0, 6]], 15, [[4, 1]]);
      inv('rohan', -82, [[0, 12]], 15, [[7, 1]]); inv('rohan', -53, [[0, 16]], 15, [[5, 1]]); inv('rohan', -31, [[0, 10], [2, 1]], 15, [[8, 1]]); inv('rohan', -9, [[0, 14]], 15, [[6, 1, 'Bank Transfer']]);
      inv('amit', -47, [[0, 10]], 15, [[12, 1]]); inv('amit', -6, [[3, 1], [4, 1]], 15, []);
      // Quiet customers: at risk and lost.
      inv('vikram', -150, [[4, 6]], 30, [[20, 1]]);
      inv('farah', -215, [[3, 1]], 15, [[10, 1]]); inv('farah', -196, [[0, 8]], 15, [[6, 1]]);
      // New customers in onboarding.
      inv('arjun', -36, [[3, 1], [0, 4]], 30, []);
      inv('kavita', -14, [[1, 120]], 15, [[2, 0.4, 'UPI']]);
      inv('deepak', -8, [[3, 1], [0, 20]], 15, [[1, 0.3, 'Cheque'], [6, 0.2, 'UPI']]);
      inv('meera', -2, [[3, 1], [2, 1]], 15, [[2, 0.25, 'UPI']]);
      // Small counter receipts on account, so every week shows money coming in.
      [[-1, 4200, 'Cash', 'kavita'], [-4, 6500, 'UPI', 'rahul'], [-5, 3800, 'UPI', 'neha'], [-11, 9200, 'Bank Transfer', 'rohan'], [-15, 2600, 'Cash', 'amit'], [-17, 5400, 'UPI', 'kavita'], [-21, 7100, 'Card', 'neha'], [-27, 4800, 'UPI', 'rahul']].forEach(function (r, i) {
        add('payments', { date: d(r[0]), customerId: C[r[3]].id, invoiceId: '', amount: r[1], mode: r[2], reference: 'ADV' + (7310 + i), note: 'On account' });
      });
      // A quotation that is not a sale yet.
      add('invoices', { number: 'QT-0001', customerId: C.priya.id, date: d(-4), dueDate: d(11), taxRate: s.taxRate, discount: 2000, status: 'Quotation', items: [{ desc: p2.name, qty: 500, rate: 320 }], notes: 'Valid for 15 days.' });

      add('deals', { title: 'Bulk fabric order', customerId: C.priya.id, value: 160000, stage: st[2] || st[0], expectedClose: d(10) });
      add('deals', { title: 'Boutique starter pack', customerId: C.sneha.id, value: 25000, stage: st[0], expectedClose: d(20) });
      add('deals', { title: 'AMC renewal', customerId: C.vikram.id, value: 12000, stage: st[1] || st[0], expectedClose: d(5) });
      add('deals', { title: 'Warehouse racks', customerId: C.rohan.id, value: 74000, stage: st[3] || st[0], expectedClose: d(-2) });
      add('deals', { title: 'Kitchen automation', customerId: C.deepak.id, value: 95000, stage: won, expectedClose: d(-9), wonAt: d(-9) });
      add('deals', { title: 'Campus Wi-Fi setup', customerId: C.meera.id, value: 32000, stage: won, expectedClose: d(-3), wonAt: d(-3) });
      add('deals', { title: 'Store fit-out', customerId: C.kavita.id, value: 48000, stage: won, expectedClose: d(-15), wonAt: d(-15) });
      add('deals', { title: 'Pharma cold room', customerId: C.arjun.id, value: 76000, stage: won, expectedClose: d(-37), wonAt: d(-37) });

      var names = s.onboardingStages;
      function ob(c, startAgo, upTo, extra) {
        var o = U.newOnboarding(names, d(startAgo), s.onboardingDays);
        o = U.moveOnboarding(o, upTo, d(startAgo));
        // Spread completed stage dates out realistically.
        var cursor = startAgo;
        o.stages.forEach(function (sg, i) {
          if (i < upTo) { sg.start = d(cursor); cursor = Math.min(cursor + 2 + (i % 3), 0); sg.end = d(cursor); }
          else if (i === upTo && sg.status !== 'Done') sg.start = d(cursor);
        });
        Object.assign(o, { customerId: C[c].id, owner: s.ownerName || 'You' }, extra || {});
        if (upTo >= names.length) { o.status = 'Completed'; o.endDate = d(cursor); }
        return add('onboardings', o);
      }
      ob('deepak', -9, 2);
      ob('meera', -3, 1);
      ob('kavita', -15, Math.min(4, names.length - 1));
      var ar = ob('arjun', -37, 1);
      ar.stages[1].status = 'Blocked'; ar.stages[1].note = 'Waiting for drug licence copy';
      ob('rohan', -82, names.length);

      add('tasks', { title: 'Call Priya about fabric samples', customerId: C.priya.id, due: t, priority: 'High', done: false });
      add('tasks', { title: 'Collect pending payment from Mehta Pharma', customerId: C.arjun.id, due: d(-1), priority: 'High', done: false });
      add('tasks', { title: 'Send AMC renewal quotation', customerId: C.vikram.id, due: d(2), priority: 'Medium', done: false });
      add('tasks', { title: 'Training session for Nair Foods staff', customerId: C.deepak.id, due: d(1), priority: 'Medium', done: false });
      add('tasks', { title: 'Win-back offer for Khan Interiors', customerId: C.farah.id, due: d(3), priority: 'Low', done: false });

      add('activities', { customerId: C.priya.id, type: 'Call', note: 'Interested in 500m premium cotton. Wants samples.', date: d(-2) });
      add('activities', { customerId: C.rahul.id, type: 'WhatsApp', note: 'Confirmed next month order of 250m.', date: d(-1) });
      add('activities', { customerId: C.deepak.id, type: 'Meeting', note: 'Kickoff done at the Kochi kitchen.', date: d(-4) });
      add('activities', { customerId: C.arjun.id, type: 'Call', note: 'KYC pending: drug licence copy.', date: d(-30) });
      add('activities', { customerId: C.meera.id, type: 'Visit', note: 'Site survey for campus Wi-Fi.', date: d(-2) });
      add('activities', { customerId: C.amit.id, type: 'Email', note: 'Sent AMC proposal.', date: d(-6) });

      persist = silent;
      save();
    },
  };

  root.CRM.store = store;
})(typeof window !== 'undefined' ? window : globalThis);
