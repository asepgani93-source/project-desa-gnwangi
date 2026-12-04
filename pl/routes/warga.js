const express = require('express');
const router = express.Router();
const { randomBytes } = require('node:crypto');
const bcrypt = require('bcryptjs');
const { pool } = require('../db');
const { requireWarga, requireOperatorOrAdmin } = require('../middleware/auth');
const { ensureExtraTables } = require('../db_migrations');

router.put('/warga/surat/:id/penilaian', requireWarga, async (req, res) => {
  const nilai = req.body?.nilai;
  if (!Number.isInteger(nilai) || nilai < 1 || nilai > 5) {
    return res.status(400).json({ status: 'error', message: 'Pilih nilai dari 1 sampai 5.' });
  }
  try {
    await ensureExtraTables();
    const [result] = await pool.query(
      "UPDATE permohonan_surat SET nilai_layanan = ? WHERE id = ? AND nik = ? AND status = 'Selesai'",
      [nilai, req.params.id, req.session.user.username]
    );
    if (!result.affectedRows) return res.status(404).json({ status: 'error', message: 'Surat selesai tidak ditemukan pada akun Anda.' });
    res.json({ status: 'success', message: 'Penilaian tersimpan.' });
  } catch {
    res.status(500).json({ status: 'error', message: 'Penilaian belum dapat disimpan.' });
  }
});

router.get('/admin/penilaian-surat', requireOperatorOrAdmin, async (req, res) => {
  try {
    await ensureExtraTables();
    const [rows] = await pool.query(
      "SELECT jenis, COUNT(*) AS jumlah, ROUND(AVG(nilai_layanan), 2) AS rata FROM permohonan_surat WHERE status = 'Selesai' AND nilai_layanan BETWEEN 1 AND 5 GROUP BY jenis ORDER BY jumlah DESC, jenis"
    );
    res.json({ status: 'success', data: rows });
  } catch {
    res.status(500).json({ status: 'error', message: 'Rekap penilaian belum dapat dimuat.' });
  }
});

/**
 * GET /api/warga/profil
 * Mengambil profil warga yang sedang login beserta riwayat surat & status bansos pribadinya.
 */
router.get('/warga/profil', requireWarga, async (req, res) => {
  try {
    await ensureExtraTables();
    const sessionUser = req.session.user;
    const nik = sessionUser.username;
    const [wargaRows] = await pool.query(
      'SELECT `COL 1` AS nik, `COL 2` AS nama, `COL 3` AS jk, `COL 4` AS tempat_lahir, `COL 5` AS tgl_lahir, `COL 7` AS agama, `COL 8` AS status_kawin, `COL 9` AS shdk, `COL 11` AS pendidikan, `COL 12` AS pekerjaan, `COL 15` AS no_kk, `COL 17` AS alamat, `COL 24` AS rw, `COL 25` AS rt, pin FROM siak_gunungwangi WHERE `COL 1` = ?',
      [nik]
    );

    const profil = wargaRows.length > 0 ? {
      nik: wargaRows[0].nik,
      nama: wargaRows[0].nama,
      jk: wargaRows[0].jk,
      tempat_lahir: wargaRows[0].tempat_lahir,
      tgl_lahir: wargaRows[0].tgl_lahir,
      agama: wargaRows[0].agama,
      status_kawin: wargaRows[0].status_kawin,
      shdk: wargaRows[0].shdk,
      pendidikan: wargaRows[0].pendidikan,
      pekerjaan: wargaRows[0].pekerjaan,
      no_kk: wargaRows[0].no_kk,
      alamat: wargaRows[0].alamat,
      rt: wargaRows[0].rt,
      rw: wargaRows[0].rw,
      is_default_pin: !wargaRows[0].pin
    } : null;

    const [suratRows] = await pool.query(
      'SELECT * FROM permohonan_surat WHERE nik = ? ORDER BY tanggal DESC, id DESC',
      [nik]
    );
    const surat = suratRows.map(s => ({
      ...s,
      tanggal: s.tanggal ? new Date(s.tanggal).toISOString().split('T')[0] : null
    }));

    const [bansosRows] = await pool.query(
      `SELECT b.*, p.nama_program, p.singkatan, p.besaran, p.sumber_dana, p.icon, p.warna
       FROM bansos_penerima b
       JOIN bansos_program p ON b.program_id = p.id
       WHERE b.nik = ?
       ORDER BY p.id`,
      [nik]
    );
    const bansos = bansosRows.map(b => ({
      ...b,
      tanggal_penyaluran: b.tanggal_penyaluran ? new Date(b.tanggal_penyaluran).toISOString().split('T')[0] : null
    }));

    res.json({
      status: 'success',
      data: {
        is_staff: false,
        user: sessionUser,
        profil,
        surat,
        bansos
      }
    });
  } catch (error) {
    console.error('Error fetching warga profil:', error);
    res.status(500).json({ status: 'error', message: 'Gagal memuat profil layanan mandiri.' });
  }
});

/**
 * POST /api/warga/change-pin
 * Mengubah password/PIN Layanan Mandiri warga yang sedang login.
 */
router.post('/warga/change-pin', requireWarga, async (req, res) => {
  const { oldPin, newPin } = req.body;
  if (!oldPin || !newPin) {
    return res.status(400).json({ status: 'error', message: 'Password lama dan password baru wajib diisi.' });
  }
  if (String(newPin).length < 6 || String(newPin).length > 50) {
    return res.status(400).json({ status: 'error', message: 'Password baru minimal 6 karakter.' });
  }

  try {
    const nik = req.session.user.username;
    const [rows] = await pool.query('SELECT pin FROM siak_gunungwangi WHERE `COL 1` = ?', [nik]);
    if (rows.length === 0) {
      return res.status(404).json({ status: 'error', message: 'Data warga tidak ditemukan.' });
    }

    const storedPin = rows[0].pin;
    let isValid = false;
    if (!storedPin) {
      isValid = String(oldPin) === '12345678';
    } else if (storedPin.startsWith('$2')) {
      isValid = await bcrypt.compare(String(oldPin), storedPin);
    } else {
      isValid = String(oldPin) === storedPin;
    }

    if (!isValid) {
      return res.status(400).json({ status: 'error', message: 'Password lama tidak sesuai.' });
    }

    const hashedPin = await bcrypt.hash(String(newPin), 10);
    await pool.query('UPDATE siak_gunungwangi SET pin = ? WHERE `COL 1` = ?', [hashedPin, nik]);

    res.json({ status: 'success', message: 'Password Layanan Mandiri berhasil diperbarui!' });
  } catch (error) {
    console.error('Error changing PIN:', error);
    res.status(500).json({ status: 'error', message: 'Gagal memperbarui password.' });
  }
});

/**
 * POST /api/arsip/:id/request
 * Mengajukan izin akses dokumen arsip desa.
 */
router.post('/arsip/:id/request', async (req, res) => {
  const { nama_pemohon, nik, keperluan } = req.body;
  if (!nama_pemohon || !nik || !keperluan) {
    return res.status(400).json({ status: 'error', message: 'Nama pemohon, NIK, dan keperluan wajib diisi.' });
  }

  try {
    await ensureExtraTables();
    const [arsip] = await pool.query('SELECT id, nama FROM arsip_desa WHERE id = ?', [req.params.id]);
    if (arsip.length === 0) {
      return res.status(404).json({ status: 'error', message: 'Dokumen arsip tidak ditemukan.' });
    }

    const today = new Date().toISOString().split('T')[0];
    const kodeResi = 'ARS-' + randomBytes(12).toString('hex').toUpperCase();
    const [result] = await pool.query(
      'INSERT INTO permohonan_akses_arsip (arsip_id, nama_pemohon, nik, keperluan, status, tanggal, kode_resi) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [req.params.id, nama_pemohon, nik, keperluan, 'Menunggu', today, kodeResi]
    );

    res.json({
      status: 'success',
      message: `Permohonan akses untuk "${arsip[0].nama}" berhasil dikirim!`,
      data: { id: result.insertId, kode_resi: kodeResi }
    });
  } catch (error) {
    console.error('Error requesting arsip access:', error);
    res.status(500).json({ status: 'error', message: 'Gagal mengirim permohonan akses arsip.' });
  }
});

module.exports = router;

