/* Pengaturan asesmen Fisika Gelombang.
   endpoint : URL Web App Google Apps Script (berakhiran /exec) yang menyimpan jawaban
              ke Google Sheets. Kosongkan untuk menonaktifkan pengiriman (jawaban hanya
              tersimpan di perangkat mahasiswa). Panduan: docs/kuliah/fisika-gelombang/asesmen.md
   detik    : batas waktu menjawab setiap soal. */
window.FG_ASESMEN = {
  endpoint: 'https://script.google.com/macros/s/AKfycbwz8A5Ea0KsVw3eFXwJoQ1bRLowL9hCbSLRkb796s0Um-7fbSCohGJBbKogLkpOItMW-A/exec',
  detik: 10
};
