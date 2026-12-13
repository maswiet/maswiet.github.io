/**
 * Penerima jawaban asesmen Fisika Gelombang (Teknik Mesin UMY).
 * Tempel di Extensions > Apps Script pada Google Sheet milik pengampu,
 * lalu Deploy sebagai Web App (Execute as: Me, Who has access: Anyone).
 *
 * Hanya JAWABAN PERTAMA per NIM per soal yang disimpan: kiriman ulang diabaikan.
 */
const SHEET_JAWABAN = 'Jawaban';
const SHEET_REKAP = 'Rekap';
const HEADER = ['Diterima server', 'Waktu jawab (perangkat)', 'Pertemuan', 'NIM', 'Nama', 'Kelas',
  'Soal', 'No', 'Status', 'Pilihan', 'Teks pilihan', 'Kunci', 'Benar', 'Durasi (detik)', 'Keluar tab', 'Batas (detik)'];

function doGet() {
  return ContentService.createTextOutput('Asesmen Fisika Gelombang: penerima aktif.');
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const records = Array.isArray(body.records) ? body.records.slice(0, 100) : [];
    const sh = sheet_();
    const last = sh.getLastRow();
    const seen = new Set();
    if (last > 1) {
      sh.getRange(2, 4, last - 1, 4).getValues().forEach(r => seen.add(String(r[0]) + '|' + String(r[3])));
    }
    const now = new Date();
    const rows = [];
    records.forEach(r => {
      const nim = clean_(r.nim, 30).toUpperCase();
      const soal = clean_(r.soal, 12);
      if (!nim || !/^p[1-4]-q\d{2}$/.test(soal)) return;
      const key = nim + '|' + soal;
      if (seen.has(key)) return;            // bukan jawaban pertama: abaikan
      seen.add(key);
      const pilihan = /^[A-D]$/.test(r.pilihan) ? r.pilihan : '';
      rows.push([now, clean_(r.waktu, 40), Number(soal.charAt(1)), nim, clean_(r.nama, 80), clean_(r.kelas, 30),
        soal, Number(soal.slice(-2)), pilihan ? 'dijawab' : 'terlewat', pilihan, clean_(r.teks, 300),
        clean_(r.kunci, 1), pilihan !== '' && pilihan === r.kunci, Number(r.durasi) || 0,
        Number(r.keluar_tab) || 0, Number(r.batas_detik) || 0]);
    });
    if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, HEADER.length).setValues(rows);
    return ContentService.createTextOutput('ok ' + rows.length);
  } catch (err) {
    return ContentService.createTextOutput('error: ' + (err && err.message ? err.message : err));
  } finally {
    lock.releaseLock();
  }
}

/** Menu untuk membuat lembar Rekap (skor per mahasiswa per pertemuan). */
function onOpen() {
  // Hanya berlaku bila skrip terikat ke Sheet. Untuk skrip mandiri, jalankan perbaruiRekap dari editor.
  SpreadsheetApp.getUi().createMenu('Asesmen').addItem('Perbarui rekap', 'perbaruiRekap').addToUi();
}

function perbaruiRekap() {
  const sh = sheet_();
  const last = sh.getLastRow();
  const data = last > 1 ? sh.getRange(2, 1, last - 1, HEADER.length).getValues() : [];
  const map = {};
  data.forEach(r => {
    const k = r[2] + '|' + r[3];
    const m = map[k] || (map[k] = { p: r[2], nim: r[3], nama: r[4], kelas: r[5], n: 0, benar: 0, lewat: 0, tab: 0 });
    m.n++; if (r[12] === true) m.benar++; if (r[8] === 'terlewat') m.lewat++; m.tab += Number(r[14]) || 0;
  });
  const ss = spreadsheet_();
  const rk = ss.getSheetByName(SHEET_REKAP) || ss.insertSheet(SHEET_REKAP);
  rk.clearContents();
  const out = [['Pertemuan', 'NIM', 'Nama', 'Kelas', 'Soal tercatat', 'Benar', 'Salah', 'Terlewat', 'Skor (0-100)', 'Total keluar tab']];
  Object.keys(map).sort().forEach(k => {
    const m = map[k];
    out.push([m.p, m.nim, m.nama, m.kelas, m.n, m.benar, m.n - m.benar - m.lewat, m.lewat, Math.round(m.benar / 15 * 100), m.tab]);
  });
  rk.getRange(1, 1, out.length, out[0].length).setValues(out);
  rk.setFrozenRows(1);
}

/**
 * Jalankan sekali dari editor (pilih cekPengaturan lalu Run) untuk memberi izin.
 * Execution log menampilkan alamat Google Sheet tempat jawaban disimpan.
 */
function cekPengaturan() {
  const sh = sheet_();
  Logger.log('OK: jawaban disimpan di "' + sh.getParent().getName() + '": ' + sh.getParent().getUrl());
}

/**
 * Spreadsheet tujuan:
 *  - jika skrip dibuat dari Extensions > Apps Script di dalam Sheet, memakai Sheet itu;
 *  - jika skrip berdiri sendiri, memakai spreadsheet yang ID-nya tersimpan di Script Properties
 *    (SHEET_ID), atau membuat spreadsheet baru "Asesmen Fisika Gelombang UMY" di Drive pemilik.
 */
function spreadsheet_() {
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) return active;
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('SHEET_ID');
  if (id) {
    try { return SpreadsheetApp.openById(id); } catch (e) { /* terhapus atau tidak dapat dibuka: buat baru */ }
  }
  const ss = SpreadsheetApp.create('Asesmen Fisika Gelombang UMY');
  props.setProperty('SHEET_ID', ss.getId());
  return ss;
}

function sheet_() {
  const ss = spreadsheet_();
  const sh = ss.getSheetByName(SHEET_JAWABAN) || ss.insertSheet(SHEET_JAWABAN);
  if (sh.getLastRow() === 0) { sh.appendRow(HEADER); sh.setFrozenRows(1); }
  return sh;
}

function clean_(v, max) {
  let s = String(v == null ? '' : v).trim().slice(0, max);
  if (/^[=+\-@]/.test(s)) s = "'" + s;   // cegah formula injection
  return s;
}
