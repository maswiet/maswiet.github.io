# Asesmen Fisika Gelombang: pencatatan jawaban ke Google Sheets

Setiap pertemuan di `kuliah/fisika-gelombang/pertemuan-N/` memiliki asesmen 15 soal di bagian
"Evaluasi pemahaman". Soal tampil satu per satu dengan batas waktu (default 10 detik). Jawaban
pertama dikunci; soal yang tidak dijawab sampai waktu habis dicatat sebagai **terlewat**.

Situs ini statis (GitHub Pages), sehingga jawaban dikirim ke Google Sheet milik pengampu
melalui Google Apps Script.

## Pengaturan sekali saja (sekitar 5 menit)

1. Buat Google Sheet baru, misalnya "Asesmen Fisika Gelombang UMY".
2. Buka **Extensions → Apps Script**, hapus isi `Code.gs`, lalu tempel isi
   [`Code.gs`](Code.gs) dari folder ini. Simpan.
3. Klik **Deploy → New deployment**, pilih jenis **Web app**:
   - *Execute as*: **Me**
   - *Who has access*: **Anyone**
   Klik **Deploy**, izinkan akses, lalu salin **Web app URL** (berakhiran `/exec`).
4. Buka URL itu di browser. Bila muncul "penerima aktif", berarti sudah benar.
5. Tempel URL tersebut ke `kuliah/fisika-gelombang/assets/asesmen-config.js` pada `endpoint`,
   lalu commit dan push.

Batas waktu per soal diatur dengan `detik` pada file yang sama.

Bila skrip dibuat langsung di script.google.com (tidak dari dalam Sheet), skrip membuat sendiri
spreadsheet "Asesmen Fisika Gelombang UMY" di Drive pemilik. Jalankan fungsi `cekPengaturan`
dari editor untuk melihat alamatnya di *Execution log*, dan jalankan `perbaruiRekap` dari editor
untuk membuat rekap (menu Asesmen hanya muncul bila skrip terikat ke Sheet).

Setiap kali `Code.gs` diubah, buka **Deploy → Manage deployments → ikon pensil → Version: New
version → Deploy** agar URL tetap sama.

## Membaca hasil

- Lembar **Jawaban**: satu baris per mahasiswa per soal, hanya jawaban pertama. Kolomnya:
  waktu, pertemuan, NIM, nama, kelas, nomor soal, status (dijawab/terlewat), pilihan, kunci,
  benar, durasi menjawab, dan berapa kali mahasiswa berpindah tab selama soal berjalan.
- Menu **Asesmen → Perbarui rekap** membuat lembar **Rekap**: skor per mahasiswa per pertemuan.

## Batasan yang perlu diketahui

- Kunci jawaban ikut dimuat di halaman (disandikan, tidak terlihat sebagai teks biasa),
  sehingga mahasiswa yang mahir teknis masih dapat membongkarnya.
- URL Web App bersifat publik di dalam kode halaman; secara teknis seseorang dapat mengirim
  data palsu. Server hanya menerima format soal yang valid dan jawaban pertama per NIM.
- Identitas diisi sendiri oleh mahasiswa (tanpa login). Cocokkan NIM dengan daftar kelas.
- Mengubah urutan atau isi soal setelah asesmen berjalan membuat data lama tidak sebanding.
  Bank soal ada di proses build halaman, nomor soal tercatat sebagai `p1-q01` dst.
