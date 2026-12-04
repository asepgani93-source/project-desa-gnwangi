require('dotenv').config();
const { pool } = require('./db');
const fs = require('fs');
const path = require('path');

async function insertBeritaDocx() {
  try {
    const htmlContent = fs.readFileSync(path.join(__dirname, 'temp_docx', 'BERITA 1.html'), 'utf8');
    const judul = 'Dukung Ketahanan Pangan, KKM UMC Edukasi Warga Gunungwangi Budidaya Hidroponik dari Botol Bekas';
    const kategori = 'Kegiatan';
    const gambar = '/images/berita/kkm-umc-hidroponik.jpeg';
    const tanggal = '2026-09-14';
    const penulis = 'Admin';

    const [result] = await pool.query(
      'INSERT INTO berita (judul, kategori, konten, gambar, tanggal, penulis, views) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [judul, kategori, htmlContent, gambar, tanggal, penulis, 0]
    );
    
    console.log('✅ Berita dari BERITA 1.docx berhasil dimasukkan ke database dengan ID:', result.insertId);
  } catch (err) {
    console.error('❌ Gagal memasukkan berita:', err.message);
  } finally {
    process.exit();
  }
}

insertBeritaDocx();
