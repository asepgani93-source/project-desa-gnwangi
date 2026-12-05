<div align="center">
  <img src="pl/public/images/lambang.png" alt="Lambang Desa Gunungwangi" width="88" />
  <h1>Website Desa Gunungwangi</h1>
  <p>Portal informasi dan layanan digital Desa Gunungwangi, Kecamatan Argapura, Kabupaten Majalengka.</p>
  <p>
    <img src="https://img.shields.io/badge/Node.js-Express-17613A?style=flat-square&amp;logo=nodedotjs&amp;logoColor=white" alt="Node.js dan Express" />
    <img src="https://img.shields.io/badge/Database-MySQL-17613A?style=flat-square&amp;logo=mysql&amp;logoColor=white" alt="MySQL" />
    <img src="https://img.shields.io/badge/Frontend-HTML%20%7C%20CSS%20%7C%20JavaScript-17613A?style=flat-square" alt="HTML, CSS, dan JavaScript" />
  </p>
  <p><a href="pl/README.md">Dokumentasi lengkap</a> · <a href="pl/">Kode aplikasi</a> · <a href="pl/README.md#menjalankan-di-komputer-lokal">Cara menjalankan</a></p>
</div>

<br />

![Pemandangan Desa Gunungwangi](pl/public/images/hero-bg.png)

## Sekilas proyek

Website ini menyatukan profil desa, informasi publik, statistik kependudukan, dan layanan administrasi warga. Aplikasi utama dibangun dengan **Node.js, Express, dan MySQL**.

| Informasi publik | Layanan dan pengelolaan |
| --- | --- |
| Profil desa, peta, berita, agenda, galeri | Permohonan surat dan pengaduan |
| APBDes, IDM, pembangunan, produk hukum | Data penduduk dan panel admin |
| BUMDes, UMKM, bank sampah, bantuan sosial | Pengelolaan konten dan layanan desa |

## Mulai cepat

Aplikasi berada di folder `pl`. Siapkan Node.js LTS dan MySQL/MariaDB, lalu jalankan:

```bash
git clone https://github.com/asepgani93-source/project-desa-gnwangi.git
cd project-desa-gnwangi/pl
npm ci
npm run dev
```

Salin `.env.example` menjadi `.env` dan isi koneksi database sebelum menjalankan server. **Skema dan data MySQL tidak disertakan dalam repository**; impor cadangan database secara terpisah. Jangan unggah kredensial atau data pribadi warga ke GitHub.

Panduan instalasi, konfigurasi, pengujian, dan deployment tersedia di **[README aplikasi](pl/README.md)**.

## Deployment

GitHub digunakan untuk menyimpan dan mengirim kode. Aplikasi Express dan database MySQL memerlukan server yang mendukung keduanya; GitHub Pages saja tidak menjalankan backend atau database.

---

<div align="center">Dibuat untuk mendukung layanan dan keterbukaan informasi Desa Gunungwangi.</div>





