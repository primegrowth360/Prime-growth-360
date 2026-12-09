/* Prime Growth 360 — screens. Each view returns HTML; mount() hooks run after insertion. */
(function (root) {
  'use strict';
  var U = root.CRM.utils;
  var S = root.CRM.store;
  var ui = root.CRM.ui;
  var esc = ui.esc, icon = ui.icon, money = ui.money, m = ui.m, badge = ui.badge;

  var state = root.CRM.state = {
    customerSearch: '', customerSeg: 'All', taskFilter: 'Open', invoiceFilter: 'All', productSearch: '',
    paySearch: '', payMode: 'All', journeyTab: 'timeline', obView: 'board',
    ranges: { pay: U.dateRange('30d'), sales: U.dateRange('30d') },
    liveView: 'today', liveMonth: '',
  };
  var mounts = [];
  function onMount(fn) { mounts.push(fn); }

  /* ---------- shared calculations for one render ---------- */
  function ctx() {
    var s = S.settings();
    var today = U.todayISO();
    var customers = S.list('customers');
    var invoices = S.list('invoices');
    var payments = S.list('payments');
    var inv = {};
    invoices.forEach(function (i) { inv[i.id] = U.invoiceState(i, payments, today); });
    var stats = {};
    var opts = { atRiskDays: s.atRiskDays, lostDays: s.lostDays };
    customers.forEach(function (c) { stats[c.id] = U.customerStats(c.id, invoices, payments, today, opts); });
    return { s: s, today: today, customers: customers, invoices: invoices, payments: payments, inv: inv, stats: stats, sales: invoices.filter(U.isSale) };
  }
  function custLink(id) {
    var c = S.get('customers', id);
    return c ? '<a href="#/customers/' + esc(id) + '">' + esc(c.name) + '</a>' : '<span class="muted">—</span>';
  }
  function billedIn(c, r) { return U.sumBy(c.sales.filter(function (i) { return U.inRange(i.date, r); }), function (i) { return c.inv[i.id].total; }); }
  function collectedIn(c, r) { return U.sumBy(c.payments.filter(function (p) { return U.inRange(p.date, r); }), function (p) { return p.amount; }); }
  function greeting() {
    var h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  }

  /* =====================================================================
   * FOUNDER DASHBOARD
   * ===================================================================== */
  function dashboard() {
    var c = ctx(), s = c.s, today = c.today;
    var month = U.dateRange('month', today);
    var prevMonth = U.previousRange(month);
    var collectedM = collectedIn(c, month), collectedP = collectedIn(c, prevMonth);
    var billedM = billedIn(c, month), billedP = billedIn(c, prevMonth);
    var todayR = { from: today, to: today };
    var outstanding = 0, overdueAmt = 0, overdueN = 0;
    c.sales.forEach(function (i) { var st = c.inv[i.id]; outstanding += st.balance; if (st.status === 'Overdue') { overdueAmt += st.balance; overdueN++; } });
    var statsList = Object.keys(c.stats).map(function (k) { return c.stats[k]; });
    var rr = U.repeatRate(statsList);
    var obs = S.list('onboardings');
    var activeObs = obs.filter(function (o) { return o.status !== 'Completed'; });
    var delayedObs = activeObs.filter(function (o) { var p = U.onboardingProgress(o, today); return p.delayed || p.blocked; });
    var deals = S.list('deals');
    var openDeals = deals.filter(ui.isOpenDeal);
    var pipelineValue = U.sumBy(openDeals, function (d) { return d.value; });
    var tasks = S.list('tasks').filter(function (t) { return !t.done; });
    var dueTasks = tasks.filter(function (t) { return t.due && t.due <= today; });

    // last 30 days of collections for the 3D skyline
    var days = [];
    for (var k = 29; k >= 0; k--) days.push(U.addDays(today, -k));
    var daily = days.map(function (d) { return collectedIn(c, { from: d, to: d }); });
    var best = daily.indexOf(Math.max.apply(null, daily));
    var total30 = U.round2(daily.reduce(function (a, b) { return a + b; }, 0));

    var html = '';
    if (S.isEmpty()) {
      html += '<section class="welcome card"><div><h2>Welcome to Prime Growth 360</h2><p>Your private business cockpit: customers, payments, onboarding and repeat sales in one place. Everything is encrypted on this device with your passcode.</p>' +
        '<ol><li>Open <a href="#/settings">Settings</a> and add your business name, industry and GST rate.</li><li>Add customers, or import them from Excel / CSV.</li><li>Record every payment with its date. The reports build themselves.</li></ol>' +
        '<div class="row-gap"><button class="btn btn-primary" data-action="new-customer">' + icon('plus') + 'Add first customer</button><button class="btn" data-action="seed-demo">' + icon('spark') + 'Explore with demo data</button></div></div></section>';
    }

    html += '<section class="hero">' +
      '<div class="hero-copy">' +
      '<p class="hero-hello">' + esc(greeting() + (s.ownerName ? ', ' + s.ownerName : '')) + '</p>' +
      '<h1>' + esc(s.businessName) + '</h1>' +
      '<p class="hero-date">' + esc(new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })) + '</p>' +
      '<div class="hero-figure"><span class="hero-label">Collected this month</span><span class="hero-big m">' + esc(money(collectedM)) + '</span>' +
      '<span class="hero-delta">' + ui.delta(U.percentChange(collectedM, collectedP)) + ' vs same days last month (' + m(collectedP) + ')</span></div>' +
      '<div class="hero-strip">' +
      '<a href="#/payments"><span>Collected today</span><b class="m">' + esc(money(collectedIn(c, todayR))) + '</b></a>' +
      '<a href="#/sales"><span>Billed today</span><b class="m">' + esc(money(billedIn(c, todayR))) + '</b></a>' +
      '<a href="#/invoices" class="' + (overdueN ? 'hot' : '') + '"><span>Overdue</span><b class="m">' + esc(money(overdueAmt)) + '</b></a>' +
      '<a href="#/tasks" class="' + (dueTasks.length ? 'hot' : '') + '"><span>Follow-ups due</span><b>' + dueTasks.length + '</b></a>' +
      '</div></div>' +
      '<figure class="hero-fig"><canvas id="skyline" aria-label="3D chart of daily collections for the last 30 days"></canvas>' +
      '<figcaption><b>Daily collections, last 30 days</b> · ' + m(total30) + (daily[best] ? ' · best day ' + esc(ui.shortDate(days[best])) + ' ' + m(daily[best]) : '') + '</figcaption></figure>' +
      '</section>';
    onMount(function () {
      var cv = document.getElementById('skyline');
      if (cv) root.CRM.fx.skyline(cv, daily, { highlight: 29 });
    });

    html += '<div class="kpis">' +
      ui.kpi({ label: 'Sales this month', ic: 'chart', value: m(billedM), sub: ui.delta(U.percentChange(billedM, billedP)) + ' vs last month', href: '#/sales' }) +
      ui.kpi({ label: 'Outstanding', ic: 'wallet', value: m(outstanding), sub: overdueN ? '<b class="hot-txt">' + ui.plural(overdueN, 'invoice') + ' overdue</b>' : 'nothing overdue', href: '#/invoices', tone: overdueN ? 'warn' : '' }) +
      ui.kpi({ label: 'Repeat rate', ic: 'repeat', value: rr + '%', sub: statsList.filter(function (x) { return x.orders >= 2; }).length + ' repeat customers', href: '#/repeat' }) +
      ui.kpi({ label: 'In onboarding', ic: 'rocket', value: String(activeObs.length), sub: delayedObs.length ? '<b class="hot-txt">' + delayedObs.length + ' delayed or blocked</b>' : 'all on track', href: '#/onboarding', tone: delayedObs.length ? 'warn' : '' }) +
      ui.kpi({ label: 'Open pipeline', ic: 'funnel', value: m(pipelineValue), sub: ui.plural(openDeals.length, 'deal'), href: '#/pipeline' }) +
      '</div>';

    // onboarding funnel
    var obStages = s.onboardingStages;
    var funnel = obStages.map(function (name, i) {
      var here = activeObs.filter(function (o) { return U.onboardingProgress(o, today).index === i; });
      var late = here.filter(function (o) { var p = U.onboardingProgress(o, today); return p.delayed || p.blocked; }).length;
      return { name: name, n: here.length, late: late, who: here.map(function (o) { return S.get('customers', o.customerId); }).filter(Boolean) };
    });
    var fmax = Math.max.apply(null, funnel.map(function (f) { return f.n; }).concat([1]));
    var funnelHtml = '<div class="funnel">' + funnel.map(function (f, i) {
      return '<div class="funnel-row"><span class="funnel-no">' + (i + 1) + '</span><span class="funnel-name">' + esc(f.name) + '</span>' +
        '<span class="funnel-track"><span style="width:' + (f.n ? Math.max(8, (f.n / fmax) * 100) : 0) + '%"' + (f.late ? ' class="late"' : '') + '></span></span>' +
        '<span class="funnel-who">' + f.who.slice(0, 3).map(function (cu) { return '<a href="#/customers/' + esc(cu.id) + '" title="' + esc(cu.name) + '">' + ui.avatar(cu, 'xs') + '</a>'; }).join('') + (f.n > 3 ? '<small>+' + (f.n - 3) + '</small>' : '') + '</span>' +
        '<span class="funnel-n">' + f.n + (f.late ? ' <em>' + f.late + ' late</em>' : '') + '</span></div>';
    }).join('') + '</div>';

    // cash expected
    var buckets = [
      { label: 'Overdue', from: '0000-01-01', to: U.addDays(today, -1), tone: 'bad' },
      { label: 'Next 7 days', from: today, to: U.addDays(today, 6) },
      { label: 'Days 8–14', from: U.addDays(today, 7), to: U.addDays(today, 13) },
      { label: 'Days 15–30', from: U.addDays(today, 14), to: U.addDays(today, 29) },
      { label: 'Later / no due date', from: U.addDays(today, 30), to: '9999-12-31' },
    ];
    buckets.forEach(function (b) { b.value = 0; b.n = 0; });
    c.sales.forEach(function (i) {
      var bal = c.inv[i.id].balance;
      if (!bal) return;
      var due = i.dueDate || '9999-12-30';
      var b = buckets.filter(function (x) { return due >= x.from && due <= x.to; })[0];
      if (b) { b.value += bal; b.n++; }
    });
    var cashHtml = ui.hbars(buckets.map(function (b) { return { label: b.label, sub: ui.plural(b.n, 'invoice'), value: U.round2(b.value), tone: b.tone, href: '#/invoices' }; }));

    html += '<div class="grid-2">' +
      '<section class="card"><div class="card-head"><h2>Onboarding funnel</h2><a href="#/onboarding">Board ' + icon('arrow') + '</a></div>' + (activeObs.length ? funnelHtml : '<p class="muted">No customer is being onboarded right now. Win a deal to start one automatically.</p>') + '</section>' +
      '<section class="card"><div class="card-head"><h2>Cash to collect</h2><span class="muted m">' + esc(money(outstanding)) + '</span></div>' + cashHtml + '</section>' +
      '</div>';

    // attention + recent payments
    var alerts = [];
    c.sales.forEach(function (i) {
      var st = c.inv[i.id];
      if (st.status === 'Overdue') alerts.push({ ic: 'wallet', tone: 'bad', text: esc(i.number) + ' from ' + custLink(i.customerId) + ' is ' + U.daysBetween(i.dueDate, today) + ' days overdue', amt: st.balance, href: '#/invoices/' + i.id, sort: 0 });
    });
    activeObs.forEach(function (o) {
      var p = U.onboardingProgress(o, today);
      if (p.blocked) alerts.push({ ic: 'alert', tone: 'bad', text: custLink(o.customerId) + ' onboarding is blocked at <b>' + esc(p.current) + '</b>', href: '#/onboarding/' + o.id, sort: 1 });
      else if (p.delayed) alerts.push({ ic: 'clock', tone: 'warn', text: custLink(o.customerId) + ' onboarding is ' + p.delayDays + ' days behind at <b>' + esc(p.current) + '</b>', href: '#/onboarding/' + o.id, sort: 2 });
    });
    c.customers.forEach(function (cu) {
      var st = c.stats[cu.id];
      if (st.segment === 'At risk' && st.orders >= 1) alerts.push({ ic: 'repeat', tone: 'warn', text: custLink(cu.id) + ' has not bought for ' + st.daysSinceLast + ' days', amt: st.billed, href: '#/customers/' + cu.id, sort: 3 });
    });
    alerts.sort(function (a, b) { return a.sort - b.sort; });
    var alertHtml = alerts.length ? '<ul class="alerts">' + alerts.slice(0, 7).map(function (a) {
      return '<li class="alert-' + a.tone + '"><span class="alert-ic">' + icon(a.ic) + '</span><span class="alert-text">' + a.text + '</span>' + (a.amt ? '<b class="m">' + esc(money(a.amt)) + '</b>' : '') + '<a class="icon-btn" href="' + a.href + '" aria-label="Open">' + icon('arrow') + '</a></li>';
    }).join('') + '</ul>' : '<p class="muted">Nothing needs your attention. Well done.</p>';

    var recentPays = c.payments.slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)) || String(b.createdAt).localeCompare(String(a.createdAt)); }).slice(0, 6);
    html += '<div class="grid-2">' +
      '<section class="card"><div class="card-head"><h2>Needs attention</h2><span class="count">' + alerts.length + '</span></div>' + alertHtml + '</section>' +
      '<section class="card"><div class="card-head"><h2>Latest payments</h2><button class="btn btn-sm btn-primary" data-action="new-payment">' + icon('plus') + 'Payment</button></div>' + (recentPays.length ? payList(recentPays, true) : '<p class="muted">Record payments as they come in to see daily collections.</p>') + '</section>' +
      '</div>';

    // top customers + follow ups
    var fy = U.dateRange('fy', today);
    var top = c.customers.map(function (cu) {
      return { c: cu, v: U.sumBy(c.sales.filter(function (i) { return i.customerId === cu.id && U.inRange(i.date, fy); }), function (i) { return c.inv[i.id].total; }) };
    }).filter(function (x) { return x.v > 0; }).sort(function (a, b) { return b.v - a.v; }).slice(0, 6);
    var upcoming = tasks.sort(function (a, b) { return String(a.due || '9999').localeCompare(String(b.due || '9999')); }).slice(0, 6);
    html += '<div class="grid-2">' +
      '<section class="card"><div class="card-head"><h2>Top customers this FY</h2><a href="#/repeat">Repeat data ' + icon('arrow') + '</a></div>' +
      (top.length ? ui.hbars(top.map(function (x) { return { label: x.c.name, sub: c.stats[x.c.id].segment + ' · ' + ui.plural(c.stats[x.c.id].orders, 'order'), value: x.v, href: '#/customers/' + x.c.id }; })) : '<p class="muted">No sales yet this financial year.</p>') + '</section>' +
      '<section class="card"><div class="card-head"><h2>Upcoming follow-ups</h2><a href="#/tasks">All ' + icon('arrow') + '</a></div>' + (upcoming.length ? taskList(upcoming) : '<p class="muted">You are all caught up.</p>') + '</section>' +
      '</div>';
    return html;
  }

  /* ---------- shared lists ---------- */
  function payList(pays, showCustomer) {
    return '<ul class="pay-list">' + pays.map(function (p) {
      var inv = p.invoiceId && S.get('invoices', p.invoiceId);
      var cu = S.get('customers', p.customerId);
      return '<li data-href="#/payments/' + esc(p.id) + '" class="clickable">' + (showCustomer && cu ? ui.avatar(cu, 'sm') : '<span class="pay-ic">' + icon('receipt') + '</span>') +
        '<span class="pay-main"><b>' + (showCustomer ? esc(cu ? cu.name : '—') : esc(inv ? inv.number : 'Advance')) + '</b>' +
        '<small>' + esc(ui.shortDate(p.date)) + ' · ' + esc(p.mode || '') + (showCustomer ? ' · ' + esc(inv ? inv.number : 'Advance') : '') + (p.reference ? ' · ' + esc(p.reference) : '') + '</small></span>' +
        '<b class="pay-amt m">+' + esc(money(p.amount)) + '</b></li>';
    }).join('') + '</ul>';
  }

  function taskList(tasks) {
    var today = U.todayISO();
    return '<ul class="task-list">' + tasks.map(function (t) {
      var due = t.due ? (t.due < today && !t.done ? '<span class="hot-txt">Overdue · ' + ui.date(t.due) + '</span>' : t.due === today ? '<span class="today">Today</span>' : ui.date(t.due)) : '';
      return '<li class="task' + (t.done ? ' done' : '') + '"><input type="checkbox" data-action="toggle-task" data-id="' + esc(t.id) + '"' + (t.done ? ' checked' : '') + ' aria-label="Mark done">' +
        '<div class="task-main" data-action="edit-task" data-id="' + esc(t.id) + '"><span class="task-title">' + esc(t.title) + '</span>' +
        '<span class="task-meta">' + badge(t.priority || 'Medium') + ' ' + due + (t.customerId ? ' · ' + custLink(t.customerId) : '') + '</span></div></li>';
    }).join('') + '</ul>';
  }

  /* =====================================================================
   * CONTACTS
   * ===================================================================== */
  function customers() {
    var c = ctx();
    var q = state.customerSearch.toLowerCase();
    var segs = ['All', 'Lead', 'Customer', 'Loyal', 'Repeat', 'New', 'At risk', 'Lost', 'Vendor', 'Partner'];
    var match = function (cu, seg) {
      if (seg === 'All') return true;
      if (['Lead', 'Customer', 'Vendor', 'Partner'].indexOf(seg) !== -1) return cu.type === seg;
      return c.stats[cu.id].segment === seg;
    };
    var rows = c.customers.filter(function (cu) {
      if (!match(cu, state.customerSeg)) return false;
      if (!q) return true;
      return [cu.name, cu.company, cu.phone, cu.email, cu.city, cu.tags].join(' ').toLowerCase().indexOf(q) !== -1;
    }).sort(function (a, b) { return c.stats[b.id].billed - c.stats[a.id].billed || String(b.createdAt).localeCompare(String(a.createdAt)); });

    var html = ui.pageHeader('Customers', ui.plural(c.customers.length, 'contact') + ' · click anyone to see their whole journey',
      '<button class="btn" data-action="import-customers">' + icon('upload') + 'Import CSV</button><button class="btn" data-action="export-customers">' + icon('download') + 'Export</button><button class="btn btn-primary" data-action="new-customer">' + icon('plus') + 'Add contact</button>');
    html += '<div class="toolbar"><label class="search">' + icon('search') + '<input type="search" id="customer-search" placeholder="Search name, phone, city, tag" value="' + esc(state.customerSearch) + '" aria-label="Search contacts"></label>' +
      '<div class="chips">' + segs.map(function (t) {
        var n = c.customers.filter(function (cu) { return match(cu, t); }).length;
        return '<button class="chip' + (state.customerSeg === t ? ' active' : '') + '" data-action="customer-seg" data-seg="' + esc(t) + '">' + esc(t) + ' <small>' + n + '</small></button>';
      }).join('') + '</div></div>';
    if (!c.customers.length) return html + ui.emptyState('users', 'No contacts yet', 'Add your first customer or lead, or import a CSV file from Excel or Google Contacts.', '<button class="btn btn-primary" data-action="new-customer">' + icon('plus') + 'Add contact</button>');
    if (!rows.length) return html + '<p class="muted pad">No contacts match.</p>';
    html += '<div class="card flush scroll"><table class="table stack"><thead><tr><th>Name</th><th>Phone</th><th>Segment</th><th class="num">Orders</th><th class="num">Billed</th><th class="num">Due</th><th>Last purchase</th><th></th></tr></thead><tbody>' +
      rows.map(function (cu) {
        var st = c.stats[cu.id];
        return '<tr class="clickable" data-href="#/customers/' + esc(cu.id) + '"><td data-l="Name"><span class="who">' + ui.avatar(cu, 'sm') + '<span><b>' + esc(cu.name) + '</b>' + (cu.company ? '<small>' + esc(cu.company) + (cu.city ? ' · ' + esc(cu.city) : '') + '</small>' : '') + '</span></span></td>' +
          '<td data-l="Phone" class="nowrap">' + esc(cu.phone) + '</td>' +
          '<td data-l="Segment">' + (st.orders ? badge(st.segment) : badge(cu.type || 'Lead')) + '</td>' +
          '<td data-l="Orders" class="num">' + st.orders + '</td>' +
          '<td data-l="Billed" class="num m">' + esc(money(st.billed)) + '</td>' +
          '<td data-l="Due" class="num m' + (st.due ? ' hot-txt' : '') + '">' + esc(money(st.due)) + '</td>' +
          '<td data-l="Last purchase" class="nowrap">' + (st.last ? ui.date(st.last) : '<span class="muted">—</span>') + '</td>' +
          '<td class="links">' + ui.contactLinks(cu) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    return html;
  }

  /* =====================================================================
   * CUSTOMER JOURNEY (one click, everything)
   * ===================================================================== */
  function journey(id) {
    var cu = S.get('customers', id);
    if (!cu) return ui.emptyState('search', 'Contact not found', 'It may have been deleted.', '<a class="btn" href="#/customers">Back to customers</a>');
    var c = ctx(), today = c.today;
    var st = c.stats[id];
    var deals = S.list('deals').filter(function (d) { return d.customerId === id; });
    var invs = c.invoices.filter(function (i) { return i.customerId === id; }).sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    var pays = c.payments.filter(function (p) { return p.customerId === id; }).sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    var acts = S.list('activities').filter(function (a) { return a.customerId === id; });
    var tasks = S.list('tasks').filter(function (t) { return t.customerId === id; }).sort(function (a, b) { return (a.done - b.done) || String(a.due).localeCompare(String(b.due)); });
    var obs = S.list('onboardings').filter(function (o) { return o.customerId === id; }).sort(function (a, b) { return String(b.startDate).localeCompare(String(a.startDate)); });
    var ob = obs[0];
    var obP = ob && U.onboardingProgress(ob, today);
    var sales = c.sales.filter(function (i) { return i.customerId === id; }).sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });

    var firstAct = acts.map(function (a) { return a.date; })
      .concat(deals.map(function (d) { return String(d.createdAt || '').slice(0, 10); }), sales.length ? [sales[0].date] : [])
      .filter(Boolean).sort()[0];
    var wonAt = deals.map(function (d) { return d.wonAt; }).filter(Boolean).sort()[0];
    var firstPay = pays.map(function (p) { return p.date; }).sort()[0];
    var steps = [
      { name: 'Lead added', date: String(cu.createdAt || '').slice(0, 10), ic: 'flag' },
      { name: 'First contact', date: firstAct, ic: 'chat' },
      { name: 'Deal won', date: wonAt || (sales[0] && sales[0].date), ic: 'star' },
      { name: 'Onboarding', date: ob ? (obP.complete ? ob.endDate : '') : '', live: ob && !obP.complete, detail: ob ? (obP.complete ? 'Completed' : 'Stage ' + (obP.index + 1) + ' of ' + obP.total + ': ' + obP.current) : '', ic: 'rocket', skip: !ob && !!sales.length },
      { name: 'First payment', date: firstPay, ic: 'wallet' },
      { name: 'Repeat buyer', date: sales[1] && sales[1].date, detail: st.orders >= 2 ? ui.plural(st.orders, 'order') : '', ic: 'repeat' },
    ];
    var reached = -1;
    steps.forEach(function (sp, i) { if (sp.date || sp.live || sp.skip) reached = i; });

    var html = '<a class="back" href="#/customers">' + icon('back') + 'Customers</a>' +
      '<section class="profile card">' + ui.avatar(cu, 'lg') +
      '<div class="profile-main"><h1>' + esc(cu.name) + ' ' + (st.orders ? badge(st.segment) : badge(cu.type || 'Lead')) + (st.orders >= 2 ? ' <span class="star" title="Repeat customer">' + icon('star') + '</span>' : '') + '</h1>' +
      '<p class="muted">' + [cu.company, cu.city, cu.source ? 'via ' + cu.source : ''].filter(Boolean).map(esc).join(' · ') + '</p>' +
      '<p class="contact-line">' + [cu.phone, cu.email, cu.gstin ? 'GSTIN ' + cu.gstin : ''].filter(Boolean).map(esc).join(' · ') + '</p>' +
      (cu.tags ? '<p>' + String(cu.tags).split(',').map(function (t) { return t.trim() ? '<span class="tag">' + esc(t.trim()) + '</span>' : ''; }).join('') + '</p>' : '') +
      (cu.notes ? '<p class="note">' + esc(cu.notes) + '</p>' : '') + '</div>' +
      '<div class="profile-actions"><div class="row-gap">' + ui.contactLinks(cu) + '</div><div class="row-gap">' +
      '<button class="btn btn-primary" data-action="new-payment" data-customer="' + esc(id) + '">' + icon('plus') + 'Payment</button>' +
      '<button class="btn" data-action="new-invoice" data-customer="' + esc(id) + '">' + icon('file') + 'Invoice</button>' +
      '<button class="btn" data-action="log-activity" data-customer="' + esc(id) + '">' + icon('chat') + 'Log</button>' +
      '<button class="btn" data-action="edit-customer" data-id="' + esc(id) + '">' + icon('edit') + 'Edit</button></div></div></section>';

    html += '<ol class="journey" style="--reached:' + ((reached + 0.5) / steps.length * 100).toFixed(1) + '%">' + steps.map(function (sp, i) {
      var cls = sp.live ? 'live' : sp.date ? 'done' : sp.skip ? 'skip' : i <= reached ? 'skip' : 'todo';
      return '<li class="j-' + cls + '"><span class="j-dot">' + icon(sp.date && !sp.live ? 'check' : sp.ic) + '</span><span class="j-name">' + esc(sp.name) + '</span>' +
        '<span class="j-date">' + (sp.date ? esc(U.formatDate(sp.date)) : sp.live ? 'In progress' : sp.skip ? 'Skipped' : 'Not yet') + '</span>' + (sp.detail ? '<span class="j-detail">' + esc(sp.detail) + '</span>' : '') + '</li>';
    }).join('') + '</ol>';

    html += '<div class="kpis kpis-sm">' +
      ui.kpi({ label: 'Lifetime billed', value: m(st.billed) }) +
      ui.kpi({ label: 'Collected', value: m(st.collected) }) +
      ui.kpi({ label: 'Due', value: m(st.due), tone: st.due ? 'warn' : '' }) +
      ui.kpi({ label: 'Orders', value: String(st.orders), sub: st.avgGap != null ? 'every ' + st.avgGap + ' days' : '' }) +
      ui.kpi({ label: 'Last purchase', value: st.last ? esc(ui.shortDate(st.last)) : '—', sub: st.daysSinceLast != null ? st.daysSinceLast + ' days ago' : '' }) +
      '</div>';

    if (ob && !obP.complete) html += '<section class="card"><div class="card-head"><h2>Onboarding · ' + obP.pct + '% done</h2><a href="#/onboarding/' + esc(ob.id) + '">Details ' + icon('arrow') + '</a></div>' + stepper(ob, today, true) + '</section>';

    // tabs
    var events = [];
    events.push({ date: String(cu.createdAt || '').slice(0, 10), ic: 'flag', title: 'Added as ' + (cu.type || 'Lead') + (cu.source ? ' from ' + cu.source : '') });
    acts.forEach(function (a) { events.push({ date: a.date, ic: 'chat', title: a.type, text: a.note, del: a.id }); });
    deals.forEach(function (d) {
      events.push({ date: String(d.createdAt || '').slice(0, 10), ic: 'funnel', title: 'Deal opened: ' + d.title, amt: d.value });
      if (d.wonAt) events.push({ date: d.wonAt, ic: 'star', title: 'Deal won: ' + d.title, amt: d.value, tone: 'good' });
    });
    invs.forEach(function (i) { events.push({ date: i.date, ic: 'file', title: (i.status === 'Quotation' ? 'Quotation ' : 'Invoice ') + i.number + ' · ' + c.inv[i.id].status, amt: c.inv[i.id].total, href: '#/invoices/' + i.id }); });
    pays.forEach(function (p) { events.push({ date: p.date, ic: 'wallet', title: 'Payment received · ' + (p.mode || ''), text: p.reference, amt: p.amount, tone: 'good', href: '#/payments/' + p.id }); });
    obs.forEach(function (o) {
      events.push({ date: o.startDate, ic: 'rocket', title: 'Onboarding started', href: '#/onboarding/' + o.id });
      o.stages.forEach(function (sg) { if (sg.status === 'Done' && sg.end) events.push({ date: sg.end, ic: 'check', title: 'Onboarding stage done: ' + sg.name, href: '#/onboarding/' + o.id }); });
      if (o.endDate && o.status === 'Completed') events.push({ date: o.endDate, ic: 'rocket', title: 'Onboarding completed', tone: 'good' });
    });
    tasks.filter(function (t) { return t.done; }).forEach(function (t) { events.push({ date: String(t.updatedAt || '').slice(0, 10), ic: 'check', title: 'Follow-up done: ' + t.title }); });
    events = events.filter(function (e) { return e.date; }).sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });

    var tabs = [
      ['timeline', 'Timeline', events.length], ['payments', 'Payments', pays.length], ['invoices', 'Invoices', invs.length],
      ['deals', 'Deals', deals.length], ['tasks', 'Follow-ups', tasks.length],
    ];
    var tab = state.journeyTab;
    var body = '';
    if (tab === 'payments') body = pays.length ? payList(pays, false) : '<p class="muted">No payments yet.</p>';
    else if (tab === 'invoices') body = invs.length ? '<ul class="simple-list">' + invs.map(function (i) { var s2 = c.inv[i.id]; return '<li data-href="#/invoices/' + esc(i.id) + '" class="clickable"><span><b>' + esc(i.number) + '</b> <small class="muted">' + ui.date(i.date) + '</small></span><span>' + badge(s2.status) + ' <b class="m">' + esc(money(s2.total)) + '</b>' + (s2.balance && U.isSale(i) ? ' <small class="hot-txt m">due ' + esc(money(s2.balance)) + '</small>' : '') + '</span></li>'; }).join('') + '</ul>' : '<p class="muted">No invoices yet.</p>';
    else if (tab === 'deals') body = deals.length ? '<ul class="simple-list">' + deals.map(function (d) { return '<li data-action="edit-deal" data-id="' + esc(d.id) + '" class="clickable"><span>' + esc(d.title) + '</span><span>' + badge(d.stage, ui.isWon(d.stage) ? 'good' : ui.isLost(d.stage) ? 'bad' : 'info') + ' <b class="m">' + esc(money(d.value)) + '</b></span></li>'; }).join('') + '</ul>' : '<p class="muted">No deals.</p>';
    else if (tab === 'tasks') body = tasks.length ? taskList(tasks) : '<p class="muted">No follow-ups.</p>';
    else {
      var lastMonth = '';
      body = events.length ? '<ul class="timeline">' + events.map(function (e) {
        var mo = String(e.date).slice(0, 7);
        var head = '';
        if (mo !== lastMonth) { lastMonth = mo; head = '<li class="tl-month">' + esc(new Date(mo + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })) + '</li>'; }
        return head + '<li class="tl-item' + (e.tone ? ' tl-' + e.tone : '') + '"><span class="tl-ic">' + icon(e.ic) + '</span><div class="tl-body"><div class="tl-head">' +
          (e.href ? '<a href="' + e.href + '">' + esc(e.title) + '</a>' : '<b>' + esc(e.title) + '</b>') + '<span class="muted">' + esc(ui.shortDate(e.date)) + '</span>' +
          (e.amt ? '<b class="tl-amt m">' + esc(money(e.amt)) + '</b>' : '') + '</div>' + (e.text ? '<div class="tl-note">' + esc(e.text) + '</div>' : '') +
          (e.del ? '<button class="btn-link" data-action="delete-activity" data-id="' + esc(e.del) + '">delete</button>' : '') + '</div></li>';
      }).join('') + '</ul>' : '<p class="muted">Nothing yet.</p>';
    }
    var addBtn = { payments: '<button class="btn btn-sm" data-action="new-payment" data-customer="' + esc(id) + '">' + icon('plus') + 'Payment</button>', invoices: '<button class="btn btn-sm" data-action="new-invoice" data-customer="' + esc(id) + '">' + icon('plus') + 'Invoice</button>', deals: '<button class="btn btn-sm" data-action="new-deal" data-customer="' + esc(id) + '">' + icon('plus') + 'Deal</button>', tasks: '<button class="btn btn-sm" data-action="new-task" data-customer="' + esc(id) + '">' + icon('plus') + 'Follow-up</button>', timeline: '<button class="btn btn-sm" data-action="log-activity" data-customer="' + esc(id) + '">' + icon('plus') + 'Log</button>' }[tab] || '';
    html += '<section class="card"><div class="card-head tabs-head"><div class="tabs" role="tablist">' + tabs.map(function (t) {
      return '<button role="tab" aria-selected="' + (tab === t[0]) + '" class="tab' + (tab === t[0] ? ' active' : '') + '" data-action="journey-tab" data-tab="' + t[0] + '">' + esc(t[1]) + ' <small>' + t[2] + '</small></button>';
    }).join('') + '</div>' + addBtn + '</div>' + body + '</section>';
    if (!ob) html += '<p class="center"><button class="btn" data-action="start-onboarding" data-customer="' + esc(id) + '">' + icon('rocket') + 'Start onboarding for ' + esc(cu.name) + '</button></p>';
    return html;
  }

  /** Stage-by-stage list with dates. compact: horizontal chips. */
  function stepper(o, today, compact) {
    var pr = U.onboardingProgress(o, today);
    return '<ol class="stepper' + (compact ? ' stepper-h' : '') + '">' + o.stages.map(function (sg, i) {
      var late = sg.status !== 'Done' && sg.target && sg.target < today;
      var cls = sg.status === 'Done' ? 'done' : sg.status === 'Blocked' ? 'blocked' : i === pr.index ? 'current' : 'todo';
      var took = sg.status === 'Done' && sg.start && sg.end ? U.daysBetween(sg.start, sg.end) : null;
      return '<li class="st-' + cls + (late ? ' st-late' : '') + '"><span class="st-dot">' + (sg.status === 'Done' ? icon('check') : (i + 1)) + '</span><div class="st-body"><b>' + esc(sg.name) + '</b>' +
        '<small>' + (sg.status === 'Done' ? 'Done ' + esc(ui.shortDate(sg.end)) + (took != null ? ' · ' + ui.plural(took, 'day') : '') :
          sg.status === 'Blocked' ? 'Blocked' + (sg.note ? ': ' + esc(sg.note) : '') :
          i === pr.index ? 'Since ' + esc(ui.shortDate(sg.start)) + ' · target ' + esc(ui.shortDate(sg.target)) :
          'Target ' + esc(ui.shortDate(sg.target))) + (late ? ' · <em>late</em>' : '') + '</small>' +
        (!compact && sg.start && sg.status !== 'Done' && i !== pr.index ? '' : '') + '</div></li>';
    }).join('') + '</ol>' +
      (compact && !pr.complete ? '<div class="row-gap stepper-actions"><button class="btn btn-primary btn-sm" data-action="ob-next" data-id="' + esc(o.id) + '">' + icon('check') + 'Mark "' + esc(pr.current) + '" done</button>' +
        '<button class="btn btn-sm" data-action="ob-block" data-id="' + esc(o.id) + '">' + (pr.blocked ? 'Unblock' : 'Mark blocked') + '</button></div>' : '');
  }

  /* =====================================================================
   * PIPELINE
   * ===================================================================== */
  function pipeline() {
    var stages = S.settings().stages;
    var deals = S.list('deals');
    var orphan = deals.filter(function (d) { return stages.indexOf(d.stage) === -1; });
    var cols = stages.slice();
    if (orphan.length) cols.push('Other');
    var total = U.sumBy(deals.filter(ui.isOpenDeal), function (d) { return d.value; });
    var html = ui.pageHeader('Sales pipeline', 'Drag deals between stages. Open value ' + m(total) + '. Moving a deal to Won starts onboarding.', '<a class="btn" href="#/settings">Edit stages</a><button class="btn btn-primary" data-action="new-deal">' + icon('plus') + 'New deal</button>');
    if (!deals.length) html += ui.emptyState('funnel', 'No deals yet', 'Create a deal for every enquiry and move it across stages until it is won.', '<button class="btn btn-primary" data-action="new-deal">' + icon('plus') + 'New deal</button>');
    html += '<div class="board">' + cols.map(function (st) {
      var ds = st === 'Other' ? orphan : deals.filter(function (d) { return d.stage === st; });
      var sum = U.sumBy(ds, function (d) { return d.value; });
      var tone = ui.isWon(st) ? ' col-won' : ui.isLost(st) ? ' col-lost' : '';
      return '<div class="col' + tone + '" data-stage="' + esc(st) + '" data-drop="deal"><div class="col-head"><b>' + esc(st) + '</b><span>' + ds.length + ' · <span class="m">' + esc(ui.moneyShort(sum)) + '</span></span></div><div class="col-body">' +
        ds.map(function (d) {
          var late = d.expectedClose && ui.isOpenDeal(d) && U.isOverdue(d.expectedClose);
          var cu = S.get('customers', d.customerId);
          return '<div class="card3d" draggable="true" data-drag="deal" data-id="' + esc(d.id) + '" data-action="edit-deal"><div class="c3-title">' + esc(d.title) + '</div>' +
            '<div class="c3-who">' + (cu ? ui.avatar(cu, 'xs') + esc(cu.name) : '<span class="muted">No contact</span>') + '</div>' +
            '<div class="c3-foot"><b class="m">' + esc(money(d.value)) + '</b><span class="' + (late ? 'hot-txt' : 'muted') + '">' + (d.expectedClose ? esc(ui.shortDate(d.expectedClose)) : '') + '</span></div></div>';
        }).join('') + '</div></div>';
    }).join('') + '</div>';
    return html;
  }

  /* =====================================================================
   * ONBOARDING
   * ===================================================================== */
  function onboarding() {
    var s = S.settings(), today = U.todayISO();
    var all = S.list('onboardings');
    var active = all.filter(function (o) { return o.status !== 'Completed'; });
    var prog = {};
    all.forEach(function (o) { prog[o.id] = U.onboardingProgress(o, today); });
    var delayed = active.filter(function (o) { return prog[o.id].delayed; }).length;
    var blocked = active.filter(function (o) { return prog[o.id].blocked; }).length;
    var done = all.filter(function (o) { return o.status === 'Completed'; });
    var avgDays = done.length ? Math.round(done.reduce(function (a, o) { return a + U.daysBetween(o.startDate, o.endDate || today); }, 0) / done.length) : null;
    var month = U.dateRange('month', today);

    var html = ui.pageHeader('Customer onboarding', 'Every stage with its start and end date. Drag a card to move a customer forward.',
      '<div class="seg"><button class="' + (state.obView === 'board' ? 'active' : '') + '" data-action="ob-view" data-view="board">Board</button><button class="' + (state.obView === 'timeline' ? 'active' : '') + '" data-action="ob-view" data-view="timeline">Timeline</button></div>' +
      '<button class="btn btn-primary" data-action="start-onboarding">' + icon('plus') + 'Start onboarding</button>');
    html += '<div class="kpis kpis-sm">' +
      ui.kpi({ label: 'Active', ic: 'rocket', value: String(active.length) }) +
      ui.kpi({ label: 'Delayed', ic: 'clock', value: String(delayed), tone: delayed ? 'warn' : '' }) +
      ui.kpi({ label: 'Blocked', ic: 'alert', value: String(blocked), tone: blocked ? 'bad' : '' }) +
      ui.kpi({ label: 'Completed this month', ic: 'check', value: String(done.filter(function (o) { return U.inRange(o.endDate, month); }).length) }) +
      ui.kpi({ label: 'Average days to complete', ic: 'calendar', value: avgDays == null ? '—' : String(avgDays) }) +
      '</div>';
    if (!all.length) return html + ui.emptyState('rocket', 'No onboardings yet', 'When a deal is won, onboarding starts here by itself. You can also start one by hand.', '<button class="btn btn-primary" data-action="start-onboarding">' + icon('plus') + 'Start onboarding</button>');

    if (state.obView === 'timeline') return html + gantt(all, prog, today);

    var cols = s.onboardingStages.concat(['Completed']);
    html += '<div class="board board-ob">' + cols.map(function (name, ci) {
      var here = all.filter(function (o) {
        var p = prog[o.id];
        if (ci === cols.length - 1) return p.complete && U.daysBetween(o.endDate || today, today) <= 45;
        return !p.complete && p.index === ci;
      });
      return '<div class="col' + (ci === cols.length - 1 ? ' col-won' : '') + '" data-drop="ob" data-index="' + ci + '"><div class="col-head"><b><span class="col-no">' + (ci + 1) + '</span>' + esc(name) + '</b><span>' + here.length + '</span></div><div class="col-body">' +
        here.map(function (o) {
          var p = prog[o.id];
          var cu = S.get('customers', o.customerId) || { name: '—' };
          return '<div class="card3d ob-card' + (p.blocked ? ' is-blocked' : p.delayed ? ' is-late' : '') + '" draggable="true" data-drag="ob" data-id="' + esc(o.id) + '" data-href="#/onboarding/' + esc(o.id) + '">' +
            '<div class="c3-who">' + ui.avatar(cu, 'xs') + '<b>' + esc(cu.name) + '</b></div>' +
            '<div class="progress"><span style="width:' + p.pct + '%"></span></div>' +
            '<div class="c3-foot"><span>' + (p.complete ? 'Done ' + esc(ui.shortDate(o.endDate)) : 'Day ' + (p.daysInStage + 1) + ' in stage') + '</span>' +
            (p.blocked ? badge('Blocked') : p.delayed ? badge(p.delayDays + 'd late', 'bad') : '<span class="muted">' + p.pct + '%</span>') + '</div>' +
            '<div class="c3-dates"><span>Start ' + esc(ui.shortDate(o.startDate)) + '</span><span>' + (p.complete ? 'Took ' + p.totalDays + 'd' : 'Target ' + esc(ui.shortDate(o.targetEnd))) + '</span></div></div>';
        }).join('') + '</div></div>';
    }).join('') + '</div>';
    return html;
  }

  /** Gantt: each customer a row, each stage a bar at true time scale. */
  function gantt(all, prog, today) {
    var rows = all.slice().sort(function (a, b) { return String(b.startDate).localeCompare(String(a.startDate)); }).slice(0, 25);
    var min = rows.reduce(function (a, o) { return o.startDate < a ? o.startDate : a; }, today);
    var per = Math.max(1, Number(S.settings().onboardingDays) || 3);
    var max = rows.reduce(function (a, o) {
      o.stages.forEach(function (sg) { [sg.end, sg.target].forEach(function (d) { if (d && d > a) a = d; }); });
      var p = prog[o.id];
      if (!p.complete) { var tail = U.addDays(today, per * (o.stages.length - p.index)); if (tail > a) a = tail; }
      return a;
    }, U.addDays(today, 3));
    var span = Math.max(1, U.daysBetween(min, max) + 1);
    var pos = function (d) { return (U.daysBetween(min, d) / span) * 100; };
    var ticks = [];
    for (var d = U.monthStart(min); d <= max; d = U.addMonths(d, 1)) if (d >= min) ticks.push(d);
    if (span <= 45) { ticks = []; for (var w = min; w <= max; w = U.addDays(w, 7)) ticks.push(w); }
    ticks = ticks.filter(function (t) { return Math.abs(pos(t) - pos(today)) > 5; });
    var html = '<section class="card flush"><div class="gantt"><div class="g-scale"><span class="g-name"></span><div class="g-track">' +
      ticks.map(function (t) { return '<span class="g-tick" style="left:' + pos(t) + '%">' + esc(ui.shortDate(t)) + '</span>'; }).join('') +
      '<span class="g-today" style="left:' + pos(today) + '%"><em>Today</em></span></div></div>' +
      rows.map(function (o) {
        var p = prog[o.id];
        var cu = S.get('customers', o.customerId) || { name: '—' };
        return '<div class="g-row"><a class="g-name" href="#/onboarding/' + esc(o.id) + '">' + ui.avatar(cu, 'xs') + '<span>' + esc(cu.name) + '<small>' + esc(p.complete ? 'Completed' : p.current) + '</small></span></a><div class="g-track">' +
          (function () {
            var per = Math.max(1, Number(S.settings().onboardingDays) || 3);
            var cursor = '';
            return o.stages.map(function (sg, i) {
              var start, end;
              if (sg.status === 'Done') { start = sg.start || sg.end; end = sg.end || start; }
              else if (i === p.index) { start = sg.start || today; end = today > (sg.target || today) ? today : (sg.target || today); }
              else {
                // planned stages queue up after the current one, so a late customer pushes them out
                start = sg.target ? U.addDays(sg.target, 1 - per) : today;
                if (cursor && start < cursor) start = cursor;
                end = U.addDays(start, per - 1);
              }
              if (!start) return '';
              if (!end || end < start) end = start;
              cursor = U.addDays(end, 1);
              var cls = sg.status === 'Done' ? 'g-done' : sg.status === 'Blocked' ? 'g-blocked' : i === p.index ? (p.delayed ? 'g-late' : 'g-now') : 'g-plan';
              return '<span class="g-bar ' + cls + '" style="left:' + pos(start) + '%;width:' + Math.max(0.8, pos(U.addDays(end, 1)) - pos(start)) + '%" title="' + esc(sg.name + ': ' + U.formatDate(start) + ' → ' + U.formatDate(end) + ' (' + sg.status + ')') + '"></span>';
            }).join('');
          })() + '<span class="g-today" style="left:' + pos(today) + '%"></span></div></div>';
      }).join('') + '</div><div class="legend"><span class="lg g-done"></span>Done <span class="lg g-now"></span>In progress <span class="lg g-late"></span>Late <span class="lg g-blocked"></span>Blocked <span class="lg g-plan"></span>Planned</div></section>';
    return html;
  }

  function onboardingDetail(id) {
    var o = S.get('onboardings', id);
    if (!o) return ui.emptyState('search', 'Onboarding not found', 'It may have been deleted.', '<a class="btn" href="#/onboarding">Back</a>');
    var today = U.todayISO();
    var p = U.onboardingProgress(o, today);
    var cu = S.get('customers', o.customerId) || { name: '—' };
    var html = '<a class="back" href="#/onboarding">' + icon('back') + 'Onboarding</a>' +
      ui.pageHeader(cu.name, 'Onboarding · started ' + esc(U.formatDate(o.startDate)) + (o.owner ? ' · owner ' + esc(o.owner) : ''),
        '<a class="btn" href="#/customers/' + esc(o.customerId) + '">' + icon('users') + 'Full journey</a><button class="btn" data-action="edit-onboarding" data-id="' + esc(id) + '">' + icon('edit') + 'Edit dates</button>' +
        (p.complete ? '' : '<button class="btn btn-primary" data-action="ob-next" data-id="' + esc(id) + '">' + icon('check') + 'Complete "' + esc(p.current) + '"</button>'));
    html += '<div class="kpis kpis-sm">' +
      ui.kpi({ label: 'Progress', value: p.pct + '%', sub: p.done + ' of ' + p.total + ' stages' }) +
      ui.kpi({ label: 'Current stage', value: esc(p.current), sub: p.complete ? '' : 'day ' + (p.daysInStage + 1) }) +
      ui.kpi({ label: 'Start date', value: esc(ui.shortDate(o.startDate)) }) +
      ui.kpi({ label: p.complete ? 'End date' : 'Target end', value: esc(ui.shortDate(p.complete ? o.endDate : o.targetEnd)), sub: p.complete ? 'took ' + p.totalDays + ' days' : (p.delayed ? '<b class="hot-txt">' + p.delayDays + ' days behind</b>' : 'on track'), tone: p.delayed ? 'warn' : '' }) +
      '</div>';
    html += '<section class="card"><div class="card-head"><h2>Stages</h2>' + (p.complete ? badge('Completed') : (p.blocked ? badge('Blocked') : '<button class="btn btn-sm" data-action="ob-block" data-id="' + esc(id) + '">Mark blocked</button>')) + '</div>' +
      '<div class="progress progress-lg"><span style="width:' + p.pct + '%"></span></div>' + stepper(o, today, false) + '</section>';
    if (o.notes) html += '<section class="card"><h2>Notes</h2><p>' + esc(o.notes) + '</p></section>';
    return html;
  }

  /* =====================================================================
   * PAYMENTS (date-wise entry book)
   * ===================================================================== */
  function payments() {
    var c = ctx();
    var r = state.ranges.pay;
    var q = state.paySearch.toLowerCase();
    var inRangeAll = c.payments.filter(function (p) { return U.inRange(p.date, r); });
    var list = inRangeAll.filter(function (p) {
      if (state.payMode !== 'All' && p.mode !== state.payMode) return false;
      if (!q) return true;
      var inv = p.invoiceId && S.get('invoices', p.invoiceId);
      return [S.customerName(p.customerId), inv ? inv.number : '', p.reference, p.note].join(' ').toLowerCase().indexOf(q) !== -1;
    }).sort(function (a, b) { return String(b.date).localeCompare(String(a.date)) || String(b.createdAt).localeCompare(String(a.createdAt)); });
    var total = U.sumBy(list, function (p) { return p.amount; });
    var advance = U.sumBy(list.filter(function (p) { return !p.invoiceId; }), function (p) { return p.amount; });
    var prev = U.previousRange(r);
    var prevTotal = prev ? collectedIn(c, prev) : 0;

    var html = ui.pageHeader('Payments', 'Every rupee received, date by date',
      '<button class="btn" data-action="export-payments">' + icon('download') + 'Export</button><button class="btn btn-primary" data-action="new-payment">' + icon('plus') + 'Record payment</button>');
    html += ui.rangePicker('pay', r);
    html += '<div class="kpis kpis-sm">' +
      ui.kpi({ label: 'Collected · ' + (r.label || 'Custom'), ic: 'wallet', value: m(total), sub: prev ? ui.delta(U.percentChange(total, prevTotal)) + ' vs previous period' : '' }) +
      ui.kpi({ label: 'Payments', ic: 'receipt', value: String(list.length), sub: list.length ? 'average ' + m(total / list.length) : '' }) +
      ui.kpi({ label: 'Advance / on account', ic: 'spark', value: m(advance) }) +
      '</div>';
    var modes = S.PAYMENT_MODES.map(function (md) { return { label: md, value: U.sumBy(inRangeAll.filter(function (p) { return p.mode === md; }), function (p) { return p.amount; }) }; }).filter(function (x) { return x.value > 0; }).sort(function (a, b) { return b.value - a.value; });

    html += '<div class="toolbar"><label class="search">' + icon('search') + '<input type="search" id="pay-search" placeholder="Search customer, invoice, UTR" value="' + esc(state.paySearch) + '" aria-label="Search payments"></label><div class="chips">' +
      ['All'].concat(S.PAYMENT_MODES).map(function (md) { return '<button class="chip' + (state.payMode === md ? ' active' : '') + '" data-action="pay-mode" data-mode="' + esc(md) + '">' + esc(md) + '</button>'; }).join('') + '</div></div>';

    if (!c.payments.length) return html + ui.emptyState('wallet', 'No payments recorded yet', 'Record each payment with its date, mode and UTR. Invoices update to Paid or Partly Paid by themselves.', '<button class="btn btn-primary" data-action="new-payment">' + icon('plus') + 'Record payment</button>');

    var byDay = {};
    list.forEach(function (p) { (byDay[p.date] = byDay[p.date] || []).push(p); });
    var dayHtml = Object.keys(byDay).sort().reverse().map(function (d) {
      var ps = byDay[d];
      return '<section class="day"><header class="day-head"><span class="day-date"><b>' + esc(new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })) + '</b>' + (d === c.today ? badge('Today', 'brand') : '') + '</span>' +
        '<span class="muted">' + ui.plural(ps.length, 'payment') + '</span><b class="m">' + esc(money(U.sumBy(ps, function (p) { return p.amount; }))) + '</b></header>' + payList(ps, true) + '</section>';
    }).join('');
    html += '<div class="split"><div class="card flush days">' + (dayHtml || '<p class="muted pad">No payments in this period.</p>') + '</div>' +
      '<aside class="card"><h2>By payment mode</h2>' + (modes.length ? ui.hbars(modes) : '<p class="muted">No payments in this period.</p>') + '</aside></div>';
    return html;
  }

  function receipt(id) {
    var p = S.get('payments', id);
    if (!p) return ui.emptyState('search', 'Payment not found', 'It may have been deleted.', '<a class="btn" href="#/payments">Back to payments</a>');
    var s = S.settings();
    var cu = S.get('customers', p.customerId) || {};
    var inv = p.invoiceId && S.get('invoices', p.invoiceId);
    var st = inv && U.invoiceState(inv, S.list('payments'));
    var no = p.receiptNo || (s.receiptPrefix || 'RCPT-') + String(p.id).slice(-5).toUpperCase();
    return '<div class="no-print"><a class="back" href="#/payments">' + icon('back') + 'Payments</a><div class="page-actions inv-actions">' +
      (cu.phone ? '<button class="btn" data-action="share-receipt" data-id="' + esc(id) + '">' + icon('chat') + 'Send on WhatsApp</button>' : '') +
      '<button class="btn" data-action="print">' + icon('print') + 'Print / PDF</button><button class="btn" data-action="edit-payment" data-id="' + esc(id) + '">' + icon('edit') + 'Edit</button></div></div>' +
      '<article class="invoice card receipt"><header class="inv-head"><div><h2>' + esc(s.businessName) + '</h2><p class="small">' + esc(s.address).replace(/\n/g, '<br>') + '</p>' + (s.gstin ? '<p class="small"><b>GSTIN:</b> ' + esc(s.gstin) + '</p>' : '') + '</div>' +
      '<div class="inv-meta"><h3>PAYMENT RECEIPT</h3><p><b>' + esc(no) + '</b></p><p>Date: ' + ui.date(p.date) + '</p></div></header>' +
      '<div class="receipt-amount"><span>Amount received</span><b>' + esc(money(p.amount)) + '</b></div>' +
      '<table class="table"><tbody>' +
      '<tr><th>Received from</th><td>' + esc(cu.company || cu.name || '—') + (cu.company ? ' (' + esc(cu.name) + ')' : '') + '</td></tr>' +
      '<tr><th>Payment mode</th><td>' + esc(p.mode) + '</td></tr>' +
      (p.reference ? '<tr><th>Reference</th><td>' + esc(p.reference) + '</td></tr>' : '') +
      '<tr><th>Against</th><td>' + (inv ? esc(inv.number) + ' dated ' + ui.date(inv.date) + ' · total ' + esc(money(st.total)) + ' · balance now ' + esc(money(st.balance)) : 'Advance / on account') + '</td></tr>' +
      (p.note ? '<tr><th>Note</th><td>' + esc(p.note) + '</td></tr>' : '') +
      '</tbody></table><p class="inv-sign">For <b>' + esc(s.businessName) + '</b><br><br><span class="muted small">Authorised signatory</span></p></article>';
  }

  /* =====================================================================
   * SALES REPORT (date-wise)
   * ===================================================================== */
  function sales() {
    var c = ctx();
    var r = state.ranges.sales;
    if (r.key === 'all') {
      var first = c.sales.map(function (i) { return i.date; }).concat(c.payments.map(function (p) { return p.date; })).filter(Boolean).sort()[0] || c.today;
      r = { key: 'all', label: 'All time', from: first, to: c.today };
    }
    var prev = U.previousRange(r);
    var inv = c.sales.filter(function (i) { return U.inRange(i.date, r); });
    var pays = c.payments.filter(function (p) { return U.inRange(p.date, r); });
    var billed = U.sumBy(inv, function (i) { return c.inv[i.id].total; });
    var collected = U.sumBy(pays, function (p) { return p.amount; });
    var open = U.sumBy(inv, function (i) { return c.inv[i.id].balance; });
    var newCust = c.customers.filter(function (cu) { return U.inRange(c.stats[cu.id].first, r); }).length;
    var pv = prev ? { billed: billedIn(c, prev), collected: collectedIn(c, prev), n: c.sales.filter(function (i) { return U.inRange(i.date, prev); }).length, newC: c.customers.filter(function (cu) { return U.inRange(c.stats[cu.id].first, prev); }).length } : null;
    var aov = inv.length ? billed / inv.length : 0;
    var d = function (cur, p) { return pv ? ui.delta(U.percentChange(cur, p)) + ' vs previous' : ''; };

    var html = ui.pageHeader('Sales & collections', 'Date-wise sales, money received and what is still due',
      '<button class="btn" data-action="export-sales">' + icon('download') + 'Export day-wise</button>');
    html += ui.rangePicker('sales', state.ranges.sales);
    html += '<div class="kpis">' +
      ui.kpi({ label: 'Billed', ic: 'file', value: m(billed), sub: d(billed, pv && pv.billed) }) +
      ui.kpi({ label: 'Collected', ic: 'wallet', value: m(collected), sub: d(collected, pv && pv.collected) }) +
      ui.kpi({ label: 'Still due from these', ic: 'clock', value: m(open), tone: open ? 'warn' : '', sub: billed ? Math.round((1 - open / billed) * 100) + '% collected' : '' }) +
      ui.kpi({ label: 'Invoices', ic: 'receipt', value: String(inv.length), sub: 'average ' + m(aov) }) +
      ui.kpi({ label: 'New customers', ic: 'users', value: String(newCust), sub: d(newCust, pv && pv.newC) }) +
      '</div>';

    var bks = U.buckets(r.from, r.to);
    var monthly = bks.length && bks[0].key.length === 7;
    var rows = bks.map(function (b) {
      var bi = inv.filter(function (i) { return i.date >= b.from && i.date <= b.to; });
      var bp = pays.filter(function (p) { return p.date >= b.from && p.date <= b.to; });
      return {
        key: b.key, label: monthly ? new Date(b.key + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }) : ui.shortDate(b.key),
        title: monthly ? b.key : U.formatDate(b.key), a: U.sumBy(bi, function (i) { return c.inv[i.id].total; }), b: U.sumBy(bp, function (p) { return p.amount; }), n: bi.length, np: bp.length,
      };
    });
    html += '<section class="card"><div class="card-head"><h2>' + (collected >= billed ? 'Collections kept pace with billing' : 'Billing ran ahead of collections by ' + esc(money(billed - collected))) + '</h2>' +
      '<div class="legend"><span class="lg lg-bar"></span>Billed <span class="lg lg-line"></span>Collected</div></div><div class="fig" id="sales-chart"></div></section>';
    onMount(function () { var el = document.getElementById('sales-chart'); if (el) ui.comboChart(el, rows); });

    var modes = S.PAYMENT_MODES.map(function (md) { return { label: md, value: U.sumBy(pays.filter(function (p) { return p.mode === md; }), function (p) { return p.amount; }) }; }).filter(function (x) { return x.value; }).sort(function (a, b) { return b.value - a.value; });
    var topC = {};
    inv.forEach(function (i) { topC[i.customerId] = (topC[i.customerId] || 0) + c.inv[i.id].total; });
    var topCust = Object.keys(topC).map(function (k) { var cu = S.get('customers', k); return { label: cu ? cu.name : '—', value: U.round2(topC[k]), href: '#/customers/' + k, sub: c.stats[k] ? c.stats[k].segment : '' }; }).sort(function (a, b) { return b.value - a.value; }).slice(0, 6);
    var topP = {};
    inv.forEach(function (i) { (i.items || []).forEach(function (it) { var k = String(it.desc).replace(/\s*\(HSN.*\)$/, ''); topP[k] = (topP[k] || 0) + (Number(it.qty) || 0) * (Number(it.rate) || 0); }); });
    var topProd = Object.keys(topP).map(function (k) { return { label: k, value: U.round2(topP[k]) }; }).sort(function (a, b) { return b.value - a.value; }).slice(0, 6);
    html += '<div class="grid-3">' +
      '<section class="card"><h2>Top customers</h2>' + (topCust.length ? ui.hbars(topCust) : '<p class="muted">No sales in this period.</p>') + '</section>' +
      '<section class="card"><h2>Top products & services</h2>' + (topProd.length ? ui.hbars(topProd) : '<p class="muted">No sales in this period.</p>') + '</section>' +
      '<section class="card"><h2>Payment modes</h2>' + (modes.length ? ui.hbars(modes) : '<p class="muted">No payments in this period.</p>') + '</section>' +
      '</div>';

    var active = rows.filter(function (x) { return x.a || x.b; }).reverse();
    html += '<section class="card flush"><div class="card-head pad"><h2>' + (monthly ? 'Month' : 'Day') + '-wise register</h2><span class="muted">' + ui.plural(active.length, monthly ? 'month' : 'day') + ' with activity</span></div><div class="scroll"><table class="table"><thead><tr><th>' + (monthly ? 'Month' : 'Date') + '</th><th class="num">Invoices</th><th class="num">Billed</th><th class="num">Payments</th><th class="num">Collected</th><th class="num">Net</th></tr></thead><tbody>' +
      active.map(function (x) {
        return '<tr><td class="nowrap">' + esc(x.title) + '</td><td class="num">' + x.n + '</td><td class="num m">' + esc(money(x.a)) + '</td><td class="num">' + x.np + '</td><td class="num m">' + esc(money(x.b)) + '</td><td class="num m ' + (x.b - x.a >= 0 ? 'good-txt' : 'hot-txt') + '">' + esc(money(x.b - x.a)) + '</td></tr>';
      }).join('') +
      '</tbody><tfoot><tr><th>Total</th><th class="num">' + inv.length + '</th><th class="num m">' + esc(money(billed)) + '</th><th class="num">' + pays.length + '</th><th class="num m">' + esc(money(collected)) + '</th><th class="num m">' + esc(money(collected - billed)) + '</th></tr></tfoot></table></div></section>';
    state._salesRows = rows;
    return html;
  }

  /* =====================================================================
   * REPEAT CUSTOMERS
   * ===================================================================== */
  function repeat() {
    var c = ctx(), s = c.s;
    var buyers = c.customers.filter(function (cu) { return c.stats[cu.id].orders > 0; });
    var list = buyers.map(function (cu) { return c.stats[cu.id]; });
    var rr = U.repeatRate(list);
    var rep = buyers.filter(function (cu) { return c.stats[cu.id].orders >= 2; });
    var billedAll = U.sumBy(list, function (x) { return x.billed; });
    var billedRep = U.sumBy(rep, function (cu) { return c.stats[cu.id].billed; });
    var gaps = list.filter(function (x) { return x.avgGap != null; });
    var avgGap = gaps.length ? Math.round(gaps.reduce(function (a, x) { return a + x.avgGap; }, 0) / gaps.length) : null;
    var avgOrders = list.length ? Math.round((list.reduce(function (a, x) { return a + x.orders; }, 0) / list.length) * 10) / 10 : 0;
    var ltvRep = rep.length ? billedRep / rep.length : 0;
    var one = buyers.filter(function (cu) { return c.stats[cu.id].orders === 1; });
    var ltvOne = one.length ? U.sumBy(one, function (cu) { return c.stats[cu.id].billed; }) / one.length : 0;

    var html = ui.pageHeader('Repeat customers', 'Who comes back, how often, and who is slipping away',
      '<a class="btn" href="#/settings">Rules: at risk after ' + s.atRiskDays + ' days</a>');
    if (!buyers.length) return html + ui.emptyState('repeat', 'No purchases yet', 'Repeat data appears once customers have issued invoices.', '<button class="btn btn-primary" data-action="new-invoice">' + icon('plus') + 'New invoice</button>');

    html += '<div class="kpis">' +
      ui.kpi({ label: 'Repeat rate', ic: 'repeat', value: rr + '%', sub: rep.length + ' of ' + buyers.length + ' buyers came back' }) +
      ui.kpi({ label: 'Revenue from repeat buyers', ic: 'chart', value: (billedAll ? Math.round((billedRep / billedAll) * 100) : 0) + '%', sub: m(billedRep) }) +
      ui.kpi({ label: 'Value per repeat buyer', ic: 'star', value: m(ltvRep), sub: ltvOne ? (ltvRep / ltvOne).toFixed(1) + '× a one-time buyer' : '' }) +
      ui.kpi({ label: 'Orders per buyer', ic: 'receipt', value: String(avgOrders), sub: avgGap != null ? 'one every ' + avgGap + ' days' : '' }) +
      '</div>';

    // unit picture: every buyer is a dot, grouped by segment
    var order = ['Loyal', 'Repeat', 'New', 'At risk', 'Lost'];
    html += '<section class="card"><div class="card-head"><h2>' + esc(rep.length ? rep.length + ' customers bought more than once' : 'No customer has bought twice yet') + '</h2><span class="muted">each dot is one customer</span></div><div class="units">' +
      order.map(function (seg) {
        var who = buyers.filter(function (cu) { return c.stats[cu.id].segment === seg; });
        return '<div class="unit-group u-' + seg.replace(' ', '-').toLowerCase() + '"><div class="unit-head"><b>' + who.length + '</b><span>' + esc(seg) + '</span></div><div class="unit-dots">' +
          who.map(function (cu) { return '<a href="#/customers/' + esc(cu.id) + '" title="' + esc(cu.name + ' · ' + c.stats[cu.id].orders + ' orders') + '">' + ui.avatar(cu, 'sm') + '</a>'; }).join('') + '</div>' +
          '<small>' + { Loyal: '5+ orders, active', Repeat: '2–4 orders, active', New: 'first order', 'At risk': 'quiet ' + s.atRiskDays + '+ days', Lost: 'quiet ' + s.lostDays + '+ days' }[seg] + '</small></div>';
      }).join('') + '</div></section>';

    var winback = buyers.filter(function (cu) { var sg = c.stats[cu.id].segment; return sg === 'At risk' || sg === 'Lost'; })
      .sort(function (a, b) { return c.stats[b.id].billed - c.stats[a.id].billed; });
    if (winback.length) {
      html += '<section class="card"><div class="card-head"><h2>Win back ' + ui.plural(winback.length, 'customer') + '</h2><span class="muted">worth ' + m(U.sumBy(winback, function (cu) { return c.stats[cu.id].billed; })) + ' so far</span></div><ul class="simple-list">' +
        winback.map(function (cu) {
          var st = c.stats[cu.id];
          var wa = U.waPhone(cu.phone, s.countryCode);
          var msg = 'Hello ' + cu.name + ', it has been a while! We have something new at ' + s.businessName + ' and would love to serve you again.';
          return '<li><span class="who">' + ui.avatar(cu, 'sm') + '<span><a href="#/customers/' + esc(cu.id) + '"><b>' + esc(cu.name) + '</b></a><small>' + badge(st.segment) + ' last bought ' + esc(U.formatDate(st.last)) + ' · ' + st.daysSinceLast + ' days ago</small></span></span>' +
            '<span class="row-gap"><b class="m">' + esc(money(st.billed)) + '</b>' + (wa ? '<a class="btn btn-sm" href="https://wa.me/' + esc(wa) + '?text=' + encodeURIComponent(msg) + '" target="_blank" rel="noopener noreferrer">' + icon('chat') + 'WhatsApp</a>' : '') + '</span></li>';
        }).join('') + '</ul></section>';
    }

    var sorted = buyers.slice().sort(function (a, b) { return c.stats[b.id].orders - c.stats[a.id].orders || c.stats[b.id].billed - c.stats[a.id].billed; });
    html += '<section class="card flush"><div class="card-head pad"><h2>Purchase history</h2></div><div class="scroll"><table class="table stack"><thead><tr><th>Customer</th><th>Segment</th><th class="num">Orders</th><th class="num">Billed</th><th>First</th><th>Last</th><th class="num">Avg gap</th><th>Next order due</th></tr></thead><tbody>' +
      sorted.map(function (cu) {
        var st = c.stats[cu.id];
        var next = st.avgGap != null ? U.addDays(st.last, st.avgGap) : '';
        return '<tr class="clickable" data-href="#/customers/' + esc(cu.id) + '"><td data-l="Customer"><span class="who">' + ui.avatar(cu, 'xs') + '<b>' + esc(cu.name) + '</b></span></td><td data-l="Segment">' + badge(st.segment) + '</td><td data-l="Orders" class="num">' + st.orders + '</td><td data-l="Billed" class="num m">' + esc(money(st.billed)) + '</td>' +
          '<td data-l="First" class="nowrap">' + ui.date(st.first) + '</td><td data-l="Last" class="nowrap">' + ui.date(st.last) + '</td><td data-l="Avg gap" class="num">' + (st.avgGap != null ? st.avgGap + 'd' : '—') + '</td>' +
          '<td data-l="Next order due" class="nowrap' + (next && next < c.today ? ' hot-txt' : '') + '">' + (next ? ui.date(next) : '—') + '</td></tr>';
      }).join('') + '</tbody></table></div></section>';
    return html;
  }

  /* =====================================================================
   * FOLLOW-UPS
   * ===================================================================== */
  function tasks() {
    var today = U.todayISO();
    var filters = {
      Open: function (t) { return !t.done; }, Today: function (t) { return !t.done && t.due === today; },
      Overdue: function (t) { return !t.done && t.due && t.due < today; }, Done: function (t) { return t.done; }, All: function () { return true; },
    };
    var all = S.list('tasks');
    var rows = all.filter(filters[state.taskFilter]).sort(function (a, b) { return (a.done - b.done) || String(a.due || '9999').localeCompare(String(b.due || '9999')); });
    var html = ui.pageHeader('Follow-ups', ui.plural(all.filter(filters.Open).length, 'open task'), '<button class="btn btn-primary" data-action="new-task">' + icon('plus') + 'New follow-up</button>');
    html += '<div class="toolbar"><div class="chips">' + Object.keys(filters).map(function (f) {
      return '<button class="chip' + (state.taskFilter === f ? ' active' : '') + '" data-action="task-filter" data-filter="' + f + '">' + f + ' <small>' + all.filter(filters[f]).length + '</small></button>';
    }).join('') + '</div></div>';
    if (!rows.length) return html + ui.emptyState('tasks', 'Nothing here', 'Create follow-up reminders so no customer is forgotten.', '<button class="btn btn-primary" data-action="new-task">' + icon('plus') + 'New follow-up</button>');
    return html + '<div class="card">' + taskList(rows) + '</div>';
  }

  /* =====================================================================
   * INVOICES
   * ===================================================================== */
  function invoices() {
    var c = ctx();
    var all = c.invoices.slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)) || String(b.number).localeCompare(String(a.number)); });
    var statuses = ['All', 'Unpaid', 'Partly Paid', 'Overdue', 'Paid', 'Quotation', 'Draft', 'Cancelled'];
    var rows = all.filter(function (i) { return state.invoiceFilter === 'All' || c.inv[i.id].status === state.invoiceFilter; });
    var due = U.sumBy(c.sales, function (i) { return c.inv[i.id].balance; });
    var billed = U.sumBy(c.sales, function (i) { return c.inv[i.id].total; });
    var html = ui.pageHeader('Invoices & quotations', 'Billed ' + m(billed) + ' · still due ' + m(due),
      '<button class="btn" data-action="export-invoices">' + icon('download') + 'Export</button><button class="btn btn-primary" data-action="new-invoice">' + icon('plus') + 'New invoice</button>');
    html += '<div class="toolbar"><div class="chips">' + statuses.map(function (st) {
      var n = st === 'All' ? all.length : all.filter(function (i) { return c.inv[i.id].status === st; }).length;
      return '<button class="chip' + (state.invoiceFilter === st ? ' active' : '') + '" data-action="invoice-filter" data-filter="' + st + '">' + st + ' <small>' + n + '</small></button>';
    }).join('') + '</div></div>';
    if (!all.length) return html + ui.emptyState('file', 'No invoices yet', 'Create GST-ready invoices and quotations, then print or share on WhatsApp.', '<button class="btn btn-primary" data-action="new-invoice">' + icon('plus') + 'New invoice</button>');
    if (!rows.length) return html + '<p class="muted pad">No invoices with this status.</p>';
    return html + '<div class="card flush scroll"><table class="table stack"><thead><tr><th>Number</th><th>Customer</th><th>Date</th><th>Due</th><th>Status</th><th class="num">Total</th><th class="num">Paid</th><th class="num">Balance</th></tr></thead><tbody>' +
      rows.map(function (i) {
        var st = c.inv[i.id];
        return '<tr class="clickable" data-href="#/invoices/' + esc(i.id) + '"><td data-l="Number"><b>' + esc(i.number) + '</b></td><td data-l="Customer">' + esc(S.customerName(i.customerId)) + '</td><td data-l="Date" class="nowrap">' + ui.date(i.date) + '</td><td data-l="Due" class="nowrap">' + ui.date(i.dueDate) + '</td><td data-l="Status">' + badge(st.status) + '</td>' +
          '<td data-l="Total" class="num m"><b>' + esc(money(st.total)) + '</b></td><td data-l="Paid" class="num m">' + esc(money(st.paid)) + '</td><td data-l="Balance" class="num m' + (st.balance ? ' hot-txt' : '') + '">' + esc(money(st.balance)) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function invoiceDetail(id) {
    var inv = S.get('invoices', id);
    if (!inv) return ui.emptyState('search', 'Invoice not found', 'It may have been deleted.', '<a class="btn" href="#/invoices">Back to invoices</a>');
    var s = S.settings();
    var cu = S.get('customers', inv.customerId) || {};
    var t = U.invoiceTotals(inv.items, inv.taxRate, inv.discount);
    var pays = S.list('payments');
    var st = U.invoiceState(inv, pays);
    var mine = pays.filter(function (p) { return p.invoiceId === id; }).sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
    var title = inv.status === 'Quotation' ? 'QUOTATION' : 'TAX INVOICE';
    var half = U.round2(t.tax / 2);
    var html = '<div class="no-print"><a class="back" href="#/invoices">' + icon('back') + 'Invoices</a>' +
      '<div class="page-actions inv-actions">' +
      (U.isSale(inv) && st.balance > 0 ? '<button class="btn btn-primary" data-action="new-payment" data-invoice="' + esc(id) + '">' + icon('plus') + 'Record payment</button>' : '') +
      (inv.status === 'Draft' || inv.status === 'Quotation' ? '<button class="btn" data-action="mark-sent" data-id="' + esc(id) + '">Convert to invoice</button>' : '') +
      (cu.phone ? '<button class="btn" data-action="share-invoice" data-id="' + esc(id) + '">' + icon('chat') + 'WhatsApp</button>' : '') +
      '<button class="btn" data-action="print">' + icon('print') + 'Print / PDF</button><button class="btn" data-action="edit-invoice" data-id="' + esc(id) + '">' + icon('edit') + 'Edit</button></div></div>';
    if (U.isSale(inv)) {
      html += '<section class="card no-print pay-summary"><div><span class="muted">Total</span><b class="m">' + esc(money(st.total)) + '</b></div><div><span class="muted">Paid</span><b class="m good-txt">' + esc(money(st.paid)) + '</b></div><div><span class="muted">Balance</span><b class="m' + (st.balance ? ' hot-txt' : '') + '">' + esc(money(st.balance)) + '</b></div><div>' + badge(st.status) + '</div>' +
        '<div class="progress"><span style="width:' + (st.total ? Math.min(100, (st.paid / st.total) * 100) : 0) + '%"></span></div>' +
        (mine.length ? payList(mine, false) : '<p class="muted">No payment recorded against this invoice yet.</p>') + '</section>';
    }
    html += '<article class="invoice card">' +
      '<header class="inv-head"><div><h2>' + esc(s.businessName) + '</h2><p class="small">' + esc(s.address).replace(/\n/g, '<br>') + '</p><p class="small">' + [s.phone, s.email].filter(Boolean).map(esc).join(' · ') + '</p>' + (s.gstin ? '<p class="small"><b>GSTIN:</b> ' + esc(s.gstin) + '</p>' : '') + '</div>' +
      '<div class="inv-meta"><h3>' + title + '</h3><p><b>' + esc(inv.number) + '</b></p><p>Date: ' + ui.date(inv.date) + '</p>' + (inv.dueDate ? '<p>Due: ' + ui.date(inv.dueDate) + '</p>' : '') + '<p>' + badge(st.status) + '</p></div></header>' +
      '<section class="inv-bill"><span class="muted small">BILL TO</span><p><b>' + esc(cu.company || cu.name || '—') + '</b></p>' + (cu.company ? '<p>' + esc(cu.name) + '</p>' : '') + (cu.address ? '<p class="small">' + esc(cu.address) + '</p>' : '') + '<p class="small">' + [cu.city, cu.phone, cu.email].filter(Boolean).map(esc).join(' · ') + '</p>' + (cu.gstin ? '<p class="small"><b>GSTIN:</b> ' + esc(cu.gstin) + '</p>' : '') + '</section>' +
      '<div class="scroll"><table class="table inv-table"><thead><tr><th>#</th><th>Description</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Amount</th></tr></thead><tbody>' +
      inv.items.map(function (it, i) { return '<tr><td>' + (i + 1) + '</td><td>' + esc(it.desc) + '</td><td class="num">' + esc(it.qty) + '</td><td class="num">' + esc(money(it.rate)) + '</td><td class="num">' + esc(money(it.qty * it.rate)) + '</td></tr>'; }).join('') +
      '</tbody></table></div>' +
      '<div class="inv-totals"><div><span>Subtotal</span><b>' + esc(money(t.subtotal)) + '</b></div>' +
      (t.discount ? '<div><span>Discount</span><b>− ' + esc(money(t.discount)) + '</b></div>' : '') +
      (t.tax ? (s.currency === 'INR'
        ? '<div><span>CGST (' + (inv.taxRate / 2) + '%)</span><b>' + esc(money(half)) + '</b></div><div><span>SGST (' + (inv.taxRate / 2) + '%)</span><b>' + esc(money(U.round2(t.tax - half))) + '</b></div>'
        : '<div><span>Tax (' + inv.taxRate + '%)</span><b>' + esc(money(t.tax)) + '</b></div>') : '') +
      '<div class="grand"><span>Total</span><b>' + esc(money(t.total)) + '</b></div>' +
      (st.paid ? '<div><span>Paid</span><b>− ' + esc(money(st.paid)) + '</b></div><div class="grand"><span>Balance due</span><b>' + esc(money(st.balance)) + '</b></div>' : '') + '</div>' +
      (inv.notes ? '<footer class="inv-notes"><span class="muted small">NOTES & TERMS</span><p>' + esc(inv.notes).replace(/\n/g, '<br>') + '</p></footer>' : '') +
      '<p class="inv-sign">For <b>' + esc(s.businessName) + '</b><br><br><span class="muted small">Authorised signatory</span></p></article>';
    return html;
  }

  /* =====================================================================
   * PRODUCTS
   * ===================================================================== */
  function products() {
    var q = state.productSearch.toLowerCase();
    var all = S.list('products');
    var rows = all.filter(function (p) { return !q || [p.name, p.sku, p.hsn, p.description].join(' ').toLowerCase().indexOf(q) !== -1; }).sort(function (a, b) { return a.name.localeCompare(b.name); });
    var html = ui.pageHeader('Products & services', ui.plural(all.length, 'item') + ' in your catalogue', '<button class="btn btn-primary" data-action="new-product">' + icon('plus') + 'Add item</button>');
    html += '<div class="toolbar"><label class="search">' + icon('search') + '<input type="search" id="product-search" placeholder="Search products" value="' + esc(state.productSearch) + '" aria-label="Search products"></label></div>';
    if (!all.length) return html + ui.emptyState('box', 'No products yet', 'Add what you sell so you can build invoices in seconds.', '<button class="btn btn-primary" data-action="new-product">' + icon('plus') + 'Add item</button>');
    return html + '<div class="card flush scroll"><table class="table stack"><thead><tr><th>Name</th><th>SKU</th><th>HSN/SAC</th><th class="num">Price</th><th>Unit</th><th class="num">Stock</th></tr></thead><tbody>' +
      rows.map(function (p) {
        var low = p.stock !== '' && p.stock != null && Number(p.stock) <= 5;
        return '<tr class="clickable" data-action="edit-product" data-id="' + esc(p.id) + '"><td data-l="Name"><b>' + esc(p.name) + '</b></td><td data-l="SKU">' + esc(p.sku) + '</td><td data-l="HSN/SAC">' + esc(p.hsn) + '</td><td data-l="Price" class="num m">' + esc(money(p.price)) + '</td><td data-l="Unit">' + esc(p.unit) + '</td><td data-l="Stock" class="num' + (low ? ' hot-txt' : '') + '">' + (p.stock === '' || p.stock == null ? '—' : esc(p.stock)) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  /* =====================================================================
   * SETTINGS (business, stages, security, Google Sheets, data)
   * ===================================================================== */
  function settings() {
    var s = S.settings();
    var F = ui.fieldHtml;
    var industries = Object.keys(S.INDUSTRY_PRESETS);
    var sheetsLinked = root.CRM.sheets.linked(s);
    var sheetUrl = s.sheetId ? 'https://docs.google.com/spreadsheets/d/' + encodeURIComponent(s.sheetId) + '/edit' : '';
    var theme = root.CRM.app.theme();
    var html = ui.pageHeader('Settings', 'Business profile, stages, security, Google Sheets and backups');
    html += '<nav class="settings-nav">' + [['biz', 'Business'], ['stages', 'Stages'], ['security', 'Security'], ['sheets', 'Google Sheets'], ['data', 'Data & backup']].map(function (x) { return '<a href="#/settings" data-action="jump" data-to="set-' + x[0] + '">' + x[1] + '</a>'; }).join('') + '</nav>';

    html += '<form id="settings-form" class="settings-form">' +
      '<section class="card form-grid" id="set-biz"><h2 class="full">Business profile</h2>' +
      F({ name: 'businessName', label: 'Business name', required: true }, s.businessName) +
      F({ name: 'ownerName', label: 'Your name' }, s.ownerName) +
      F({ name: 'phone', label: 'Business phone' }, s.phone) +
      F({ name: 'email', label: 'Business email', type: 'email' }, s.email) +
      F({ name: 'gstin', label: 'GSTIN' }, s.gstin) +
      F({ name: 'industry', label: 'Industry', type: 'select', options: industries }, s.industry) +
      F({ name: 'address', label: 'Address (shown on invoices and receipts)', type: 'textarea', rows: 2, full: true }, s.address) +
      F({ name: 'currency', label: 'Currency', type: 'select', options: ['INR', 'USD', 'EUR', 'GBP', 'AED'] }, s.currency) +
      F({ name: 'countryCode', label: 'WhatsApp country code', hint: '91 for India' }, s.countryCode) +
      F({ name: 'taxRate', label: 'Default GST %', type: 'number', min: 0 }, s.taxRate) +
      F({ name: 'invoicePrefix', label: 'Invoice number prefix' }, s.invoicePrefix) +
      F({ name: 'receiptPrefix', label: 'Receipt number prefix' }, s.receiptPrefix) +
      F({ name: 'invoiceTerms', label: 'Default invoice terms', type: 'textarea', rows: 2, full: true }, s.invoiceTerms) +
      '</section>' +
      '<section class="card form-grid" id="set-stages"><h2 class="full">Stages & rules</h2>' +
      F({ name: 'stages', label: 'Sales pipeline stages (one per line)', type: 'textarea', rows: 7, hint: 'Stages with "Won" or "Lost" count as closed. A deal moved to Won starts onboarding.' }, s.stages.join('\n')) +
      F({ name: 'onboardingStages', label: 'Onboarding stages (one per line)', type: 'textarea', rows: 7, hint: 'Each customer moves through these after saying yes.' }, s.onboardingStages.join('\n')) +
      F({ name: 'onboardingDays', label: 'Target days per onboarding stage', type: 'number', min: 1 }, s.onboardingDays) +
      F({ name: 'atRiskDays', label: '"At risk" after days without purchase', type: 'number', min: 1 }, s.atRiskDays) +
      F({ name: 'lostDays', label: '"Lost" after days without purchase', type: 'number', min: 1 }, s.lostDays) +
      '<div class="field"><label>Presets</label><button type="button" class="btn" data-action="apply-industry">Use stages for my industry</button></div>' +
      '</section>' +
      '<div class="sticky-save"><span class="muted">Changes are encrypted and saved on this device.</span><button type="submit" class="btn btn-primary">Save settings</button></div>' +
      '</form>';

    html += '<section class="card" id="set-security"><div class="card-head"><h2>' + icon('shield') + ' Security</h2>' + badge('AES-256 encrypted', 'good') + '</div>' +
      '<p>Your data is locked with your passcode using AES-256-GCM. The passcode is never stored. Nobody else, including us, can read your data without it. If you forget the passcode, the data cannot be recovered, so keep an encrypted backup.</p>' +
      '<div class="form-grid"><div class="field"><label for="f-autolock">Auto-lock when idle</label><select id="f-autolock">' + [1, 2, 5, 10, 15, 30, 60].map(function (n) { return '<option value="' + n + '"' + (Number(s.autoLockMin) === n ? ' selected' : '') + '>' + n + ' minutes</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label for="f-theme">Appearance</label><select id="f-theme">' + ['auto', 'light', 'dark'].map(function (t) { return '<option value="' + t + '"' + (theme === t ? ' selected' : '') + '>' + { auto: 'Match device', light: 'Light', dark: 'Dark' }[t] + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="row-gap"><button class="btn" data-action="lock">' + icon('lock') + 'Lock now</button><button class="btn" data-action="change-passcode">Change passcode</button><button class="btn" data-action="privacy">' + icon('eyeoff') + 'Hide amounts on screen</button></div></section>';

    html += '<section class="card" id="set-sheets"><div class="card-head"><h2>' + icon('sheet') + ' Google Sheets</h2>' + (sheetsLinked ? badge('Linked', 'good') : badge('Not linked')) + '</div>' +
      '<p>Two-way sync with your own Google Sheet. The app writes customers, payments, invoices, day-wise sales, onboarding, deals and follow-ups, one tab each. Rows you type into the <b>New Payments</b> and <b>New Leads</b> tabs are filled into the app automatically. Only your Google account receives the data.</p>' +
      '<ol class="steps"><li>Open <a href="https://sheets.new" target="_blank" rel="noopener">sheets.new</a> to create a blank Google Sheet, and copy its link from the address bar.</li>' +
      '<li>Paste the link below and click <b>Connect &amp; sync</b>.</li>' +
      '<li>When Claude asks, allow <b>Google Sheets</b> for this app. If Google Sheets is not connected yet, add it in claude.ai → Settings → Connectors.</li>' +
      '<li>To add data from the sheet, type into the orange tabs <b>New Payments</b> (Customer and Amount; a blank Date means today) and <b>New Leads</b> (Name, Phone…). The app picks them up, then clears those rows so nothing is added twice. It checks on unlock, every minute on the Live screen, every 5 minutes with auto-sync on, and when you click Connect &amp; sync.</li></ol>' +
      '<form id="sheets-form" class="form-grid">' +
      F({ name: 'sheetId', label: 'Google Sheet link', placeholder: 'https://docs.google.com/spreadsheets/d/…/edit', full: true }, sheetUrl) +
      F({ name: 'sheetsAuto', label: 'Sync automatically after changes (every 30 seconds at most)', type: 'checkbox', full: true }, s.sheetsAuto) +
      '<div class="form-actions full"><span class="muted" id="sync-status">' + (s.lastSync ? 'Last sync ' + esc(new Date(s.lastSync).toLocaleString('en-IN')) : 'Never synced') + '</span><span class="spacer"></span>' +
      (sheetUrl ? '<a class="btn" href="' + esc(sheetUrl) + '" target="_blank" rel="noopener">Open sheet</a>' : '') +
      '<button type="submit" class="btn">Save</button><button type="submit" class="btn btn-primary" data-sync="1">' + icon('cloud') + 'Connect &amp; sync</button></div>' +
      '<details class="full alt-sync"' + (s.sheetsUrl && !s.sheetId ? ' open' : '') + '><summary>Using the app file outside Claude? Connect with Apps Script instead</summary>' +
      '<ol class="steps"><li>In your Google Sheet open <b>Extensions → Apps Script</b>.</li><li>Delete what is there, paste the script below and click <b>Save</b>.</li><li>Click <b>Deploy → New deployment → Web app</b>. Set <i>Execute as</i> Me and <i>Who has access</i> Anyone. Click <b>Deploy</b> and allow access.</li><li>Paste the <b>Web app URL</b> below, leave the sheet link above empty, and click <b>Connect &amp; sync</b>.</li></ol>' +
      '<div class="field full"><label for="sheets-script">Apps Script (contains your private token)</label><textarea id="sheets-script" rows="7" readonly spellcheck="false">' + esc(root.CRM.sheets.appsScript(s.sheetsToken)) + '</textarea>' +
      '<div class="row-gap"><button type="button" class="btn btn-sm" data-action="copy-script">Copy script</button><button type="button" class="btn btn-sm" data-action="new-token">New token</button></div></div>' +
      F({ name: 'sheetsUrl', label: 'Web app URL', placeholder: 'https://script.google.com/macros/s/…/exec', full: true }, s.sheetsUrl) +
      '</details></form>' +
      '<p class="muted small">No Google account? Use <b>Export</b> on Payments, Sales, Invoices or Customers and open the CSV in Google Sheets or Excel.</p></section>';

    html += '<section class="card" id="set-data"><h2>Data & backup</h2><p class="muted">Backups are encrypted with your current passcode. Restore them on any device with the same passcode.</p>' +
      '<div class="row-gap"><button class="btn btn-primary" data-action="export-backup">' + icon('download') + 'Download encrypted backup</button><button class="btn" data-action="import-backup">' + icon('upload') + 'Restore backup</button>' +
      '<button class="btn" data-action="seed-demo">' + icon('spark') + 'Load demo data</button><button class="btn btn-ghost-danger" data-action="reset-data">' + icon('trash') + 'Erase all data</button></div></section>';
    return html;
  }

  /* ======================================================================
   * LIVE: today's payments and leads, or a whole month, refreshed every minute
   * ==================================================================== */
  function addedOn(cu) { return String(cu.createdAt || '').slice(0, 10); }
  function monthLabel(ym) { return new Date(ym + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }); }

  function live() {
    var c = ctx();
    var month = state.liveMonth || c.today.slice(0, 7);
    var isToday = state.liveView === 'today';
    var from = isToday ? c.today : month + '-01';
    var to = isToday ? c.today : U.monthEnd(from);
    if (!isToday && to > c.today) to = c.today;
    var inPeriod = function (d) { return d >= from && d <= to; };

    var pays = c.payments.filter(function (p) { return inPeriod(p.date); })
      .sort(function (a, b) { return String(b.date).localeCompare(String(a.date)) || String(b.createdAt).localeCompare(String(a.createdAt)); });
    var leads = c.customers.filter(function (cu) { return inPeriod(addedOn(cu)) && cu.type !== 'Vendor' && cu.type !== 'Partner'; })
      .sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });
    var converted = leads.filter(function (cu) { return cu.type === 'Customer' || c.stats[cu.id].orders > 0 || c.payments.some(function (p) { return p.customerId === cu.id; }); });
    var collected = U.sumBy(pays, function (p) { return p.amount; });
    var billed = U.sumBy(c.sales.filter(function (i) { return inPeriod(i.date); }), function (i) { return c.inv[i.id].total; });

    // same stretch of the previous day / month, for the comparison line
    var prevFrom, prevTo;
    if (isToday) { prevFrom = prevTo = U.addDays(c.today, -1); }
    else { prevFrom = U.addMonths(from, -1); prevTo = U.addDays(prevFrom, U.daysBetween(from, to)); }
    var prevCollected = U.sumBy(c.payments.filter(function (p) { return p.date >= prevFrom && p.date <= prevTo; }), function (p) { return p.amount; });
    var prevLeads = c.customers.filter(function (cu) { var d = addedOn(cu); return d >= prevFrom && d <= prevTo; }).length;
    var vs = isToday ? ' vs yesterday' : ' vs same days last month';

    var linked = root.CRM.sheets.linked(c.s);
    var now = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    var html = ui.pageHeader('Live', '<span class="live-dot" aria-hidden="true"></span>Updated ' + esc(now) + (linked ? ' · Google Sheet checked every minute' : ' · refreshes every minute'),
      '<button class="btn" data-action="new-lead">' + icon('plus') + 'Lead</button><button class="btn btn-primary" data-action="new-payment">' + icon('plus') + 'Payment</button>');

    html += '<div class="toolbar live-bar"><div class="chips">' +
      '<button class="chip' + (isToday ? ' active' : '') + '" data-action="live-view" data-view="today">Today</button>' +
      '<button class="chip' + (!isToday ? ' active' : '') + '" data-action="live-view" data-view="month">Month</button></div>' +
      (!isToday ? '<div class="month-nav"><button class="icon-btn" data-action="live-month" data-step="-1" aria-label="Previous month">‹</button><b>' + esc(monthLabel(month)) + '</b>' +
        '<button class="icon-btn" data-action="live-month" data-step="1" aria-label="Next month"' + (month >= c.today.slice(0, 7) ? ' disabled' : '') + '>›</button></div>' : '<b class="live-date">' + esc(new Date(c.today + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })) + '</b>') +
      '</div>';

    // big figures in short form (₹3.07 L) so they never get cut off; the exact figure shows on hover
    var big = function (n) { return Math.abs(n) >= 100000 ? '<span class="m" title="' + esc(money(n)) + '">' + esc(ui.moneyShort(n)) + '</span>' : m(n); };
    html += '<div class="kpis">' +
      ui.kpi({ label: 'Collected', ic: 'wallet', value: big(collected), sub: ui.delta(U.percentChange(collected, prevCollected)) + vs, tone: 'brand' }) +
      ui.kpi({ label: 'Payments', ic: 'receipt', value: String(pays.length), sub: pays.length ? 'average ' + big(collected / pays.length) : 'none yet' }) +
      ui.kpi({ label: 'New leads', ic: 'users', value: String(leads.length), sub: ui.delta(U.percentChange(leads.length, prevLeads)) + vs }) +
      ui.kpi({ label: 'Converted', ic: 'star', value: String(converted.length), sub: leads.length ? Math.round(converted.length / leads.length * 100) + '% of new leads' : 'no new leads' }) +
      (!isToday ? ui.kpi({ label: 'Billed', ic: 'file', value: big(billed) }) : '') +
      '</div>';

    var payHtml = pays.length ? payList(pays, true) : '<div class="pad">' + ui.emptyState('wallet', isToday ? 'No payment yet today' : 'No payments this month', 'Record one here, or type it into the New Payments tab of your Google Sheet.', '<button class="btn btn-primary btn-sm" data-action="new-payment">' + icon('plus') + 'Payment</button>') + '</div>';
    var leadHtml = leads.length ? '<ul class="lead-list">' + leads.map(function (cu) {
      var isLead = !converted.some(function (x) { return x.id === cu.id; });
      return '<li><a class="lead-main" href="#/customers/' + esc(cu.id) + '">' + ui.avatar(cu, 'sm') + '<span><b>' + esc(cu.name) + '</b><small>' +
        esc([cu.company, cu.city, cu.source, isToday ? '' : ui.shortDate(addedOn(cu))].filter(Boolean).join(' · ')) + '</small></span></a>' +
        badge(isLead ? 'Lead' : 'Converted', isLead ? '' : 'good') + '<span class="lead-acts">' + ui.contactLinks(cu) + '</span></li>';
    }).join('') + '</ul>' : '<div class="pad">' + ui.emptyState('users', isToday ? 'No new lead today' : 'No new leads this month', 'Add one here, or type it into the New Leads tab of your Google Sheet.', '<button class="btn btn-sm" data-action="new-lead">' + icon('plus') + 'Lead</button>') + '</div>';

    html += '<div class="split live-split"><section class="card flush"><div class="card-head pad-x"><h2>' + icon('wallet') + ' Payments</h2><b class="m">' + esc(money(collected)) + '</b></div>' + payHtml + '</section>' +
      '<section class="card flush"><div class="card-head pad-x"><h2>' + icon('users') + ' New leads</h2><span class="muted">' + leads.length + '</span></div>' + leadHtml + '</section></div>';

    if (!isToday) {
      var rows = [], d = to, tot = { n: 0, amt: 0, leads: 0 };
      while (d >= from) {
        var dp = pays.filter(function (p) { return p.date === d; });
        var dl = leads.filter(function (cu) { return addedOn(cu) === d; }).length;
        var amt = U.sumBy(dp, function (p) { return p.amount; });
        tot.n += dp.length; tot.amt += amt; tot.leads += dl;
        rows.push('<tr' + (dp.length || dl ? '' : ' class="dim"') + '><td>' + esc(new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short' })) + (d === c.today ? ' ' + badge('Today', 'brand') : '') + '</td>' +
          '<td class="num">' + (dp.length || '—') + '</td><td class="num m">' + (amt ? esc(money(amt)) : '—') + '</td><td class="num">' + (dl || '—') + '</td></tr>');
        d = U.addDays(d, -1);
      }
      html += '<section class="card"><div class="card-head"><h2>Day by day · ' + esc(monthLabel(month)) + '</h2><button class="btn btn-sm" data-action="export-live">' + icon('download') + 'Export</button></div>' +
        '<div class="table-wrap"><table class="table day-table"><thead><tr><th>Date</th><th class="num">Payments</th><th class="num">Collected</th><th class="num">New leads</th></tr></thead><tbody>' + rows.join('') + '</tbody>' +
        '<tfoot><tr><th>Total</th><th class="num">' + tot.n + '</th><th class="num m">' + esc(money(tot.amt)) + '</th><th class="num">' + tot.leads + '</th></tr></tfoot></table></div></section>';
      state._liveRows = [['Date', 'Payments', 'Collected', 'New leads']].concat(rows.map(function (_, i) {
        var day = U.addDays(to, -i);
        var dp = pays.filter(function (p) { return p.date === day; });
        return [day, dp.length, U.sumBy(dp, function (p) { return p.amount; }), leads.filter(function (cu) { return addedOn(cu) === day; }).length];
      }));
    }
    return html;
  }

  root.CRM.views = {
    state: state, mounts: mounts, ctx: ctx,
    dashboard: dashboard, customers: customers, journey: journey, pipeline: pipeline, onboarding: onboarding, onboardingDetail: onboardingDetail,
    payments: payments, receipt: receipt, sales: sales, repeat: repeat, tasks: tasks, invoices: invoices, invoiceDetail: invoiceDetail,
    products: products, settings: settings, live: live,
  };
})(window);
