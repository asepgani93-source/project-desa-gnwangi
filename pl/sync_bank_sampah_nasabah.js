// =====================================================
// Sync Bank Sampah Nasabah dengan Data Kependudukan (siak_gunungwangi)
// =====================================================

require('dotenv').config();
const { pool } = require('./db');

function cleanDusun(rawAlamat) {
  if (!rawAlamat) return 'Desa Gunungwangi';
  let firstPart = rawAlamat.split(',')[0].trim().toUpperCase();
  if (!firstPart) return 'Desa Gunungwangi';
  firstPart = firstPart.replace(/^(BLOK|BLK|BLOH|BOK)\s+/, 'Blok ');
  if (!firstPart.startsWith('Blok ') && firstPart !== 'GUNUNGWANGI') {
    firstPart = 'Blok ' + firstPart;
  }
  // Title case
  return firstPart
    .toLowerCase()
    .split(' ')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function generatePhone(nik, idx) {
  // Deterministic phone generator based on NIK or index
  const seed = (nik || String(idx)).replace(/\D/g, '').slice(-6).padStart(6, '7');
  const prefixes = ['0812', '0813', '0821', '0852', '0853', '0878', '0896'];
  const prefix = prefixes[idx % prefixes.length];
  return `${prefix}${seed.slice(0, 4)}${seed.slice(4)}`;
}

async function syncNasabah() {
  try {
    console.log('🔄 Memulai sinkronisasi nasabah Bank Sampah dengan data warga...');

    // 1. Pastikan kolom nik ada di bank_sampah_nasabah untuk tracking
    const [cols] = await pool.query('DESCRIBE bank_sampah_nasabah');
    const hasNik = cols.some(c => c.Field === 'nik');
    if (!hasNik) {
      console.log('Menambahkan kolom nik pada bank_sampah_nasabah...');
      await pool.query('ALTER TABLE bank_sampah_nasabah ADD COLUMN nik VARCHAR(20) DEFAULT NULL AFTER id, ADD INDEX idx_bs_nik (nik)');
    }

    // 2. Ambil seluruh data warga dari siak_gunungwangi
    const [wargaList] = await pool.query(`
      SELECT 
        \`COL 1\` as nik, 
        \`COL 2\` as nama, 
        \`COL 17\` as alamat, 
        \`COL 24\` as rw, 
        \`COL 25\` as rt 
      FROM siak_gunungwangi 
      WHERE \`COL 1\` NOT LIKE '%NIK%'
      ORDER BY \`COL 24\`, \`COL 25\`, \`COL 2\`
    `);

    console.log(`Ditemukan ${wargaList.length} warga di siak_gunungwangi.`);

    // 3. Ambil nasabah yang sudah ada
    const [existingNasabah] = await pool.query('SELECT id, nik, nama FROM bank_sampah_nasabah ORDER BY id ASC');
    console.log(`Nasabah saat ini di database: ${existingNasabah.length} baris.`);

    // Hubungkan nasabah 1-10 awal dengan warga teratas agar data transaksi awal tetap terhubung
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      let assignedCount = 0;
      let insertedCount = 0;

      for (let i = 0; i < wargaList.length; i++) {
        const w = wargaList[i];
        const nik = (w.nik || '').trim();
        const nama = (w.nama || '').trim();
        const dusun = cleanDusun(w.alamat);
        const rt = (w.rt || '').trim() || '001';
        const rw = (w.rw || '').trim() || '001';
        const noHp = generatePhone(nik, i);

        // Tentukan tanggal daftar acak realistis antara 2025-01-01 s/d 2026-06-30
        const month = String(1 + (i % 12)).padStart(2, '0');
        const day = String(1 + (i % 28)).padStart(2, '0');
        const year = (i % 3 === 0) ? '2025' : '2026';
        const tglDaftar = `${year}-${month}-${day}`;

        // Berikan saldo contoh pada sejumlah warga aktif (agar statistik & top nasabah hidup)
        let saldoKg = 0;
        let saldoRp = 0;
        if (i % 7 === 0) {
          saldoKg = ((i % 30) + 3) * 1.5;
          saldoRp = Math.round(saldoKg * 3000);
        } else if (i % 4 === 0) {
          saldoKg = ((i % 15) + 1) * 1.2;
          saldoRp = Math.round(saldoKg * 2500);
        }

        if (i < existingNasabah.length) {
          // Update baris existing yang sudah ada (termasuk yang punya foreign key di transaksi)
          const targetId = existingNasabah[i].id;
          await connection.query(`
            UPDATE bank_sampah_nasabah 
            SET nik = ?, nama = ?, alamat = ?, rt = ?, rw = ?, no_hp = ?, status = 'Aktif'
            WHERE id = ?
          `, [nik, nama, dusun, rt, rw, noHp, targetId]);
          assignedCount++;
        } else {
          // Insert nasabah baru
          await connection.query(`
            INSERT INTO bank_sampah_nasabah 
            (nik, nama, alamat, rt, rw, no_hp, saldo_kg, saldo_rp, tanggal_daftar, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Aktif')
          `, [nik, nama, dusun, rt, rw, noHp, saldoKg, saldoRp, tglDaftar]);
          insertedCount++;
        }
      }

      await connection.commit();
      console.log(`✅ Sinkronisasi berhasil: ${assignedCount} diupdate, ${insertedCount} ditambahkan baru.`);
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }

    const [finalCount] = await pool.query('SELECT COUNT(*) as c FROM bank_sampah_nasabah');
    console.log(`🎉 Total nasabah bank sampah sekarang: ${finalCount[0].c}`);

  } catch (error) {
    console.error('❌ Error saat sinkronisasi nasabah:', error);
  } finally {
    process.exit();
  }
}

syncNasabah();
