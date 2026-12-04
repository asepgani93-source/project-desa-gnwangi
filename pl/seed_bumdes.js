// =====================================================
// Seed Data BUMDes Saluyu - Desa Gunungwangi
// Jalankan: node seed_bumdes.js
// =====================================================

require('dotenv').config();
const { pool } = require('./db');

async function seedBumdes() {
  try {
    console.log('🏢 Memulai seed data BUMDes Saluyu...\n');

    // Cek apakah data sudah ada
    const [existing] = await pool.query('SELECT id FROM bumdes_profil WHERE nama = ?', ['BUMDes Saluyu']);
    if (existing.length > 0) {
      console.log('⚠️  Data BUMDes Saluyu sudah ada di database (id: ' + existing[0].id + ').');
      console.log('   Menghapus data lama dan memasukkan ulang...\n');
      await pool.query('DELETE FROM bumdes_profil WHERE id = ?', [existing[0].id]);
    }

    // 1. Insert Profil BUMDes
    console.log('1️⃣  Memasukkan profil BUMDes Saluyu...');
    const [profilResult] = await pool.query(
      `INSERT INTO bumdes_profil (nama, nomor_ahu, tanggal_pendirian, alamat, visi, misi, status) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        'BUMDes Saluyu',
        'AHU-04157.AH.01.33.TAHUN 2026',
        '2026-01-15',
        'Desa Gunungwangi, Kecamatan Argapura, Kabupaten Majalengka, Provinsi Jawa Barat',
        'Mewujudkan BUMDes Saluyu sebagai pilar ekonomi desa yang mandiri, berdaya saing, dan mensejahterakan masyarakat Desa Gunungwangi.',
        JSON.stringify([
          'Mengembangkan potensi ekonomi lokal melalui pengelolaan usaha desa yang profesional dan transparan.',
          'Meningkatkan pendapatan asli desa dan kesejahteraan masyarakat.',
          'Membuka lapangan kerja bagi warga Desa Gunungwangi.',
          'Mengoptimalkan pemanfaatan sumber daya alam dan manusia desa.',
          'Menjalin kemitraan strategis dengan berbagai pihak untuk pengembangan usaha desa.'
        ]),
        'Aktif'
      ]
    );
    const bumdesId = profilResult.insertId;
    console.log(`   ✅ Profil berhasil disimpan (ID: ${bumdesId})\n`);

    // 2. Insert Pengurus BUMDes
    console.log('2️⃣  Memasukkan data pengurus...');
    const pengurus = [];

    for (const p of pengurus) {
      await pool.query(
        'INSERT INTO bumdes_pengurus (bumdes_id, nama, jabatan, periode, foto) VALUES (?, ?, ?, ?, ?)',
        [bumdesId, p.nama, p.jabatan, p.periode, p.foto || null]
      );
      console.log(`   ✅ ${p.nama} - ${p.jabatan}`);
    }
    console.log(`   Total: ${pengurus.length} pengurus\n`);

    // 3. Insert Unit Usaha
    console.log('3️⃣  Memasukkan data unit usaha...');
    const unitUsaha = [];

    for (const u of unitUsaha) {
      await pool.query(
        'INSERT INTO bumdes_unit_usaha (bumdes_id, nama_unit, jenis, deskripsi, modal, pendapatan, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [bumdesId, u.nama_unit, u.jenis, u.deskripsi, u.modal, u.pendapatan, u.status]
      );
      console.log(`   ✅ ${u.nama_unit} [${u.status}]`);
    }
    console.log(`   Total: ${unitUsaha.length} unit usaha\n`);

    // 4. Insert Dokumen
    console.log('4️⃣  Memasukkan data dokumen...');
    const dokumen = [
      {
        nama: 'Anggaran Rumah Tangga BUMDes Saluyu',
        jenis: 'ART',
        file_path: '1759207850Anggaran Rumah Tangga BUMDes SALUYU Desa Gunungwangi.pdf',
        tanggal: '2026-01-15'
      },
      {
        nama: 'Peraturan Desa Pendirian BUM Desa Saluyu',
        jenis: 'Perdes',
        file_path: '1759207850Perdes_Pendirian_BUM_Desa SALUYU (1).pdf',
        tanggal: '2026-01-10'
      },
      {
        nama: 'Program Kerja BUMDes Saluyu',
        jenis: 'Proker',
        file_path: '1759207850Proker_BUMDes_Saluyu_Desa_Gunungwangi.pdf',
        tanggal: '2026-01-20'
      },
      {
        nama: 'Berita Acara Musyawarah Pembentukan BUMDes Saluyu',
        jenis: 'Berita Acara',
        file_path: '1763427494Berita Acara Musyawarah Pembentukan Bumdes Saluyu Desa Gunungwangi (1).pdf',
        tanggal: '2026-01-05'
      },
      {
        nama: 'Sertifikat Badan Hukum (AHU)',
        jenis: 'Sertifikat',
        file_path: 'AHU-04157.AH.01.33.TAHUN 2026.pdf',
        tanggal: '2026-02-01'
      }
    ];

    for (const d of dokumen) {
      await pool.query(
        'INSERT INTO bumdes_dokumen (bumdes_id, nama, jenis, file_path, tanggal_upload) VALUES (?, ?, ?, ?, ?)',
        [bumdesId, d.nama, d.jenis, d.file_path, d.tanggal]
      );
      console.log(`   ✅ ${d.nama}`);
    }
    console.log(`   Total: ${dokumen.length} dokumen\n`);

    console.log('========================================');
    console.log('🎉 Seed data BUMDes Saluyu berhasil!');
    console.log('========================================');

  } catch (error) {
    console.error('❌ Terjadi kesalahan saat seed data BUMDes:', error);
  } finally {
    process.exit();
  }
}

seedBumdes();
