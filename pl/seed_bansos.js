/**
 * Seed Data Bantuan Sosial (Bansos) Desa Gunungwangi
 * 
 * Menambahkan:
 * - 5 Program Bansos (PKH, BPNT, BLT-DD, BST, PBI-JKN)
 * - 25+ Penerima dummy yang terhubung ke data penduduk
 */

require('dotenv').config();
const { pool } = require('./db');

async function seedBansos() {
  try {
    console.log('='.repeat(60));
    console.log('🏥 Memulai seeding data Bantuan Sosial...');
    console.log('='.repeat(60));

    // ===== 1. Seed Program Bansos =====
    const [existingPrograms] = await pool.query('SELECT COUNT(*) as count FROM bansos_program');
    
    if (existingPrograms[0].count === 0) {
      const programs = [
        {
          nama_program: 'Program Keluarga Harapan',
          singkatan: 'PKH',
          sumber_dana: 'APBN (Kemensos)',
          deskripsi: 'Program bantuan tunai bersyarat bagi keluarga miskin yang memiliki komponen kesehatan (ibu hamil, balita) dan pendidikan (anak SD, SMP, SMA). Penerima wajib memenuhi komitmen kesehatan dan pendidikan.',
          besaran: 'Rp 750.000 - Rp 3.000.000/tahun',
          periode: 'Per Triwulan (4x/tahun)',
          icon: 'ti-heart-handshake',
          warna: '#e11d48',
          status: 'Aktif'
        },
        {
          nama_program: 'Bantuan Pangan Non Tunai',
          singkatan: 'BPNT/Sembako',
          sumber_dana: 'APBN (Kemensos)',
          deskripsi: 'Bantuan sosial pangan dalam bentuk non tunai (e-voucher) kepada Keluarga Penerima Manfaat (KPM) untuk membeli beras, telur, dan bahan pangan lainnya di e-warong atau agen bank.',
          besaran: 'Rp 200.000/bulan',
          periode: 'Per Bulan',
          icon: 'ti-shopping-cart',
          warna: '#0891b2',
          status: 'Aktif'
        },
        {
          nama_program: 'Bantuan Langsung Tunai Dana Desa',
          singkatan: 'BLT-DD',
          sumber_dana: 'Dana Desa (APBDes)',
          deskripsi: 'Bantuan langsung tunai yang bersumber dari Dana Desa untuk keluarga miskin atau tidak mampu di desa. Diberikan kepada keluarga yang belum menerima PKH, BPNT, Kartu Prakerja, atau bantuan lainnya.',
          besaran: 'Rp 300.000/bulan',
          periode: 'Per Bulan (3 bulan/tahap)',
          icon: 'ti-wallet',
          warna: '#16a34a',
          status: 'Aktif'
        },
        {
          nama_program: 'Bantuan Sosial Tunai',
          singkatan: 'BST',
          sumber_dana: 'APBN (Kemensos)',
          deskripsi: 'Bantuan sosial berupa uang tunai yang diberikan kepada keluarga miskin dan rentan yang terdampak pandemi atau bencana. Disalurkan melalui PT Pos Indonesia atau bank penyalur.',
          besaran: 'Rp 300.000/bulan',
          periode: 'Per Bulan',
          icon: 'ti-cash',
          warna: '#ea580c',
          status: 'Selesai'
        },
        {
          nama_program: 'Penerima Bantuan Iuran JKN',
          singkatan: 'PBI-JKN',
          sumber_dana: 'APBN (Kemenkes)',
          deskripsi: 'Iuran jaminan kesehatan nasional (BPJS Kesehatan) yang dibayarkan oleh pemerintah bagi penduduk miskin dan tidak mampu. Penerima mendapatkan pelayanan kesehatan gratis di fasilitas kesehatan.',
          besaran: 'Iuran BPJS ditanggung pemerintah',
          periode: 'Sepanjang tahun',
          icon: 'ti-stethoscope',
          warna: '#7c3aed',
          status: 'Aktif'
        }
      ];

      for (const p of programs) {
        await pool.query(
          `INSERT INTO bansos_program (nama_program, singkatan, sumber_dana, deskripsi, besaran, periode, icon, warna, status) 
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [p.nama_program, p.singkatan, p.sumber_dana, p.deskripsi, p.besaran, p.periode, p.icon, p.warna, p.status]
        );
      }
      console.log('✅ 5 Program bansos berhasil di-seed.');
    } else {
      console.log('Program bansos sudah ada, melewati seeding program.');
    }

    // ===== 2. Seed Penerima Bansos =====
    const [existingPenerima] = await pool.query('SELECT COUNT(*) as count FROM bansos_penerima');

    if (existingPenerima[0].count === 0) {
      // Ambil data penduduk asli untuk NIK
      let pendudukList = [];
      try {
        const [rows] = await pool.query(
          "SELECT `COL 1` AS nik, `COL 2` AS nama, `COL 17` AS alamat, `COL 25` AS rt, `COL 24` AS rw FROM siak_gunungwangi WHERE `COL 1` NOT LIKE '%NIK%' AND `COL 1` != '' LIMIT 30"
        );
        pendudukList = rows;
      } catch (e) {
        console.log('⚠️  Tabel siak_gunungwangi tidak ditemukan, menggunakan data dummy...');
      }

      // Jika tidak ada data penduduk, buat data dummy
      if (pendudukList.length === 0) {
        pendudukList = [
          { nik: '3210150701900001', nama: 'Ahmad Suryadi', alamat: 'Dusun Cibeureum', rt: '001', rw: '001' },
          { nik: '3210155503850002', nama: 'Siti Nurjanah', alamat: 'Dusun Manis', rt: '002', rw: '001' },
          { nik: '3210151204780003', nama: 'Dedi Kurniawan', alamat: 'Dusun Cibeureum', rt: '003', rw: '002' },
          { nik: '3210156708920004', nama: 'Rina Marlina', alamat: 'Dusun Sukamanah', rt: '001', rw: '003' },
          { nik: '3210150305870005', nama: 'Ujang Heryanto', alamat: 'Dusun Pahing', rt: '002', rw: '002' },
          { nik: '3210154107800006', nama: 'Euis Komariah', alamat: 'Dusun Cibeureum', rt: '001', rw: '001' },
          { nik: '3210152508750007', nama: 'Tatang Sopandi', alamat: 'Dusun Manis', rt: '003', rw: '001' },
          { nik: '3210156201830008', nama: 'Yayah Rokayah', alamat: 'Dusun Sukamanah', rt: '002', rw: '003' },
          { nik: '3210151507700009', nama: 'Nana Suryana', alamat: 'Dusun Pahing', rt: '001', rw: '002' },
          { nik: '3210153003880010', nama: 'Cucu Nurhasanah', alamat: 'Dusun Cibeureum', rt: '003', rw: '001' },
          { nik: '3210150908650011', nama: 'Endang Suhendar', alamat: 'Dusun Manis', rt: '001', rw: '002' },
          { nik: '3210154405790012', nama: 'Iis Aisyah', alamat: 'Dusun Sukamanah', rt: '002', rw: '003' },
          { nik: '3210151106720013', nama: 'Asep Saepudin', alamat: 'Dusun Pahing', rt: '003', rw: '002' },
          { nik: '3210155809810014', nama: 'Lilis Suryani', alamat: 'Dusun Cibeureum', rt: '001', rw: '001' },
          { nik: '3210152201760015', nama: 'Ade Koswara', alamat: 'Dusun Manis', rt: '002', rw: '001' },
        ];
      }

      // Ambil program IDs
      const [programRows] = await pool.query('SELECT id, singkatan FROM bansos_program ORDER BY id');
      const programMap = {};
      for (const p of programRows) {
        programMap[p.singkatan] = p.id;
      }

      // Distribusi penerima ke program-program
      const penerimaData = [];

      // PKH — 8 penerima
      for (let i = 0; i < Math.min(8, pendudukList.length); i++) {
        const p = pendudukList[i];
        penerimaData.push({
          program_id: programMap['PKH'],
          nik: p.nik, nama: p.nama, alamat: p.alamat || '', rt: p.rt || '', rw: p.rw || '',
          status_penyaluran: i < 6 ? 'Sudah Disalurkan' : 'Belum Disalurkan',
          tanggal_penyaluran: i < 6 ? '2026-07-15' : null,
          tahun_anggaran: 2026,
          periode: 'Triwulan III 2026'
        });
      }

      // BPNT/Sembako — 10 penerima
      for (let i = 0; i < Math.min(10, pendudukList.length); i++) {
        const p = pendudukList[i];
        penerimaData.push({
          program_id: programMap['BPNT/Sembako'],
          nik: p.nik, nama: p.nama, alamat: p.alamat || '', rt: p.rt || '', rw: p.rw || '',
          status_penyaluran: i < 8 ? 'Sudah Disalurkan' : 'Belum Disalurkan',
          tanggal_penyaluran: i < 8 ? '2026-08-20' : null,
          tahun_anggaran: 2026,
          periode: 'Agustus 2026'
        });
      }

      // BLT-DD — 12 penerima
      for (let i = 2; i < Math.min(14, pendudukList.length); i++) {
        const p = pendudukList[i];
        penerimaData.push({
          program_id: programMap['BLT-DD'],
          nik: p.nik, nama: p.nama, alamat: p.alamat || '', rt: p.rt || '', rw: p.rw || '',
          status_penyaluran: i < 10 ? 'Sudah Disalurkan' : 'Belum Disalurkan',
          tanggal_penyaluran: i < 10 ? '2026-07-20' : null,
          tahun_anggaran: 2026,
          periode: 'Tahap II 2026'
        });
      }

      // PBI-JKN — 15 penerima
      for (let i = 0; i < Math.min(15, pendudukList.length); i++) {
        const p = pendudukList[i];
        penerimaData.push({
          program_id: programMap['PBI-JKN'],
          nik: p.nik, nama: p.nama, alamat: p.alamat || '', rt: p.rt || '', rw: p.rw || '',
          status_penyaluran: 'Sudah Disalurkan',
          tanggal_penyaluran: '2026-01-01',
          tahun_anggaran: 2026,
          periode: 'Tahun 2026'
        });
      }

      // BST — 5 penerima (status Selesai)
      for (let i = 5; i < Math.min(10, pendudukList.length); i++) {
        const p = pendudukList[i];
        penerimaData.push({
          program_id: programMap['BST'],
          nik: p.nik, nama: p.nama, alamat: p.alamat || '', rt: p.rt || '', rw: p.rw || '',
          status_penyaluran: 'Sudah Disalurkan',
          tanggal_penyaluran: '2026-03-15',
          tahun_anggaran: 2026,
          periode: 'Maret 2026'
        });
      }

      // Insert all penerima
      for (const d of penerimaData) {
        await pool.query(
          `INSERT INTO bansos_penerima (program_id, nik, nama, alamat, rt, rw, status_penyaluran, tanggal_penyaluran, tahun_anggaran, periode) 
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [d.program_id, d.nik, d.nama, d.alamat, d.rt, d.rw, d.status_penyaluran, d.tanggal_penyaluran, d.tahun_anggaran, d.periode]
        );
      }

      console.log(`✅ ${penerimaData.length} data penerima bansos berhasil di-seed.`);

      // Tampilkan ringkasan
      const [summary] = await pool.query(`
        SELECT p.singkatan, p.nama_program, COUNT(b.id) AS total_penerima,
               SUM(CASE WHEN b.status_penyaluran = 'Sudah Disalurkan' THEN 1 ELSE 0 END) AS sudah_disalurkan
        FROM bansos_program p
        LEFT JOIN bansos_penerima b ON p.id = b.program_id
        GROUP BY p.id, p.singkatan, p.nama_program
        ORDER BY p.id
      `);

      console.log('\n📊 Ringkasan Data Bansos:');
      console.log('-'.repeat(60));
      for (const s of summary) {
        console.log(`   ${s.singkatan.padEnd(12)} | ${s.total_penerima} penerima | ${s.sudah_disalurkan} sudah disalurkan`);
      }
      console.log('-'.repeat(60));

    } else {
      console.log('Data penerima bansos sudah ada, melewati seeding penerima.');
    }

    console.log('\n' + '='.repeat(60));
    console.log('🎉 Seeding data Bantuan Sosial selesai!');
    console.log('='.repeat(60));

  } catch (err) {
    console.error('❌ Error:', err.message);
  } finally {
    process.exit();
  }
}

seedBansos();
