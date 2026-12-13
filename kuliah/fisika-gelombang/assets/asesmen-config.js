/* Pengaturan asesmen Fisika Gelombang.
   endpoint : URL Web App Google Apps Script (berakhiran /exec) yang menyimpan jawaban
              ke Google Sheets. Kosongkan untuk menonaktifkan pengiriman (jawaban hanya
              tersimpan di perangkat mahasiswa). Panduan: docs/kuliah/fisika-gelombang/asesmen.md
   detik    : batas waktu menjawab setiap soal. */
window.FG_ASESMEN = {
  endpoint: 'https://script.google.com/macros/s/AKfycbzXbUSHDaGa31g8FkIpWbf7hUBJyGz79Ez8bypFV4xAk2mUCHMZX7PAa22jqk6xiQV-Ow/exec',
  detik: 10
};
