const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const { pool } = require('../db');
const { requireAdmin, requireOperatorOrAdmin } = require('../middleware/auth');
const { ensureExtraTables } = require('../db_migrations');
const { validateMagicBytesMiddleware } = require('../middleware/security');

// =====================================================
// Konfigurasi Upload File (Galeri, Dokumen PDF, BUMDes)
// =====================================================
function createUploader(destRelative, allowedMimes, maxMb, prefix) {
  const destDir = path.join(__dirname, '..', destRelative);
  if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });

  const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, destDir),
    filename: (req, file, cb) => {
      const unique = Date.now() + '-' + Math.round(Math.random() * 1e6);
      cb(null, `${prefix}-${unique}${path.extname(file.originalname)}`);
    }
  });

  return multer({
    storage,
    limits: { fileSize: maxMb * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
      if (allowedMimes.includes(file.mimetype)) return cb(null, true);
      cb(new Error('Format file tidak didukung!'), false);
    }
  });
}

const uploadGaleri = createUploader('public/images/galeri', ['image/jpeg', 'image/png', 'image/jpg', 'image/webp'], 3, 'galeri');
const uploadDokumen = createUploader('public/dokumen', ['application/pdf'], 10, 'dok');
const uploadBumdes = createUploader('bumdes', ['application/pdf'], 10, 'bumdes');

// Helper validasi upload errors + magic-byte file signature check
function handleUpload(middleware, fieldName, kind = 'pdf') {
  const magicCheck = validateMagicBytesMiddleware(kind);
  return (req, res, next) => {
    middleware.single(fieldName)(req, res, (err) => {
      if (err) return res.status(400).json({ status: 'error', message: err.message });
      magicCheck(req, res, next);
    });
  };
}

// Helper format DATE MySQL ke YYYY-MM-DD
function formatDateISO(val) {
  if (!val) return null;
  return new Date(val).toISOString().split('T')[0];
}

// =====================================================
// 1. Ringkasan Dashboard Admin
// =====================================================
router.get('/admin/summary', requireOperatorOrAdmin, async (req, res) => {
  try {
    await ensureExtraTables();
    const [[suratPending]] = await pool.query("SELECT COUNT(*) AS total FROM permohonan_surat WHERE status = 'Menunggu'");
    const [[suratTotal]] = await pool.query('SELECT COUNT(*) AS total FROM permohonan_surat');
    const [[pgdBaru]] = await pool.query("SELECT COUNT(*) AS total FROM pengaduan WHERE status = 'Dikirim'");
    const [[pgdTotal]] = await pool.query('SELECT COUNT(*) AS total FROM pengaduan');
    const [[beritaTotal]] = await pool.query('SELECT COUNT(*) AS total FROM berita');
    const [[bansosTotal]] = await pool.query('SELECT COUNT(*) AS total FROM bansos_penerima');
    const [[umkmTotal]] = await pool.query('SELECT COUNT(*) AS total FROM umkm_lapak');
    const [[arsipReq]] = await pool.query("SELECT COUNT(*) AS total FROM permohonan_akses_arsip WHERE status = 'Menunggu'");
    const [[pngAktif]] = await pool.query('SELECT COUNT(*) AS total FROM pengumuman_desa WHERE aktif = 1');

    let pendudukTotal = 0;
    try {
      const [[pRow]] = await pool.query("SELECT COUNT(*) AS total FROM siak_gunungwangi WHERE `COL 1` NOT LIKE '%NIK%'");
      pendudukTotal = pRow.total;
    } catch (_) {}

    res.json({
      status: 'success',
      data: {
        surat_menunggu: suratPending.total,
        total_surat: suratTotal.total,
        pengaduan_baru: pgdBaru.total,
        total_pengaduan: pgdTotal.total,
        total_penduduk: pendudukTotal,
        total_berita: beritaTotal.total,
        total_bansos_penerima: bansosTotal.total,
        total_umkm: umkmTotal.total,
        arsip_menunggu: arsipReq.total,
        pengumuman_aktif: pngAktif.total
      }
    });
  } catch (err) {
    console.error('Error admin summary:', err);
    res.status(500).json({ status: 'error', message: 'Gagal memuat ringkasan admin.' });
  }
});

// =====================================================
// 2. Manajemen Permohonan Surat & Pengaduan
// =====================================================
router.get('/surat/:id', async (req, res) => {
  try {
    await ensureExtraTables();
    const [rows] = await pool.query('SELECT * FROM permohonan_surat WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ status: 'error', message: 'Permohonan surat tidak ditemukan.' });

    const s = { ...rows[0], tanggal: formatDateISO(rows[0].tanggal) };
    const isStaff = req.session?.user && (req.session.user.role === 'admin' || req.session.user.role === 'operator');
    const isOwner = req.session?.user && req.session.user.username === s.nik;
    if (!isStaff && !isOwner) {
      return res.status(403).json({ status: 'error', message: 'Akses ditolak. Silakan login sebagai pemohon terkait atau Admin/Operator desa untuk mencetak surat.' });
    }

    res.json({ status: 'success', data: s });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal memuat detail surat.' });
  }
});

router.put('/surat/:id', requireOperatorOrAdmin, async (req, res) => {
  try {
    await ensureExtraTables();
    const { status, nomor_surat, catatan_admin } = req.body;
    const updates = [];
    const params = [];
    if (status) { updates.push('status = ?'); params.push(status); }
    if (nomor_surat !== undefined) { updates.push('nomor_surat = ?'); params.push(nomor_surat); }
    if (catatan_admin !== undefined) { updates.push('catatan_admin = ?'); params.push(catatan_admin); }
    if (updates.length === 0) return res.status(400).json({ status: 'error', message: 'Tidak ada data yang diubah.' });

    params.push(req.params.id);
    const [result] = await pool.query(`UPDATE permohonan_surat SET ${updates.join(', ')} WHERE id = ?`, params);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Permohonan surat tidak ditemukan.' });

    res.json({ status: 'success', message: 'Status permohonan surat berhasil diperbarui.' });
  } catch (err) {
    console.error('Error updating surat:', err);
    res.status(500).json({ status: 'error', message: 'Gagal memperbarui permohonan surat.' });
  }
});

router.delete('/surat/:id', requireAdmin, async (req, res) => {
  try {
    const [result] = await pool.query('DELETE FROM permohonan_surat WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Permohonan surat tidak ditemukan.' });
    res.json({ status: 'success', message: 'Permohonan surat berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menghapus permohonan surat.' });
  }
});

router.put('/pengaduan/:id', requireOperatorOrAdmin, async (req, res) => {
  try {
    const { status, balasan } = req.body;
    const updates = [];
    const params = [];
    if (status) { updates.push('status = ?'); params.push(status); }
    if (balasan !== undefined) { updates.push('balasan = ?'); params.push(balasan); }
    if (updates.length === 0) return res.status(400).json({ status: 'error', message: 'Tidak ada data yang diubah.' });

    params.push(req.params.id);
    const [result] = await pool.query(`UPDATE pengaduan SET ${updates.join(', ')} WHERE id = ?`, params);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Pengaduan tidak ditemukan.' });

    res.json({ status: 'success', message: 'Tanggapan pengaduan berhasil disimpan.' });
  } catch (err) {
    console.error('Error updating pengaduan:', err);
    res.status(500).json({ status: 'error', message: 'Gagal memperbarui pengaduan.' });
  }
});

router.delete('/pengaduan/:id', requireAdmin, async (req, res) => {
  try {
    const [result] = await pool.query('DELETE FROM pengaduan WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Pengaduan tidak ditemukan.' });
    res.json({ status: 'success', message: 'Pengaduan berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menghapus pengaduan.' });
  }
});

// =====================================================
// 3. Manajemen Program Bansos
// =====================================================
router.post('/bansos/programs', requireAdmin, async (req, res) => {
  const { nama_program, singkatan, sumber_dana, deskripsi, besaran, periode, icon, warna, status } = req.body;
  if (!nama_program) return res.status(400).json({ status: 'error', message: 'Nama program wajib diisi.' });
  try {
    const [result] = await pool.query(
      'INSERT INTO bansos_program (nama_program, singkatan, sumber_dana, deskripsi, besaran, periode, icon, warna, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [nama_program, singkatan || nama_program, sumber_dana || '', deskripsi || '', besaran || '', periode || '', icon || 'ti-heart-handshake', warna || '#0891b2', status || 'Aktif']
    );
    res.json({ status: 'success', message: 'Program bansos berhasil ditambahkan.', data: { id: result.insertId } });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menambah program bansos.' });
  }
});

router.put('/bansos/programs/:id', requireAdmin, async (req, res) => {
  const { nama_program, singkatan, sumber_dana, deskripsi, besaran, periode, status } = req.body;
  try {
    const [result] = await pool.query(
      'UPDATE bansos_program SET nama_program = COALESCE(?, nama_program), singkatan = COALESCE(?, singkatan), sumber_dana = COALESCE(?, sumber_dana), deskripsi = COALESCE(?, deskripsi), besaran = COALESCE(?, besaran), periode = COALESCE(?, periode), status = COALESCE(?, status) WHERE id = ?',
      [nama_program || null, singkatan || null, sumber_dana || null, deskripsi || null, besaran || null, periode || null, status || null, req.params.id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Program tidak ditemukan.' });
    res.json({ status: 'success', message: 'Program bansos berhasil diperbarui.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal memperbarui program bansos.' });
  }
});

// =====================================================
// 4. Manajemen BUMDes Saluyu
// =====================================================
router.put('/bumdes/profil', requireAdmin, async (req, res) => {
  const { nama, nomor_ahu, tanggal_pendirian, alamat, visi, misi, status } = req.body;
  try {
    const [existing] = await pool.query('SELECT id FROM bumdes_profil LIMIT 1');
    const misiJson = Array.isArray(misi) ? JSON.stringify(misi) : misi;

    if (existing.length === 0) {
      const [ins] = await pool.query(
        'INSERT INTO bumdes_profil (nama, nomor_ahu, tanggal_pendirian, alamat, visi, misi, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [nama || 'BUMDes Saluyu', nomor_ahu || '', tanggal_pendirian || null, alamat || '', visi || '', misiJson || '[]', status || 'Aktif']
      );
      return res.json({ status: 'success', message: 'Profil BUMDes berhasil disimpan.', data: { id: ins.insertId } });
    }

    await pool.query(
      'UPDATE bumdes_profil SET nama = COALESCE(?, nama), nomor_ahu = COALESCE(?, nomor_ahu), tanggal_pendirian = COALESCE(?, tanggal_pendirian), alamat = COALESCE(?, alamat), visi = COALESCE(?, visi), misi = COALESCE(?, misi), status = COALESCE(?, status) WHERE id = ?',
      [nama || null, nomor_ahu || null, tanggal_pendirian || null, alamat || null, visi || null, misiJson || null, status || null, existing[0].id]
    );
    res.json({ status: 'success', message: 'Profil BUMDes berhasil diperbarui.' });
  } catch (err) {
    console.error('Error update bumdes profil:', err);
    res.status(500).json({ status: 'error', message: 'Gagal memperbarui profil BUMDes.' });
  }
});

router.post('/bumdes/pengurus', requireAdmin, async (req, res) => {
  const { nama, jabatan, periode, no_hp } = req.body;
  if (!nama || !jabatan) return res.status(400).json({ status: 'error', message: 'Nama dan jabatan pengurus wajib diisi.' });
  try {
    const [profil] = await pool.query('SELECT id FROM bumdes_profil LIMIT 1');
    if (profil.length === 0) return res.status(400).json({ status: 'error', message: 'Profil BUMDes belum dibuat.' });
    const [result] = await pool.query(
      'INSERT INTO bumdes_pengurus (bumdes_id, nama, jabatan, periode, no_hp) VALUES (?, ?, ?, ?, ?)',
      [profil[0].id, nama, jabatan, periode || '2026-2031', no_hp || '']
    );
    res.json({ status: 'success', message: 'Pengurus BUMDes berhasil ditambahkan.', data: { id: result.insertId } });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menambah pengurus BUMDes.' });
  }
});

router.delete('/bumdes/pengurus/:id', requireAdmin, async (req, res) => {
  try {
    const [result] = await pool.query('DELETE FROM bumdes_pengurus WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Pengurus tidak ditemukan.' });
    res.json({ status: 'success', message: 'Pengurus BUMDes berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menghapus pengurus.' });
  }
});

router.post('/bumdes/unit-usaha', requireAdmin, async (req, res) => {
  const { nama_unit, jenis, deskripsi, modal, pendapatan, status } = req.body;
  if (!nama_unit) return res.status(400).json({ status: 'error', message: 'Nama unit usaha wajib diisi.' });
  try {
    const [profil] = await pool.query('SELECT id FROM bumdes_profil LIMIT 1');
    if (profil.length === 0) return res.status(400).json({ status: 'error', message: 'Profil BUMDes belum dibuat.' });
    const [result] = await pool.query(
      'INSERT INTO bumdes_unit_usaha (bumdes_id, nama_unit, jenis, deskripsi, modal, pendapatan, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [profil[0].id, nama_unit, jenis || 'Perdagangan', deskripsi || '', parseInt(modal) || 0, parseInt(pendapatan) || 0, status || 'Aktif']
    );
    res.json({ status: 'success', message: 'Unit usaha berhasil ditambahkan.', data: { id: result.insertId } });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menambah unit usaha.' });
  }
});

router.put('/bumdes/unit-usaha/:id', requireAdmin, async (req, res) => {
  const { nama_unit, jenis, deskripsi, modal, pendapatan, status } = req.body;
  try {
    const [result] = await pool.query(
      'UPDATE bumdes_unit_usaha SET nama_unit = COALESCE(?, nama_unit), jenis = COALESCE(?, jenis), deskripsi = COALESCE(?, deskripsi), modal = COALESCE(?, modal), pendapatan = COALESCE(?, pendapatan), status = COALESCE(?, status) WHERE id = ?',
      [nama_unit || null, jenis || null, deskripsi || null, modal !== undefined ? parseInt(modal) : null, pendapatan !== undefined ? parseInt(pendapatan) : null, status || null, req.params.id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Unit usaha tidak ditemukan.' });
    res.json({ status: 'success', message: 'Unit usaha berhasil diperbarui.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal memperbarui unit usaha.' });
  }
});

router.delete('/bumdes/unit-usaha/:id', requireAdmin, async (req, res) => {
  try {
    const [result] = await pool.query('DELETE FROM bumdes_unit_usaha WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Unit usaha tidak ditemukan.' });
    res.json({ status: 'success', message: 'Unit usaha berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menghapus unit usaha.' });
  }
});

router.post('/bumdes/dokumen/upload', requireAdmin, handleUpload(uploadBumdes, 'file'), (req, res) => {
  if (!req.file) return res.status(400).json({ status: 'error', message: 'File PDF tidak ditemukan.' });
  res.json({ status: 'success', file_path: req.file.filename });
});

router.post('/bumdes/dokumen', requireAdmin, async (req, res) => {
  const { nama, jenis, file_path } = req.body;
  if (!nama || !file_path) return res.status(400).json({ status: 'error', message: 'Nama dan file dokumen wajib diisi.' });
  try {
    const [profil] = await pool.query('SELECT id FROM bumdes_profil LIMIT 1');
    if (profil.length === 0) return res.status(400).json({ status: 'error', message: 'Profil BUMDes belum dibuat.' });
    const today = new Date().toISOString().split('T')[0];
    const [result] = await pool.query(
      'INSERT INTO bumdes_dokumen (bumdes_id, nama, jenis, file_path, tanggal_upload) VALUES (?, ?, ?, ?, ?)',
      [profil[0].id, nama, jenis || 'Dokumen', file_path, today]
    );
    res.json({ status: 'success', message: 'Dokumen BUMDes berhasil ditambahkan.', data: { id: result.insertId } });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menambah dokumen BUMDes.' });
  }
});

router.delete('/bumdes/dokumen/:id', requireAdmin, async (req, res) => {
  try {
    const [result] = await pool.query('DELETE FROM bumdes_dokumen WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Dokumen tidak ditemukan.' });
    res.json({ status: 'success', message: 'Dokumen BUMDes berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menghapus dokumen.' });
  }
});

// =====================================================
// 5. Manajemen UMKM Lapak Desa
// =====================================================
function validateLapakLocation(req, res, next) {
  const value = req.body.koordinat;
  if (value === undefined || value === '') return next();
  const match = typeof value === 'string' && value.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
  if (!match || Math.abs(Number(match[1])) > 90 || Math.abs(Number(match[2])) > 180) {
    return res.status(400).json({ status: 'error', message: 'Koordinat lokasi UMKM tidak valid.' });
  }
  req.body.koordinat = [Number(match[1]).toFixed(6), Number(match[2]).toFixed(6)].join(', ');
  next();
}

router.post('/lapak', requireOperatorOrAdmin, validateLapakLocation, async (req, res) => {
  const { nama_pemilik, nik, jenis_usaha, nib, sertifikasi_halal, pirt } = req.body;
  if (!nama_pemilik || !jenis_usaha) return res.status(400).json({ status: 'error', message: 'Nama pemilik dan jenis usaha wajib diisi.' });
  try {
    const [[maxRow]] = await pool.query('SELECT COALESCE(MAX(id), 0) AS max_id FROM umkm_lapak');
    const nextId = Number(maxRow.max_id) + 1;
    await pool.query(
      'INSERT INTO umkm_lapak (id, nama_pemilik, nik, jenis_usaha, nib, sertifikasi_halal, pirt, koordinat) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [nextId, nama_pemilik, nik || '', jenis_usaha, nib || '', sertifikasi_halal || '', pirt || '', req.body.koordinat || null]
    );
    res.json({ status: 'success', message: 'Data UMKM berhasil ditambahkan.', data: { id: nextId } });
  } catch (err) {
    console.error('Error creating lapak:', err);
    res.status(500).json({ status: 'error', message: 'Gagal menambah data UMKM.' });
  }
});

router.put('/lapak/:id', requireOperatorOrAdmin, validateLapakLocation, async (req, res) => {
  const { nama_pemilik, nik, jenis_usaha, nib, sertifikasi_halal, pirt } = req.body;
  try {
    const [result] = await pool.query(
      "UPDATE umkm_lapak SET nama_pemilik = COALESCE(?, nama_pemilik), nik = COALESCE(?, nik), jenis_usaha = COALESCE(?, jenis_usaha), nib = COALESCE(?, nib), sertifikasi_halal = COALESCE(?, sertifikasi_halal), pirt = COALESCE(?, pirt), koordinat = NULLIF(COALESCE(?, koordinat), '') WHERE id = ?",
      [nama_pemilik ?? null, nik ?? null, jenis_usaha ?? null, nib ?? null, sertifikasi_halal ?? null, pirt ?? null, req.body.koordinat ?? null, req.params.id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Data UMKM tidak ditemukan.' });
    res.json({ status: 'success', message: 'Data UMKM berhasil diperbarui.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal memperbarui data UMKM.' });
  }
});

router.delete('/lapak/:id', requireAdmin, async (req, res) => {
  try {
    const [result] = await pool.query('DELETE FROM umkm_lapak WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Data UMKM tidak ditemukan.' });
    res.json({ status: 'success', message: 'Data UMKM berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menghapus data UMKM.' });
  }
});

// =====================================================
// 6. Manajemen Lanjutan Bank Sampah
// =====================================================
router.put('/bank-sampah/nasabah/:id', requireOperatorOrAdmin, async (req, res) => {
  const { nama, alamat, rt, rw, no_hp, status } = req.body;
  try {
    const [result] = await pool.query(
      'UPDATE bank_sampah_nasabah SET nama = COALESCE(?, nama), alamat = COALESCE(?, alamat), rt = COALESCE(?, rt), rw = COALESCE(?, rw), no_hp = COALESCE(?, no_hp), status = COALESCE(?, status) WHERE id = ?',
      [nama ?? null, alamat ?? null, rt ?? null, rw ?? null, no_hp ?? null, status ?? null, req.params.id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Nasabah tidak ditemukan.' });
    res.json({ status: 'success', message: 'Data nasabah berhasil diperbarui.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal memperbarui nasabah.' });
  }
});

router.delete('/bank-sampah/nasabah/:id', requireAdmin, async (req, res) => {
  try {
    const [result] = await pool.query('DELETE FROM bank_sampah_nasabah WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Nasabah tidak ditemukan.' });
    res.json({ status: 'success', message: 'Nasabah berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menghapus nasabah.' });
  }
});

router.put('/bank-sampah/kategori/:id', requireAdmin, async (req, res) => {
  const { nama_kategori, satuan, harga_per_kg, deskripsi } = req.body;
  try {
    const [result] = await pool.query(
      'UPDATE bank_sampah_kategori SET nama_kategori = COALESCE(?, nama_kategori), satuan = COALESCE(?, satuan), harga_per_kg = COALESCE(?, harga_per_kg), deskripsi = COALESCE(?, deskripsi) WHERE id = ?',
      [nama_kategori ?? null, satuan ?? null, harga_per_kg !== undefined ? parseInt(harga_per_kg) : null, deskripsi ?? null, req.params.id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Kategori tidak ditemukan.' });
    res.json({ status: 'success', message: 'Kategori sampah berhasil diperbarui.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal memperbarui kategori.' });
  }
});

router.delete('/bank-sampah/kategori/:id', requireAdmin, async (req, res) => {
  try {
    const [result] = await pool.query('DELETE FROM bank_sampah_kategori WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Kategori tidak ditemukan.' });
    res.json({ status: 'success', message: 'Kategori sampah berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menghapus kategori.' });
  }
});

router.delete('/bank-sampah/transaksi/:id', requireAdmin, async (req, res) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM bank_sampah_transaksi WHERE id = ?', [req.params.id]);
    if (rows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ status: 'error', message: 'Transaksi tidak ditemukan.' });
    }
    const trx = rows[0];
    if (trx.jenis_transaksi === 'setor') {
      await conn.query(
        'UPDATE bank_sampah_nasabah SET saldo_kg = GREATEST(saldo_kg - ?, 0), saldo_rp = GREATEST(saldo_rp - ?, 0) WHERE id = ?',
        [trx.berat_kg, trx.total_rp, trx.nasabah_id]
      );
    } else {
      await conn.query(
        'UPDATE bank_sampah_nasabah SET saldo_kg = saldo_kg + ?, saldo_rp = saldo_rp + ? WHERE id = ?',
        [trx.berat_kg, trx.total_rp, trx.nasabah_id]
      );
    }
    await conn.query('DELETE FROM bank_sampah_transaksi WHERE id = ?', [req.params.id]);
    await conn.commit();
    res.json({ status: 'success', message: 'Transaksi dibatalkan & saldo nasabah dikembalikan.' });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ status: 'error', message: 'Gagal menghapus transaksi.' });
  } finally {
    conn.release();
  }
});

// =====================================================
// 7. Konten Desa Dinamis: Agenda, Pembangunan, Galeri, Hukum, Info, Arsip, APBDes, IDM
// =====================================================
async function saveAgenda(req, res) {
  const { judul, tanggal, waktu, lokasi, deskripsi, kategori } = req.body || {};
  if (typeof judul !== 'string' || !judul.trim()) return res.status(400).json({ status: 'error', message: 'Judul agenda wajib diisi.' });
  const date = new Date(typeof tanggal === 'string' ? tanggal + 'T00:00:00Z' : NaN);
  if (typeof tanggal !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(tanggal) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== tanggal) {
    return res.status(400).json({ status: 'error', message: 'Tanggal agenda tidak valid.' });
  }
  const values = [judul.trim(), tanggal, waktu || '08:00', lokasi || 'Balai Desa Gunungwangi', deskripsi || '', kategori || 'Kegiatan'];
  if (values.some(value => typeof value !== 'string') || values[0].length > 255 || values[2].length > 20 || values[3].length > 255 || values[5].length > 100) {
    return res.status(400).json({ status: 'error', message: 'Periksa kembali isi dan panjang kolom agenda.' });
  }
  try {
    await ensureExtraTables();
    if (req.params.id !== undefined) {
      const [result] = await pool.query(
        'UPDATE agenda SET judul = ?, tanggal = ?, waktu = ?, lokasi = ?, deskripsi = ?, kategori = ? WHERE id = ?',
        [...values, req.params.id]
      );
      if (!result.affectedRows) return res.status(404).json({ status: 'error', message: 'Agenda tidak ditemukan.' });
      return res.json({ status: 'success', message: 'Agenda kegiatan berhasil diperbarui.' });
    }
    const [result] = await pool.query(
      'INSERT INTO agenda (judul, tanggal, waktu, lokasi, deskripsi, kategori) VALUES (?, ?, ?, ?, ?, ?)',
      values
    );
    res.json({ status: 'success', message: 'Agenda kegiatan berhasil ditambahkan.', data: { id: result.insertId } });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menyimpan agenda.' });
  }
}

router.post('/agenda', requireOperatorOrAdmin, saveAgenda);
router.put('/agenda/:id(\\d+)', requireOperatorOrAdmin, saveAgenda);

router.delete('/agenda/:id', requireAdmin, async (req, res) => {
  try {
    await ensureExtraTables();
    const [result] = await pool.query('DELETE FROM agenda WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Agenda tidak ditemukan.' });
    res.json({ status: 'success', message: 'Agenda berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menghapus agenda.' });
  }
});

router.post('/pembangunan', requireOperatorOrAdmin, async (req, res) => {
  const { nama, lokasi, sumber_dana, anggaran, progres, tahun, keterangan } = req.body;
  if (!nama || !lokasi) return res.status(400).json({ status: 'error', message: 'Nama dan lokasi proyek wajib diisi.' });
  try {
    await ensureExtraTables();
    const pct = Math.min(100, Math.max(0, parseInt(progres) || 0));
    const [result] = await pool.query(
      'INSERT INTO pembangunan (nama, lokasi, sumber_dana, anggaran, progres, tahun, keterangan) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [nama, lokasi, sumber_dana || 'Dana Desa', parseInt(anggaran) || 0, pct, parseInt(tahun) || 2026, keterangan || '']
    );
    res.json({ status: 'success', message: 'Proyek pembangunan berhasil ditambahkan.', data: { id: result.insertId } });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menambah proyek pembangunan.' });
  }
});

router.put('/pembangunan/:id', requireOperatorOrAdmin, async (req, res) => {
  const { nama, lokasi, sumber_dana, anggaran, progres, tahun } = req.body;
  try {
    await ensureExtraTables();
    const pct = progres !== undefined ? Math.min(100, Math.max(0, parseInt(progres) || 0)) : null;
    const [result] = await pool.query(
      'UPDATE pembangunan SET nama = COALESCE(?, nama), lokasi = COALESCE(?, lokasi), sumber_dana = COALESCE(?, sumber_dana), anggaran = COALESCE(?, anggaran), progres = COALESCE(?, progres), tahun = COALESCE(?, tahun) WHERE id = ?',
      [nama ?? null, lokasi ?? null, sumber_dana ?? null, anggaran !== undefined ? parseInt(anggaran) : null, pct, tahun !== undefined ? parseInt(tahun) : null, req.params.id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Proyek tidak ditemukan.' });
    res.json({ status: 'success', message: 'Progres pembangunan berhasil diperbarui.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal memperbarui proyek.' });
  }
});

router.delete('/pembangunan/:id', requireAdmin, async (req, res) => {
  try {
    await ensureExtraTables();
    const [result] = await pool.query('DELETE FROM pembangunan WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Proyek tidak ditemukan.' });
    res.json({ status: 'success', message: 'Proyek pembangunan berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menghapus proyek.' });
  }
});

router.post('/galeri/upload', requireOperatorOrAdmin, handleUpload(uploadGaleri, 'gambar', 'image'), (req, res) => {
  if (!req.file) return res.status(400).json({ status: 'error', message: 'File gambar tidak ditemukan.' });
  res.json({ status: 'success', url: 'images/galeri/' + req.file.filename });
});

router.post('/galeri', requireOperatorOrAdmin, async (req, res) => {
  const { judul, kategori, gambar } = req.body;
  if (!judul || !gambar) return res.status(400).json({ status: 'error', message: 'Judul dan gambar galeri wajib diisi.' });
  try {
    await ensureExtraTables();
    const [result] = await pool.query(
      'INSERT INTO galeri (judul, kategori, gambar) VALUES (?, ?, ?)',
      [judul, kategori || 'Kegiatan', gambar]
    );
    res.json({ status: 'success', message: 'Foto galeri berhasil ditambahkan.', data: { id: result.insertId } });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menambah foto galeri.' });
  }
});

router.delete('/galeri/:id', requireAdmin, async (req, res) => {
  try {
    await ensureExtraTables();
    const [result] = await pool.query('DELETE FROM galeri WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Foto tidak ditemukan.' });
    res.json({ status: 'success', message: 'Foto galeri berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menghapus foto galeri.' });
  }
});

router.post('/dokumen/upload', requireOperatorOrAdmin, handleUpload(uploadDokumen, 'file'), (req, res) => {
  if (!req.file) return res.status(400).json({ status: 'error', message: 'File PDF tidak ditemukan.' });
  res.json({ status: 'success', url: '/dokumen/' + req.file.filename });
});

router.post('/hukum', requireOperatorOrAdmin, async (req, res) => {
  const { jenis, nomor, tentang, tanggal, file } = req.body;
  if (!jenis || !nomor || !tentang) return res.status(400).json({ status: 'error', message: 'Jenis, nomor, dan tentang wajib diisi.' });
  try {
    await ensureExtraTables();
    const dateVal = tanggal || new Date().toISOString().split('T')[0];
    const [result] = await pool.query(
      'INSERT INTO produk_hukum (jenis, nomor, tentang, tanggal, file) VALUES (?, ?, ?, ?, ?)',
      [jenis, nomor, tentang, dateVal, file || '#']
    );
    res.json({ status: 'success', message: 'Produk hukum berhasil ditambahkan.', data: { id: result.insertId } });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menambah produk hukum.' });
  }
});

router.delete('/hukum/:id', requireAdmin, async (req, res) => {
  try {
    await ensureExtraTables();
    const [result] = await pool.query('DELETE FROM produk_hukum WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Produk hukum tidak ditemukan.' });
    res.json({ status: 'success', message: 'Produk hukum berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menghapus produk hukum.' });
  }
});

router.post('/info', requireOperatorOrAdmin, async (req, res) => {
  const { judul, kategori, tahun, file } = req.body;
  if (!judul) return res.status(400).json({ status: 'error', message: 'Judul informasi publik wajib diisi.' });
  try {
    await ensureExtraTables();
    const [result] = await pool.query(
      'INSERT INTO info_publik (judul, kategori, tahun, file) VALUES (?, ?, ?, ?)',
      [judul, kategori || 'Laporan Keuangan', parseInt(tahun) || 2026, file || '#']
    );
    res.json({ status: 'success', message: 'Informasi publik berhasil ditambahkan.', data: { id: result.insertId } });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menambah informasi publik.' });
  }
});

router.delete('/info/:id', requireAdmin, async (req, res) => {
  try {
    await ensureExtraTables();
    const [result] = await pool.query('DELETE FROM info_publik WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Informasi publik tidak ditemukan.' });
    res.json({ status: 'success', message: 'Informasi publik berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menghapus informasi publik.' });
  }
});

router.post('/arsip', requireOperatorOrAdmin, async (req, res) => {
  const { nama, jenis, tahun, keterangan, file } = req.body;
  if (!nama || !jenis) return res.status(400).json({ status: 'error', message: 'Nama dan jenis arsip wajib diisi.' });
  try {
    await ensureExtraTables();
    const [result] = await pool.query(
      'INSERT INTO arsip_desa (nama, jenis, tahun, keterangan, file) VALUES (?, ?, ?, ?, ?)',
      [nama, jenis, parseInt(tahun) || 2026, keterangan || '', file || '']
    );
    res.json({ status: 'success', message: 'Arsip desa berhasil ditambahkan.', data: { id: result.insertId } });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menambah arsip desa.' });
  }
});

router.delete('/arsip/:id', requireAdmin, async (req, res) => {
  try {
    await ensureExtraTables();
    const [result] = await pool.query('DELETE FROM arsip_desa WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Arsip tidak ditemukan.' });
    res.json({ status: 'success', message: 'Arsip desa berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menghapus arsip.' });
  }
});

router.get('/arsip/requests', requireOperatorOrAdmin, async (req, res) => {
  try {
    await ensureExtraTables();
    const [rows] = await pool.query(`
      SELECT r.*, a.nama AS arsip_nama, a.jenis AS arsip_jenis
      FROM permohonan_akses_arsip r
      LEFT JOIN arsip_desa a ON r.arsip_id = a.id
      ORDER BY r.created_at DESC
    `);
    res.json({
      status: 'success',
      data: rows.map(r => ({ ...r, tanggal: formatDateISO(r.tanggal) }))
    });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal memuat permohonan akses arsip.' });
  }
});

router.put('/arsip/requests/:id', requireOperatorOrAdmin, async (req, res) => {
  const { status, catatan_admin } = req.body;
  if (!status) return res.status(400).json({ status: 'error', message: 'Status wajib diisi.' });
  try {
    await ensureExtraTables();
    const [result] = await pool.query(
      'UPDATE permohonan_akses_arsip SET status = ?, catatan_admin = COALESCE(?, catatan_admin) WHERE id = ?',
      [status, catatan_admin ?? null, req.params.id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Permohonan tidak ditemukan.' });
    res.json({ status: 'success', message: 'Status permohonan akses arsip diperbarui.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal memperbarui permohonan akses arsip.' });
  }
});

router.post('/apbdes/item', requireAdmin, async (req, res) => {
  const { tahun, tipe, nama, anggaran, realisasi } = req.body;
  if (!tipe || !nama) return res.status(400).json({ status: 'error', message: 'Tipe dan nama pos APBDes wajib diisi.' });
  try {
    await ensureExtraTables();
    const [result] = await pool.query(
      'INSERT INTO apbdes_item (tahun, tipe, nama, anggaran, realisasi) VALUES (?, ?, ?, ?, ?)',
      [parseInt(tahun) || 2026, tipe, nama, parseInt(anggaran) || 0, parseInt(realisasi) || 0]
    );
    res.json({ status: 'success', message: 'Pos APBDes berhasil ditambahkan.', data: { id: result.insertId } });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menambah pos APBDes.' });
  }
});

router.put('/apbdes/item/:id', requireAdmin, async (req, res) => {
  const { nama, anggaran, realisasi } = req.body;
  try {
    await ensureExtraTables();
    const [result] = await pool.query(
      'UPDATE apbdes_item SET nama = COALESCE(?, nama), anggaran = COALESCE(?, anggaran), realisasi = COALESCE(?, realisasi) WHERE id = ?',
      [nama ?? null, anggaran !== undefined ? parseInt(anggaran) : null, realisasi !== undefined ? parseInt(realisasi) : null, req.params.id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Pos APBDes tidak ditemukan.' });
    res.json({ status: 'success', message: 'Pos APBDes berhasil diperbarui.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal memperbarui pos APBDes.' });
  }
});

router.delete('/apbdes/item/:id', requireAdmin, async (req, res) => {
  try {
    await ensureExtraTables();
    const [result] = await pool.query('DELETE FROM apbdes_item WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Pos APBDes tidak ditemukan.' });
    res.json({ status: 'success', message: 'Pos APBDes berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menghapus pos APBDes.' });
  }
});

router.get('/idm', async (req, res) => {
  try {
    await ensureExtraTables();
    const [rows] = await pool.query('SELECT * FROM idm_data ORDER BY tahun ASC');
    res.json({ status: 'success', data: rows });
  } catch (err) {
    res.json({
      status: 'success',
      data: [
        { tahun: 2024, skor_idm: 0.645, status_desa: 'Tertinggal', iks: 0.65, ike: 0.58, ikl: 0.705 },
        { tahun: 2025, skor_idm: 0.678, status_desa: 'Berkembang', iks: 0.69, ike: 0.62, ikl: 0.724 },
        { tahun: 2026, skor_idm: 0.7025, status_desa: 'Berkembang', iks: 0.72, ike: 0.65, ikl: 0.7375 }
      ]
    });
  }
});

router.post('/idm', requireAdmin, async (req, res) => {
  const { tahun, skor_idm, status_desa, iks, ike, ikl } = req.body;
  if (!tahun || skor_idm === undefined || !status_desa) {
    return res.status(400).json({ status: 'error', message: 'Tahun, skor IDM, dan status desa wajib diisi.' });
  }
  try {
    await ensureExtraTables();
    await pool.query(
      `INSERT INTO idm_data (tahun, skor_idm, status_desa, iks, ike, ikl)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE skor_idm = VALUES(skor_idm), status_desa = VALUES(status_desa), iks = VALUES(iks), ike = VALUES(ike), ikl = VALUES(ikl)`,
      [parseInt(tahun), parseFloat(skor_idm), status_desa, parseFloat(iks) || 0, parseFloat(ike) || 0, parseFloat(ikl) || 0]
    );
    res.json({ status: 'success', message: 'Data IDM berhasil disimpan.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menyimpan data IDM.' });
  }
});

// =====================================================
// 8. Manajemen Pengguna & Reset PIN Warga
// =====================================================
router.get('/users', requireAdmin, async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT id, username, nama, role, created_at FROM users ORDER BY id ASC');
    res.json({ status: 'success', data: rows });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal mengambil daftar pengguna.' });
  }
});

router.post('/users', requireAdmin, async (req, res) => {
  const { username, password, nama, role } = req.body;
  if (!username || !password || !nama) {
    return res.status(400).json({ status: 'error', message: 'Username, nama, dan password wajib diisi.' });
  }
  if (password.length < 5) {
    return res.status(400).json({ status: 'error', message: 'Password minimal 5 karakter.' });
  }
  try {
    const validRole = role === 'admin' ? 'admin' : 'operator';
    const hash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      'INSERT INTO users (username, password, nama, role) VALUES (?, ?, ?, ?)',
      [username.trim(), hash, nama.trim(), validRole]
    );
    res.json({ status: 'success', message: `Akun ${validRole} berhasil dibuat.`, data: { id: result.insertId } });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ status: 'error', message: 'Username sudah digunakan.' });
    }
    res.status(500).json({ status: 'error', message: 'Gagal menambah pengguna.' });
  }
});

router.delete('/users/:id', requireAdmin, async (req, res) => {
  try {
    if (String(req.session.user.id) === String(req.params.id)) {
      return res.status(400).json({ status: 'error', message: 'Tidak dapat menghapus akun yang sedang aktif digunakan.' });
    }
    const [result] = await pool.query('DELETE FROM users WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'User tidak ditemukan.' });
    res.json({ status: 'success', message: 'Pengguna berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menghapus pengguna.' });
  }
});

router.post('/warga/reset-pin', requireOperatorOrAdmin, async (req, res) => {
  const { nik, new_pin } = req.body;
  if (!nik) return res.status(400).json({ status: 'error', message: 'NIK wajib diisi.' });
  try {
    let pinVal = null;
    if (new_pin && String(new_pin).trim().length >= 6) {
      pinVal = await bcrypt.hash(String(new_pin).trim(), 10);
    } else if (new_pin && String(new_pin).trim().length > 0) {
      return res.status(400).json({ status: 'error', message: 'Password baru minimal 6 karakter.' });
    }
    const [result] = await pool.query('UPDATE siak_gunungwangi SET pin = ? WHERE `COL 1` = ?', [pinVal, nik]);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'NIK warga tidak ditemukan.' });
    res.json({
      status: 'success',
      message: pinVal ? 'Password warga berhasil diatur ke password baru.' : 'Password warga berhasil direset ke default (12345678).'
    });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal mereset password warga.' });
  }
});

// =====================================================
// 9. Manajemen Pengumuman Resmi Desa
// =====================================================
router.get('/pengumuman', async (req, res) => {
  try {
    await ensureExtraTables();
    const isStaff = req.session?.user && (req.session.user.role === 'admin' || req.session.user.role === 'operator');
    const onlyActive = !isStaff || req.query.aktif === '1';
    const sql = onlyActive
      ? 'SELECT * FROM pengumuman_desa WHERE aktif = 1 ORDER BY FIELD(prioritas, "Darurat", "Penting", "Normal"), tanggal DESC, id DESC'
      : 'SELECT * FROM pengumuman_desa ORDER BY aktif DESC, FIELD(prioritas, "Darurat", "Penting", "Normal"), tanggal DESC, id DESC';
    const [rows] = await pool.query(sql);
    res.json({
      status: 'success',
      data: rows.map(r => ({ ...r, tanggal: formatDateISO(r.tanggal), aktif: Boolean(r.aktif) }))
    });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal memuat pengumuman desa.' });
  }
});

router.post('/pengumuman', requireOperatorOrAdmin, async (req, res) => {
  const { judul, isi, prioritas, tautan, tanggal } = req.body;
  if (!judul || !isi) return res.status(400).json({ status: 'error', message: 'Judul dan isi pengumuman wajib diisi.' });
  try {
    await ensureExtraTables();
    const validPrio = ['Normal', 'Penting', 'Darurat'].includes(prioritas) ? prioritas : 'Normal';
    const safeLink = (tautan && String(tautan).startsWith('/')) ? String(tautan).trim() : '/';
    const tgl = tanggal || new Date().toISOString().split('T')[0];
    const [result] = await pool.query(
      'INSERT INTO pengumuman_desa (judul, isi, prioritas, tautan, aktif, tanggal) VALUES (?, ?, ?, ?, 1, ?)',
      [String(judul).trim(), String(isi).trim(), validPrio, safeLink, tgl]
    );
    res.json({ status: 'success', message: 'Pengumuman resmi desa berhasil diterbitkan.', data: { id: result.insertId } });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menerbitkan pengumuman desa.' });
  }
});

router.put('/pengumuman/:id', requireOperatorOrAdmin, async (req, res) => {
  const { judul, isi, prioritas, tautan, aktif } = req.body;
  try {
    await ensureExtraTables();
    const updates = [];
    const params = [];
    if (judul !== undefined) { updates.push('judul = ?'); params.push(String(judul).trim()); }
    if (isi !== undefined) { updates.push('isi = ?'); params.push(String(isi).trim()); }
    if (prioritas && ['Normal', 'Penting', 'Darurat'].includes(prioritas)) { updates.push('prioritas = ?'); params.push(prioritas); }
    if (tautan !== undefined) { updates.push('tautan = ?'); params.push(String(tautan).startsWith('/') ? String(tautan).trim() : '/'); }
    if (aktif !== undefined) { updates.push('aktif = ?'); params.push(aktif ? 1 : 0); }
    if (updates.length === 0) return res.status(400).json({ status: 'error', message: 'Tidak ada perubahan.' });
    params.push(req.params.id);
    const [result] = await pool.query(`UPDATE pengumuman_desa SET ${updates.join(', ')} WHERE id = ?`, params);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Pengumuman tidak ditemukan.' });
    res.json({ status: 'success', message: 'Status pengumuman berhasil diperbarui.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal memperbarui pengumuman.' });
  }
});

router.delete('/pengumuman/:id', requireAdmin, async (req, res) => {
  try {
    await ensureExtraTables();
    const [result] = await pool.query('DELETE FROM pengumuman_desa WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Pengumuman tidak ditemukan.' });
    res.json({ status: 'success', message: 'Pengumuman berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menghapus pengumuman.' });
  }
});

module.exports = router;

