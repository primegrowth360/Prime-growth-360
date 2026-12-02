/* Samudra by TRILOK Group: motion and interactions.
 * Depends on GSAP + ScrollTrigger + Lenis (vendored in js/vendor) and js/data.js. */
(function () {
  'use strict';

  var D = window.SAMUDRA;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hasGsap = !!(window.gsap && window.ScrollTrigger);
  var lenis = null;

  /* ---------------------------------------------------------- static bits */
  $$('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });
  $$('[data-rera]').forEach(function (el) { el.textContent = D.contact.rera; });
  $$('[data-tel]').forEach(function (el) { el.href = 'tel:' + D.contact.phone; });
  $$('[data-whatsapp]').forEach(function (el) {
    el.href = 'https://wa.me/' + D.contact.whatsapp + '?text=' + encodeURIComponent('Hello, I would like to know more about Samudra by TRILOK Group.');
    el.target = '_blank'; el.rel = 'noopener';
  });

  /* ---------------------------------------------------------- split headings into words */
  function splitWords(el) {
    var walk = function (node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (n) {
        if (n.nodeType === 3) {
          var parts = n.textContent.split(/(\s+)/);
          var frag = document.createDocumentFragment();
          parts.forEach(function (p) {
            if (!p) return;
            if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(' ')); return; }
            var w = document.createElement('span'); w.className = 'w';
            var i = document.createElement('span'); i.textContent = p;
            w.appendChild(i); frag.appendChild(w);
          });
          node.replaceChild(frag, n);
        } else if (n.nodeType === 1 && n.tagName !== 'BR') walk(n);
      });
    };
    walk(el);
    return $$('.w > span', el);
  }

  /* ---------------------------------------------------------- residences explorer */
  var PLATE = { A: { x: 60, y: 80, w: 380, h: 440 }, B: { x: 560, y: 80, w: 380, h: 440 } };
  var BEDS = { '3bhk': '3', '4bhk': '4', duplex: '4', penthouse: '3 + Library' };
  var NOTE = { duplex: 'Lower level shown', penthouse: 'Main level shown' };
  var COLORS = ['rgba(176,141,87,.30)', 'rgba(132,150,128,.32)'];
  var SVGNS = 'http://www.w3.org/2000/svg';
  var fmt = function (n) { return n.toLocaleString('en-IN'); };
  function svg(tag, attrs, parent) {
    var e = document.createElementNS(SVGNS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  var levelsEl = $('.explorer__levels'), plate = $('.plate'), tip = $('.plate-tip'), legend = $('.explorer__legend');
  var current = D.levels[0];

  D.levels.forEach(function (lv, i) {
    var b = document.createElement('button');
    b.className = 'lvl'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', i === 0 ? 'true' : 'false');
    b.innerHTML = '<small>' + lv.name + '</small><span>' + lv.title + '</span>';
    b.addEventListener('click', function () { selectLevel(lv, b); });
    levelsEl.appendChild(b);
  });

  function selectLevel(lv, btn) {
    current = lv;
    $$('.lvl', levelsEl).forEach(function (x) { x.setAttribute('aria-selected', x === btn ? 'true' : 'false'); });
    drawPlate();
  }

  function drawPlate() {
    var lv = current;
    $('.explorer__level-name').textContent = lv.name + ' · ' + lv.title;
    $('.explorer__level-desc').textContent = lv.desc;
    plate.innerHTML = '';
    svg('rect', { x: 50, y: 70, width: 900, height: 460, rx: 6, class: 'outline' }, plate);
    // stepped balcony band along the sea side
    svg('path', { d: 'M60 520 H230 V556 H420 V520 H580 V556 H770 V520 H940 V540 H60Z', class: 'deckband' }, plate);
    var core = svg('g', {}, plate);
    svg('rect', { x: 448, y: 170, width: 104, height: 260, class: 'core' }, core);
    [0, 1, 2].forEach(function (k) { svg('rect', { x: 462, y: 186 + k * 52, width: 34, height: 40, class: 'core' }, core); });
    svg('text', { x: 500, y: 400, 'text-anchor': 'middle', class: 'sea', style: 'font-size:10px;letter-spacing:.3em' }, core).textContent = 'CORE';
    svg('text', { x: 500, y: 610, 'text-anchor': 'middle', class: 'sea' }, plate).textContent = 'A R A B I A N   S E A';

    legend.innerHTML = '';
    lv.units.forEach(function (u, i) {
      var box = i === 0 ? PLATE.A : PLATE.B, mirror = i === 1;
      var g = svg('g', { class: 'u', tabindex: 0, role: 'button', 'aria-label': u.name + ', ' + fmt(u.carpet) + ' sq ft carpet' }, plate);
      svg('rect', { x: box.x, y: box.y, width: box.w, height: box.h, class: 'ufill', fill: COLORS[i], stroke: 'rgba(242,237,228,.35)' }, g);
      var rooms = svg('g', { class: 'rooms' }, g);
      D.plans[u.type].forEach(function (r) {
        if (r[5] === 'deck' || r[2] >= 480) return;
        var sx = box.w / 720, sy = box.h / 420;
        var x = (r[1] - 40) * sx, w = r[3] * sx;
        if (mirror) x = box.w - x - w;
        svg('rect', { x: box.x + x, y: box.y + (r[2] - 60) * sy, width: w, height: r[4] * sy }, rooms);
      });
      svg('text', { x: box.x + box.w / 2, y: box.y + box.h / 2 + 6, 'text-anchor': 'middle' }, g).textContent = u.id;
      svg('text', { x: box.x + box.w / 2, y: box.y + box.h / 2 + 34, 'text-anchor': 'middle', class: 'sub' }, g).textContent = fmt(u.carpet) + ' sq ft';

      g.addEventListener('mousemove', function (e) {
        var r = plate.parentNode.getBoundingClientRect();
        tip.style.left = (e.clientX - r.left) + 'px'; tip.style.top = (e.clientY - r.top) + 'px';
        tip.innerHTML = '<b>' + u.name + '</b>' + fmt(u.carpet) + ' sq ft · ' + u.facing + '<br>Click to view the plan';
        tip.classList.add('is-on');
      });
      g.addEventListener('mouseleave', function () { tip.classList.remove('is-on'); });
      g.addEventListener('click', function () { openUnit(u, lv); });
      g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openUnit(u, lv); } });

      var l = document.createElement('span');
      l.innerHTML = '<i style="background:' + COLORS[i].replace(/[\d.]+\)$/, '.9)') + '"></i>Residence ' + u.id + ' · ' + u.name;
      legend.appendChild(l);
    });
    if (hasGsap && !reduce) gsap.from($$('.u', plate), { opacity: 0, y: 14, duration: .8, stagger: .12, ease: 'power3.out' });
  }
  drawPlate();

  /* unit drawer */
  var unitEl = $('.unit'), lastFocus = null;
  function openUnit(u, lv) {
    tip.classList.remove('is-on');
    lastFocus = document.activeElement;
    $('.unit__eyebrow').textContent = lv.name + ' · Residence ' + u.id;
    $('#unit-title').textContent = u.name;
    var spec = [['Carpet area', fmt(u.carpet) + ' sq ft'], ['Sun deck', fmt(u.deck) + ' sq ft'], ['Bedrooms', BEDS[u.type]],
      ['Bathrooms', u.bath], ['Facing', u.facing], ['Car parks', u.parking]];
    $('.unit__spec').innerHTML = spec.map(function (s) { return '<div><dt>' + s[0] + '</dt><dd>' + s[1] + '</dd></div>'; }).join('');
    drawUnitPlan(u.type);
    $('[data-enquire]').onclick = function () {
      var sel = $('.form select');
      var map = { '3bhk': 0, '4bhk': 1, duplex: 2, penthouse: 3 };
      sel.selectedIndex = map[u.type];
      closeUnit();
    };
    unitEl.classList.add('is-open'); unitEl.setAttribute('aria-hidden', 'false');
    if (lenis) lenis.stop();
    $('.unit__close').focus();
  }
  function closeUnit() {
    unitEl.classList.remove('is-open'); unitEl.setAttribute('aria-hidden', 'true');
    if (lenis) lenis.start();
    if (lastFocus) lastFocus.focus();
  }
  $$('[data-close]', unitEl).forEach(function (b) { b.addEventListener('click', closeUnit); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && unitEl.classList.contains('is-open')) closeUnit(); });

  function drawUnitPlan(type) {
    var s = $('.unit-svg'); s.innerHTML = '';
    D.plans[type].forEach(function (r) {
      svg('rect', { x: r[1], y: r[2], width: r[3], height: r[4], class: r[5] ? 'k-' + r[5] : '' }, s);
      var words = r[0].split(' '), lines = r[0].length * 8.2 > r[3] - 12 && words.length > 1
        ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : [r[0]];
      lines.forEach(function (ln, i) {
        svg('text', { x: r[1] + r[3] / 2, y: r[2] + r[4] / 2 + 4 + (i - (lines.length - 1) / 2) * 16, 'text-anchor': 'middle' }, s).textContent = ln;
      });
    });
    svg('text', { x: 400, y: 552, 'text-anchor': 'middle', class: 'sea' }, s).textContent = 'ARABIAN SEA';
    if (NOTE[type]) svg('text', { x: 760, y: 40, 'text-anchor': 'end', class: 'sea', style: 'letter-spacing:.2em' }, s).textContent = NOTE[type].toUpperCase();
    if (hasGsap && !reduce) gsap.from($$('rect', s), { opacity: 0, scale: .96, transformOrigin: '50% 50%', duration: .6, stagger: .03, ease: 'power2.out', delay: .2 });
  }

  /* ---------------------------------------------------------- amenities */
  var amItems = $$('.amenities__list li'), amImgs = $$('.amenities__media img');
  amItems.forEach(function (li, i) {
    var act = function () {
      amItems.forEach(function (x, j) { x.classList.toggle('is-active', j === i); });
      amImgs.forEach(function (x, j) { x.classList.toggle('is-active', j === i); });
    };
    li.addEventListener('mouseenter', act);
    li.querySelector('button').addEventListener('focus', act);
    li.querySelector('button').addEventListener('click', act);
  });

  /* ---------------------------------------------------------- mobile menu */
  var burger = $('.nav__burger'), menu = $('.menu');
  burger.addEventListener('click', function () {
    var open = burger.getAttribute('aria-expanded') !== 'true';
    burger.setAttribute('aria-expanded', open); menu.classList.toggle('is-open', open); menu.setAttribute('aria-hidden', !open);
  });
  $$('a', menu).forEach(function (a) { a.addEventListener('click', function () { burger.click(); }); });

  /* ---------------------------------------------------------- enquiry form → WhatsApp */
  var form = $('.form'), msg = $('.form__msg');
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var F = form.elements, name = F.name.value.trim(), phone = F.phone.value.trim(), interest = F.interest.value;
    var ok = true;
    $$('label', form).forEach(function (l) { l.classList.remove('bad'); });
    if (name.length < 2) { F.name.parentNode.classList.add('bad'); ok = false; }
    if (phone.replace(/\D/g, '').length < 10) { F.phone.parentNode.classList.add('bad'); ok = false; }
    form.classList.toggle('has-error', !ok);
    if (!ok) { msg.textContent = 'Please add your name and a 10-digit phone number.'; return; }
    var text = 'Hello TRILOK Group, I am interested in Samudra.\nName: ' + name + '\nPhone: ' + phone + '\nInterested in: ' + interest;
    window.open('https://wa.me/' + D.contact.whatsapp + '?text=' + encodeURIComponent(text), '_blank', 'noopener');
    msg.textContent = 'Thank you, ' + name.split(' ')[0] + '. Our relationship team will call you within one working day.';
    form.reset();
  });

  /* ---------------------------------------------------------- nav theme + hide on scroll */
  var nav = $('.nav'), sections = $$('main > section, .footer'), lastY = 0, heroLight = true;
  function navUpdate() {
    var y = window.scrollY;
    nav.classList.toggle('is-scrolled', y > 40);
    nav.classList.toggle('is-hidden', y > lastY && y > 600 && !menu.classList.contains('is-open'));
    lastY = y;
    var probe = 36, theme = 'dark';
    for (var i = 0; i < sections.length; i++) {
      var r = sections[i].getBoundingClientRect();
      if (r.top <= probe && r.bottom > probe) { theme = sections[i].getAttribute('data-theme'); break; }
    }
    if (sections[0].getBoundingClientRect().bottom > probe && heroLight) theme = 'light';
    nav.classList.toggle('on-light', theme === 'light');
  }
  window.addEventListener('scroll', navUpdate, { passive: true });

  /* ---------------------------------------------------------- no-animation fallback */
  var clouds = $('.clouds');
  if (!hasGsap || reduce) {
    heroLight = false;
    document.body.classList.remove('is-loading');
    var ld = $('.loader'); if (ld) ld.remove();
    $$('.slide').forEach(function (s) { s.style.clipPath = 'none'; });
    navUpdate();
    return;
  }

  /* ---------------------------------------------------------- smooth scroll */
  gsap.registerPlugin(ScrollTrigger);
  if (window.Lenis) {
    lenis = new Lenis({ duration: 1.25, easing: function (t) { return Math.min(1, 1.001 - Math.pow(2, -10 * t)); }, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(function (t) { lenis.raf(t * 1000); });
    gsap.ticker.lagSmoothing(0);
    lenis.stop();
    $$('a[href^="#"]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        var id = a.getAttribute('href'); if (id.length < 2 && id !== '#') return;
        var t = id === '#' || id === '#top' ? 0 : $(id); if (t === null) return;
        e.preventDefault(); lenis.scrollTo(t, { duration: 1.8 });
      });
    });
  }

  /* ---------------------------------------------------------- clouds */
  var cloudEls = [];
  (function makeClouds() {
    var n = window.innerWidth < 700 ? 14 : 22;
    for (var i = 0; i < n; i++) {
      var c = document.createElement('div'); c.className = 'cloud';
      var s = 40 + Math.random() * 60; // vw
      var ang = (i / n) * Math.PI * 2 + Math.random() * .5, rad = Math.random() * 34;
      c.style.width = s + 'vw'; c.style.height = (s * .62) + 'vw';
      c.style.left = (50 + Math.cos(ang) * rad - s / 2) + '%';
      c.style.top = (50 + Math.sin(ang) * rad * .8 - s * .31) + '%';
      c.dataset.dx = Math.cos(ang) * (80 + Math.random() * 60);
      c.dataset.dy = Math.sin(ang) * (50 + Math.random() * 50);
      clouds.appendChild(c); cloudEls.push(c);
    }
  })();

  /* ---------------------------------------------------------- loader → intro */
  var heroWords = splitWords($('.hero h1'));
  gsap.set(heroWords, { yPercent: 110 });
  gsap.set('.hero__title', { color: '#1c1b18' });
  gsap.set(['.hero__title .eyebrow', '.hero__tag', '.scroll-cue'], { opacity: 0, y: 16 });
  var counter = { v: 0 };
  gsap.timeline()
    .to(counter, { v: 100, duration: 1.6, ease: 'power2.inOut', onUpdate: function () { $('[data-count]').textContent = Math.round(counter.v); } })
    .to('.loader__mark', { opacity: 0, y: -20, duration: .6, ease: 'power2.in' }, '-=.2')
    .to('.loader', { clipPath: 'inset(0 0 100% 0)', duration: 1.1, ease: 'expo.inOut' })
    .add(function () { document.body.classList.remove('is-loading'); $('.loader').remove(); if (lenis) lenis.start(); })
    .from('.hero__clouds', { scale: 1.25, duration: 2.4, ease: 'expo.out' }, '-=.9')
    .from(cloudEls, { scale: 1.3, opacity: 0, duration: 1.6, stagger: .03, ease: 'power3.out' }, '<')
    .to(heroWords, { yPercent: 0, duration: 1.4, stagger: .08, ease: 'expo.out' }, '-=1.3')
    .to(['.hero__title .eyebrow', '.hero__tag', '.scroll-cue'], { opacity: 1, y: 0, duration: 1, stagger: .1, ease: 'power3.out' }, '-=1');

  /* hero scroll: part the clouds and descend to the tower */
  var heroTl = gsap.timeline({
    scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom bottom', scrub: 1,
      onUpdate: function (st) { heroLight = st.progress < .28; navUpdate(); } },
  });
  heroTl
    .fromTo('.hero__bg', { scale: 1.6, yPercent: -6 }, { scale: 1, yPercent: 0, ease: 'none', duration: 1 }, 0)
    .to('.scroll-cue', { opacity: 0, duration: .1 }, 0)
    .fromTo('.hero__clouds', { scale: 1, opacity: 1 }, { scale: 2.4, opacity: 0, ease: 'power1.in', duration: .5 }, 0)
    .to('.hero__title', { color: '#f2ede4', duration: .25 }, .12);
  cloudEls.forEach(function (c) {
    heroTl.to(c, { xPercent: +c.dataset.dx, yPercent: +c.dataset.dy, scale: 1.8, opacity: 0, ease: 'power1.in', duration: .55 }, 0);
  });
  heroTl.to('.hero__title', { yPercent: -30, opacity: 0, ease: 'power1.in', duration: .3 }, .7);

  /* ---------------------------------------------------------- generic reveals */
  $$('.reveal-words').forEach(function (el) {
    var w = splitWords(el);
    gsap.fromTo(w, { yPercent: 110 }, { yPercent: 0, duration: 1.3, stagger: .06, ease: 'expo.out', scrollTrigger: { trigger: el, start: 'top 85%' } });
  });
  $$('.reveal').forEach(function (el) {
    gsap.from(el, { y: 40, opacity: 0, duration: 1.2, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 88%' } });
  });
  $$('[data-parallax]').forEach(function (img) {
    gsap.fromTo(img, { yPercent: -9 }, { yPercent: 0, ease: 'none', scrollTrigger: { trigger: img.parentNode, start: 'top bottom', end: 'bottom top', scrub: true } });
  });

  /* why: drift + counters */
  gsap.fromTo('.why__media img', { yPercent: -10, scale: 1.15 }, { yPercent: 0, scale: 1, ease: 'none', scrollTrigger: { trigger: '.why', start: 'top bottom', end: 'bottom top', scrub: true } });
  $$('.stat').forEach(function (el) {
    var o = { v: 0 };
    gsap.to(o, { v: +el.dataset.to, duration: 2, ease: 'power2.out', scrollTrigger: { trigger: el, start: 'top 90%' }, onUpdate: function () { el.textContent = Math.round(o.v); } });
  });

  /* tower: open the frame */
  gsap.timeline({ scrollTrigger: { trigger: '.tower__frame', start: 'top 85%', end: 'bottom 60%', scrub: 1 } })
    .to('.tower__frame', { clipPath: 'inset(0% 0% 0% 0%)', ease: 'none' }, 0)
    .to('.tower__frame img', { scale: 1, ease: 'none' }, 0);

  /* arches stagger */
  gsap.from('.arch-card', { yPercent: 18, opacity: 0, duration: 1.4, stagger: .12, ease: 'expo.out', scrollTrigger: { trigger: '.arches', start: 'top 80%' } });
  gsap.from('.arch img', { scale: 1.3, duration: 2, stagger: .12, ease: 'expo.out', scrollTrigger: { trigger: '.arches', start: 'top 80%' } });

  /* interiors: stacked wipes */
  var slides = $$('.slide'), countEl = $('.interiors__count b');
  slides[0].classList.add('is-first');
  var inTl = gsap.timeline({ scrollTrigger: { trigger: '.interiors', start: 'top top', end: 'bottom bottom', scrub: 1,
    onUpdate: function (st) { countEl.textContent = '0' + Math.min(slides.length, 1 + Math.floor(st.progress * slides.length * .999 + .18)); } } });
  slides.forEach(function (s, i) {
    var img = s.querySelector('img'), txt = s.querySelector('.slide__txt');
    if (i > 0) inTl.fromTo(s, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', ease: 'power2.inOut', duration: 1 }, i - .5);
    inTl.fromTo(img, { scale: 1.18 }, { scale: 1, ease: 'none', duration: 1.5 }, Math.max(0, i - .5));
    if (i > 0) inTl.from(txt, { y: 60, opacity: 0, duration: .5, ease: 'power2.out' }, i - .1);
  });

  /* pool: grow the arch to full bleed */
  gsap.timeline({ scrollTrigger: { trigger: '.pool', start: 'top top', end: 'bottom bottom', scrub: 1 } })
    .to('.pool__frame', { clipPath: 'inset(0% 0% 0% 0% round 0px 0px 0px 0px)', ease: 'power1.inOut' }, 0)
    .to('.pool__frame img', { scale: 1, ease: 'none' }, 0)
    .to('.pool__label', { opacity: 1, duration: .3 }, .7);

  /* marquee */
  gsap.fromTo('.marquee__row:not(.marquee__row--rev)', { xPercent: 0 }, { xPercent: -35, ease: 'none', scrollTrigger: { trigger: '.marquee', start: 'top bottom', end: 'bottom top', scrub: true } });
  gsap.fromTo('.marquee__row--rev', { xPercent: -35 }, { xPercent: 0, ease: 'none', scrollTrigger: { trigger: '.marquee', start: 'top bottom', end: 'bottom top', scrub: true } });

  /* specs + places stagger */
  gsap.from('.places li', { y: 30, opacity: 0, duration: 1, stagger: .08, ease: 'power3.out', scrollTrigger: { trigger: '.places', start: 'top 90%' } });
  gsap.from('.map__pin', { y: -20, opacity: 0, duration: .9, stagger: .1, ease: 'back.out(2)', scrollTrigger: { trigger: '.map', start: 'top 70%' } });

  /* arch reveal */
  gsap.timeline({ scrollTrigger: { trigger: '.reveal-arch', start: 'top top', end: 'bottom bottom', scrub: 1 } })
    .to('.reveal-arch__mask', { clipPath: 'inset(0% 0% 0% 0% round 0px 0px 0px 0px)', ease: 'power2.inOut' }, 0)
    .to('.reveal-arch__mask img', { scale: 1, ease: 'none' }, 0)
    .fromTo('.reveal-arch__word', { yPercent: 40, opacity: 0 }, { yPercent: 0, opacity: 1, ease: 'power2.out', duration: .4 }, .6);

  /* contact entrance */
  gsap.from(['.contact .h-xl', '.form', '.contact__alt'], { y: 50, opacity: 0, duration: 1.2, stagger: .12, ease: 'power3.out', scrollTrigger: { trigger: '.contact', start: 'top 70%' } });
  gsap.from('.footer__word', { yPercent: 40, opacity: 0, duration: 1.6, ease: 'expo.out', scrollTrigger: { trigger: '.footer', start: 'top 80%' } });

  window.addEventListener('load', function () { ScrollTrigger.refresh(); });
  navUpdate();
})();
