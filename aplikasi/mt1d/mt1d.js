/*
 * mt1d.js — Mesin hitung pemodelan 1D MT / CSAMT (zona medan jauh)
 *
 * Forward : rekursi impedansi (Constable et al., 1987; setara mt_rekursi.m)
 * Inversi : transformasi Bostick termodifikasi (Weidelt et al., 1980) sebagai
 *           model awal, lalu perbaikan kedalaman & resistivitas ala Zohdy (1989)
 *           seperti diadaptasi Hobbs & Dumitrescu (1997) dan
 *           Suryanto & Irnaka (2016, Computers & Geosciences 96:77-86).
 *
 * Konvensi: e^{+iωt}, k = sqrt(iωμ0/ρ), Z = iωμ0·c, ρa = ωμ0|c|², φ = arg Z (0–90°).
 * Semua fungsi murni, tanpa ketergantungan; bisa dipakai di browser maupun Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MT1D = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MU0 = 4 * Math.PI * 1e-7;

  // ---------- aritmetika kompleks minimal: [re, im] ----------
  function cadd(a, b) { return [a[0] + b[0], a[1] + b[1]]; }
  function cmul(a, b) { return [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]]; }
  function cdiv(a, b) {
    var d = b[0] * b[0] + b[1] * b[1];
    return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
  }
  function csqrt(a) {
    var r = Math.hypot(a[0], a[1]);
    var re = Math.sqrt((r + a[0]) / 2);
    var im = Math.sqrt(Math.max(0, (r - a[0]) / 2));
    return [re, a[1] < 0 ? -im : im];
  }
  // tanh kompleks yang stabil untuk argumen besar (Re z ≥ 0)
  function ctanh(z) {
    // tanh z = (1 - e^{-2z}) / (1 + e^{-2z})
    var m = Math.exp(-2 * z[0]);
    var e = [m * Math.cos(-2 * z[1]), m * Math.sin(-2 * z[1])];
    return cdiv([1 - e[0], -e[1]], [1 + e[0], e[1]]);
  }

  /**
   * Respons 1D satu frekuensi.
   * @param {number[]} res   resistivitas lapisan (Ω·m), panjang N (terakhir = half-space)
   * @param {number[]} thick ketebalan lapisan (m), panjang N-1
   * @param {number}   f     frekuensi (Hz)
   * @returns {{rhoa:number, phase:number, Z:number[]}} phase dalam derajat
   */
  function response1(res, thick, f) {
    var w = 2 * Math.PI * f;
    var iwm = [0, w * MU0];
    var n = res.length;
    // impedansi intrinsik lapisan j: zj = sqrt(iωμρ)
    var Z = csqrt([0, w * MU0 * res[n - 1]]);
    for (var j = n - 2; j >= 0; j--) {
      var zj = csqrt([0, w * MU0 * res[j]]);
      var kj = cdiv(iwm, zj);               // k = iωμ / z
      var t = ctanh(cmul(kj, [thick[j], 0]));
      // Z_j = z_j (Z + z_j t) / (z_j + Z t)
      Z = cmul(zj, cdiv(cadd(Z, cmul(zj, t)), cadd(zj, cmul(Z, t))));
    }
    var absZ2 = Z[0] * Z[0] + Z[1] * Z[1];
    return {
      rhoa: absZ2 / (w * MU0),
      phase: Math.atan2(Z[1], Z[0]) * 180 / Math.PI,
      Z: Z
    };
  }

  /** Respons untuk banyak frekuensi. */
  function forward(freq, res, thick) {
    var rhoa = new Array(freq.length), phase = new Array(freq.length);
    for (var i = 0; i < freq.length; i++) {
      var r = response1(res, thick, freq[i]);
      rhoa[i] = r.rhoa; phase[i] = r.phase;
    }
    return { freq: freq.slice(), rhoa: rhoa, phase: phase };
  }

  /** Deret frekuensi log dari fmax ke fmin, n titik per dekade. */
  function logFreqs(fmin, fmax, perDecade) {
    var a = Math.log10(fmax), b = Math.log10(fmin);
    var n = Math.max(2, Math.round((a - b) * perDecade) + 1);
    var out = [];
    for (var i = 0; i < n; i++) out.push(Math.pow(10, a - (a - b) * i / (n - 1)));
    return out;
  }

  /** Skin depth (m). */
  function skinDepth(rho, f) { return 503.292 * Math.sqrt(rho / f); }

  // ---------- statistik ----------
  function rms(obs, calc, opt) {
    // Persamaan (12) Suryanto & Irnaka (2016): log10 ρa dan φ (radian)
    var usePhase = !opt || opt.usePhase !== false;
    var s = 0, n = obs.rhoa.length;
    for (var i = 0; i < n; i++) {
      var dr = Math.log10(obs.rhoa[i]) - Math.log10(calc.rhoa[i]);
      s += dr * dr;
      if (usePhase) {
        var dp = (obs.phase[i] - calc.phase[i]) * Math.PI / 180;
        s += dp * dp;
      }
    }
    return Math.sqrt(s / n);
  }

  // Penghalus Whittaker (penalti turunan kedua) pada sumbu indeks
  function whittaker(y, lambda) {
    var n = y.length;
    if (n < 3 || !(lambda > 0)) return y.slice();
    // Matriks pita (I + λ DᵀD), lebar pita 2 → selesaikan dengan eliminasi Gauss pita
    var A = [], i, j;
    for (i = 0; i < n; i++) A.push(new Float64Array(5)); // kolom: i-2..i+2
    function add(r, c, v) { A[r][c - r + 2] += v; }
    for (i = 0; i < n; i++) add(i, i, 1);
    for (i = 0; i < n - 2; i++) {
      var d = [1, -2, 1];
      for (var a = 0; a < 3; a++) for (var b = 0; b < 3; b++) add(i + a, i + b, lambda * d[a] * d[b]);
    }
    var x = y.slice();
    for (i = 0; i < n; i++) {
      for (j = i + 1; j <= Math.min(i + 2, n - 1); j++) {
        var f = A[j][i - j + 2] / A[i][2];
        for (var c = i; c <= Math.min(i + 2, n - 1); c++) A[j][c - j + 2] -= f * A[i][c - i + 2];
        x[j] -= f * x[i];
      }
    }
    for (i = n - 1; i >= 0; i--) {
      var s = x[i];
      for (j = i + 1; j <= Math.min(i + 2, n - 1); j++) s -= A[i][j - i + 2] * x[j];
      x[i] = s / A[i][2];
    }
    return x;
  }

  /**
   * Penghalusan data: log10 ρa dan φ dihaluskan, lalu (opsional) dibatasi ±1σ
   * dari data asli — seperti batasan standar deviasi pada makalah.
   */
  function smoothData(d, lambda) {
    var lr = d.rhoa.map(Math.log10);
    var sr = whittaker(lr, lambda), sp = whittaker(d.phase, lambda);
    var out = { freq: d.freq.slice(), rhoa: [], phase: [], rhoaErr: d.rhoaErr, phaseErr: d.phaseErr };
    for (var i = 0; i < d.freq.length; i++) {
      var r = sr[i], p = sp[i];
      if (d.rhoaErr && d.rhoaErr[i] > 0) {
        var up = Math.log10(d.rhoa[i] + d.rhoaErr[i]);
        var lo = Math.log10(Math.max(d.rhoa[i] - d.rhoaErr[i], d.rhoa[i] * 1e-3));
        r = Math.min(up, Math.max(lo, r));
      }
      if (d.phaseErr && d.phaseErr[i] > 0) {
        p = Math.min(d.phase[i] + d.phaseErr[i], Math.max(d.phase[i] - d.phaseErr[i], p));
      }
      out.rhoa.push(Math.pow(10, r));
      out.phase.push(p);
    }
    return out;
  }

  /** Urutkan data dari frekuensi tinggi ke rendah (periode naik). */
  function sortData(d) {
    var idx = d.freq.map(function (_, i) { return i; });
    idx.sort(function (a, b) { return d.freq[b] - d.freq[a]; });
    function pick(arr) { return arr ? idx.map(function (i) { return arr[i]; }) : null; }
    return { freq: pick(d.freq), rhoa: pick(d.rhoa), phase: pick(d.phase),
             rhoaErr: pick(d.rhoaErr), phaseErr: pick(d.phaseErr) };
  }

  /**
   * Model awal Bostick termodifikasi (Weidelt et al., 1980), pers. (7)–(8):
   *   ρi = ρa(Ti) [π / (2 φ(Ti)) − 1],   di = sqrt(ρa Ti / (2π μ0))
   */
  function bostick(d) {
    var n = d.freq.length, rho = [], depth = [];
    for (var i = 0; i < n; i++) {
      var phi = Math.min(Math.max(d.phase[i], 1), 89) * Math.PI / 180;
      var r = Math.abs(d.rhoa[i] * (Math.PI / (2 * phi) - 1));
      rho.push(Math.max(r, 1e-3));
      depth.push(Math.sqrt(d.rhoa[i] / d.freq[i] / (2 * Math.PI * MU0)));
    }
    // pastikan kedalaman menaik monoton
    for (i = 1; i < n; i++) if (depth[i] <= depth[i - 1]) depth[i] = depth[i - 1] * 1.05;
    return { rho: rho, depth: depth };
  }

  // ketebalan dari kedalaman batas: lapisan i menempati [d_{i-1}, d_i], d_0 = 0
  // Agar konsisten dengan maju_cantik_mundur_cantik.m: tebal = diff(d), lapisan
  // pertama setebal d1, dan lapisan ke-N adalah half-space.
  function depthToThick(depth) {
    var t = [depth[0]];
    for (var i = 1; i < depth.length - 1; i++) t.push(depth[i] - depth[i - 1]);
    return t;
  }

  /**
   * Inversi grafis (Algoritma 2, Suryanto & Irnaka 2016).
   * @param {object} data {freq, rhoa, phase, rhoaErr?, phaseErr?}
   * @param {object} opt
   *   maxDepthIter  (default 5)    iterasi maksimum perbaikan kedalaman
   *   maxRhoIter    (default 100)  iterasi maksimum perbaikan resistivitas
   *   method        'rho' (pers. 9) | 'rhophase' (pers. 10–11)
   *   update        'log' (Hobbs pers. 23, seperti makalah) | 'ratio' (Zohdy klasik)
   *   target        RMS target (default 0.01)
   *   flatTol       toleransi gradien datar relatif (default 1e-4)
   *   smooth        λ penghalus (0 = tanpa penghalusan)
   *   usePhaseInRms (default true)
   * @returns hasil lengkap termasuk riwayat RMS
   */
  function invert(data, opt) {
    opt = opt || {};
    var maxDepthIter = opt.maxDepthIter != null ? opt.maxDepthIter : 5;
    var maxRhoIter = opt.maxRhoIter != null ? opt.maxRhoIter : 100;
    var method = opt.method || 'rhophase';
    var update = opt.update || 'log';
    var target = opt.target != null ? opt.target : 0.01;
    var flatTol = opt.flatTol != null ? opt.flatTol : 1e-4;
    var rmsOpt = { usePhase: opt.usePhaseInRms !== false };

    var obs = sortData(data);
    var used = opt.smooth > 0 ? smoothData(obs, opt.smooth) : obs;
    var n = used.freq.length;

    // Pembaruan log/log butuh ρ > 1; jika ada ρa ≤ 1.2 pakai rasio Zohdy
    var note = '';
    if (update === 'log' && used.rhoa.some(function (r) { return r <= 1.2; })) {
      update = 'ratio';
      note = 'Ada ρa ≤ 1.2 Ω·m: pembaruan log/log tidak stabil, otomatis memakai rasio Zohdy.';
    }

    var init = bostick(used);
    var rho = init.rho.slice(), depth = init.depth.slice();
    var history = [];
    function evalModel(r, dpt) {
      var c = forward(used.freq, r, depthToThick(dpt));
      return { calc: c, err: rms(used, c, rmsOpt) };
    }

    var cur = evalModel(rho, depth);
    history.push({ stage: 'awal', rms: cur.err });

    // ---- Tahap 1: perbaikan kedalaman (×0.9 atau ×1.1) ----
    var depthFactor = 1;
    if (maxDepthIter > 0) {
      var tryDown = evalModel(rho, depth.map(function (d) { return d * 0.9; }));
      var tryUp = evalModel(rho, depth.map(function (d) { return d * 1.1; }));
      var fac = tryDown.err < tryUp.err ? 0.9 : 1.1;
      var best = fac === 0.9 ? tryDown : tryUp;
      var k = 0;
      while (k < maxDepthIter && best.err < cur.err) {
        depth = depth.map(function (d) { return d * fac; });
        depthFactor *= fac;
        cur = best;
        history.push({ stage: 'kedalaman', rms: cur.err });
        k++;
        best = evalModel(rho, depth.map(function (d) { return d * fac; }));
      }
    }

    // ---- Tahap 2: perbaikan resistivitas ----
    var reason = 'Iterasi maksimum tercapai';
    var bestRho = rho.slice(), bestErr = cur.err, bestCalc = cur.calc;
    var up = 0, flat = 0;
    var T = used.freq.map(function (f) { return 1 / f; });
    for (var it = 0; it < maxRhoIter; it++) {
      if (cur.err <= target) { reason = 'Kriteria konvergensi (RMS ≤ target) tercapai'; break; }
      var c = cur.calc, newRho = new Array(n), j;
      var fr = new Array(n);
      for (j = 0; j < n; j++) {
        if (update === 'log') fr[j] = Math.log10(used.rhoa[j]) / Math.log10(c.rhoa[j]);
        else fr[j] = used.rhoa[j] / c.rhoa[j];
        if (!isFinite(fr[j]) || fr[j] <= 0) fr[j] = 1;
      }
      if (method === 'rho') {
        for (j = 0; j < n; j++) newRho[j] = rho[j] * fr[j];
      } else {
        // pers. (26): a_j = (2/π)(φcalc − φdata)(log T_{j+1} − log T_{j−1})
        var a = new Array(n);
        for (j = 0; j < n; j++) {
          var tp = T[Math.min(j + 1, n - 1)], tm = T[Math.max(j - 1, 0)];
          a[j] = (2 / Math.PI) * ((c.phase[j] - used.phase[j]) * Math.PI / 180) *
                 (Math.log10(tp) - Math.log10(tm));
        }
        // pers. (29)–(30)
        for (j = 0; j < n; j++) {
          var e;
          if (n === 1) e = 0;
          else if (j === 0) e = -0.5 * (a[0] + a[1]);
          else if (j === n - 1) e = 0.5 * (a[n - 2] + a[n - 1]);
          else e = 0.5 * (a[j - 1] - a[j + 1]);
          newRho[j] = rho[j] * (fr[j] + Math.pow(10, e)) / 2;
        }
      }
      for (j = 0; j < n; j++) newRho[j] = Math.min(Math.max(newRho[j], 1e-3), 1e7);
      var nx = evalModel(newRho, depth);
      var prev = cur.err;
      rho = newRho; cur = nx;
      history.push({ stage: 'resistivitas', rms: cur.err });
      if (cur.err < bestErr) { bestErr = cur.err; bestRho = rho.slice(); bestCalc = cur.calc; }

      var dE = cur.err - prev;
      if (dE > 0) { up++; } else up = 0;
      if (Math.abs(dE) <= flatTol * Math.max(prev, 1e-12)) flat++; else flat = 0;
      if (up >= 2) { reason = 'Gradien galat positif dua iterasi berturut-turut'; break; }
      if (flat >= 2) { reason = 'Gradien galat datar dua iterasi berturut-turut'; break; }
    }
    if (cur.err <= target && reason.indexOf('konvergensi') < 0) reason = 'Kriteria konvergensi (RMS ≤ target) tercapai';

    return {
      data: obs, used: used,
      initial: init,
      rho: bestRho, depth: depth, thick: depthToThick(depth),
      calc: bestCalc, rms: bestErr,
      history: history, reason: reason, depthFactor: depthFactor,
      update: update, note: note
    };
  }

  // ---------- derau sintetis ----------
  function gaussRand(rng) {
    var u = 0, v = 0;
    while (u === 0) u = rng();
    while (v === 0) v = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  /** Tambah derau: relPct % pada ρa (log-normal), phaseDeg derajat pada φ. */
  function addNoise(d, relPct, phaseDeg, seed) {
    var rng = mulberry32(seed || 12345);
    var out = { freq: d.freq.slice(), rhoa: [], phase: [], rhoaErr: [], phaseErr: [] };
    for (var i = 0; i < d.freq.length; i++) {
      var s = relPct / 100;
      out.rhoa.push(d.rhoa[i] * Math.exp(s * gaussRand(rng)));
      out.phase.push(d.phase[i] + phaseDeg * gaussRand(rng));
      out.rhoaErr.push(d.rhoa[i] * s);
      out.phaseErr.push(phaseDeg);
    }
    return out;
  }

  // ---------- pembaca data ----------
  /**
   * Teks tabel: kolom  frekuensi/periode  ρa  φ  [σρa  σφ]
   * Baris diawali # atau % diabaikan; pemisah spasi, tab, koma, atau titik koma.
   */
  function parseTable(text, opt) {
    opt = opt || {};
    var xIsPeriod = opt.x === 'period';
    var phaseMrad = opt.phaseUnit === 'mrad';
    var d = { freq: [], rhoa: [], phase: [], rhoaErr: [], phaseErr: [] };
    var hasErr = true;
    text.split(/\r?\n/).forEach(function (line) {
      line = line.trim();
      if (!line || /^[#%!]/.test(line)) return;
      var p = line.split(/[\s,;]+/).map(Number);
      if (p.length < 3 || p.slice(0, 3).some(function (v) { return !isFinite(v); })) return;
      if (!(p[0] > 0) || !(p[1] > 0)) return;
      var ph = phaseMrad ? p[2] * 180 / Math.PI / 1000 : p[2];
      d.freq.push(xIsPeriod ? 1 / p[0] : p[0]);
      d.rhoa.push(p[1]);
      d.phase.push(ph);
      if (p.length >= 5 && isFinite(p[3]) && isFinite(p[4])) {
        d.rhoaErr.push(p[3]);
        d.phaseErr.push(phaseMrad ? p[4] * 180 / Math.PI / 1000 : p[4]);
      } else hasErr = false;
    });
    if (!hasErr) { d.rhoaErr = null; d.phaseErr = null; }
    return d;
  }

  /**
   * Pembaca EDI sederhana. Mendukung blok >FREQ dengan >RHOxy/>PHSxy
   * (dan .ERR) atau >ZxyR/>ZxyI (dan >ZxyVAR). comp: 'xy' | 'yx' | 'det'.
   */
  function parseEDI(text, comp) {
    comp = (comp || 'xy').toLowerCase();
    var blocks = {};
    var re = />\s*([A-Za-z0-9.]+)([^\n]*)\n([\s\S]*?)(?=\n\s*>|$)/g, m;
    while ((m = re.exec(text))) {
      var name = m[1].toUpperCase();
      var nums = (m[3].match(/[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?/g) || []).map(Number);
      if (!blocks[name]) blocks[name] = nums;
    }
    var f = blocks.FREQ;
    if (!f || !f.length) throw new Error('Blok >FREQ tidak ditemukan di berkas EDI.');
    var n = f.length;
    function take(k) { var b = blocks[k]; return b && b.length >= n ? b.slice(0, n) : null; }
    var d = { freq: f.slice(), rhoa: null, phase: null, rhoaErr: null, phaseErr: null };
    function fromZ(c) {
      var zr = take('Z' + c.toUpperCase() + 'R'), zi = take('Z' + c.toUpperCase() + 'I');
      if (!zr || !zi) return null;
      var vr = take('Z' + c.toUpperCase() + '.VAR');
      var rho = [], ph = [], re_ = [], pe = [];
      for (var i = 0; i < n; i++) {
        // Z EDI dalam mV/km/nT → ρa = 0.2 T |Z|²
        var a2 = zr[i] * zr[i] + zi[i] * zi[i];
        rho.push(0.2 / f[i] * a2);
        ph.push(Math.atan2(zi[i], zr[i]) * 180 / Math.PI);
        if (vr) {
          var dz = Math.sqrt(vr[i]), az = Math.sqrt(a2);
          re_.push(2 * (dz / az) * rho[i]);
          pe.push(Math.asin(Math.min(1, dz / az)) * 180 / Math.PI);
        }
      }
      return { rho: rho, ph: ph, re: vr ? re_ : null, pe: vr ? pe : null };
    }
    function fromRho(c) {
      var r = take('RHO' + c.toUpperCase()), p = take('PHS' + c.toUpperCase());
      if (!r || !p) return null;
      return { rho: r, ph: p, re: take('RHO' + c.toUpperCase() + '.ERR'), pe: take('PHS' + c.toUpperCase() + '.ERR') };
    }
    function get(c) { return fromRho(c) || fromZ(c); }
    var res;
    if (comp === 'det') {
      var a = get('xy'), b = get('yx');
      if (!a || !b) throw new Error('Komponen XY dan YX dibutuhkan untuk determinan/rerata.');
      res = { rho: [], ph: [], re: null, pe: null };
      for (var i = 0; i < n; i++) {
        res.rho.push(Math.sqrt(a.rho[i] * b.rho[i]));
        res.ph.push((normPhase(a.ph[i]) + normPhase(b.ph[i])) / 2);
      }
    } else {
      res = get(comp);
      if (!res) throw new Error('Komponen ' + comp.toUpperCase() + ' tidak ditemukan di berkas EDI.');
      res.ph = res.ph.map(normPhase);
    }
    d.rhoa = res.rho; d.phase = res.ph; d.rhoaErr = res.re; d.phaseErr = res.pe;
    // buang titik tidak valid
    var keep = [];
    for (var k = 0; k < n; k++) if (d.freq[k] > 0 && d.rhoa[k] > 0 && isFinite(d.phase[k])) keep.push(k);
    function pk(arr) { return arr ? keep.map(function (i) { return arr[i]; }) : null; }
    return { freq: pk(d.freq), rhoa: pk(d.rhoa), phase: pk(d.phase), rhoaErr: pk(d.rhoaErr), phaseErr: pk(d.phaseErr) };
  }
  // komponen YX biasanya berfase di kuadran ketiga; geser ke 0–90°
  function normPhase(p) {
    while (p > 90) p -= 180;
    while (p < -90) p += 180;
    return Math.abs(p);
  }

  return {
    MU0: MU0,
    response1: response1, forward: forward, logFreqs: logFreqs, skinDepth: skinDepth,
    rms: rms, smoothData: smoothData, sortData: sortData, bostick: bostick,
    depthToThick: depthToThick, invert: invert, addNoise: addNoise,
    parseTable: parseTable, parseEDI: parseEDI
  };
});
