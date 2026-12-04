# 🏡 Website Resmi Desa Gunungwangi

Sistem Informasi dan Website Profil Desa Terintegrasi untuk Desa Gunungwangi. Proyek ini dibangun untuk mendigitalisasi layanan administrasi desa, transparansi informasi, serta memfasilitasi pemberdayaan masyarakat seperti pengelolaan Bank Sampah dan pameran produk UMKM (Lapak Desa).

---

## ✨ Fitur Utama

Sistem ini memiliki berbagai modul fungsional yang dirancang khusus untuk kebutuhan Pemerintah Desa dan Warga:

- **🌍 Profil & Informasi Desa:** Halaman beranda interaktif, sejarah desa, visi-misi, peta wilayah, dan profil pemerintahan.
- **♻️ Bank Sampah Terintegrasi:** Sistem pencatatan setoran sampah warga, manajemen data nasabah, kategori sampah, serta riwayat dan saldo transaksi.
- **👥 Administrasi Penduduk (Sistem Adminduk):** Pengelolaan data demografi, statistik kependudukan, dan layanan publik.
- **📰 Portal Berita & Agenda:** Publikasi kegiatan desa, berita terbaru, dan jadwal agenda penting.
- **📊 Transparansi & Pembangunan:** Laporan APBDes, Indeks Desa Membangun (IDM), dan rekam jejak pembangunan desa.
- **🛍️ Lapak Desa (UMKM):** Promosi produk-produk lokal unggulan karya warga desa.
- **⚖️ Produk Hukum & Arsip:** Dokumentasi Perdes, Perkades, dan surat-menyurat resmi.
- **📸 Galeri & Pengaduan:** Dokumentasi foto kegiatan desa serta sistem aspirasi/pengaduan masyarakat.

---

## 🛠️ Teknologi yang Digunakan

Proyek ini dibangun menggunakan *stack* teknologi yang ringan, modern, dan mudah dipelihara:

### Backend
- **Node.js** & **Express.js** (Server-side API dan perutean)
- **MySQL2** (Koneksi & Query Database)
- **Bcrypt.js** (Keamanan password)
- **Express-Session** (Manajemen sesi pengguna/login)

### Frontend & UI/UX
- **HTML5, CSS3, & Vanilla JavaScript** (Tanpa framework frontend berat)
- **Modern UI Design** (Glassmorphism, CSS Gradients, Flexbox/Grid)
- **Tabler Icons** (Ikon antarmuka yang elegan)
- **Google Fonts** (Kombinasi font *Poppins* untuk heading dan *Inter* untuk body)
- **TomSelect** (Untuk *combobox* pencarian dinamis)

---

## 🚀 Cara Instalasi & Menjalankan di Lokal (Development)

Ikuti langkah-langkah berikut untuk menjalankan sistem ini di komputer Anda:

### 1. Persiapan Kebutuhan Sistem
Pastikan Anda sudah menginstal:
- **Node.js** (Versi 16 atau lebih baru)
- **MySQL Server** (XAMPP, Laragon, atau MySQL native)
- **Git** (Opsional, jika ingin *clone* repository)

### 2. Instalasi Dependensi
Buka terminal/Command Prompt di dalam folder proyek, lalu jalankan perintah:
```bash
npm install
```

### 3. Konfigurasi Database
- Buat database baru di MySQL (misal: `db_desa_gunungwangi`).
- _Import_ file skema database SQL ke dalam database tersebut (jika disediakan).
- Sesuaikan konfigurasi koneksi database Anda pada *source code* (misalnya di dalam file `db.js`) dengan kredensial server MySQL lokal Anda.

### 4. Menjalankan Server
Untuk mode pengembangan (*development*) yang akan _restart_ otomatis saat ada perubahan file (menggunakan Nodemon):
```bash
npm run dev
```

Untuk mode produksi (*production*):
```bash
npm start
```

### 5. Akses Website
Buka web browser dan akses tautan berikut:
**👉 http://localhost:3000**

---

## 📁 Struktur Direktori Utama

- `/views` : Kumpulan file antar muka pengguna (HTML) yang dikirim ke browser.
- `/public` : (Jika ada) Penyimpanan file aset statis seperti CSS tambahan, gambar, logo, dan file unggahan.
- `server.js` : File utama (*entry-point*) untuk menjalankan server Express dan routing.
- `db.js` : File konfigurasi koneksi ke MySQL.
- `package.json` : Informasi proyek, *scripts*, dan daftar dependensi pustaka.

---

## 📝 Lisensi
Proyek ini dilisensikan di bawah lisensi **ISC**. (Lihat keterangan pada `package.json`)

---
*Dibuat untuk memajukan sistem informasi dan digitalisasi Desa Gunungwangi.* 🚀
