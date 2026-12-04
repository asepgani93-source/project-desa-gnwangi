/**
 * Script untuk mengkonversi 4 file .docx berita KKM UMC menjadi HTML
 * dan memasukkannya ke database berita (idempoten, tanpa duplikat)
 */

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { pool, testConnection } = require('../db');
const mammoth = require('mammoth');
const fs = require('fs');
const path = require('path');

const beritaImagesDir = path.join(__dirname, '..', 'public', 'images', 'berita');
if (!fs.existsSync(beritaImagesDir)) {
  fs.mkdirSync(beritaImagesDir, { recursive: true });
}

const docxFiles = [
  {
    filename: 'Ciptakan Generasi Peduli Sampah Sejak Dini, KKM UMC Bentuk Duta Cilik Peduli Lingkungan di SDN Gunungwangi.docx',
    kategori: 'Kegiatan',
    slug: 'kkm-umc-duta-cilik',
    tanggal: '2026-08-18',
    penulis: 'KKM UMC'
  },
  {
    filename: 'Dari Hasil Hidroponik Jadi Produk Bernilai Jual, KKM UMC Bersama Ibu PKK Olah Sayuran Menjadi Nugget Sayur.docx',
    kategori: 'Kegiatan',
    slug: 'kkm-umc-nugget-sayur',
    tanggal: '2026-08-20',
    penulis: 'KKM UMC'
  },
  {
    filename: 'Dukung Ketahanan Pangan, KKM UMC Edukasi Warga Gunungwangi Budidaya Hidroponik dari Botol Bekas.docx',
    kategori: 'Berita Desa',
    slug: 'kkm-umc-hidroponik-botol',
    tanggal: '2026-08-15',
    penulis: 'KKM UMC'
  },
  {
    filename: 'Sulap Sampah Jadi Ruang Hijau, KKM UMC Hadirkan Eco Garden di Sejumlah Titik Desa Gunungwangi.docx',
    kategori: 'Berita Desa',
    slug: 'kkm-umc-eco-garden',
    tanggal: '2026-08-22',
    penulis: 'KKM UMC'
  }
];

async function processDocx(docxInfo) {
  const filePath = path.join(__dirname, docxInfo.filename);
  if (!fs.existsSync(filePath)) {
    console.error(`File tidak ditemukan: ${filePath}`);
    return null;
  }

  let imageCounter = 0;
  let firstImagePath = null;

  const result = await mammoth.convertToHtml(
    { path: filePath },
    {
      convertImage: mammoth.images.imgElement(function (image) {
        imageCounter++;
        const ext = (image.contentType.split('/')[1] || 'jpeg').replace('jpg', 'jpeg');
        const imgFilename = `${docxInfo.slug}-${imageCounter}.${ext}`;
        const imgPath = path.join(beritaImagesDir, imgFilename);

        return image.read('base64').then(function (imageBuffer) {
          fs.writeFileSync(imgPath, Buffer.from(imageBuffer, 'base64'));
          const publicUrl = `/images/berita/${imgFilename}`;
          if (!firstImagePath) firstImagePath = publicUrl;
          return { src: publicUrl };
        });
      })
    }
  );

  let htmlContent = result.value || '';
  let judul = docxInfo.filename.replace(/\.docx$/i, '').trim();
  const titleMatch = htmlContent.match(/^\s*<p><strong>(.*?)<\/strong><\/p>/i);
  if (titleMatch && titleMatch[1]) {
    judul = titleMatch[1].replace(/<[^>]+>/g, '').trim();
  }

  // Fallback jika file jpeg sudah ada di folder public/images/berita
  if (!firstImagePath) {
    const existing = `/images/berita/${docxInfo.slug}-1.jpeg`;
    if (fs.existsSync(path.join(beritaImagesDir, `${docxInfo.slug}-1.jpeg`))) {
      firstImagePath = existing;
    }
  }

  return {
    judul,
    kategori: docxInfo.kategori,
    konten: htmlContent,
    gambar: firstImagePath || '/images/hero-bg.png',
    tanggal: docxInfo.tanggal,
    penulis: docxInfo.penulis
  };
}

async function insertAllBerita() {
  try {
    await testConnection();

    // Bersihkan row sisa testing integrasi jika ada
    await pool.query("DELETE FROM berita WHERE judul = 'Berita Test Integrasi'");

    let count = 0;
    for (const docxInfo of docxFiles) {
      const data = await processDocx(docxInfo);
      if (!data) continue;

      const [existing] = await pool.query('SELECT id FROM berita WHERE judul = ? LIMIT 1', [data.judul]);
      if (existing.length > 0) {
        await pool.query(
          'UPDATE berita SET kategori = ?, konten = ?, gambar = ?, tanggal = ?, penulis = ? WHERE id = ?',
          [data.kategori, data.konten, data.gambar, data.tanggal, data.penulis, existing[0].id]
        );
        console.log(`Updated berita ID ${existing[0].id}: ${data.judul} -> ${data.gambar}`);
      } else {
        const [res] = await pool.query(
          'INSERT INTO berita (judul, kategori, konten, gambar, tanggal, penulis, views) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [data.judul, data.kategori, data.konten, data.gambar, data.tanggal, data.penulis, 0]
        );
        console.log(`Inserted berita ID ${res.insertId}: ${data.judul} -> ${data.gambar}`);
      }
      count++;
    }
    console.log(`Selesai memproses ${count}/${docxFiles.length} berita DOCX.`);
  } catch (err) {
    console.error('Error:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

insertAllBerita();
