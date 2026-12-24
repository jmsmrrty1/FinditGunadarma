# FindIt Gunadarma - Frontend (versi 1.0)

Frontend lengkap sesuai dokumen konsep: HTML, CSS, JavaScript murni (tanpa build step).
Backend Node.js + MySQL belum ada. Sementara itu semua halaman memakai lapisan data demo di `js/data.js`
(disimpan di localStorage browser), jadi seluruh alur bisa dicoba dan didemokan sekarang.

## Menjalankan
Buka folder ini dengan server statis apa pun, contoh:

    npx serve .          # atau: python3 -m http.server 8000

Buka `index.html` untuk publik, `admin/login.html` untuk admin.
Mode demo admin: email valid + kata sandi minimal 8 karakter. Tidak ada kredensial yang ditulis di kode.

## Struktur
    index.html  cari.html  barang.html  klaim.html  klaim-sukses.html  status-klaim.html
    lapor.html  lapor-hilang.html  lapor-temu.html  lapor-sukses.html
    kelola.html (pelapor/penemu tanpa akun)  arsip.html  tentang.html  privasi.html
    admin/login.html  admin/index.html (dashboard, hash routing: #dashboard #laporan #moderasi #klaim #serah #arsip #riwayat #pengaturan)
    css/site.css (publik + token)   css/admin.css
    js/data.js   lapisan data + API (satu-satunya tempat yang perlu diganti saat backend siap)
    js/site.js   util, navbar/footer, validasi, upload foto, anti-spam sisi klien
    js/pages.js  logika halaman publik      js/admin.js  logika dashboard admin

## Cakupan terhadap dokumen
| Bagian dokumen | Wujud di frontend |
|---|---|
| 6.1 Beranda | hero + pencarian cepat, ringkasan jumlah (dihitung dari data), cara lapor/klaim, prinsip |
| 6.2 Cari Barang | kata kunci, filter kategori/kampus/gedung/tanggal, urutan, kartu laporan, detail aman, saran pencocokan |
| 6.3 Laporkan Barang | dua formulir, validasi, foto opsional tervalidasi, kontak privat, ID laporan + kode pengelolaan |
| 6.4 Dashboard Admin | login, daftar+filter, moderasi, setujui/tolak/sembunyikan/arsip, status, riwayat, statistik, serah terima |
| 6.5 Klaim | tombol "Saya Merasa Ini Barang Saya", formulir privat, status klaim, alasan tolak yang aman |
| 6.6 Tambahan | pencocokan sederhana (prioritas tinggi), status klaim, arsip, statistik admin |
| 8 Verifikasi | ID laporan publik, kode pengelolaan privat, kode serah terima privat (dibuat setelah klaim disetujui) |
| 9 Status dan 30 hari | 7 status sesuai dokumen, aturan perpindahan, arsip Barang Belum Diklaim, aturan 30 hari |
| 10 Keamanan | data publik dipisah dari privat, kontak admin dicatat di log audit, validasi file, honeypot + jeda |
| 16 Kriteria selesai | seluruh 12 poin dapat didemokan dari sisi tampilan |

## Data demo yang bisa dicoba
- Kelola laporan penemu: ID `FIND-26006`, kode `KD4M-7Q2X` (ada klaim menunggu, bisa diterima/ditolak)
- Status klaim: ID `CLM-26001`, kode `CK8P-3NA5` (menunggu); `CLM-26004`, `CK2X-9TLM` (ditolak)
- Kode serah terima demo: `HO-4821` untuk `CLM-26002` (di dashboard: Serah terima > Catat)
- Reset: Admin > Pengaturan > Reset ke data contoh

## Untuk Faisal: endpoint yang diharapkan frontend
Setiap fungsi di `js/data.js` (objek `API`) sudah async dan siap diganti `fetch`. Pemetaan usulan:

| Fungsi frontend | Endpoint usulan |
|---|---|
| meta() | GET /api/meta |
| publicReports(q) / publicReport(id) | GET /api/reports , GET /api/reports/:id |
| suggestions(report) | GET /api/reports/:id/suggestions |
| createReport(p) | POST /api/reports (kembalikan id + manage_code satu kali) |
| manageLookup(id, code) | POST /api/reports/manage |
| updateReport / withdrawReport | PATCH /api/reports/:id , POST /api/reports/:id/withdraw (header/body: kode pengelolaan) |
| createClaim(reportId, p) | POST /api/reports/:id/claims (kembalikan id + check_code satu kali) |
| claimStatus(id, code) | POST /api/claims/status |
| finderDecision / finderConfirmHandover | POST /api/claims/:id/decision , POST /api/reports/:id/handover (dengan kode pengelolaan) |
| admin.login / logout | POST /api/admin/login (401 jika salah) , POST /api/admin/logout |
| admin.reports / report / changeStatus / requestFix / revealContact | GET /api/admin/reports , GET /api/admin/reports/:id , POST .../status , POST .../fix , POST .../contact |
| admin.claims / decideClaim / handovers / confirmHandover / handoverCode | GET /api/admin/claims , POST .../decision , GET /api/admin/handovers , POST .../confirm , GET .../code |
| admin.history / audit / archiveCandidates / bulkArchive / stats | GET /api/admin/history , /audit , /archive-candidates , POST /api/admin/archive , GET /api/admin/stats |
| admin.settings / saveSettings / addCategory / removeCategory / addLocation / removeLocation | GET/PUT /api/admin/settings , POST/DELETE /api/admin/categories , /locations |

Catatan penting backend (frontend hanya tampilan):
- Otorisasi admin wajib dicek di server. Pengecekan sesi di `admin.js` bukan pengamanan.
- Kembalikan field publik saja untuk `GET /api/reports*` (lihat fungsi `pub()` di data.js untuk daftar field).
- Simpan `manage_code`, `check_code`, dan `handover_code` sebagai hash. Tampilkan kode asli hanya sekali saat dibuat.
- Validasi ulang semua input, ukuran/tipe foto, dan batasi laju request. Honeypot dan jeda di klien hanya lapisan tambahan.
- Foto (laporan hilang, laporan temuan, dan foto bukti klaim privat) memakai kebijakan ukuran tunggal **maksimal 3 MB (3 × 1024 × 1024 = 3.145.728 byte)** dengan format **JPG, PNG, atau WebP** di frontend (`site.js`), backend (`MAX_IMAGE_BYTES`), DTO/Multer, test, dan UI. Foto laporan diperkecil di browser (maks 900 px, JPEG) sebelum dikirim lewat `FormData`, sedangkan foto bukti klaim dikirim privat lewat `FormData` field `proof`.
- Panjang bukti klaim disamakan di backend DTO (`DtoClaims.claim_details_private`) dan frontend (`klaim.html` / `pages.js`): **minimal 20 karakter, maksimal 1000 karakter**.

## Checklist Pra-Rilis & Keputusan Internal Pengelola (Jangan Tampilkan di Halaman Publik)
1. **Keputusan SLA & Status Resmi**: Tentukan apakah FindIt memiliki estimasi waktu respons admin resmi (mis. 1x24 jam) dan apakah beroperasi independen atau berafiliasi unit kampus.
2. **Environment Staging/Tes Terpisah**: Sebelum pelaporan mahasiswa nyata dibuka, siapkan project Supabase / env Vercel staging terpisah agar pengujian tulis tidak mencemari database produksi.
3. **Pembersihan & Koreksi Data Tes Produksi**:
   - `FIND-26001` (*Tumbler*): hapus atau perbarui deskripsi *"warna biru persis di foto"* (foto lama menunjuk `http://localhost:3000/...` sehingga ditolak `safePhoto` di produksi).
   - `FIND-26002` (*Dompet warna biru*): rapikan deskripsi informal (*"Dompet biru gada duitnya"*), periksa foto agar tidak menampilkan bagian dalam dompet/isi sensitif, dan konfirmasi kejelasan nama lokasi `Kampus E · Ilong` (ID lokasi `17`).
4. **Checklist Moderasi Laporan Asli**:
   - Deskripsi publik dirapikan tanpa kontak pribadi/NPM dan tanpa membocorkan ciri pembeda rahasia.
   - Foto wajib bebas wajah, NPM, nomor seri perangkat, isi dompet, atau dokumen pribadi (tolak atau minta perbaiki jika sensitif).

## Untuk Ray: padanan objek ke tabel
reports (report_type = `type`, location_id = `campus`+`building`+`area_name`), categories, locations, private_contacts (`contact` per laporan),
claims (`claim_details` = claim_details_private), status_history (`history`), handover_records (`handovers`), admins. Tambahan yang dipakai frontend:
`manage_code`, `needs_fix` + `mod_note`, `check_code` + `handover_code` pada klaim, tabel log audit (`audit`), dan pengaturan (`moderation`, `archiveDays`, `archiveBasis`).

## Keputusan tim yang masih terbuka (sesuai dokumen)
1. Daftar kampus, gedung, dan lokasi di `data.js` hanyalah contoh. Ubah lewat Admin > Pengaturan atau seed database.
2. Masa aktif standar laporan ditetapkan **30 hari** sejak laporan dibuat sebelum masuk daftar arsip.
3. Daftar tempat penitipan (`custody`) hanya boleh berisi pihak kampus yang benar-benar menerima titipan.
4. Moderasi bisa dimatikan di Pengaturan, bawaannya aktif.
5. Notifikasi otomatis dan peta interaktif sengaja belum dibuat (tahap berikutnya di dokumen).

## Catatan
Ikon memakai Font Awesome dan font Poppins dari CDN, jadi perlu internet saat dibuka.
Aset gambar: `asset/hero-kampus.jpeg` (dari source lama).
