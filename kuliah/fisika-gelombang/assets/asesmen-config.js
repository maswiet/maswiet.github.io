/* Pengaturan asesmen Fisika Gelombang.
   endpoint : URL Web App Google Apps Script (berakhiran /exec) yang menyimpan jawaban
              ke Google Sheets. Kosongkan untuk menonaktifkan pengiriman (jawaban hanya
              tersimpan di perangkat mahasiswa). Panduan: docs/kuliah/fisika-gelombang/asesmen.md
   detik    : batas waktu menjawab setiap soal. */
window.FG_ASESMEN = {
  endpoint: '',
  detik: 10
};
