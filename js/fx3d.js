/* Prime Growth 360 — lightweight 3D on canvas (no libraries, works offline).
 *  FX.skyline(canvas, values, opts)  3D bar city of daily figures, slowly orbiting
 *  FX.orb(canvas)                    particle globe with orbit rings for the lock screen
 *  FX.tilt(root)                     3D tilt for any .tilt element under the pointer
 * Animation stops by itself when the canvas leaves the page, and is static
 * under prefers-reduced-motion. */
(function (root) {
  'use strict';

  var reduce = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function css(el, name, fallback) {
    var v = getComputedStyle(el).getPropertyValue(name).trim();
    return v || fallback;
  }

  function hexToRgb(c) {
    var m = String(c).trim().match(/^#?([0-9a-f]{6})$/i);
    if (m) { var n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
    var r = String(c).match(/rgba?\(([^)]+)\)/);
    if (r) return r[1].split(',').slice(0, 3).map(function (x) { return parseFloat(x); });
    return [47, 211, 154];
  }
  function shade(rgb, k, a) {
    return 'rgba(' + Math.round(Math.min(255, rgb[0] * k)) + ',' + Math.round(Math.min(255, rgb[1] * k)) + ',' + Math.round(Math.min(255, rgb[2] * k)) + ',' + (a == null ? 1 : a) + ')';
  }

  /** Sizes the canvas for the device pixel ratio; returns {w,h,ctx}. */
  function fit(canvas) {
    var dpr = Math.min(root.devicePixelRatio || 1, 2);
    var w = canvas.clientWidth || 300, h = canvas.clientHeight || 150;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    }
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w: w, h: h, ctx: ctx };
  }

  /** Runs draw(t) every frame while the canvas is in the page. */
  function loop(canvas, draw) {
    var start = performance.now();
    var raf = 0;
    function frame(now) {
      if (!canvas.isConnected) return;
      if (!document.hidden) draw((now - start) / 1000);
      if (!reduce) raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return function stop() { cancelAnimationFrame(raf); };
  }

  /* ---------- 3D maths ---------- */
  function project(p, cam) {
    // rotate around Y (yaw) then X (pitch), then perspective
    var cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
    var x = p[0] * cy - p[2] * sy;
    var z = p[0] * sy + p[2] * cy;
    var cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    var y = p[1] * cp - z * sp;
    var z2 = p[1] * sp + z * cp;
    var f = cam.dist / (cam.dist + z2);
    return [cam.cx + x * f * cam.scale, cam.cy - y * f * cam.scale, z2];
  }

  /**
   * 3D skyline: one cuboid per value standing on a floor grid.
   * opts: { highlight: index to draw in the accent colour, accent: css colour }
   */
  function skyline(canvas, values, opts) {
    opts = opts || {};
    var vals = (values || []).map(function (v) { return Math.max(0, Number(v) || 0); });
    var n = Math.max(vals.length, 1);
    var max = Math.max.apply(null, vals.concat([1]));
    var pointer = 0, target = 0;
    canvas.addEventListener('pointermove', function (e) {
      var r = canvas.getBoundingClientRect();
      target = ((e.clientX - r.left) / r.width - 0.5) * 0.5;
    });
    canvas.addEventListener('pointerleave', function () { target = 0; });

    return loop(canvas, function (t) {
      var f = fit(canvas), ctx = f.ctx, w = f.w, h = f.h;
      ctx.clearRect(0, 0, w, h);
      var brand = hexToRgb(css(canvas, '--fx-bar', '#2fd39a'));
      var accent = hexToRgb(css(canvas, '--fx-accent', '#ff7a50'));
      var grid = css(canvas, '--fx-grid', 'rgba(255,255,255,0.10)');
      pointer += (target - pointer) * 0.06;
      var hmax = Math.max(2.4, n * 0.3);
      var cam = {
        yaw: -0.5 + (reduce ? 0 : Math.sin(t * 0.25) * 0.12) + pointer,
        pitch: 0.38,
        dist: n * 1.6 + 6,
        scale: Math.min(w / (n * 1.02 + 1.5), h / (hmax * 1.05 + n * 0.2 + 1)),
        cx: w * 0.5,
        cy: h * 0.8,
      };
      var span = n * 1.0;
      var x0 = -span / 2;
      var depth = 0.8;
      var grow = reduce ? 1 : Math.min(1, t / 1.1);
      var ease = 1 - Math.pow(1 - grow, 3);

      // floor grid
      ctx.lineWidth = 1;
      ctx.strokeStyle = grid;
      for (var gx = 0; gx <= n; gx += Math.max(1, Math.round(n / 10))) {
        var a = project([x0 + gx, 0, -1.6], cam), b = project([x0 + gx, 0, 1.6], cam);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      }
      [-1.6, 0, 1.6].forEach(function (gz) {
        var a2 = project([x0 - 0.3, 0, gz], cam), b2 = project([x0 + span + 0.3, 0, gz], cam);
        ctx.beginPath(); ctx.moveTo(a2[0], a2[1]); ctx.lineTo(b2[0], b2[1]); ctx.stroke();
      });

      // bars, far to near (painter's algorithm)
      var bars = vals.map(function (v, i) {
        var hgt = (v / max) * hmax * ease + 0.04;
        var bx = x0 + i + 0.14, bw = 0.72;
        var c = project([bx + bw / 2, hgt / 2, 0], cam);
        return { i: i, x: bx, w: bw, h: hgt, z: c[2] };
      }).sort(function (p, q) { return q.z - p.z; });

      bars.forEach(function (b) {
        var col = b.i === opts.highlight ? accent : brand;
        var z1 = -depth / 2, z2 = depth / 2;
        var P = [
          [b.x, 0, z1], [b.x + b.w, 0, z1], [b.x + b.w, 0, z2], [b.x, 0, z2],
          [b.x, b.h, z1], [b.x + b.w, b.h, z1], [b.x + b.w, b.h, z2], [b.x, b.h, z2],
        ].map(function (p) { return project(p, cam); });
        var faces = [
          { idx: [3, 2, 6, 7], k: 0.78 },  // front (towards viewer)
          { idx: [0, 1, 5, 4], k: 0.55 },  // back
          { idx: [1, 2, 6, 5], k: 0.62 },  // right
          { idx: [0, 3, 7, 4], k: 0.92 },  // left
          { idx: [4, 5, 6, 7], k: 1.18 },  // top
        ];
        faces.map(function (fc) {
          var q = fc.idx.map(function (k) { return P[k]; });
          return { q: q, k: fc.k, z: (q[0][2] + q[1][2] + q[2][2] + q[3][2]) / 4 };
        }).sort(function (p, q) { return q.z - p.z; }).forEach(function (fc) {
          var q = fc.q;
          ctx.beginPath();
          ctx.moveTo(q[0][0], q[0][1]);
          for (var m = 1; m < 4; m++) ctx.lineTo(q[m][0], q[m][1]);
          ctx.closePath();
          ctx.fillStyle = shade(col, fc.k, 1);
          ctx.fill();
          ctx.strokeStyle = shade(col, 1.35, 0.35);
          ctx.stroke();
        });
      });

      // soft reflection glow under the city
      var g = ctx.createRadialGradient(w / 2, h * 0.8, 10, w / 2, h * 0.8, w * 0.6);
      g.addColorStop(0, shade(brand, 1, 0.16));
      g.addColorStop(1, shade(brand, 1, 0));
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
    });
  }

  /** Lock-screen globe: Fibonacci sphere of points with two tilted orbit rings. */
  function orb(canvas) {
    var N = 520;
    var pts = [];
    for (var i = 0; i < N; i++) {
      var y = 1 - (i / (N - 1)) * 2;
      var r = Math.sqrt(1 - y * y);
      var th = i * 2.399963229728653;
      pts.push([Math.cos(th) * r, y, Math.sin(th) * r]);
    }
    var mx = 0, my = 0;
    root.addEventListener('pointermove', function (e) {
      mx = (e.clientX / root.innerWidth - 0.5);
      my = (e.clientY / root.innerHeight - 0.5);
    });
    return loop(canvas, function (t) {
      var f = fit(canvas), ctx = f.ctx, w = f.w, h = f.h;
      ctx.clearRect(0, 0, w, h);
      var brand = hexToRgb(css(canvas, '--fx-bar', '#2fd39a'));
      var accent = hexToRgb(css(canvas, '--fx-accent', '#ff7a50'));
      var R = Math.min(w, h) * 0.34;
      var cam = { yaw: t * 0.22 + mx * 0.8, pitch: 0.35 + my * 0.5, dist: 3.2, scale: R, cx: w * 0.5, cy: h * 0.5 };
      var proj = pts.map(function (p) { return project(p, cam); }).sort(function (a, b) { return b[2] - a[2]; });
      proj.forEach(function (p) {
        var near = (1 - p[2]) / 2; // 0 far .. 1 near
        ctx.fillStyle = shade(brand, 0.7 + near * 0.6, 0.18 + near * 0.75);
        ctx.beginPath(); ctx.arc(p[0], p[1], 0.8 + near * 1.9, 0, Math.PI * 2); ctx.fill();
      });
      [[1.45, 0.9, brand], [1.7, -0.5, accent]].forEach(function (ring, k) {
        ctx.beginPath();
        for (var a = 0; a <= 64; a++) {
          var ang = (a / 64) * Math.PI * 2;
          var p = [Math.cos(ang) * ring[0], Math.sin(ang) * ring[0] * Math.sin(ring[1]), Math.sin(ang) * ring[0] * Math.cos(ring[1])];
          var q = project(p, cam);
          if (a === 0) ctx.moveTo(q[0], q[1]); else ctx.lineTo(q[0], q[1]);
        }
        ctx.strokeStyle = shade(ring[2], 1, k ? 0.45 : 0.3);
        ctx.lineWidth = 1.2;
        ctx.stroke();
        // a satellite travelling on each ring
        var sa = t * (k ? -0.9 : 0.6);
        var sp = project([Math.cos(sa) * ring[0], Math.sin(sa) * ring[0] * Math.sin(ring[1]), Math.sin(sa) * ring[0] * Math.cos(ring[1])], cam);
        ctx.fillStyle = shade(ring[2], 1.2, 1);
        ctx.beginPath(); ctx.arc(sp[0], sp[1], 3.4, 0, Math.PI * 2); ctx.fill();
      });
    });
  }

  /** 3D tilt that follows the pointer on any .tilt element (event delegation). */
  function tilt(scope) {
    if (reduce || !root.matchMedia('(hover: hover)').matches) return;
    var active = null;
    scope.addEventListener('pointermove', function (e) {
      var el = e.target.closest && e.target.closest('.tilt');
      if (active && active !== el) { active.style.transform = ''; active = null; }
      if (!el) return;
      active = el;
      var r = el.getBoundingClientRect();
      var px = (e.clientX - r.left) / r.width - 0.5;
      var py = (e.clientY - r.top) / r.height - 0.5;
      el.style.transform = 'perspective(900px) rotateX(' + (-py * 7).toFixed(2) + 'deg) rotateY(' + (px * 9).toFixed(2) + 'deg) translateZ(6px)';
      el.style.setProperty('--gx', ((px + 0.5) * 100).toFixed(1) + '%');
      el.style.setProperty('--gy', ((py + 0.5) * 100).toFixed(1) + '%');
    });
    scope.addEventListener('pointerleave', function () { if (active) { active.style.transform = ''; active = null; } }, true);
  }

  root.CRM = root.CRM || {};
  root.CRM.fx = { skyline: skyline, orb: orb, tilt: tilt, reduced: reduce };
})(window);
