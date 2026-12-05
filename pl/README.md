<div align="center">
  <img src="public/images/lambang.png" alt="Lambang Desa Gunungwangi" width="88" />
  <h1>Website Desa Gunungwangi</h1>
  <p>Portal informasi, layanan warga, dan pengelolaan data Desa Gunungwangi, Kecamatan Argapura, Kabupaten Majalengka.</p>
  <p>
    <img src="https://img.shields.io/badge/Node.js-Express-17613A?style=flat-square&amp;logo=nodedotjs&amp;logoColor=white" alt="Node.js dan Express" />
    <img src="https://img.shields.io/badge/Database-MySQL-17613A?style=flat-square&amp;logo=mysql&amp;logoColor=white" alt="MySQL" />
    <img src="https://img.shields.io/badge/Frontend-HTML%20%7C%20CSS%20%7C%20JavaScript-17613A?style=flat-square" alt="HTML, CSS, dan JavaScript" />
  </p>
  <p><a href="#fitur-utama">Fitur</a> · <a href="#menjalankan-di-komputer-lokal">Menjalankan proyek</a> · <a href="#deployment">Deployment</a> · <a href="#struktur-proyek">Struktur proyek</a></p>
</div>

<br />

![Pemandangan Desa Gunungwangi](public/images/hero-bg.png)

## Tentang proyek

Website ini menggabungkan profil desa, informasi publik, statistik kependudukan, dan layanan administrasi dalam satu tempat. Aplikasi aslinya berjalan dengan **Node.js/Express dan MySQL**, dengan antarmuka HTML, CSS, dan JavaScript.

## Fitur utama

| Untuk warga | Untuk pengelola desa |
| --- | --- |
| Profil desa, peta, berita, agenda, dan galeri | Panel admin dan pengelolaan konten |
| Informasi APBDes, pembangunan, IDM, dan produk hukum | Data penduduk dan statistik |
| Permohonan surat dan pengaduan | Tindak lanjut surat dan pengaduan |
| Informasi bank sampah, bantuan sosial, dan UMKM | Pencatatan bank sampah dan layanan desa |

Fitur lain mencakup arsip desa, BUMDes, musyawarah desa, dan layanan mandiri warga. Beberapa halaman dan tindakan memerlukan login sesuai peran pengguna.

## Teknologi

- **Backend:** Node.js, Express, MySQL2, Express Session.
- **Frontend:** HTML, CSS, JavaScript, Tabler Icons.
- **Keamanan:** bcryptjs, Helmet, pembatasan permintaan, serta pemeriksaan peran pada API.
- **Pengujian:** Jest dan Supertest.

## Menjalankan di komputer lokal

### 1. Siapkan kebutuhan

Instal **Node.js versi LTS**, **MySQL atau MariaDB**, dan **Git**. Pastikan server database aktif sebelum menjalankan aplikasi.

### 2. Unduh dan instal dependensi

Jika repositori GitHub menempatkan aplikasi di folder `pl`, masuk ke folder itu setelah melakukan clone.

```bash
git clone https://github.com/asepgani93-source/project-desa-gnwangi.git
cd project-desa-gnwangi/pl
npm ci
```

Jika folder ini menjadi akar repositori, jalankan `npm ci` langsung di akar repositori. Perintah `npm ci` memakai versi dependensi pada `package-lock.json`.

### 3. Siapkan database dan environment

Salin `.env.example` menjadi `.env`, lalu isi sesuai server MySQL Anda:

```dotenv
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=nama_pengguna_db
DB_PASSWORD=kata_sandi_db
DB_NAME=nama_database
PORT=3000
SESSION_SECRET=isi_dengan_nilai_acak_yang_panjang
```

**Skema dan isi database utama tidak disertakan di repositori.** Siapkan database MySQL, lalu impor cadangan SQL yang sah secara terpisah sebelum memakai fitur berbasis data. `db_migrations.js` menyiapkan tabel tambahan, tetapi tidak menggantikan data utama desa. Jangan unggah `.env`, cadangan SQL, atau data pribadi warga ke GitHub.

### 4. Jalankan aplikasi

```bash
npm run dev
```

Buka **http://localhost:3000**. Untuk menjalankan tanpa pemantau perubahan file, gunakan `npm start`.

### 5. Jalankan pengujian

```bash
npm test
```

Pengujian tertentu membutuhkan database dan data uji yang sesuai. Lihat skrip pengujian lain pada `package.json`.

## Deployment

**GitHub menyimpan kode; aplikasi Express dan MySQL tetap membutuhkan server.** Untuk deployment, Anda dapat mengambil repositori ini ke VM yang mendukung Node.js dan MySQL, misalnya Oracle Cloud Always Free.

1. Siapkan VM, Node.js, MySQL, dan akses HTTPS.
2. Clone repositori dan instal dependensi dengan `npm ci`.
3. Impor database melalui jalur aman, lalu atur environment di server.
4. Jalankan aplikasi dengan pengelola proses dan arahkan domain melalui reverse proxy.
5. Uji login, API, unggahan, dan halaman publik sebelum membuka akses umum.

GitHub Pages hanya dapat menyajikan situs statis dan **tidak menjalankan server Express atau MySQL**. Kredensial produksi harus disimpan di server atau pengelola secret, bukan di repository.

## Struktur proyek

```text
pl/
├── server.js          # Server Express dan konfigurasi middleware
├── db.js              # Koneksi MySQL
├── db_migrations.js   # Tabel dan perubahan database tambahan
├── routes/            # API dan rute halaman
├── views/             # Halaman HTML
├── public/            # CSS, JavaScript, gambar, dan aset statis
├── tests/             # Pengujian aplikasi
├── .env.example       # Nama environment variable yang diperlukan
└── package.json       # Dependensi dan perintah npm
```

> Folder `sites/` berisi pekerjaan migrasi terpisah untuk ChatGPT Sites. Panduan ini menjelaskan aplikasi **Express + MySQL** di akar folder `pl`.

---

<div align="center">
  Dibuat untuk mendukung layanan dan keterbukaan informasi Desa Gunungwangi.
</div>

