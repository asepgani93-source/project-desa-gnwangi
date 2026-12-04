// =====================================================
// Seed Data Bank Sampah - Desa Gunungwangi
// Menambahkan data awal kategori, nasabah, dan transaksi
// =====================================================

require('dotenv').config();
const { pool } = require('./db');

async function seedBankSampah() {
  try {
    console.log('🌱 Memulai seed data Bank Sampah...\n');

    // =====================================================
    // 1. Seed Kategori Sampah
    // =====================================================
    const kategoriData = [
      { nama: 'Plastik Bening (PET)', satuan: 'kg', harga: 3000, deskripsi: 'Botol air mineral, botol minuman bening', icon: 'ti-bottle', warna: '#3b82f6' },
      { nama: 'Plastik Campuran', satuan: 'kg', harga: 1500, deskripsi: 'Plastik kemasan, kantong kresek, sedotan', icon: 'ti-package', warna: '#8b5cf6' },
      { nama: 'Kertas / Kardus', satuan: 'kg', harga: 2000, deskripsi: 'Kardus bekas, kertas HVS, koran, majalah', icon: 'ti-file-text', warna: '#f59e0b' },
      { nama: 'Logam / Besi', satuan: 'kg', harga: 5000, deskripsi: 'Kaleng bekas, besi tua, aluminium, kawat', icon: 'ti-bolt', warna: '#6b7280' },
      { nama: 'Kaca / Botol Kaca', satuan: 'kg', harga: 1000, deskripsi: 'Botol kaca, toples, pecahan kaca aman', icon: 'ti-glass-full', warna: '#06b6d4' },
      { nama: 'Elektronik (E-Waste)', satuan: 'kg', harga: 8000, deskripsi: 'HP rusak, charger, kabel, PCB, baterai', icon: 'ti-cpu', warna: '#ef4444' },
      { nama: 'Minyak Jelantah', satuan: 'liter', harga: 4000, deskripsi: 'Minyak goreng bekas pakai', icon: 'ti-droplet', warna: '#d97706' },
      { nama: 'Organik Kompos', satuan: 'kg', harga: 500, deskripsi: 'Sisa sayur, buah, daun kering untuk kompos', icon: 'ti-leaf', warna: '#10b981' },
    ];

    // Check if kategori already exists
    const [existingKategori] = await pool.query('SELECT COUNT(*) as count FROM bank_sampah_kategori');
    if (existingKategori[0].count === 0) {
      for (const k of kategoriData) {
        await pool.query(
          'INSERT INTO bank_sampah_kategori (nama_kategori, satuan, harga_per_kg, deskripsi, icon, warna) VALUES (?, ?, ?, ?, ?, ?)',
          [k.nama, k.satuan, k.harga, k.deskripsi, k.icon, k.warna]
        );
      }
      console.log(`✅ ${kategoriData.length} kategori sampah berhasil ditambahkan.`);
    } else {
      console.log(`ℹ️  Kategori sampah sudah ada (${existingKategori[0].count} data), skip.`);
    }

    // =====================================================
    // 2. Seed Nasabah Bank Sampah
    // =====================================================
    const nasabahData = [
      { nama: 'Asep Supriatna', alamat: 'Dusun Cibeureum', rt: '001', rw: '003', no_hp: '081234567890', tanggal: '2026-01-15' },
      { nama: 'Siti Aminah', alamat: 'Dusun Manis', rt: '002', rw: '001', no_hp: '085678901234', tanggal: '2026-02-10' },
      { nama: 'Dedi Mulyadi', alamat: 'Dusun Sukamanah', rt: '003', rw: '005', no_hp: '087812345678', tanggal: '2026-02-20' },
      { nama: 'Rina Kurniasih', alamat: 'Dusun Pahing', rt: '001', rw: '002', no_hp: '082345678901', tanggal: '2026-03-05' },
      { nama: 'Ujang Hermawan', alamat: 'Dusun Cibeureum', rt: '002', rw: '003', no_hp: '089012345678', tanggal: '2026-03-12' },
      { nama: 'Neng Tita Rosita', alamat: 'Dusun Manis', rt: '001', rw: '001', no_hp: '081567890123', tanggal: '2026-04-01' },
      { nama: 'Agus Setiawan', alamat: 'Dusun Sukamanah', rt: '004', rw: '005', no_hp: '083456789012', tanggal: '2026-04-18' },
      { nama: 'Cucu Nurhasanah', alamat: 'Dusun Pahing', rt: '002', rw: '002', no_hp: '086789012345', tanggal: '2026-05-02' },
      { nama: 'Tatang Sopandi', alamat: 'Dusun Cibeureum', rt: '003', rw: '003', no_hp: '084567890123', tanggal: '2026-05-20' },
      { nama: 'Yeti Suryati', alamat: 'Dusun Manis', rt: '003', rw: '001', no_hp: '088901234567', tanggal: '2026-06-08' },
    ];

    const [existingNasabah] = await pool.query('SELECT COUNT(*) as count FROM bank_sampah_nasabah');
    if (existingNasabah[0].count === 0) {
      for (const n of nasabahData) {
        await pool.query(
          'INSERT INTO bank_sampah_nasabah (nama, alamat, rt, rw, no_hp, tanggal_daftar) VALUES (?, ?, ?, ?, ?, ?)',
          [n.nama, n.alamat, n.rt, n.rw, n.no_hp, n.tanggal]
        );
      }
      console.log(`✅ ${nasabahData.length} nasabah berhasil ditambahkan.`);
    } else {
      console.log(`ℹ️  Nasabah sudah ada (${existingNasabah[0].count} data), skip.`);
    }

    // =====================================================
    // 3. Seed Transaksi Contoh
    // =====================================================
    const [existingTransaksi] = await pool.query('SELECT COUNT(*) as count FROM bank_sampah_transaksi');
    if (existingTransaksi[0].count === 0) {
      // Get nasabah dan kategori IDs
      const [nasabahs] = await pool.query('SELECT id FROM bank_sampah_nasabah ORDER BY id LIMIT 10');
      const [kategoris] = await pool.query('SELECT id, harga_per_kg FROM bank_sampah_kategori ORDER BY id');

      if (nasabahs.length > 0 && kategoris.length > 0) {
        const transaksiData = [
          // Januari-Maret 2026
          { nIdx: 0, kIdx: 0, berat: 5.5, tgl: '2026-02-01' },
          { nIdx: 0, kIdx: 2, berat: 3.0, tgl: '2026-02-01' },
          { nIdx: 1, kIdx: 1, berat: 2.0, tgl: '2026-02-15' },
          { nIdx: 1, kIdx: 3, berat: 1.5, tgl: '2026-02-15' },
          { nIdx: 2, kIdx: 0, berat: 4.0, tgl: '2026-03-01' },
          { nIdx: 2, kIdx: 4, berat: 6.0, tgl: '2026-03-01' },
          // April-Juni 2026
          { nIdx: 3, kIdx: 2, berat: 8.0, tgl: '2026-04-10' },
          { nIdx: 3, kIdx: 5, berat: 0.5, tgl: '2026-04-10' },
          { nIdx: 4, kIdx: 0, berat: 7.0, tgl: '2026-04-20' },
          { nIdx: 4, kIdx: 6, berat: 3.0, tgl: '2026-04-20' },
          { nIdx: 5, kIdx: 1, berat: 4.5, tgl: '2026-05-05' },
          { nIdx: 5, kIdx: 7, berat: 10.0, tgl: '2026-05-05' },
          { nIdx: 6, kIdx: 3, berat: 2.0, tgl: '2026-05-15' },
          { nIdx: 6, kIdx: 0, berat: 6.0, tgl: '2026-05-15' },
          // Juli-September 2026
          { nIdx: 7, kIdx: 2, berat: 5.0, tgl: '2026-06-01' },
          { nIdx: 7, kIdx: 4, berat: 3.5, tgl: '2026-06-01' },
          { nIdx: 8, kIdx: 1, berat: 3.0, tgl: '2026-07-10' },
          { nIdx: 8, kIdx: 5, berat: 1.0, tgl: '2026-07-10' },
          { nIdx: 9, kIdx: 0, berat: 9.0, tgl: '2026-07-20' },
          { nIdx: 9, kIdx: 7, berat: 15.0, tgl: '2026-07-20' },
          { nIdx: 0, kIdx: 3, berat: 3.0, tgl: '2026-08-01' },
          { nIdx: 1, kIdx: 0, berat: 4.0, tgl: '2026-08-10' },
          { nIdx: 2, kIdx: 2, berat: 6.0, tgl: '2026-08-15' },
          { nIdx: 3, kIdx: 1, berat: 5.0, tgl: '2026-08-25' },
          { nIdx: 4, kIdx: 4, berat: 2.0, tgl: '2026-09-01' },
          { nIdx: 5, kIdx: 3, berat: 1.5, tgl: '2026-09-05' },
        ];

        for (const t of transaksiData) {
          const nasabahId = nasabahs[t.nIdx].id;
          const kategori = kategoris[t.kIdx];
          const totalRp = Math.round(t.berat * kategori.harga_per_kg);

          await pool.query(
            'INSERT INTO bank_sampah_transaksi (nasabah_id, kategori_id, jenis_transaksi, berat_kg, total_rp, tanggal, petugas) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [nasabahId, kategori.id, 'setor', t.berat, totalRp, t.tgl, 'Admin']
          );

          // Update saldo nasabah
          await pool.query(
            'UPDATE bank_sampah_nasabah SET saldo_kg = saldo_kg + ?, saldo_rp = saldo_rp + ? WHERE id = ?',
            [t.berat, totalRp, nasabahId]
          );
        }
        console.log(`✅ ${transaksiData.length} transaksi contoh berhasil ditambahkan.`);
      }
    } else {
      console.log(`ℹ️  Transaksi sudah ada (${existingTransaksi[0].count} data), skip.`);
    }

    console.log('\n🎉 Seed data Bank Sampah selesai!');

  } catch (error) {
    console.error('❌ Error saat seed data Bank Sampah:', error);
  } finally {
    process.exit();
  }
}

seedBankSampah();
