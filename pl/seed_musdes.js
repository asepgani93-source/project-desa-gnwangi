require('dotenv').config();
const { pool } = require('./db');

async function seedMusdes() {
  try {
    console.log('🏛️  Memulai seeding data Musyawarah Desa...');

    // Check if data already exists
    const [existing] = await pool.query('SELECT COUNT(*) AS count FROM musdes_topik');
    if (existing[0].count > 0) {
      console.log('✅ Data musyawarah desa sudah ada, melewati seeding.');
      process.exit();
      return;
    }

    // =====================================================
    // Seed Topik Musyawarah
    // =====================================================
    const topikData = [
      {
        judul: 'Rencana Pembangunan Jalan Dusun Sukamanah Tahun 2027',
        deskripsi: 'Musyawarah untuk membahas rencana pembangunan jalan rabat beton di Dusun Sukamanah sepanjang 800 meter. Pembangunan ini bertujuan untuk meningkatkan aksesibilitas warga menuju jalan utama desa dan memudahkan distribusi hasil pertanian. Diharapkan seluruh warga RW 004 dan RW 005 dapat memberikan masukan terkait prioritas titik pembangunan.',
        kategori: 'Pembangunan',
        status: 'Aktif',
        dibuat_oleh: 'Administrator Desa',
        role_pembuat: 'admin'
      },
      {
        judul: 'Pengalokasian Dana Desa untuk Program Beasiswa Pendidikan',
        deskripsi: 'Pembahasan mengenai usulan alokasi Dana Desa sebesar Rp 50.000.000 untuk program beasiswa bagi siswa berprestasi dari keluarga kurang mampu di Desa Gunungwangi. Program ini mencakup bantuan biaya sekolah dari tingkat SD hingga SMA/SMK. Mohon masukan dari seluruh warga mengenai kriteria penerima dan mekanisme seleksi.',
        kategori: 'Keuangan',
        status: 'Aktif',
        dibuat_oleh: 'Administrator Desa',
        role_pembuat: 'admin'
      },
      {
        judul: 'Program Posyandu Lansia dan Penanganan Stunting 2027',
        deskripsi: 'Musyawarah terkait peningkatan program Posyandu Lansia dan upaya penanganan stunting di Desa Gunungwangi. Agenda meliputi: penambahan jadwal posyandu, pengadaan alat kesehatan, pelatihan kader posyandu, dan koordinasi dengan Puskesmas Argapura. Partisipasi seluruh warga sangat diharapkan terutama dari ibu-ibu PKK dan kader posyandu.',
        kategori: 'Sosial',
        status: 'Aktif',
        dibuat_oleh: 'Operator Desa',
        role_pembuat: 'operator'
      },
      {
        judul: 'Evaluasi Kinerja BUMDes Saluyu Tahun 2026',
        deskripsi: 'Forum evaluasi kinerja BUMDes Saluyu sepanjang tahun 2026. Pembahasan mencakup laporan keuangan, pencapaian unit usaha, hambatan yang dihadapi, dan rencana pengembangan untuk tahun 2027. Hasil evaluasi ini akan menjadi dasar penyusunan rencana kerja BUMDes tahun depan.',
        kategori: 'Keuangan',
        status: 'Ditutup',
        dibuat_oleh: 'Administrator Desa',
        role_pembuat: 'admin'
      }
    ];

    const topikIds = [];
    for (const t of topikData) {
      const [result] = await pool.query(
        'INSERT INTO musdes_topik (judul, deskripsi, kategori, status, dibuat_oleh, role_pembuat) VALUES (?, ?, ?, ?, ?, ?)',
        [t.judul, t.deskripsi, t.kategori, t.status, t.dibuat_oleh, t.role_pembuat]
      );
      topikIds.push(result.insertId);
    }
    console.log(`✅ ${topikIds.length} topik musyawarah berhasil di-seed.`);

    // =====================================================
    // Seed Komentar
    // =====================================================
    const komentarData = [
      // Komentar untuk topik 1 (Pembangunan Jalan)
      { topik_idx: 0, nama: 'H. Ujang Suherman', role: 'user', isi: 'Saya selaku ketua BPD mendukung penuh rencana pembangunan ini. Jalan di Dusun Sukamanah memang sudah sangat perlu diperbaiki, terutama di titik dekat pertigaan Cibeureum yang sering longsor saat hujan.' },
      { topik_idx: 0, nama: 'Asep Saepudin', role: 'user', isi: 'Setuju pak. Kalau boleh usul, prioritaskan dulu bagian jalan yang menghubungkan ke area perkebunan kopi karena itu jalur utama distribusi hasil pertanian warga.' },
      { topik_idx: 0, nama: 'Administrator Desa', role: 'admin', isi: 'Terima kasih atas masukan Bapak Ujang dan Bapak Asep. Kami akan memprioritaskan titik-titik yang paling kritis. Untuk perencanaan lebih detail, kami akan mengundang tenaga teknis dari Kecamatan.' },
      { topik_idx: 0, nama: 'Dede Suhendar', role: 'user', isi: 'Apakah ada rencana untuk gotong royong warga juga? Warga RW 005 siap berpartisipasi untuk membantu proses pembangunan agar anggaran bisa lebih efisien.' },
      { topik_idx: 0, nama: 'Operator Desa', role: 'operator', isi: 'Untuk informasi, berdasarkan survei awal, estimasi biaya pembangunan sekitar Rp 180.000.000. Dana akan bersumber dari DD dan swadaya masyarakat.' },

      // Komentar untuk topik 2 (Beasiswa)
      { topik_idx: 1, nama: 'Entin Supriatin', role: 'user', isi: 'Program beasiswa ini sangat bagus. Saya usulkan agar kriteria utama adalah prestasi akademik dan kondisi ekonomi keluarga. Bisa diverifikasi melalui data DTKS yang sudah ada.' },
      { topik_idx: 1, nama: 'Sri Mulyani', role: 'user', isi: 'Setuju bu. Tambahan, mungkin bisa juga mencakup siswa yang berprestasi di bidang non-akademik seperti olahraga atau kesenian. Banyak anak desa kita yang berbakat tapi terkendala biaya.' },
      { topik_idx: 1, nama: 'Administrator Desa', role: 'admin', isi: 'Masukan yang sangat baik. Kami akan menyusun draft kriteria seleksi berdasarkan masukan warga dan akan dibahas dalam rapat BPD bulan depan.' },

      // Komentar untuk topik 3 (Posyandu)
      { topik_idx: 2, nama: 'Ibu Neng Tita', role: 'user', isi: 'Sebagai Ketua TP PKK, kami siap mendukung program ini. Saat ini kader posyandu kita ada 12 orang, perlu ditambah minimal 6 orang lagi untuk mengcover seluruh dusun.' },
      { topik_idx: 2, nama: 'Cucu Nurhasanah', role: 'user', isi: 'Data terakhir dari Puskesmas menunjukkan ada 3 kasus stunting di desa kita. Perlu penanganan segera dengan pemberian makanan tambahan dan edukasi gizi.' },

      // Komentar untuk topik 4 (Evaluasi BUMDes - ditutup)
      { topik_idx: 3, nama: 'Rizki Maulana', role: 'user', isi: 'Laporan keuangan BUMDes tahun ini menunjukkan peningkatan pendapatan 15% dari tahun sebelumnya. Unit usaha simpan pinjam masih menjadi kontributor terbesar.' },
      { topik_idx: 3, nama: 'Administrator Desa', role: 'admin', isi: 'Terima kasih atas partisipasi seluruh warga. Kesimpulan musyawarah: BUMDes Saluyu akan memperluas unit usaha ke sektor wisata desa dan pengolahan kopi. Musyawarah ini resmi ditutup.' }
    ];

    let komentarCount = 0;
    for (const k of komentarData) {
      await pool.query(
        'INSERT INTO musdes_komentar (topik_id, nama, role_penulis, isi) VALUES (?, ?, ?, ?)',
        [topikIds[k.topik_idx], k.nama, k.role, k.isi]
      );
      komentarCount++;
    }
    console.log(`✅ ${komentarCount} komentar berhasil di-seed.`);

    // Update jumlah_komentar
    for (let i = 0; i < topikIds.length; i++) {
      const [count] = await pool.query('SELECT COUNT(*) AS total FROM musdes_komentar WHERE topik_id = ?', [topikIds[i]]);
      await pool.query('UPDATE musdes_topik SET jumlah_komentar = ? WHERE id = ?', [count[0].total, topikIds[i]]);
    }

    // =====================================================
    // Seed Polling
    // =====================================================

    // Polling untuk topik 1 (Pembangunan Jalan)
    const [polling1] = await pool.query(
      'INSERT INTO musdes_polling (topik_id, judul, opsi, deadline, total_votes) VALUES (?, ?, ?, ?, ?)',
      [
        topikIds[0],
        'Prioritas Titik Pembangunan Jalan',
        JSON.stringify([
          'Titik A: Pertigaan Cibeureum - Area Perkebunan (400m)',
          'Titik B: Jalan Utama - Pos Ronda RW 005 (300m)',
          'Titik C: Area Pasar - Balai RW 004 (100m)',
          'Bangun semua sekaligus (anggaran ditambah)'
        ]),
        '2026-12-31 23:59:59',
        7
      ]
    );

    // Seed votes for polling 1
    const voters1 = [
      { username: 'admin', opsi: 0 },
      { username: '3210150701900001', opsi: 0 },
      { username: '3210155503850002', opsi: 1 },
      { username: '3210151204780003', opsi: 3 },
      { username: '3210156708920004', opsi: 0 },
      { username: 'operator', opsi: 3 },
      { username: '3210150601880005', opsi: 1 }
    ];
    for (const v of voters1) {
      await pool.query(
        'INSERT INTO musdes_votes (polling_id, username, opsi_index) VALUES (?, ?, ?)',
        [polling1.insertId, v.username, v.opsi]
      );
    }

    // Polling untuk topik 2 (Beasiswa)
    const [polling2] = await pool.query(
      'INSERT INTO musdes_polling (topik_id, judul, opsi, deadline, total_votes) VALUES (?, ?, ?, ?, ?)',
      [
        topikIds[1],
        'Kriteria Utama Seleksi Beasiswa',
        JSON.stringify([
          'Prestasi akademik (ranking 1-5 di sekolah)',
          'Kondisi ekonomi keluarga (berdasarkan DTKS)',
          'Kombinasi prestasi + ekonomi',
          'Termasuk prestasi non-akademik (olahraga, seni)'
        ]),
        '2026-11-30 23:59:59',
        5
      ]
    );

    const voters2 = [
      { username: 'admin', opsi: 2 },
      { username: '3210150701900001', opsi: 2 },
      { username: '3210155503850002', opsi: 3 },
      { username: 'operator', opsi: 2 },
      { username: '3210151204780003', opsi: 1 }
    ];
    for (const v of voters2) {
      await pool.query(
        'INSERT INTO musdes_votes (polling_id, username, opsi_index) VALUES (?, ?, ?)',
        [polling2.insertId, v.username, v.opsi]
      );
    }

    console.log('✅ 2 polling dan votes berhasil di-seed.');
    console.log('');
    console.log('🏛️  ==========================================');
    console.log('    Seeding Musyawarah Desa Selesai!');
    console.log('    ==========================================');
    console.log(`    📋 Topik    : ${topikIds.length}`);
    console.log(`    💬 Komentar : ${komentarCount}`);
    console.log(`    📊 Polling  : 2`);
    console.log(`    🗳️  Votes   : ${voters1.length + voters2.length}`);
    console.log('    ==========================================');

  } catch (error) {
    console.error('❌ Gagal seeding data musyawarah desa:', error);
  } finally {
    process.exit();
  }
}

seedMusdes();
