/* Pengaturan asesmen Fisika Gelombang.
   endpoint : URL Web App Google Apps Script (berakhiran /exec) yang menyimpan jawaban
              ke Google Sheets. Kosongkan untuk menonaktifkan pengiriman (jawaban hanya
              tersimpan di perangkat mahasiswa). Panduan: docs/kuliah/fisika-gelombang/asesmen.md
   detik    : batas waktu menjawab setiap soal. */
window.FG_ASESMEN = {
  endpoint: 'https://script.google.com/macros/s/AKfycbz0bihkm7Jk3k6Mfkeg_jVxKsjxT_NuMV2x9Q-c_439l28S2Zn9g-d6cG85J70TiEnvRQ/exec',
  detik: 10
};
