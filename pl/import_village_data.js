const fs = require('fs');
const path = require('path');
const { pool } = require('./db');

async function importVillageData() {
  try {
    console.log('🔄 Memulai import data kependudukan & UMKM Desa Gunungwangi...');

    // 1. Buat tabel umkm_lapak
    console.log('📦 Membuat tabel umkm_lapak...');
    await pool.query(`
      CREATE TABLE IF NOT EXISTS \`umkm_lapak\` (
        \`id\` bigint DEFAULT NULL,
        \`nama_pemilik\` varchar(255) DEFAULT NULL,
        \`nik\` varchar(256) DEFAULT NULL,
        \`jenis_usaha\` varchar(255) DEFAULT NULL,
        \`nib\` varchar(256) DEFAULT NULL,
        \`sertifikasi_halal\` varchar(255) DEFAULT NULL,
        \`pirt\` varchar(255) DEFAULT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    const [umkmCount] = await pool.query('SELECT COUNT(*) as count FROM umkm_lapak');
    if (umkmCount[0].count === 0) {
      console.log('📥 Mengimpor data umkm_lapak...');
      const umkmSql = fs.readFileSync(path.join(__dirname, 'gunungwangi', 'gunungwangi.umkm_lapak.0000000010000.sql'), 'utf8');
      const insertUmkm = umkmSql.split('\n').filter(line => !line.startsWith('/*')).join('\n');
      await pool.query(insertUmkm);
      console.log('✅ Data umkm_lapak berhasil diimpor.');
    } else {
      console.log('ℹ️  Data umkm_lapak sudah ada, melewati import.');
    }

    // 2. Buat tabel nib_gunungwangi_2024
    console.log('📦 Membuat tabel nib_gunungwangi_2024...');
    await pool.query(`
      CREATE TABLE IF NOT EXISTS \`nib_gunungwangi_2024\` (
        \`id\` bigint DEFAULT NULL,
        \`nama_pemilik\` varchar(255) DEFAULT NULL,
        \`nik\` varchar(256) DEFAULT NULL,
        \`jenis_usaha\` varchar(255) DEFAULT NULL,
        \`nib\` varchar(256) DEFAULT NULL,
        \`sertifikasi_halal\` varchar(255) DEFAULT NULL,
        \`pirt\` varchar(255) DEFAULT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    const [nibCount] = await pool.query('SELECT COUNT(*) as count FROM nib_gunungwangi_2024');
    if (nibCount[0].count === 0) {
      console.log('📥 Mengimpor data nib_gunungwangi_2024...');
      const nibSql = fs.readFileSync(path.join(__dirname, 'gunungwangi', 'gunungwangi.nib_gunungwangi_2024.0000000010000.sql'), 'utf8');
      const insertNib = nibSql.split('\n').filter(line => !line.startsWith('/*')).join('\n');
      await pool.query(insertNib);
      console.log('✅ Data nib_gunungwangi_2024 berhasil diimpor.');
    } else {
      console.log('ℹ️  Data nib_gunungwangi_2024 sudah ada, melewati import.');
    }

    // 3. Tabel siak_gunungwangi
    const [siakCount] = await pool.query('SELECT COUNT(*) as count FROM siak_gunungwangi');
    if (siakCount[0].count === 0) {
      console.log('📥 Mengimpor data kependudukan siak_gunungwangi (2,500+ data warga)...');
      const siakSql = fs.readFileSync(path.join(__dirname, 'gunungwangi', 'gunungwangi.siak_gunungwangi.0000000010000.sql'), 'utf8');
      const insertSiak = siakSql.split('\n').filter(line => !line.startsWith('/*')).join('\n');
      await pool.query(insertSiak);
      console.log('✅ Data kependudukan siak_gunungwangi berhasil diimpor.');
    } else {
      console.log(`ℹ️  Data siak_gunungwangi sudah ada (${siakCount[0].count} baris), melewati import.`);
    }

    // 4. Tambah kolom pin pada siak_gunungwangi
    try {
      await pool.query('ALTER TABLE siak_gunungwangi ADD COLUMN pin VARCHAR(255) DEFAULT NULL');
      console.log('✅ Kolom PIN berhasil ditambahkan ke siak_gunungwangi.');
    } catch (err) {
      if (err.code === 'ER_DUP_FIELDNAME') {
        console.log('✅ Kolom PIN sudah ada pada siak_gunungwangi.');
      } else {
        console.error('Error saat menambah kolom PIN:', err.message);
      }
    }

    console.log('\n🎉 Selesai mengimpor data inti!');
  } catch (error) {
    console.error('❌ Terjadi kesalahan saat import:', error);
  } finally {
    process.exit(0);
  }
}

importVillageData();
