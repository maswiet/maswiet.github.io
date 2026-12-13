/* Asesmen Fisika Gelombang
   - Soal tampil satu per satu dengan batas waktu (default 10 detik).
   - Jawaban pertama dikunci; bila waktu habis, soal dicatat sebagai "terlewat".
   - Muat ulang halaman tidak mengulang waktu soal yang sedang berjalan.
   - Jawaban disimpan di perangkat lalu dikirim ke Google Apps Script
     (alamat di asesmen-config.js). Server menyimpan hanya jawaban pertama per NIM per soal. */
(function () {
  'use strict';
  var CFG = window.FG_ASESMEN || {};
  var EP = String(CFG.endpoint || '').trim();
  var LIMIT = Math.max(3, Number(CFG.detik) || 10);
  var KEY_ID = 'fg-asesmen-identitas';
  var KEY_QUEUE = 'fg-asesmen-antrean';
  var sending = false;
  var roots = [];

  function load(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* diblokir */ } }
  function stKey(nim, p) { return 'fg-asesmen:' + nim + ':p' + p; }
  function normNim(s) { return String(s || '').trim().toUpperCase().replace(/\s+/g, ''); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function decode(b64) {
    var bin = atob(b64.trim()), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return JSON.parse(new TextDecoder('utf-8').decode(bytes));
  }
  var LETTERS = 'ABCD';

  /* ---------- pengiriman ---------- */
  function flush() {
    if (!EP || sending) return;
    var queue = load(KEY_QUEUE, []);
    if (!queue.length) return;
    sending = true;
    var batch = queue.slice(0, 50), ids = {};
    batch.forEach(function (r) { ids[r.id] = 1; });
    fetch(EP, {
      method: 'POST', mode: 'no-cors', keepalive: true,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ records: batch })
    }).then(function () {
      save(KEY_QUEUE, load(KEY_QUEUE, []).filter(function (r) { return !ids[r.id]; }));
    }).catch(function () { /* coba lagi nanti */ }).then(function () {
      sending = false;
      roots.forEach(function (r) { r.status(); });
      if (load(KEY_QUEUE, []).length) setTimeout(flush, 2000);
    });
  }
  window.addEventListener('online', flush);
  setInterval(function () { if (load(KEY_QUEUE, []).length) flush(); }, 30000);
  window.addEventListener('pagehide', function () {
    var q = load(KEY_QUEUE, []);
    if (EP && q.length && navigator.sendBeacon) {
      try { navigator.sendBeacon(EP, new Blob([JSON.stringify({ records: q.slice(0, 50) })], { type: 'text/plain;charset=utf-8' })); } catch (e) { /* abaikan */ }
    }
  });

  /* ---------- satu blok asesmen ---------- */
  function setup(root) {
    var p = root.getAttribute('data-pertemuan');
    var form = root.querySelector('.assess-id');
    var who = root.querySelector('.assess-who');
    var stage = root.querySelector('.assess-stage');
    var Q;
    try { Q = decode(root.querySelector('.assess-data').textContent); } catch (e) { stage.textContent = 'Soal gagal dimuat.'; return; }
    var total = Q.length;
    var id = null, st = null, timer = null, leaveCount = 0;

    function persist() { save(stKey(id.nim, p), st); }
    function answeredCount() { return Object.keys(st.ans).length; }
    function nextIndex() { for (var i = 0; i < total; i++) if (!st.ans[Q[i].id]) return i; return -1; }

    function record(i, letter, elapsed) {
      var q = Q[i];
      if (st.ans[q.id]) return;
      var rec = {
        id: id.nim + '|' + q.id, pertemuan: Number(p), soal: q.id, nomor: i + 1,
        nim: id.nim, nama: id.nama, kelas: id.kelas,
        status: letter ? 'dijawab' : 'terlewat',
        pilihan: letter || '', teks: letter ? q.o[LETTERS.indexOf(letter)] : '',
        kunci: q.k, benar: letter === q.k,
        durasi: Math.round(Math.min(elapsed, LIMIT) * 10) / 10,
        keluar_tab: leaveCount, batas_detik: LIMIT,
        waktu: new Date().toISOString()
      };
      st.ans[q.id] = rec; st.cur = null; persist();
      var queue = load(KEY_QUEUE, []); queue.push(rec); save(KEY_QUEUE, queue);
      flush();
    }

    function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }

    /* --- tampilan --- */
    function header(i) {
      return '<div class="assess-bar"><span>Soal ' + (i + 1) + ' dari ' + total + '</span><span>Pertemuan ' + esc(p) + '</span></div>';
    }
    function optionsHtml(q, chosen, done) {
      return '<div class="opts">' + q.o.map(function (t, j) {
        var L = LETTERS[j], cls = '';
        if (done) { if (L === chosen) cls = L === q.k ? 'ok chosen' : 'no chosen'; else if (L === q.k) cls = 'is-key'; }
        return '<button type="button" data-opt="' + L + '" class="' + cls + '"' + (done ? ' disabled' : '') + '><span class="opt-letter">' + L + '</span>' + esc(t) + '</button>';
      }).join('') + '</div>';
    }

    function showIntro() {
      stopTimer();
      var n = answeredCount();
      stage.innerHTML = '<div class="assess-card">' +
        '<h3>Aturan asesmen</h3><ul class="assess-rules">' +
        '<li>Terdapat <b>' + total + ' soal</b> yang tampil satu per satu.</li>' +
        '<li>Setiap soal harus dijawab dalam <b>' + LIMIT + ' detik</b>. Jika waktu habis, soal dianggap <b>terlewat</b>.</li>' +
        '<li>Jawaban pertama langsung dikunci dan tidak dapat diubah.</li>' +
        '<li>Waktu tetap berjalan walaupun halaman dimuat ulang atau Anda berpindah tab.</li></ul>' +
        '<button type="button" class="btn-primary" data-start>' + (n ? 'Lanjutkan ke soal ' + (n + 1) : 'Mulai asesmen') + '</button></div>';
      stage.querySelector('[data-start]').addEventListener('click', function () { startQuestion(nextIndex()); });
    }

    function startQuestion(i, resumeStart) {
      if (i < 0) return showDone();
      var q = Q[i];
      if (!resumeStart) { st.cur = { id: q.id, start: Date.now(), leave: 0 }; persist(); }
      leaveCount = st.cur.leave || 0;
      stage.innerHTML = '<div class="assess-card" tabindex="-1" data-qid="' + q.id + '">' + header(i) +
        '<div class="assess-timer" role="timer"><div class="assess-timer-track"><div class="assess-timer-fill"></div></div><span class="assess-timer-num"></span></div>' +
        '<p class="q">' + esc(q.q) + '</p>' + optionsHtml(q, null, false) + '</div>';
      var fill = stage.querySelector('.assess-timer-fill'), num = stage.querySelector('.assess-timer-num');
      function tick() {
        var el = (Date.now() - st.cur.start) / 1000, left = Math.max(0, LIMIT - el);
        fill.style.width = (left / LIMIT * 100) + '%';
        fill.classList.toggle('low', left <= 3);
        num.textContent = Math.ceil(left) + ' detik';
        if (left <= 0) { stopTimer(); record(i, '', LIMIT); showResult(i); }
      }
      stage.querySelectorAll('button[data-opt]').forEach(function (b) {
        b.addEventListener('click', function () {
          if (!st.cur || st.cur.id !== q.id) return;
          var el = (Date.now() - st.cur.start) / 1000;
          stopTimer();
          if (el > LIMIT) { record(i, '', LIMIT); } else { record(i, b.getAttribute('data-opt'), el); }
          showResult(i);
        });
      });
      stopTimer(); tick(); timer = setInterval(tick, 100);
      stage.querySelector('.assess-card').focus({ preventScroll: true });
      stage.scrollIntoView({ block: 'nearest' });
    }

    function showResult(i) {
      var q = Q[i], r = st.ans[q.id];
      var msg = r.status === 'terlewat'
        ? '<b>Waktu habis, soal terlewat.</b> Jawaban yang benar: ' + q.k + '. '
        : r.benar ? '<b>Tepat.</b> ' : '<b>Belum tepat.</b> Jawaban yang benar: ' + q.k + '. ';
      var last = nextIndex() < 0;
      stage.innerHTML = '<div class="assess-card answered">' + header(i) +
        '<p class="q">' + esc(q.q) + '</p>' + optionsHtml(q, r.pilihan, true) +
        '<p class="fb">' + msg + esc(q.w) + '</p>' +
        '<button type="button" class="btn-primary" data-next>' + (last ? 'Lihat hasil' : 'Soal berikutnya &rarr;') + '</button></div>';
      var nb = stage.querySelector('[data-next]');
      nb.addEventListener('click', function () { if (last) showDone(); else startQuestion(nextIndex()); });
      nb.focus({ preventScroll: true });
    }

    function showDone() {
      stopTimer();
      var c = 0, s = 0;
      var rows = Q.map(function (q, i) {
        var r = st.ans[q.id] || {};
        if (r.benar) c++; if (r.status === 'terlewat') s++;
        var res = r.status === 'terlewat' ? '<span class="tag-skip">terlewat</span>' : r.benar ? '<span class="tag-ok">benar</span>' : '<span class="tag-no">salah</span>';
        return '<tr><td>' + (i + 1) + '</td><td>' + esc(q.q) + '</td><td>' + (r.pilihan || '&ndash;') + '</td><td>' + q.k + '</td><td>' + res + '</td></tr>';
      }).join('');
      stage.innerHTML = '<div class="assess-card"><h3>Asesmen selesai</h3>' +
        '<div class="assess-scores"><div class="assess-score"><span>Benar</span><strong>' + c + ' / ' + total + '</strong></div>' +
        '<div class="assess-score"><span>Salah</span><strong>' + (total - c - s) + '</strong></div>' +
        '<div class="assess-score"><span>Terlewat</span><strong>' + s + '</strong></div></div>' +
        '<p class="assess-status"></p>' +
        '<div class="table-wrap"><table class="data assess-review"><thead><tr><th>No</th><th>Soal</th><th>Jawaban</th><th>Kunci</th><th>Hasil</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';
      status();
    }

    function status() {
      var el = stage.querySelector('.assess-status');
      if (!el || !id) return;
      var pending = load(KEY_QUEUE, []).filter(function (r) { return r.nim === id.nim && String(r.pertemuan) === p; }).length;
      el.classList.toggle('wait', !!pending || !EP);
      el.textContent = !EP ? 'Jawaban tersimpan di perangkat ini. Pengiriman ke pengampu belum diaktifkan.'
        : pending ? pending + ' jawaban menunggu dikirim. Biarkan halaman ini terbuka saat terhubung ke internet.'
        : 'Semua jawaban sudah dikirim ke pengampu.';
    }

    function render() {
      stopTimer();
      id = load(KEY_ID, null);
      form.hidden = !!id; who.hidden = !id;
      if (!id) { stage.innerHTML = ''; return; }
      who.querySelector('span').innerHTML = 'Mengerjakan sebagai <b>' + esc(id.nama) + '</b> (NIM ' + esc(id.nim) + (id.kelas ? ', kelas ' + esc(id.kelas) : '') + ').';
      st = load(stKey(id.nim, p), null) || { ans: {}, cur: null };
      if (st.cur && !st.ans[st.cur.id]) {
        var i = -1; Q.forEach(function (q, j) { if (q.id === st.cur.id) i = j; });
        var el = (Date.now() - st.cur.start) / 1000;
        if (i >= 0 && el < LIMIT) return startQuestion(i, true);
        if (i >= 0) { leaveCount = st.cur.leave || 0; record(i, '', LIMIT); return showResult(i); }
      }
      if (nextIndex() < 0) showDone(); else showIntro();
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = new FormData(form);
      var nama = String(f.get('nama') || '').trim().replace(/\s+/g, ' ');
      var nim = normNim(f.get('nim'));
      if (!nama || !nim) return;
      save(KEY_ID, { nama: nama.slice(0, 80), nim: nim.slice(0, 30), kelas: String(f.get('kelas') || '').trim().slice(0, 30) });
      roots.forEach(function (r) { r.render(); });
    });
    who.querySelector('[data-ganti]').addEventListener('click', function () {
      if (st && st.cur && !st.ans[st.cur.id]) { window.alert('Selesaikan soal yang sedang berjalan terlebih dahulu.'); return; }
      if (!window.confirm('Ganti identitas? Jawaban yang sudah terkunci untuk NIM ini tetap tersimpan dan tidak dapat diubah.')) return;
      localStorage.removeItem(KEY_ID);
      roots.forEach(function (r) { r.render(); });
      form.querySelector('input').focus();
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && id && st && st.cur && !st.ans[st.cur.id]) { st.cur.leave = (st.cur.leave || 0) + 1; leaveCount = st.cur.leave; persist(); }
    });

    roots.push({ render: render, status: status });
    render();
  }

  function init() {
    Array.prototype.forEach.call(document.querySelectorAll('.assess'), setup);
    flush();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
