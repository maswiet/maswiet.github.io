/* Laboratorium virtual — Fisika Gelombang (Teknik Mesin UMY)
   Setiap <figure class="lab" data-lab="nama"> diaktifkan oleh fungsi LABS[nama]. */
(function () {
  'use strict';

  var C = {
    text: '#1F1F1B', muted: '#5F625C', border: '#D8D2C5', grid: '#ECE8DF',
    accent: '#8A2D1F', support: '#2F5D62', blue: '#2F6FB0', rust: '#B8501F',
    orange: '#D9822B', axis: '#5B6472', paper: '#FCFBF8'
  };
  var FONT = '12px Inter, system-ui, sans-serif';
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- utilitas ---------- */
  function $(root, sel) { return root.querySelector(sel); }
  function $$(root, sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); }
  function num(root, key) { var el = $(root, '[data-in="' + key + '"]'); return el ? parseFloat(el.value) : NaN; }
  function out(root, key, txt) { var el = $(root, '[data-out="' + key + '"]'); if (el) el.textContent = txt; }
  function ro(root, key, txt) { var el = $(root, '[data-ro="' + key + '"]'); if (el) el.textContent = txt; }
  function fx(v, d) { return v.toFixed(d); }
  function idn(v, d) { // format angka gaya Indonesia: koma desimal, titik ribuan
    return v.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function canvasCtx(cv, aspect) {
    var dpr = window.devicePixelRatio || 1;
    var w = cv.clientWidth || 600;
    var h = Math.round(w * aspect);
    if (cv._w !== w || cv._dpr !== dpr) {
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      cv.style.height = h + 'px'; cv._w = w; cv._dpr = dpr;
    }
    var ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.font = FONT; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    return { ctx: ctx, w: w, h: h };
  }

  function line(ctx, x1, y1, x2, y2, color, width, dash) {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width || 1;
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore();
  }
  function text(ctx, s, x, y, color, align, base, font) {
    ctx.save(); ctx.fillStyle = color || C.text; ctx.textAlign = align || 'left';
    ctx.textBaseline = base || 'alphabetic'; if (font) ctx.font = font; ctx.fillText(s, x, y); ctx.restore();
  }
  function dot(ctx, x, y, r, fill, stroke) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
  }
  function arrow(ctx, x1, y1, x2, y2, color, width) {
    var a = Math.atan2(y2 - y1, x2 - x1), hl = 8;
    line(ctx, x1, y1, x2, y2, color, width || 2);
    ctx.save(); ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - hl * Math.cos(a - 0.4), y2 - hl * Math.sin(a - 0.4));
    ctx.lineTo(x2 - hl * Math.cos(a + 0.4), y2 - hl * Math.sin(a + 0.4));
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function plotFrame(ctx, P, opt) { // P = {x0,y0,x1,y1} pixel box; opt: xr, yr, xticks, yticks, xl, yl, fmtX, fmtY
    ctx.save();
    var i, v, px, py;
    (opt.yticks || []).forEach(function (v) {
      py = P.y1 - (v - opt.yr[0]) / (opt.yr[1] - opt.yr[0]) * (P.y1 - P.y0);
      line(ctx, P.x0, py, P.x1, py, C.grid, 1);
      text(ctx, opt.fmtY ? opt.fmtY(v) : String(v), P.x0 - 6, py, C.muted, 'right', 'middle');
    });
    (opt.xticks || []).forEach(function (v) {
      px = P.x0 + (v - opt.xr[0]) / (opt.xr[1] - opt.xr[0]) * (P.x1 - P.x0);
      line(ctx, px, P.y0, px, P.y1, C.grid, 1);
      text(ctx, opt.fmtX ? opt.fmtX(v) : String(v), px, P.y1 + 14, C.muted, 'center', 'middle');
    });
    line(ctx, P.x0, P.y1, P.x1, P.y1, C.axis, 1);
    line(ctx, P.x0, P.y0, P.x0, P.y1, C.axis, 1);
    if (opt.xl) text(ctx, opt.xl, (P.x0 + P.x1) / 2, P.y1 + 32, C.muted, 'center', 'middle');
    if (opt.yl) { ctx.translate(Math.max(14, P.x0 - 38), (P.y0 + P.y1) / 2); ctx.rotate(-Math.PI / 2); text(ctx, opt.yl, 0, 0, C.muted, 'center', 'middle'); }
    ctx.restore();
    return {
      X: function (x) { return P.x0 + (x - opt.xr[0]) / (opt.xr[1] - opt.xr[0]) * (P.x1 - P.x0); },
      Y: function (y) { return P.y1 - (y - opt.yr[0]) / (opt.yr[1] - opt.yr[0]) * (P.y1 - P.y0); }
    };
  }
  function curve(ctx, n, fn, color, width, dash) { // fn(i/n) -> [px,py]
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width || 2; if (dash) ctx.setLineDash(dash);
    ctx.beginPath();
    for (var i = 0; i <= n; i++) { var p = fn(i / n); if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]); }
    ctx.stroke(); ctx.restore();
  }
  function wavelengthRGB(nm) { // perkiraan warna spektral
    var r = 0, g = 0, b = 0;
    if (nm < 440) { r = -(nm - 440) / 60; b = 1; }
    else if (nm < 490) { g = (nm - 440) / 50; b = 1; }
    else if (nm < 510) { g = 1; b = -(nm - 510) / 20; }
    else if (nm < 580) { r = (nm - 510) / 70; g = 1; }
    else if (nm < 645) { r = 1; g = -(nm - 645) / 65; }
    else { r = 1; }
    var f = nm < 420 ? 0.3 + 0.7 * (nm - 380) / 40 : nm > 700 ? 0.3 + 0.7 * (780 - nm) / 80 : 1;
    return [Math.round(255 * Math.pow(r * f, 0.8)), Math.round(255 * Math.pow(g * f, 0.8)), Math.round(255 * Math.pow(b * f, 0.8))];
  }

  /* ---------- animasi bersama ---------- */
  var animated = [];
  function animate(root, state, draw) {
    var item = { root: root, state: state, draw: draw, visible: true, last: null };
    state.playing = !reduceMotion;
    var btn = $(root, '[data-play]');
    function label() { if (btn) { btn.textContent = state.playing ? 'Jeda' : 'Putar'; btn.setAttribute('aria-pressed', String(state.playing)); } }
    if (btn) btn.addEventListener('click', function () { state.playing = !state.playing; item.last = null; label(); draw(); });
    label();
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { es.forEach(function (e) { item.visible = e.isIntersecting; item.last = null; }); }).observe(root);
    }
    animated.push(item);
    return item;
  }
  function loop(ts) {
    animated.forEach(function (it) {
      if (!it.state.playing || !it.visible) return;
      var dt = it.last == null ? 0 : Math.min(0.05, (ts - it.last) / 1000);
      it.last = ts;
      if (it.state.step) it.state.step(dt); else it.state.t += dt;
      it.draw();
    });
    requestAnimationFrame(loop);
  }

  function bindInputs(root, onChange) {
    $$(root, 'input,select').forEach(function (el) { el.addEventListener('input', onChange); el.addEventListener('change', onChange); });
  }
  function seg(root, key, onChange) {
    var btns = $$(root, '[data-seg="' + key + '"] button');
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        btns.forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
        onChange(b.getAttribute('data-v'));
      });
    });
    var cur = btns.filter(function (b) { return b.getAttribute('aria-pressed') === 'true'; })[0] || btns[0];
    return cur ? cur.getAttribute('data-v') : null;
  }

  var LABS = {};

  /* ================= PERTEMUAN 1 ================= */

  // Lab 1 — parameter gelombang berjalan
  LABS.wave = function (root) {
    var cv = $(root, 'canvas'), st = { t: 0.82 };
    function draw() {
      var A = num(root, 'A'), f = num(root, 'f'), c = num(root, 'c');
      var lam = c / f, k = 2 * Math.PI / lam, w = 2 * Math.PI * f, t = st.t;
      out(root, 'A', fx(A, 1) + ' m'); out(root, 'f', fx(f, 1) + ' Hz'); out(root, 'c', fx(c, 1).replace('.0', '') + ' m/s');
      ro(root, 'lambda', fx(lam, 2) + ' m'); ro(root, 'T', fx(1 / f, 2) + ' s'); ro(root, 't', fx(t % 100, 2) + ' s');
      var g = canvasCtx(cv, 0.42), ctx = g.ctx;
      var P = { x0: 44, y0: 14, x1: g.w - 12, y1: g.h - 40 };
      var m = plotFrame(ctx, P, { xr: [0, 10], yr: [-2.2, 2.2], xticks: [0, 2, 4, 6, 8, 10], yticks: [-2, -1, 0, 1, 2], xl: 'Posisi x (m)', yl: 'u (m)' });
      curve(ctx, 600, function (s) { var x = 10 * s; return [m.X(x), m.Y(A * Math.cos(k * x - w * t))]; }, C.blue, 2.5);
      // partikel medium di x = 2,5 m: hanya bergerak naik-turun
      var xp = 2.5, up = A * Math.cos(k * xp - w * t);
      line(ctx, m.X(xp), m.Y(A), m.X(xp), m.Y(-A), C.accent, 1, [3, 3]);
      dot(ctx, m.X(xp), m.Y(up), 6, C.accent);
      text(ctx, 'partikel medium', m.X(xp) + 9, m.Y(A) - 2, C.accent, 'left', 'middle');
      // satu puncak yang bergerak (fase konstan)
      var xc = ((w * t) / k) % lam; while (xc < 0) xc += lam;
      for (var xx = xc; xx <= 10; xx += lam) { dot(ctx, m.X(xx), m.Y(A), 4, null, C.support); }
      // panjang gelombang
      var xa = xc + lam <= 10 ? xc : xc - lam;
      if (xa >= 0 && xa + lam <= 10) {
        var yy = m.Y(-A) + 14 > P.y1 - 4 ? P.y1 - 6 : m.Y(-A) + 14;
        arrow(ctx, m.X(xa + lam / 2), yy, m.X(xa), yy, C.support, 1.2); arrow(ctx, m.X(xa + lam / 2), yy, m.X(xa + lam), yy, C.support, 1.2);
        text(ctx, 'λ', m.X(xa + lam / 2), yy - 8, C.support, 'center', 'middle');
      }
    }
    animate(root, st, draw); bindInputs(root, draw); draw(); root._draw = draw;
  };

  // Gelombang transversal vs longitudinal
  LABS.wavetypes = function (root) {
    var cv = $(root, 'canvas'), st = { t: 0 };
    function draw() {
      var g = canvasCtx(cv, 0.42), ctx = g.ctx, W = g.w, H = g.h, N = 34, t = st.t;
      var k = 2 * Math.PI / (W * 0.45), w = 2 * Math.PI * 0.6, x0 = 20, x1 = W - 20;
      text(ctx, 'Transversal: osilasi ⟂ arah rambat', 16, 18, C.text, 'left', 'middle', '600 13px Inter, sans-serif');
      text(ctx, 'Longitudinal: osilasi ∥ arah rambat (rapatan & renggangan)', 16, H / 2 + 12, C.text, 'left', 'middle', '600 13px Inter, sans-serif');
      var yT = H * 0.28, yL = H * 0.78, amp = H * 0.1;
      for (var i = 0; i < N; i++) {
        var x = x0 + (x1 - x0) * i / (N - 1);
        var u = Math.sin(k * x - w * t);
        dot(ctx, x, yT - amp * u, i === 10 ? 5.5 : 4, i === 10 ? C.accent : C.blue);
        // longitudinal: 3 baris partikel
        for (var r = -1; r <= 1; r++) dot(ctx, x + 0.35 * (x1 - x0) / N * 2.2 * u, yL + r * 11, i === 10 && r === 0 ? 5.5 : 3.2, i === 10 && r === 0 ? C.accent : C.support);
      }
      arrow(ctx, W - 120, H / 2 - 6, W - 30, H / 2 - 6, C.muted, 1.5);
      text(ctx, 'arah rambat', W - 75, H / 2 - 16, C.muted, 'center', 'middle');
    }
    animate(root, st, draw); draw(); root._draw = draw;
  };

  // Gelombang berdiri, mode normal
  LABS.standing = function (root) {
    var cv = $(root, 'canvas'), st = { t: 0, n: 2 };
    st.n = parseInt(seg(root, 'n', function (v) { st.n = parseInt(v, 10); draw(); }), 10);
    var ph = $(root, '[data-in="phase"]');
    st.step = function (dt) { st.t = (st.t + dt * 0.5) % 1; ph.value = st.t; };
    ph.addEventListener('input', function () { st.t = parseFloat(ph.value); draw(); });
    function draw() {
      var n = st.n, t = st.t;
      out(root, 'phase', fx(t, 2) + ' T');
      ro(root, 'lambda', fx(2 / n, 2) + ' L'); ro(root, 'f', n === 1 ? 'f₁' : n + ' f₁');
      var g = canvasCtx(cv, 0.36), ctx = g.ctx;
      var x0 = 30, x1 = g.w - 30, ym = g.h / 2, amp = g.h * 0.34;
      // penjepit
      ctx.fillStyle = C.axis; ctx.fillRect(x0 - 8, ym - 26, 8, 52); ctx.fillRect(x1, ym - 26, 8, 52);
      line(ctx, x0, ym, x1, ym, C.grid, 1);
      curve(ctx, 300, function (s) { return [x0 + (x1 - x0) * s, ym - amp * Math.sin(n * Math.PI * s)]; }, C.border, 1.2, [4, 4]);
      curve(ctx, 300, function (s) { return [x0 + (x1 - x0) * s, ym + amp * Math.sin(n * Math.PI * s)]; }, C.border, 1.2, [4, 4]);
      curve(ctx, 300, function (s) { return [x0 + (x1 - x0) * s, ym - amp * Math.sin(n * Math.PI * s) * Math.cos(2 * Math.PI * t)]; }, C.blue, 3);
      for (var j = 0; j <= n; j++) dot(ctx, x0 + (x1 - x0) * j / n, ym, 5.5, C.orange, '#fff');
      for (j = 0; j < n; j++) text(ctx, 'perut', x0 + (x1 - x0) * (j + 0.5) / n, 12, C.muted, 'center', 'middle');
    }
    animate(root, st, draw); draw(); root._draw = draw;
  };

  // Respons amplitudo osilator teredam
  LABS.resonance = function (root) {
    var cv = $(root, 'canvas');
    function H(r, z) { return 1 / Math.sqrt(Math.pow(1 - r * r, 2) + Math.pow(2 * z * r, 2)); }
    function draw() {
      var z = num(root, 'zeta');
      out(root, 'zeta', fx(z, 2));
      var peak = z < Math.SQRT1_2 ? 1 / (2 * z * Math.sqrt(1 - z * z)) : 1;
      var rpk = z < Math.SQRT1_2 ? Math.sqrt(1 - 2 * z * z) : 0;
      ro(root, 'peak', fx(peak, 1) + ' ×'); ro(root, 'fpeak', z < Math.SQRT1_2 ? fx(50 * rpk, 1) + ' Hz' : 'tidak ada puncak');
      var g = canvasCtx(cv, 0.5), ctx = g.ctx, ymax = 12;
      var P = { x0: 50, y0: 12, x1: g.w - 14, y1: g.h - 42 };
      var m = plotFrame(ctx, P, { xr: [0, 3], yr: [0, ymax], xticks: [0, 0.5, 1, 1.5, 2, 2.5, 3], yticks: [0, 2, 4, 6, 8, 10, 12],
        xl: 'Rasio frekuensi ω/ωₙ   (ωₙ ↔ 50 Hz = 3.000 rpm)', yl: 'Amplifikasi X/X_statik', fmtX: function (v) { return String(v).replace('.', ','); } });
      [0.1, 0.25, 0.5, 1].forEach(function (zz) {
        curve(ctx, 400, function (s) { var r = 3 * s; return [m.X(r), m.Y(Math.min(ymax, H(r, zz)))]; }, '#C9C3B6', 1.2);
      });
      line(ctx, m.X(1), P.y0, m.X(1), P.y1, C.accent, 1, [4, 4]);
      text(ctx, 'resonansi', m.X(1) + 5, P.y0 + 10, C.accent, 'left', 'middle');
      ctx.save(); ctx.beginPath(); ctx.rect(P.x0, P.y0, P.x1 - P.x0, P.y1 - P.y0); ctx.clip();
      curve(ctx, 800, function (s) { var r = 3 * s; return [m.X(r), m.Y(H(r, z))]; }, C.blue, 2.6);
      ctx.restore();
      if (peak > ymax) text(ctx, '↑ puncak ' + fx(peak, 1) + '× (di luar skala)', m.X(1) + 6, P.y0 + 28, C.blue, 'left', 'middle');
      text(ctx, 'kurva abu-abu: ζ = 0,1; 0,25; 0,5; 1', P.x1, P.y0 + 10, C.muted, 'right', 'middle');
    }
    bindInputs(root, draw); draw(); root._draw = draw;
  };

  /* ================= PERTEMUAN 2 ================= */

  // Rapatan-renggangan dan tekanan akustik
  LABS.pressure = function (root) {
    var cv = $(root, 'canvas'), st = { t: 0 }, pts = [];
    for (var i = 0; i < 520; i++) pts.push([Math.random(), Math.random()]);
    function draw() {
      var g = canvasCtx(cv, 0.5), ctx = g.ctx, W = g.w, H = g.h, t = st.t;
      var x0 = 70, x1 = W - 14, band = [16, H * 0.46], lam = (x1 - x0) / 2.5, k = 2 * Math.PI / lam, w = 2 * Math.PI * 0.5;
      // speaker
      var sx = 40 + 6 * Math.cos(-w * t);
      ctx.fillStyle = C.axis; ctx.fillRect(12, band[0] + 20, 16, band[1] - band[0] - 40);
      line(ctx, 28, band[0] + 20, sx, band[0] + 4, C.axis, 2); line(ctx, 28, band[1] - 20, sx, band[1] - 4, C.axis, 2);
      line(ctx, sx, band[0] + 4, sx, band[1] - 4, C.accent, 3);
      for (i = 0; i < pts.length; i++) {
        var X = x0 + pts[i][0] * (x1 - x0);
        var dx = 0.18 * lam / (2 * Math.PI) * 2.2 * Math.cos(k * (X - x0) - w * t);
        dot(ctx, X + dx, band[0] + pts[i][1] * (band[1] - band[0]), 1.8, C.support);
      }
      // kurva tekanan
      var y0 = H * 0.58, y1 = H - 22, ym = (y0 + y1) / 2, amp = (y1 - y0) / 2 - 4;
      line(ctx, x0, ym, x1, ym, C.grid, 1);
      text(ctx, 'p₀', x0 - 8, ym, C.muted, 'right', 'middle');
      text(ctx, "p′ > 0", x0 - 8, ym - amp, C.muted, 'right', 'middle');
      text(ctx, "p′ < 0", x0 - 8, ym + amp, C.muted, 'right', 'middle');
      // tekanan ~ -du/dx => sin
      curve(ctx, 400, function (s) { var X = x0 + s * (x1 - x0); return [X, ym - amp * Math.sin(k * (X - x0) - w * t)]; }, C.accent, 2.4);
      text(ctx, 'tekanan total p = p₀ + p′ terhadap posisi', x1, H - 6, C.muted, 'right', 'middle');
    }
    animate(root, st, draw); draw(); root._draw = draw;
  };

  // Lab 2 — tingkat tekanan suara
  LABS.spl = function (root) {
    var marks = [[30, 'Ruangan tenang'], [60, 'Percakapan'], [85, 'Batas acuan 8 jam*'], [100, 'Mesin industri'], [120, 'Sirene dekat']];
    var meter = $(root, '.meter-fill'), mk = $(root, '.meter-marks');
    if (mk) mk.innerHTML = marks.map(function (m) { return '<span style="left:' + ((m[0] - 20) / 120 * 100) + '%">' + m[0] + '<small><br>' + m[1] + '</small></span>'; }).join('');
    function draw() {
      var L = num(root, 'L');
      var p = 20e-6 * Math.pow(10, L / 20), r = Math.pow(10, (L - 60) / 10);
      out(root, 'L', fx(L, 0) + ' dB');
      ro(root, 'L', fx(L, 0) + ' dB SPL');
      ro(root, 'p', p >= 1 ? fx(p, 2) + ' Pa' : p >= 0.01 ? fx(p, 3) + ' Pa' : (p * 1000).toPrecision(3) + ' mPa');
      ro(root, 'I', r >= 100 ? idn(Math.round(r), 0) + ' ×' : r >= 1 ? r.toPrecision(3).replace('.', ',') + ' ×' : r.toPrecision(2).replace('.', ',') + ' ×');
      if (meter) {
        meter.style.width = ((L - 20) / 120 * 100) + '%';
        meter.style.background = L >= 85 ? C.accent : L >= 70 ? C.rust : C.support;
      }
    }
    bindInputs(root, draw); draw();
  };

  // Eksperimen refleksi akustik
  LABS.reflect = function (root) {
    var cv = $(root, 'canvas');
    function Z(key) { return Math.pow(10, num(root, key)); }
    function fmtZ(z) { return z >= 10 ? fx(z, 1) : z >= 0.1 ? fx(z, 2) : z.toExponential(1).replace('e', '×10^'); }
    $$(root, '[data-preset]').forEach(function (b) {
      b.addEventListener('click', function () {
        var parts = b.getAttribute('data-preset').split(':');
        $(root, '[data-in="' + parts[0] + '"]').value = Math.log10(parseFloat(parts[1])); draw();
      });
    });
    function draw() {
      var z1 = Z('z1'), z2 = Z('z2'), R = (z2 - z1) / (z2 + z1), RI = R * R, TI = 1 - RI;
      out(root, 'z1', fmtZ(z1) + ' MRayl'); out(root, 'z2', fmtZ(z2) + ' MRayl');
      ro(root, 'Rp', fx(R, 3)); ro(root, 'RI', fx(RI * 100, 1) + '%'); ro(root, 'TI', fx(TI * 100, 1) + '%');
      var g = canvasCtx(cv, 0.4), ctx = g.ctx, W = g.w, H = g.h, xm = W / 2;
      ctx.fillStyle = '#EEF3F8'; ctx.fillRect(0, 0, xm, H);
      ctx.fillStyle = '#F3EEE6'; ctx.fillRect(xm, 0, W - xm, H);
      line(ctx, xm, 0, xm, H, C.axis, 2);
      text(ctx, 'Medium 1 (Z₁)', 10, 16, C.muted); text(ctx, 'Medium 2 (Z₂)', W - 10, 16, C.muted, 'right');
      function packet(xc, yc, a, dir, color, lbl) {
        var wdt = Math.min(110, W * 0.18), amp = 34;
        curve(ctx, 200, function (s) { var u = (s - 0.5) * 2; return [xc + u * wdt / 2, yc - amp * a * Math.exp(-u * u * 4) * Math.cos(u * 10)]; }, color, 2.4);
        arrow(ctx, xc - dir * 30, yc + 44, xc + dir * 30, yc + 44, color, 1.6);
        text(ctx, lbl, xc, yc + 62, color, 'center', 'middle');
      }
      packet(xm * 0.45, H * 0.32, 1, 1, C.blue, 'datang: 1');
      packet(xm * 0.45, H * 0.72 - 12, R, -1, C.rust, 'pantul: ' + fx(R, 2));
      packet(xm + (W - xm) * 0.5, H * 0.5, 1 + R, 1, C.support, 'teruskan (tekanan): ' + fx(1 + R, 2));
    }
    bindInputs(root, draw); draw(); root._draw = draw;
  };

  // Lab 3 — A-scan deteksi cacat
  LABS.ascan = function (root) {
    var cv = $(root, 'canvas'), c = 5900;
    function draw() {
      var th = num(root, 'th'), dIn = $(root, '[data-in="d"]');
      dIn.max = th - 5; var d = Math.min(num(root, 'd'), th - 5); dIn.value = d;
      out(root, 'th', fx(th, 0) + ' mm'); out(root, 'd', fx(d, 0) + ' mm');
      var tc = 2 * d / 1000 / c * 1e6, tb = 2 * th / 1000 / c * 1e6;
      ro(root, 'tc', fx(tc, 2) + ' μs'); ro(root, 'tb', fx(tb, 2) + ' μs');
      var g = canvasCtx(cv, 0.62), ctx = g.ctx, W = g.w, H = g.h;
      // potongan pelat
      var px0 = 20, px1 = W * 0.34, py0 = 34, py1 = H - 30, scale = (py1 - py0) / 200;
      var ybot = py0 + th * scale;
      text(ctx, 'Penampang pelat', px0, 14, C.text, 'left', 'middle', '600 12.5px Inter, sans-serif');
      ctx.fillStyle = '#DCE3EA'; ctx.fillRect(px0, py0, px1 - px0, ybot - py0);
      ctx.strokeStyle = C.axis; ctx.strokeRect(px0, py0, px1 - px0, ybot - py0);
      var tx = (px0 + px1) / 2;
      ctx.fillStyle = C.accent; ctx.fillRect(tx - 16, py0 - 14, 32, 14);
      text(ctx, 'transduser', tx + 22, py0 - 7, C.accent, 'left', 'middle');
      var ycr = py0 + d * scale;
      line(ctx, tx - 18, ycr, tx + 10, ycr + 2, '#1F1F1B', 3);
      text(ctx, 'cacat', tx - 22, ycr, C.text, 'right', 'middle');
      line(ctx, tx + 6, py0, tx + 6, ycr - 2, C.blue, 1.2, [3, 3]);
      line(ctx, tx + 14, py0, tx + 14, ybot, C.support, 1.2, [3, 3]);
      text(ctx, 'tebal ' + th + ' mm', px1 - 6, ybot - 10, C.muted, 'right', 'middle');
      // A-scan
      var tmax = Math.max(80, Math.ceil((tb + 6) / 10) * 10);
      var P = { x0: px1 + 84, y0: 26, x1: W - 12, y1: H - 42 };
      text(ctx, 'Simulasi A-scan', P.x0, 14, C.text, 'left', 'middle', '600 12.5px Inter, sans-serif');
      var ticks = []; for (var v = 0; v <= tmax; v += tmax > 100 ? 20 : 10) ticks.push(v);
      var m = plotFrame(ctx, P, { xr: [0, tmax], yr: [-1.1, 1.1], xticks: ticks, yticks: [-1, 0, 1], xl: 'Waktu tempuh dua arah (μs)', yl: 'Amplitudo' });
      var f0 = 2, sig = 0.5;
      function s(t) {
        function p(t0, a) { var u = (t - t0) / sig; return a * Math.exp(-u * u) * Math.cos(2 * Math.PI * f0 * (t - t0)); }
        return p(0.6, 1) + p(tc, 0.5) + p(tb, 0.8);
      }
      var n = Math.round(P.x1 - P.x0) * 3;
      curve(ctx, n, function (q) { var t = q * tmax; return [m.X(t), m.Y(s(t))]; }, C.blue, 1.2);
      text(ctx, 'echo cacat', m.X(tc), P.y0 + 4, C.rust, 'center', 'middle');
      text(ctx, 'dinding belakang', m.X(tb), P.y0 + 18, C.support, 'center', 'middle');
    }
    bindInputs(root, draw); draw(); root._draw = draw;
  };

  // Efek Doppler
  LABS.doppler = function (root) {
    var cv = $(root, 'canvas'), st = { t: 6 }, c = 343;
    function draw() {
      var vs = num(root, 'vs'), fs = num(root, 'fs');
      out(root, 'vs', fx(vs, 0) + ' m/s'); out(root, 'fs', fx(fs, 0) + ' Hz');
      ro(root, 'back', fx(fs * c / (c + vs), 1) + ' Hz'); ro(root, 'front', fx(fs * c / (c - vs), 1) + ' Hz');
      var g = canvasCtx(cv, 0.42), ctx = g.ctx, W = g.w, H = g.h, ym = H / 2;
      // skala visual: muka gelombang dipancarkan tiap T_vis, cepat rambat cv px/s
      var cpx = 90, vpx = cpx * vs / c, Tv = 0.35, span = W + 200;
      var t = st.t;
      var tcycle = span / Math.max(vpx, 1e-6);
      var tl = vpx > 0 ? t % tcycle : t;
      var srcX = vpx > 0 ? -100 + vpx * tl : W / 2;
      ctx.save(); ctx.strokeStyle = C.support; ctx.lineWidth = 1.3;
      for (var j = 0; j < 30; j++) {
        var te = Math.floor(tl / Tv) * Tv - j * Tv; if (te < 0 && vpx > 0) break;
        var age = tl - te, R = cpx * age; if (R > W * 1.2) break;
        var ex = vpx > 0 ? -100 + vpx * te : W / 2;
        ctx.globalAlpha = Math.max(0.15, 1 - R / (W * 1.1));
        ctx.beginPath(); ctx.arc(ex, ym, R, 0, 2 * Math.PI); ctx.stroke();
      }
      ctx.restore();
      dot(ctx, srcX, ym, 7, C.accent);
      if (vpx > 0) arrow(ctx, srcX + 10, ym, srcX + 34, ym, C.accent, 2);
      text(ctx, 'pengamat di belakang', 10, H - 10, C.muted, 'left');
      text(ctx, 'pengamat di depan', W - 10, H - 10, C.muted, 'right');
      dot(ctx, 16, ym, 5, null, C.text); dot(ctx, W - 16, ym, 5, null, C.text);
    }
    animate(root, st, draw); bindInputs(root, draw); draw(); root._draw = draw;
  };

  /* ================= PERTEMUAN 3 ================= */

  // Medan E dan B
  LABS.emwave = function (root) {
    var cv = $(root, 'canvas'), st = { t: 0 }, ph = $(root, '[data-in="phase"]');
    st.step = function (dt) { st.t = (st.t + dt * 0.4) % 1; ph.value = st.t; };
    ph.addEventListener('input', function () { st.t = parseFloat(ph.value); draw(); });
    function draw() {
      var showE = $(root, '[data-in="E"]').checked, showB = $(root, '[data-in="B"]').checked, t = st.t;
      out(root, 'phase', fx(t, 2) + ' T');
      var g = canvasCtx(cv, 0.46), ctx = g.ctx, W = g.w, H = g.h;
      var x0 = 50, x1 = W - 30, ym = H * 0.52, A = H * 0.32, zx = 0.55, zy = 0.32; // proyeksi sumbu z
      var lam = (x1 - x0) / 2.5, k = 2 * Math.PI / lam;
      arrow(ctx, x0 - 20, ym, x1 + 10, ym, C.axis, 1.4); text(ctx, 'x (arah rambat)', x1 + 6, ym + 16, C.muted, 'right');
      arrow(ctx, x0 - 20, ym, x0 - 20, ym - A - 14, C.blue, 1.2); text(ctx, 'E (y)', x0 - 16, ym - A - 18, C.blue, 'left');
      arrow(ctx, x0 - 20, ym, x0 - 20 - zx * A * 0.9, ym + zy * A * 0.9 + 0, C.rust, 1.2); text(ctx, 'B (z)', x0 - 22 - zx * A, ym + zy * A + 14, C.rust, 'left');
      var N = 48;
      for (var i = 0; i <= N; i++) {
        var X = x0 + (x1 - x0) * i / N, v = Math.cos(k * (X - x0) - 2 * Math.PI * t);
        if (showE) line(ctx, X, ym, X, ym - A * v, 'rgba(47,111,176,.45)', 1.2);
        if (showB) line(ctx, X, ym, X - zx * A * v, ym + zy * A * v, 'rgba(184,80,31,.45)', 1.2);
      }
      if (showE) curve(ctx, 400, function (s) { var X = x0 + s * (x1 - x0); return [X, ym - A * Math.cos(k * (X - x0) - 2 * Math.PI * t)]; }, C.blue, 2.4);
      if (showB) curve(ctx, 400, function (s) { var X = x0 + s * (x1 - x0), v = Math.cos(k * (X - x0) - 2 * Math.PI * t); return [X - zx * A * v, ym + zy * A * v]; }, C.rust, 2.4);
    }
    animate(root, st, draw); bindInputs(root, draw); draw(); root._draw = draw;
  };

  // Lab 4 — skin effect
  LABS.skin = function (root) {
    var cv = $(root, 'canvas'), mu0 = 4e-7 * Math.PI;
    var MAT = { cu: { n: 'Tembaga', s: 5.8e7, mr: 1 }, al: { n: 'Aluminium', s: 3.5e7, mr: 1 }, ss: { n: 'Baja tahan karat', s: 1.4e6, mr: 1 }, fe: { n: 'Baja karbon (ilustratif)', s: 6e6, mr: 100 } };
    function fmtL(m) { return m >= 1 ? fx(m, 2) + ' m' : m >= 1e-3 ? fx(m * 1e3, 2) + ' mm' : fx(m * 1e6, 1) + ' μm'; }
    function fmtF(f) { return f >= 1e6 ? idn(f / 1e6, 2) + ' MHz' : f >= 1e3 ? idn(f / 1e3, 2) + ' kHz' : idn(f, 0) + ' Hz'; }
    function draw() {
      var mat = MAT[$(root, '[data-in="mat"]').value], f = Math.pow(10, num(root, 'logf'));
      var d = Math.sqrt(2 / (2 * Math.PI * f * mu0 * mat.mr * mat.s));
      out(root, 'f', f < 1e4 ? idn(Math.round(f), 0) + ' Hz' : fmtF(f)); ro(root, 'delta', fmtL(d));
      ro(root, 'sig', mat.s.toExponential(1).replace('.', ',').replace('e+', ' × 10^') + ' S/m'); ro(root, 'mr', String(mat.mr));
      var g = canvasCtx(cv, 0.46), ctx = g.ctx;
      var P = { x0: 54, y0: 14, x1: g.w - 14, y1: g.h - 42 };
      var ticks = [0, 1, 2, 3, 4, 5];
      var m = plotFrame(ctx, P, { xr: [0, 5], yr: [-1, 1.05], xticks: ticks, yticks: [-1, -0.5, 0, 0.368, 1], yl: 'E/E₀', xl: 'Kedalaman z dari permukaan', fmtX: function (v) { return v === 0 ? '0' : v + 'δ = ' + fmtL(v * d); }, fmtY: function (v) { return v === 0.368 ? '0,368' : String(v).replace('.', ','); } });
      ctx.fillStyle = 'rgba(138,45,31,.06)'; ctx.fillRect(m.X(0), P.y0, m.X(1) - m.X(0), P.y1 - P.y0);
      curve(ctx, 300, function (s) { var z = 5 * s; return [m.X(z), m.Y(Math.exp(-z) * Math.cos(z))]; }, '#9DB4CC', 1.6, [4, 3]);
      curve(ctx, 300, function (s) { var z = 5 * s; return [m.X(z), m.Y(Math.exp(-z))]; }, C.accent, 2.6);
      curve(ctx, 300, function (s) { var z = 5 * s; return [m.X(z), m.Y(-Math.exp(-z))]; }, C.accent, 1.2, [2, 3]);
      dot(ctx, m.X(1), m.Y(Math.exp(-1)), 5, C.accent);
      text(ctx, 'selubung e^(−z/δ)', m.X(1.15), m.Y(0.52), C.accent, 'left', 'middle');
      text(ctx, 'medan sesaat', m.X(2.1), m.Y(-0.28), '#5D7FA3', 'left', 'middle');
    }
    bindInputs(root, draw); draw(); root._draw = draw;
  };

  /* ================= PERTEMUAN 4 ================= */

  // Lab 5 — refraksi
  LABS.refract = function (root) {
    var cv = $(root, 'canvas');
    function draw() {
      var n1 = num(root, 'n1'), n2 = num(root, 'n2'), th = num(root, 'th') * Math.PI / 180;
      out(root, 'n1', fx(n1, 2)); out(root, 'n2', fx(n2, 2)); out(root, 'th', fx(th * 180 / Math.PI, 0) + '°');
      var s2 = n1 * Math.sin(th) / n2, tir = s2 > 1, t2 = tir ? null : Math.asin(s2);
      ro(root, 't2', tir ? 'tidak ada (TIR)' : fx(t2 * 180 / Math.PI, 1) + '°');
      ro(root, 'tr', fx(th * 180 / Math.PI, 0) + '°');
      ro(root, 'tc', n1 > n2 ? fx(Math.asin(n2 / n1) * 180 / Math.PI, 1) + '°' : 'tidak ada (n₁ ≤ n₂)');
      var g = canvasCtx(cv, 0.6), ctx = g.ctx, W = g.w, H = g.h, cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.44;
      function shade(n) { var a = clamp((n - 1) / 1.5, 0, 1); return 'rgba(47,111,176,' + (0.05 + 0.25 * a) + ')'; }
      ctx.fillStyle = shade(n1); ctx.fillRect(0, 0, W, cy); ctx.fillStyle = shade(n2); ctx.fillRect(0, cy, W, H - cy);
      line(ctx, 0, cy, W, cy, C.axis, 1.5); line(ctx, cx, 8, cx, H - 8, C.axis, 1, [5, 4]);
      text(ctx, 'n₁ = ' + fx(n1, 2), 12, 18, C.text); text(ctx, 'n₂ = ' + fx(n2, 2), 12, H - 10, C.text);
      text(ctx, 'garis normal', cx + 6, 16, C.muted);
      var ix = cx - R * Math.sin(th), iy = cy - R * Math.cos(th);
      arrow(ctx, ix, iy, cx - (cx - ix) * 0.08, cy - (cy - iy) * 0.08, C.accent, 3); line(ctx, cx - (cx - ix) * 0.1, cy - (cy - iy) * 0.1, cx, cy, C.accent, 3);
      var rx = cx + R * Math.sin(th), ry = cy - R * Math.cos(th);
      arrow(ctx, cx, cy, rx, ry, tir ? C.accent : 'rgba(138,45,31,.45)', tir ? 3 : 1.6);
      if (!tir) arrow(ctx, cx, cy, cx + R * Math.sin(t2), cy + R * Math.cos(t2), C.support, 3);
      ctx.save(); ctx.strokeStyle = C.muted; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, 40, -Math.PI / 2 - th, -Math.PI / 2); ctx.stroke();
      if (!tir) { ctx.beginPath(); ctx.arc(cx, cy, 40, Math.PI / 2 - t2, Math.PI / 2); ctx.stroke(); }
      ctx.restore();
      text(ctx, 'θ₁', cx - 14 - 40 * Math.sin(th / 2), cy - 46 * Math.cos(th / 2), C.text, 'center', 'middle');
      if (!tir) text(ctx, 'θ₂', cx + 14 + 40 * Math.sin(t2 / 2), cy + 50 * Math.cos(t2 / 2), C.text, 'center', 'middle');
      if (tir) text(ctx, 'Pemantulan internal total', cx, cy + 30, C.accent, 'center', 'middle', '600 14px Inter, sans-serif');
    }
    bindInputs(root, draw); draw(); root._draw = draw;
  };

  // Lab 6 — celah ganda Young
  LABS.slits = function (root) {
    var cv = $(root, 'canvas'), a = 0.04e-3;
    function draw() {
      var lam = num(root, 'lam') * 1e-9, d = num(root, 'd') * 1e-3, L = num(root, 'L');
      out(root, 'lam', fx(lam * 1e9, 0) + ' nm'); out(root, 'd', fx(d * 1e3, 2) + ' mm'); out(root, 'L', fx(L, 1) + ' m');
      var dy = lam * L / d; ro(root, 'dy', fx(dy * 1e3, 3) + ' mm');
      var g = canvasCtx(cv, 0.5), ctx = g.ctx, W = g.w, H = g.h, ymax = 15e-3;
      var rgb = wavelengthRGB(lam * 1e9), x0 = 48, x1 = W - 12, sy0 = 10, sy1 = H * 0.32;
      function I(y) { var b = Math.PI * a * y / (lam * L), al = Math.PI * d * y / (lam * L); var e = Math.abs(b) < 1e-12 ? 1 : Math.pow(Math.sin(b) / b, 2); return e * Math.pow(Math.cos(al), 2); }
      var cols = Math.round(x1 - x0);
      for (var i = 0; i < cols; i++) {
        var y = -ymax + 2 * ymax * i / cols, v = Math.pow(I(y), 0.6);
        ctx.fillStyle = 'rgb(' + Math.round(rgb[0] * v) + ',' + Math.round(rgb[1] * v) + ',' + Math.round(rgb[2] * v) + ')';
        ctx.fillRect(x0 + i, sy0, 1.5, sy1 - sy0);
      }
      text(ctx, 'layar', x0 - 6, (sy0 + sy1) / 2, C.muted, 'right', 'middle');
      var P = { x0: x0, y0: sy1 + 14, x1: x1, y1: H - 40 };
      var m = plotFrame(ctx, P, { xr: [-15, 15], yr: [0, 1.05], xticks: [-15, -10, -5, 0, 5, 10, 15], yticks: [0, 0.5, 1], xl: 'Posisi pada layar y (mm)', fmtY: function (v) { return String(v).replace('.', ','); } });
      function env(y) { var b = Math.PI * a * y / (lam * L); return Math.abs(b) < 1e-12 ? 1 : Math.pow(Math.sin(b) / b, 2); }
      curve(ctx, 600, function (s) { var y = -15 + 30 * s; return [m.X(y), m.Y(env(y * 1e-3))]; }, C.border, 1.2, [4, 4]);
      curve(ctx, 1600, function (s) { var y = -15 + 30 * s; return [m.X(y), m.Y(I(y * 1e-3))]; }, 'rgb(' + rgb.map(function (c) { return Math.round(c * 0.75); }).join(',') + ')', 1.8);
      if (dy * 1e3 < 14) {
        var yy = P.y0 + 6; arrow(ctx, m.X(dy * 1e3 / 2), yy, m.X(0), yy, C.text, 1); arrow(ctx, m.X(dy * 1e3 / 2), yy, m.X(dy * 1e3), yy, C.text, 1);
        text(ctx, 'Δy', m.X(dy * 1e3) + 6, yy, C.text, 'left', 'middle');
      }
    }
    bindInputs(root, draw); draw(); root._draw = draw;
  };

  // Hukum Malus
  LABS.malus = function (root) {
    var cv = $(root, 'canvas');
    function draw() {
      var th = num(root, 'th'), r = Math.pow(Math.cos(th * Math.PI / 180), 2);
      out(root, 'th', fx(th, 0) + '°'); ro(root, 'I', fx(r * 100, 1) + '%');
      var g = canvasCtx(cv, 0.42), ctx = g.ctx, W = g.w, H = g.h;
      // diagram dua polarisator
      var cy = H / 2, R = Math.min(H * 0.28, W * 0.07), p1 = W * 0.11, p2 = W * 0.31;
      function pol(x, ang, lbl) {
        ctx.save(); ctx.strokeStyle = C.axis; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, cy, R, 0, 2 * Math.PI); ctx.stroke();
        var a = -Math.PI / 2 + ang; line(ctx, x - R * Math.cos(a), cy - R * Math.sin(a), x + R * Math.cos(a), cy + R * Math.sin(a), C.accent, 3);
        ctx.restore(); text(ctx, lbl, x, cy + R + 16, C.muted, 'center', 'middle');
      }
      pol(p1, 0, 'polarisator'); pol(p2, th * Math.PI / 180, 'analisator θ');
      line(ctx, p1 + R, cy, p2 - R, cy, C.support, 3);
      ctx.save(); ctx.globalAlpha = 0.15 + 0.85 * r; line(ctx, p2 + R, cy, W * 0.44, cy, C.support, 3); ctx.restore();
      dot(ctx, W * 0.45, cy, 8, 'rgba(47,93,98,' + (0.1 + 0.9 * r) + ')', C.axis);
      text(ctx, 'detektor', W * 0.45, cy + 22, C.muted, 'center', 'middle');
      var P = { x0: W * 0.56, y0: 14, x1: W - 12, y1: H - 40 };
      var m = plotFrame(ctx, P, { xr: [0, 90], yr: [0, 1], xticks: [0, 30, 45, 60, 90], yticks: [0, 0.5, 1], xl: 'θ (°)', fmtY: function (v) { return (v * 100) + '%'; } });
      curve(ctx, 200, function (s) { var a = 90 * s; return [m.X(a), m.Y(Math.pow(Math.cos(a * Math.PI / 180), 2))]; }, C.support, 2.2);
      dot(ctx, m.X(th), m.Y(r), 5, C.accent);
    }
    bindInputs(root, draw); draw(); root._draw = draw;
  };

  // Lab 7 — interferometer Michelson
  LABS.michelson = function (root) {
    var cv = $(root, 'canvas'), st = { lam: 633 };
    st.lam = parseFloat(seg(root, 'laser', function (v) { st.lam = parseFloat(v); draw(); }));
    function draw() {
      var lam = st.lam, dx = num(root, 'dx');
      var dphi = 4 * Math.PI * dx / lam, I = Math.pow(Math.cos(dphi / 2), 2), N = 2 * dx / lam;
      out(root, 'dx', fx(dx, 1) + ' nm');
      ro(root, 'I', fx(I * 100, 1) + '%'); ro(root, 'phi', fx(dphi, 2) + ' rad'); ro(root, 'N', fx(N, 3)); ro(root, 'per', fx(lam / 2, 1) + ' nm');
      var g = canvasCtx(cv, 0.46), ctx = g.ctx, W = g.w, H = g.h, rgb = wavelengthRGB(lam);
      var col = 'rgb(' + rgb.join(',') + ')';
      // skema
      var s = Math.min(W * 0.5, H * 1.05) / 260, ox = 14, oy = 8;
      function X(v) { return ox + v * s; } function Y(v) { return oy + v * s; }
      ctx.fillStyle = C.axis; ctx.fillRect(X(4), Y(112), 34 * s, 22 * s); text(ctx, 'laser', X(21), Y(150), C.muted, 'center', 'middle');
      line(ctx, X(38), Y(123), X(118), Y(123), col, 2.5);
      ctx.save(); ctx.translate(X(128), Y(123)); ctx.rotate(-Math.PI / 4); ctx.fillStyle = 'rgba(47,111,176,.35)'; ctx.fillRect(-16 * s, -2.5 * s, 32 * s, 5 * s); ctx.restore();
      text(ctx, 'pemisah berkas', X(140), Y(140), C.muted, 'left', 'middle');
      var mx = 226 + Math.min(20, dx / 2000 * 20);
      line(ctx, X(128), Y(123), X(mx - 4), Y(123), col, 2.5);
      ctx.fillStyle = C.accent; ctx.fillRect(X(mx), Y(103), 6 * s, 40 * s); text(ctx, 'cermin geser', X(mx + 3), Y(96), C.accent, 'center', 'middle');
      line(ctx, X(128), Y(123), X(128), Y(26), col, 2.5);
      ctx.fillStyle = C.axis; ctx.fillRect(X(108), Y(18), 40 * s, 6 * s); text(ctx, 'cermin tetap', X(156), Y(21), C.muted, 'left', 'middle');
      line(ctx, X(128), Y(123), X(128), Y(205), col, 2.5);
      dot(ctx, X(128), Y(212), 7 * s, 'rgba(0,0,0,' + (0.15 + 0.6 * (1 - I)) + ')', C.axis);
      text(ctx, 'detektor', X(140), Y(212), C.muted, 'left', 'middle');
      arrow(ctx, X(mx + 14), Y(150), X(mx + 30), Y(150), C.accent, 1.2); text(ctx, 'Δx', X(mx + 22), Y(160), C.accent, 'center', 'middle');
      // cincin interferensi (ilustratif)
      var rx = W * 0.76, ry = H / 2, Rr = Math.min(H * 0.46, W * 0.22);
      var img = ctx.createImageData(Math.round(2 * Rr), Math.round(2 * Rr));
      var size = img.width;
      for (var j = 0; j < size; j++) for (var i = 0; i < size; i++) {
        var u = (i - size / 2) / (size / 2), v = (j - size / 2) / (size / 2), r2 = u * u + v * v, o = (j * size + i) * 4;
        if (r2 > 1) { img.data[o + 3] = 0; continue; }
        var phase = dphi + 26 * r2, val = Math.pow(Math.cos(phase / 2), 2);
        img.data[o] = rgb[0] * val; img.data[o + 1] = rgb[1] * val; img.data[o + 2] = rgb[2] * val; img.data[o + 3] = 255;
      }
      var tmp = document.createElement('canvas'); tmp.width = size; tmp.height = size; tmp.getContext('2d').putImageData(img, 0, 0);
      ctx.drawImage(tmp, rx - Rr, ry - Rr, 2 * Rr, 2 * Rr);
      ctx.strokeStyle = C.axis; ctx.beginPath(); ctx.arc(rx, ry, Rr, 0, 2 * Math.PI); ctx.stroke();
      text(ctx, 'pola cincin (ilustratif)', rx, H - 6, C.muted, 'center');
    }
    bindInputs(root, draw); draw(); root._draw = draw;
  };

  /* ---------- kuis ---------- */
  function initQuiz(q) {
    var btns = $$(q, 'button'), fb = $(q, '.fb');
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        var ok = b.hasAttribute('data-correct');
        btns.forEach(function (o) { o.classList.remove('ok', 'no'); });
        b.classList.add(ok ? 'ok' : 'no');
        fb.innerHTML = (ok ? '<b>Tepat.</b> ' : '<b>Belum tepat.</b> ') + (ok ? (q.getAttribute('data-why') || '') : 'Coba pikirkan lagi, lalu pilih jawaban lain.');
      });
    });
  }

  /* ---------- salin kode ---------- */
  function initCopy(btn) {
    btn.addEventListener('click', function () {
      var pre = btn.closest('.code-tools').previousElementSibling;
      var txt = pre ? pre.textContent : '';
      (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () {
        btn.textContent = 'Tersalin'; setTimeout(function () { btn.textContent = 'Salin kode'; }, 1500);
      }, function () { btn.textContent = 'Salin manual'; });
    });
  }

  function init() {
    $$(document, '[data-lab]').forEach(function (el) {
      var f = LABS[el.getAttribute('data-lab')];
      if (f) { try { f(el); } catch (e) { if (window.console) console.error(e); } }
    });
    $$(document, '.quiz').filter(function (q) { return !q.closest('.assess'); }).forEach(initQuiz);
    $$(document, '[data-copy]').forEach(initCopy);
    var rt; window.addEventListener('resize', function () {
      clearTimeout(rt); rt = setTimeout(function () { $$(document, '[data-lab]').forEach(function (el) { if (el._draw) el._draw(); }); }, 120);
    });
    requestAnimationFrame(loop);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
