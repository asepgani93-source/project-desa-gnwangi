const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const rateLimit = require('express-rate-limit');
const excel = require('exceljs');
const bcrypt = require('bcryptjs');
const { pool } = require('../db');
const { requireAuth, requireAdmin, requireOperatorOrAdmin } = require('../middleware/auth');
const { ensureExtraTables } = require('../db_migrations');
const {
  securityGuardMiddleware,
  auditApiMiddleware,
  checkAccountLock,
  recordLoginFailure,
  clearAccountLock,
  regenerateSessionWithUser,
  revokeUserOtherSessions,
  markSessionLoggedOut,
  validateMagicBytesMiddleware
} = require('../middleware/security');

router.use(securityGuardMiddleware);
router.use(auditApiMiddleware);

const { dummyBerita, dummySurat, dummyPengaduan, dummyAgenda, dummyLembaga, dummyAPBDes, dummyNotifikasi, dummyHukum, dummyInfo, dummyLapak, dummyArsip, dummyGaleri, dummyPembangunan } = require('../data/dummy');
const dummyAdmin = { username: 'admin', password: process.env.ADMIN_PASSWORD || 'admin123', nama: 'Administrator Desa' };

const multer = require('multer');
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, path.join(__dirname, '../public/images/berita'));
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'berita-' + uniqueSuffix + path.extname(file.originalname));
  }
});
const fileFilter = (req, file, cb) => {
  const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/jpg'];
  if (allowedMimeTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Hanya file gambar (JPG/PNG) yang diperbolehkan!'), false);
  }
};
const upload = multer({ 
  storage: storage,
  limits: { fileSize: 2 * 1024 * 1024 }, // 2MB Limit
  fileFilter: fileFilter
});

function isStaffSession(req) {
  const u = req.session && req.session.user;
  return !!(u && (u.role === 'admin' || u.role === 'operator'));
}

function maskNikValue(nik) {
  if (!nik || typeof nik !== 'string') return nik;
  if (nik.length === 16) return nik.substring(0, 6) + '******' + nik.substring(12);
  if (nik.length >= 10) return nik.substring(0, 6) + '******' + nik.substring(nik.length - 4);
  return nik;
}

function maskKKValue(kk) {
  if (!kk || typeof kk !== 'string') return kk;
  if (kk.length >= 10) return kk.substring(0, 4) + '********' + kk.substring(kk.length - 4);
  return kk;
}

function maskNameValue(name) {
  if (!name || typeof name !== 'string') return '-';
  return name.trim().split(/\s+/).map(part => {
    if (part.length <= 1) return '*';
    if (part.length <= 3) return part[0] + '*'.repeat(part.length - 1);
    return part.substring(0, 2) + '*'.repeat(Math.min(part.length - 2, 5));
  }).join(' ');
}

// API Permohonan Surat (Database)
router.get('/surat', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM permohonan_surat ORDER BY tanggal DESC, CAST(SUBSTRING(id, 6) AS UNSIGNED) DESC LIMIT 50');
    const user = req.session && req.session.user;
    const isStaff = isStaffSession(req);
    const formatted = rows.map(({ nilai_layanan, ...r }) => {
      const isOwner = !!(user && user.username === r.nik);
      const canSeePrivate = isStaff || isOwner;
      return {
        ...r,
        nik: canSeePrivate ? r.nik : maskNikValue(r.nik),
        keperluan: canSeePrivate ? r.keperluan : '[Terbatas]',
        catatan_admin: canSeePrivate ? r.catatan_admin : '',
        is_owner: canSeePrivate,
        tanggal: new Date(r.tanggal).toISOString().split('T')[0]
      };
    });
    res.json({ status: 'success', data: formatted });
  } catch (error) {
    res.status(500).json({ status: 'error', message: 'Gagal mengambil riwayat surat' });
  }
});

router.post('/surat', async (req, res) => {
  const { jenis, pemohon, nik, keperluan } = req.body;
  if (!jenis || !pemohon || !nik) return res.status(400).json({ status: 'error', message: 'Data tidak lengkap' });
  try {
    const today = new Date(); const dateStr = today.toISOString().split('T')[0]; const year = today.getFullYear();
    const [last] = await pool.query("SELECT id FROM permohonan_surat WHERE id LIKE 'SRT--%' ORDER BY CAST(SUBSTRING(id, 6) AS UNSIGNED) DESC LIMIT 1");
    let nextNum = 1; if (last.length > 0) nextNum = parseInt(last[0].id.split('-')[2], 10) + 1;
    const newId = `SRT--${nextNum}`;
    await pool.query('INSERT INTO permohonan_surat (id, jenis, pemohon, nik, keperluan, tanggal, status) VALUES (?, ?, ?, ?, ?, ?, ?)', [newId, jenis, pemohon, nik, keperluan || '', dateStr, 'Menunggu']);
    res.json({ status: 'success', message: 'Pengajuan surat berhasil dikirim!', data: { id: newId } });
  } catch (error) { res.status(500).json({ status: 'error', message: 'Gagal menyimpan pengajuan surat' }); }
});

// API Pengaduan
router.get('/pengaduan', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM pengaduan ORDER BY tanggal DESC, CAST(SUBSTRING(id, 6) AS UNSIGNED) DESC LIMIT 50');
    const formatted = rows.map(r => ({ ...r, tanggal: new Date(r.tanggal).toISOString().split('T')[0] }));
    res.json({ status: 'success', data: formatted });
  } catch (error) { res.status(500).json({ status: 'error', message: 'Gagal mengambil daftar pengaduan' }); }
});

router.get('/pengaduan/:id', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM pengaduan WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ status: 'error', message: 'Pengaduan tidak ditemukan.' });
    const p = rows[0]; p.tanggal = new Date(p.tanggal).toISOString().split('T')[0];
    res.json({ status: 'success', data: p });
  } catch (error) { res.status(500).json({ status: 'error', message: 'Gagal mengambil detail pengaduan' }); }
});

router.post('/pengaduan', async (req, res) => {
  const { nama, subjek, isi, kategori } = req.body;
  if (!nama || !subjek || !isi) return res.status(400).json({ status: 'error', message: 'Data tidak lengkap' });
  try {
    const today = new Date(); const dateStr = today.toISOString().split('T')[0]; const year = today.getFullYear();
    const [last] = await pool.query("SELECT id FROM pengaduan WHERE id LIKE 'PGD--%' ORDER BY CAST(SUBSTRING(id, 6) AS UNSIGNED) DESC LIMIT 1");
    let nextNum = 1; if (last.length > 0) nextNum = parseInt(last[0].id.split('-')[2], 10) + 1;
    const newId = `PGD--${nextNum}`;
    await pool.query('INSERT INTO pengaduan (id, nama, subjek, isi, kategori, tanggal, status, balasan) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [newId, nama, subjek, isi, kategori || 'Umum', dateStr, 'Dikirim', '']);
    res.json({ status: 'success', message: 'Pengaduan berhasil dikirim!', data: { id: newId } });
  } catch (error) { res.status(500).json({ status: 'error', message: 'Gagal menyimpan pengaduan' }); }
});

router.get('/track', async (req, res) => {
  const { kode } = req.query;
  if (!kode) return res.json({ status: 'error', message: 'Kode resi tidak diberikan.' });
  const k = kode.toUpperCase().trim();
  const user = req.session && req.session.user;
  const isStaff = isStaffSession(req);
  try {
    if (/^ARS-[0-9A-F]{24}$/.test(k)) {
      await ensureExtraTables();
      const [rows] = await pool.query(
        "SELECT status, DATE_FORMAT(tanggal, '%Y-%m-%d') AS tanggal FROM permohonan_akses_arsip WHERE kode_resi = ?", [k]
      );
      if (rows.length) return res.set('Cache-Control', 'no-store').json({
        status: 'success', data: { jenis_layanan: 'arsip', id: k, status: rows[0].status, tanggal: rows[0].tanggal }
      });
    } else if (k.startsWith('SRT')) {
      const [rows] = await pool.query('SELECT * FROM permohonan_surat WHERE id = ?', [k]);
      if (rows.length > 0) {
        const d = rows[0]; const dateStr = new Date(d.tanggal).toISOString().split('T')[0];
        const isOwner = !!(user && user.username === d.nik);
        const canSeePrivate = isStaff || isOwner;
        const history = [
          { waktu: `${dateStr} 08:00`, pesan: 'Permohonan surat berhasil disubmit' },
          { waktu: `${dateStr} 08:01`, pesan: `Status saat ini: ${d.status}${d.nomor_surat ? ' (No. Surat: ' + d.nomor_surat + ')' : ''}` }
        ];
        if (d.catatan_admin && canSeePrivate) {
          history.push({ waktu: `${dateStr} 09:00`, pesan: `Catatan Petugas: ${d.catatan_admin}` });
        }
        return res.json({ status: 'success', data: { id: d.id, jenis_layanan: 'surat', tipe: d.jenis, pemohon: d.pemohon, tanggal: dateStr, status: d.status, nomor_surat: d.nomor_surat || null, can_print: canSeePrivate && d.status === 'Selesai', history } });
      }
    } else if (k.startsWith('PGD')) {
      const [rows] = await pool.query('SELECT * FROM pengaduan WHERE id = ?', [k]);
      if (rows.length > 0) {
        const d = rows[0]; const dateStr = new Date(d.tanggal).toISOString().split('T')[0];
        const history = [
          { waktu: `${dateStr} 08:00`, pesan: `Pengaduan kategori ${d.kategori} diterima sistem` },
          { waktu: `${dateStr} 08:01`, pesan: `Status saat ini: ${d.status}` }
        ];
        if (d.balasan) {
          history.push({ waktu: `${dateStr} 10:00`, pesan: `Balasan Desa: ${d.balasan}` });
        }
        return res.json({ status: 'success', data: { id: d.id, jenis_layanan: 'pengaduan', tipe: `Pengaduan: ${d.subjek}`, pemohon: isStaff ? d.nama : maskNameValue(d.nama), tanggal: dateStr, status: d.status, balasan: d.balasan || '', history } });
      }
    }
    res.json({ status: 'not_found', message: 'Nomor resi tidak ditemukan di sistem.' });
  } catch (error) { res.status(500).json({ status: 'error', message: 'Gagal melacak resi' }); }
});

router.get('/test-db', async (req, res) => {
  try { const [rows] = await pool.query('SELECT 1 + 1 AS result'); res.json({ status: 'success', message: `Koneksi ke database "${process.env.DB_NAME}" berhasil!`, data: rows[0] }); }
  catch (error) { res.status(500).json({ status: 'error', message: 'Gagal terhubung ke database', error: error.message }); }
});

router.get('/tables', async (req, res) => {
  try { const [rows] = await pool.query('SHOW TABLES'); const tables = rows.map(row => Object.values(row)[0]); res.json({ status: 'success', database: process.env.DB_NAME, total_tables: tables.length, tables }); }
  catch (error) { res.status(500).json({ status: 'error', message: 'Gagal mengambil daftar tabel', error: error.message }); }
});

router.get('/tables/:tableName', async (req, res) => {
  try { const { tableName } = req.params; const [columns] = await pool.query('DESCRIBE ??', [tableName]); const [countResult] = await pool.query('SELECT COUNT(*) AS total FROM ??', [tableName]); res.json({ status: 'success', table: tableName, total_rows: countResult[0].total, columns }); }
  catch (error) { res.status(500).json({ status: 'error', message: 'Gagal mengambil struktur tabel', error: error.message }); }
});

router.get('/penduduk', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1; const limit = parseInt(req.query.limit) || 20; const offset = (page - 1) * limit;
    const search = req.query.search || ''; const jk = req.query.jk || ''; const agama = req.query.agama || ''; const status = req.query.status || '';
    let whereClause = "WHERE `COL 1` NOT LIKE '%NIK%'"; const params = [];
    if (search) { whereClause += " AND (`COL 2` LIKE ? OR `COL 1` LIKE ?)"; params.push(`%${search}%`, `%${search}%`); }
    if (jk) { whereClause += " AND `COL 3` = ?"; params.push(jk); }
    if (agama) { whereClause += " AND `COL 7` = ?"; params.push(agama); }
    if (status) { whereClause += " AND `COL 8` = ?"; params.push(status); }

    const [countResult] = await pool.query(`SELECT COUNT(*) AS total FROM siak_gunungwangi ${whereClause}`, params);
    const totalRows = countResult[0].total; const totalPages = Math.ceil(totalRows / limit);
    const dataQuery = `SELECT \`COL 1\` AS nik, \`COL 2\` AS nama, \`COL 3\` AS jk, \`COL 4\` AS tempat_lahir, \`COL 5\` AS tgl_lahir, \`COL 7\` AS agama, \`COL 8\` AS status, \`COL 9\` AS shdk, \`COL 11\` AS pendidikan, \`COL 12\` AS pekerjaan, \`COL 13\` AS nama_ibu, \`COL 14\` AS nama_ayah, \`COL 15\` AS no_kk, \`COL 17\` AS alamat, \`COL 24\` AS rw, \`COL 25\` AS rt FROM siak_gunungwangi ${whereClause} LIMIT ? OFFSET ?`;
    let [rows] = await pool.query(dataQuery, [...params, limit, offset]);

    const isStaff = isStaffSession(req);
    if (!isStaff) {
      rows = rows.map(row => ({
        nik: maskNikValue(row.nik),
        nama: maskNameValue(row.nama),
        jk: row.jk,
        tempat_lahir: '[Terbatas]',
        tgl_lahir: '[Terbatas]',
        agama: row.agama,
        status: row.status,
        shdk: '[Terbatas]',
        pendidikan: row.pendidikan,
        pekerjaan: row.pekerjaan,
        nama_ibu: '[Terbatas]',
        nama_ayah: '[Terbatas]',
        no_kk: row.no_kk ? maskKKValue(row.no_kk) : '[Terbatas]',
        alamat: '[Terbatas]',
        rw: row.rw,
        rt: row.rt
      }));
    }

    res.json({ status: 'success', data: rows, pagination: { current_page: page, total_pages: totalPages, total_rows: totalRows, per_page: limit, showing_from: offset + 1, showing_to: Math.min(offset + limit, totalRows) } });
  } catch (error) {
    console.error("Error Detail:", error);
    
    // Tambahkan baris ini sementara untuk debugging
    res.status(500).json({ 
        pesan: "Gagal memuat data", 
        error_code: error.code,
        error_message: error.message 
    });
  }
});

router.get('/penduduk/export', requireOperatorOrAdmin, async (req, res) => {
  try {
    const hf = "WHERE `COL 1` NOT LIKE '%NIK%'";
    const dataQuery = `SELECT \`COL 1\` AS nik, \`COL 2\` AS nama, \`COL 3\` AS jk, \`COL 4\` AS tempat_lahir, \`COL 5\` AS tgl_lahir, \`COL 7\` AS agama, \`COL 8\` AS status, \`COL 9\` AS shdk, \`COL 11\` AS pendidikan, \`COL 12\` AS pekerjaan, \`COL 13\` AS nama_ibu, \`COL 14\` AS nama_ayah, \`COL 15\` AS no_kk, \`COL 17\` AS alamat, \`COL 24\` AS rw, \`COL 25\` AS rt FROM siak_gunungwangi ${hf}`;
    let [rows] = await pool.query(dataQuery);

    const isStaff = req.session && req.session.user && (req.session.user.role === 'admin' || req.session.user.role === 'operator');
    if (!isStaff) {
      rows = rows.map(row => {
        const maskedRow = {
          nik: row.nik, nama: row.nama, jk: row.jk, tempat_lahir: row.tempat_lahir,
          tgl_lahir: row.tgl_lahir, agama: row.agama, status: row.status, shdk: row.shdk,
          pendidikan: row.pendidikan, pekerjaan: row.pekerjaan, nama_ibu: row.nama_ibu,
          nama_ayah: row.nama_ayah, no_kk: row.no_kk, alamat: row.alamat, rt: row.rt, rw: row.rw
        };
        if (maskedRow.nik && maskedRow.nik.length === 16) {
          maskedRow.nik = maskedRow.nik.substring(0, 6) + '******' + maskedRow.nik.substring(12);
        }
        if (maskedRow.no_kk && maskedRow.no_kk.length >= 10) {
          maskedRow.no_kk = maskedRow.no_kk.substring(0, 4) + '********' + maskedRow.no_kk.substring(maskedRow.no_kk.length - 4);
        }
        return maskedRow;
      });
    }

    const workbook = new excel.Workbook();
    const worksheet = workbook.addWorksheet('Data Penduduk');

    worksheet.columns = [
      { header: 'No', key: 'no', width: 5 },
      { header: 'NIK', key: 'nik', width: 20 },
      { header: 'Nama Lengkap', key: 'nama', width: 30 },
      { header: 'L/P', key: 'jk', width: 10 },
      { header: 'Tempat Lahir', key: 'tempat_lahir', width: 20 },
      { header: 'Tanggal Lahir', key: 'tgl_lahir', width: 15 },
      { header: 'Agama', key: 'agama', width: 15 },
      { header: 'Status Perkawinan', key: 'status', width: 20 },
      { header: 'SHDK', key: 'shdk', width: 20 },
      { header: 'Pendidikan', key: 'pendidikan', width: 25 },
      { header: 'Pekerjaan', key: 'pekerjaan', width: 25 },
      { header: 'Nama Ibu', key: 'nama_ibu', width: 25 },
      { header: 'Nama Ayah', key: 'nama_ayah', width: 25 },
      { header: 'No KK', key: 'no_kk', width: 20 },
      { header: 'Alamat', key: 'alamat', width: 35 },
      { header: 'RT', key: 'rt', width: 8 },
      { header: 'RW', key: 'rw', width: 8 }
    ];

    worksheet.getRow(1).font = { bold: true };
    worksheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD3D3D3' } };

    rows.forEach((r, index) => {
      worksheet.addRow({
        no: index + 1,
        nik: r.nik, nama: r.nama, jk: r.jk, tempat_lahir: r.tempat_lahir,
        tgl_lahir: r.tgl_lahir, agama: r.agama, status: r.status, shdk: r.shdk,
        pendidikan: r.pendidikan, pekerjaan: r.pekerjaan, nama_ibu: r.nama_ibu,
        nama_ayah: r.nama_ayah, no_kk: r.no_kk, alamat: r.alamat, rt: r.rt, rw: r.rw
      });
    });

    const buffer = await workbook.xlsx.writeBuffer();

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Data_Penduduk_Gunungwangi.xlsx"');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Content-Length', buffer.length);

    res.send(buffer);
  } catch (error) {
    console.error('Error exporting penduduk:', error);
    res.status(500).json({ status: 'error', message: 'Gagal mengekspor data penduduk' });
  }
});

router.get('/penduduk/export/csv', requireOperatorOrAdmin, async (req, res) => {
  try {
    const hf = "WHERE `COL 1` NOT LIKE '%NIK%'";
    const dataQuery = `SELECT \`COL 1\` AS nik, \`COL 2\` AS nama, \`COL 3\` AS jk, \`COL 4\` AS tempat_lahir, \`COL 5\` AS tgl_lahir, \`COL 7\` AS agama, \`COL 8\` AS status, \`COL 9\` AS shdk, \`COL 11\` AS pendidikan, \`COL 12\` AS pekerjaan, \`COL 13\` AS nama_ibu, \`COL 14\` AS nama_ayah, \`COL 15\` AS no_kk, \`COL 17\` AS alamat, \`COL 24\` AS rw, \`COL 25\` AS rt FROM siak_gunungwangi ${hf}`;
    let [rows] = await pool.query(dataQuery);

    const isStaff = req.session && req.session.user && (req.session.user.role === 'admin' || req.session.user.role === 'operator');
    if (!isStaff) {
      rows = rows.map(row => {
        const maskedRow = {
          nik: row.nik, nama: row.nama, jk: row.jk, tempat_lahir: row.tempat_lahir,
          tgl_lahir: row.tgl_lahir, agama: row.agama, status: row.status, shdk: row.shdk,
          pendidikan: row.pendidikan, pekerjaan: row.pekerjaan, nama_ibu: row.nama_ibu,
          nama_ayah: row.nama_ayah, no_kk: row.no_kk, alamat: row.alamat, rt: row.rt, rw: row.rw
        };
        if (maskedRow.nik && maskedRow.nik.length === 16) {
          maskedRow.nik = maskedRow.nik.substring(0, 6) + '******' + maskedRow.nik.substring(12);
        }
        if (maskedRow.no_kk && maskedRow.no_kk.length >= 10) {
          maskedRow.no_kk = maskedRow.no_kk.substring(0, 4) + '********' + maskedRow.no_kk.substring(maskedRow.no_kk.length - 4);
        }
        return maskedRow;
      });
    }

    const workbook = new excel.Workbook();
    const worksheet = workbook.addWorksheet('Data Penduduk');

    worksheet.columns = [
      { header: 'No', key: 'no' },
      { header: 'NIK', key: 'nik' },
      { header: 'Nama Lengkap', key: 'nama' },
      { header: 'L/P', key: 'jk' },
      { header: 'Tempat Lahir', key: 'tempat_lahir' },
      { header: 'Tanggal Lahir', key: 'tgl_lahir' },
      { header: 'Agama', key: 'agama' },
      { header: 'Status Perkawinan', key: 'status' },
      { header: 'SHDK', key: 'shdk' },
      { header: 'Pendidikan', key: 'pendidikan' },
      { header: 'Pekerjaan', key: 'pekerjaan' },
      { header: 'Nama Ibu', key: 'nama_ibu' },
      { header: 'Nama Ayah', key: 'nama_ayah' },
      { header: 'No KK', key: 'no_kk' },
      { header: 'Alamat', key: 'alamat' },
      { header: 'RT', key: 'rt' },
      { header: 'RW', key: 'rw' }
    ];

    rows.forEach((r, index) => {
      worksheet.addRow({
        no: index + 1,
        nik: r.nik, nama: r.nama, jk: r.jk, tempat_lahir: r.tempat_lahir,
        tgl_lahir: r.tgl_lahir, agama: r.agama, status: r.status, shdk: r.shdk,
        pendidikan: r.pendidikan, pekerjaan: r.pekerjaan, nama_ibu: r.nama_ibu,
        nama_ayah: r.nama_ayah, no_kk: r.no_kk, alamat: r.alamat, rt: r.rt, rw: r.rw
      });
    });

    const csvBuffer = await workbook.csv.writeBuffer({ formatterOptions: { delimiter: ';' } });
    const bom = Buffer.from('\uFEFF', 'utf8');
    const fullBuffer = Buffer.concat([bom, csvBuffer]);

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="Data_Penduduk_Gunungwangi.csv"');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Content-Length', fullBuffer.length);

    res.send(fullBuffer);
  } catch (error) {
    console.error('Error exporting penduduk (CSV):', error);
    res.status(500).json({ status: 'error', message: 'Gagal mengekspor data penduduk ke CSV' });
  }
});

router.get('/penduduk/stats', async (req, res) => {
  try {
    const hf = "WHERE `COL 1` NOT LIKE '%NIK%'";
    const [totalResult] = await pool.query(`SELECT COUNT(*) AS total FROM siak_gunungwangi ${hf}`);
    const [jkResult] = await pool.query(`SELECT \`COL 3\` AS jenis_kelamin, COUNT(*) AS jumlah FROM siak_gunungwangi ${hf} GROUP BY \`COL 3\``);
    const [agamaResult] = await pool.query(`SELECT COALESCE(NULLIF(\`COL 7\`,''), 'Islam') AS agama, COUNT(*) AS jumlah FROM siak_gunungwangi ${hf} GROUP BY agama ORDER BY jumlah DESC`);
    const [statusResult] = await pool.query(`SELECT COALESCE(NULLIF(\`COL 8\`,''), 'Lainnya') AS status, COUNT(*) AS jumlah FROM siak_gunungwangi ${hf} GROUP BY status ORDER BY jumlah DESC`);
    const [pekerjaanResult] = await pool.query(`SELECT COALESCE(NULLIF(\`COL 12\`,''), 'Lainnya') AS pekerjaan, COUNT(*) AS jumlah FROM siak_gunungwangi ${hf} GROUP BY pekerjaan ORDER BY jumlah DESC LIMIT 10`);
    const [rtRwResult] = await pool.query(`SELECT \`COL 25\` AS rt, \`COL 24\` AS rw, COUNT(*) AS jumlah FROM siak_gunungwangi ${hf} GROUP BY \`COL 25\`, \`COL 24\` ORDER BY \`COL 24\`, \`COL 25\``);
    const [shdkResult] = await pool.query(`SELECT \`COL 9\` AS shdk, COUNT(*) AS jumlah FROM siak_gunungwangi ${hf} GROUP BY \`COL 9\``);
    const [pendidikanResult] = await pool.query(`SELECT COALESCE(NULLIF(\`COL 11\`,''), 'Tidak Terdata') AS pendidikan, COUNT(*) AS jumlah FROM siak_gunungwangi ${hf} GROUP BY pendidikan ORDER BY jumlah DESC`);
    const [kkResult] = await pool.query(`SELECT COUNT(*) AS total FROM siak_gunungwangi ${hf} AND \`COL 9\` = 'Kepala Keluarga'`);

    // Agregasi Usia & Sebaran Wilayah / Dusun
    const [detailRows] = await pool.query(`SELECT \`COL 5\` as tgl_lahir, \`COL 17\` as alamat, \`COL 24\` as rw FROM siak_gunungwangi ${hf}`);
    const currentYear = new Date().getFullYear();
    const ageGroups = {
      'Balita (0-4 thn)': 0,
      'Kanak-kanak (5-11 thn)': 0,
      'Remaja (12-25 thn)': 0,
      'Dewasa (26-45 thn)': 0,
      'Lansia (46+ thn)': 0
    };
    const dusunMap = {};
    const rwMap = {};

    detailRows.forEach(r => {
      // Usia
      if (r.tgl_lahir && r.tgl_lahir.includes('/')) {
        const parts = r.tgl_lahir.split('/');
        const year = parseInt(parts[2], 10);
        if (!isNaN(year) && year > 1900 && year <= currentYear) {
          const age = currentYear - year;
          if (age <= 4) ageGroups['Balita (0-4 thn)']++;
          else if (age <= 11) ageGroups['Kanak-kanak (5-11 thn)']++;
          else if (age <= 25) ageGroups['Remaja (12-25 thn)']++;
          else if (age <= 45) ageGroups['Dewasa (26-45 thn)']++;
          else ageGroups['Lansia (46+ thn)']++;
        }
      }

      // Dusun
      let d = (r.alamat || '').split(',')[0].trim().toUpperCase();
      if (!d || d === 'LAINNYA') d = 'DUSUN PUSAT';
      d = d.replace(/^(BLOK|BLK|BLOH|BOK)\s+/, 'BLOK ');
      if (d.includes('KERAMAT')) d = 'BLOK KERAMAT WANGI';
      else if (d.includes('MULYA')) d = 'BLOK MULYAWANGI';
      else if (d.includes('SENIN')) d = 'BLOK SENIN';
      else if (d.includes('SELASA') || d.includes('SALASA')) d = 'BLOK SELASA';
      else if (d.includes('RABU') || d.includes('REBO')) d = 'BLOK RABU';
      else if (d.includes('KAMIS') || d.includes('KEMIS')) d = 'BLOK KAMIS';
      else if (d.includes('SABTU') || d.includes('SAPTU')) d = 'BLOK SABTU';
      else if (d.includes('MINGGU') || d.includes('AHAD')) d = 'BLOK MINGGU';
      const dTitle = d.toLowerCase().split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      dusunMap[dTitle] = (dusunMap[dTitle] || 0) + 1;

      // RW
      const rwVal = r.rw ? 'RW ' + String(r.rw).padStart(3, '0') : 'Lainnya';
      rwMap[rwVal] = (rwMap[rwVal] || 0) + 1;
    });

    const dusunList = Object.keys(dusunMap).map(k => ({ dusun: k, jumlah: dusunMap[k] })).sort((a,b) => b.jumlah - a.jumlah);
    const usiaList = Object.keys(ageGroups).map(k => ({ kelompok: k, jumlah: ageGroups[k] }));
    const rwSummary = Object.keys(rwMap).map(k => ({ rw: k, jumlah: rwMap[k] })).sort((a,b) => a.rw.localeCompare(b.rw));

    res.json({
      status: 'success',
      total_penduduk: totalResult[0].total,
      kepala_keluarga: kkResult[0].total,
      jenis_kelamin: jkResult,
      agama: agamaResult,
      status_perkawinan: statusResult,
      pekerjaan: pekerjaanResult,
      rt_rw: rtRwResult,
      shdk: shdkResult,
      pendidikan: pendidikanResult,
      kelompok_usia: usiaList,
      dusun: dusunList,
      rw_summary: rwSummary
    });
  } catch (err) {
    res.status(500).json({ 
        status: "error", 
        message: "Gagal mengambil statistik penduduk",
        db_error: err.message
    });
  }
});

router.post('/penduduk', requireOperatorOrAdmin, async (req, res) => {
  try {
    const d = req.body; if (!d.nik || !d.nama) return res.status(400).json({ status: 'error', message: 'NIK dan Nama wajib diisi.' });
    await pool.query(`INSERT INTO siak_gunungwangi (\`COL 1\`, \`COL 2\`, \`COL 3\`, \`COL 4\`, \`COL 5\`, \`COL 7\`, \`COL 8\`, \`COL 9\`, \`COL 11\`, \`COL 12\`, \`COL 13\`, \`COL 14\`, \`COL 15\`, \`COL 17\`, \`COL 24\`, \`COL 25\`) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [d.nik, d.nama, d.jk||'', d.tempat_lahir||'', d.tgl_lahir||'', d.agama||'', d.status||'', d.shdk||'', d.pendidikan||'', d.pekerjaan||'', d.nama_ibu||'', d.nama_ayah||'', d.no_kk||'', d.alamat||'', d.rw||'', d.rt||'']);
    res.json({ status: 'success', message: 'Data penduduk berhasil ditambahkan.' });
  } catch (error) { res.status(500).json({ status: 'error', message: 'Gagal menambahkan data' }); }
});

router.put('/penduduk/:nik', requireOperatorOrAdmin, async (req, res) => {
  try {
    const d = req.body;
    const [result] = await pool.query(`UPDATE siak_gunungwangi SET \`COL 2\`=?, \`COL 3\`=?, \`COL 4\`=?, \`COL 5\`=?, \`COL 7\`=?, \`COL 8\`=?, \`COL 9\`=?, \`COL 11\`=?, \`COL 12\`=?, \`COL 13\`=?, \`COL 14\`=?, \`COL 15\`=?, \`COL 17\`=?, \`COL 24\`=?, \`COL 25\`=? WHERE \`COL 1\`=?`, [d.nama, d.jk||'', d.tempat_lahir||'', d.tgl_lahir||'', d.agama||'', d.status||'', d.shdk||'', d.pendidikan||'', d.pekerjaan||'', d.nama_ibu||'', d.nama_ayah||'', d.no_kk||'', d.alamat||'', d.rw||'', d.rt||'', req.params.nik]);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Data tidak ditemukan.' });
    res.json({ status: 'success', message: 'Data berhasil diperbarui.' });
  } catch (error) { res.status(500).json({ status: 'error', message: 'Gagal memperbarui data' }); }
});

router.delete('/penduduk/:nik', requireAdmin, async (req, res) => {
  try {
    const [result] = await pool.query('DELETE FROM siak_gunungwangi WHERE `COL 1` = ?', [req.params.nik]);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Data tidak ditemukan.' });
    res.json({ status: 'success', message: 'Data berhasil dihapus.' });
  } catch (error) { res.status(500).json({ status: 'error', message: 'Gagal menghapus data' }); }
});

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 5, message: { status: 'error', message: 'Terlalu banyak percobaan login.' } });
const adminLoginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, message: { status: 'error', message: 'Terlalu banyak percobaan login admin.' } });
const wargaLoginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, message: { status: 'error', message: 'Terlalu banyak percobaan login warga.' } });

/**
 * Memverifikasi password warga terhadap PIN tersimpan atau password bawaan 12345678.
 */
async function verifyWargaPassword(storedPin, inputPassword) {
  const pwd = String(inputPassword || '');
  if (!storedPin) return pwd === '12345678';
  if (storedPin.startsWith('$2')) return bcrypt.compare(pwd, storedPin);
  return pwd === storedPin;
}

// POST /api/admin/login — Khusus Admin & Operator Desa
router.post('/admin/login', adminLoginLimiter, async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ status: 'error', message: 'Username dan password wajib diisi.' });
  }
  const uname = username.trim();
  try {
    const lock = await checkAccountLock(uname);
    if (lock.locked) {
      return res.status(423).json({
        status: 'error',
        message: `Akun "${uname}" terkunci sementara karena terlalu banyak percobaan login gagal. Coba lagi dalam ${lock.remainingMinutes} menit atau hubungi Administrator.`
      });
    }

    const [adminRows] = await pool.query('SELECT * FROM users WHERE username = ?', [uname]);
    if (adminRows.length === 0) {
      const [wargaCheck] = await pool.query("SELECT `COL 1` FROM siak_gunungwangi WHERE `COL 1` = ? AND `COL 1` NOT LIKE '%NIK%'", [uname]);
      if (wargaCheck.length > 0) {
        return res.status(403).json({ status: 'error', message: 'Akun warga (NIK) tidak dapat login melalui halaman Admin. Gunakan Layanan Mandiri di Beranda.' });
      }
      await recordLoginFailure(uname, req);
      return res.status(401).json({ status: 'error', message: 'Akun staff tidak ditemukan.' });
    }
    const user = adminRows[0];
    const isValid = await bcrypt.compare(password, user.password);
    if (!isValid) {
      const fail = await recordLoginFailure(uname, req);
      const hint = fail.lockedNow
        ? ' Akun dikunci otomatis selama 15 menit demi keamanan.'
        : fail.remaining > 0 && fail.remaining <= 2
          ? ` (Sisa ${fail.remaining} percobaan sebelum akun dikunci sementara)`
          : '';
      return res.status(fail.lockedNow ? 423 : 401).json({ status: 'error', message: `Password salah.${hint}` });
    }

    await clearAccountLock(uname);
    await regenerateSessionWithUser(req, { id: user.id, username: user.username, nama: user.nama, role: user.role });
    return res.json({ status: 'success', message: `Login ${user.role} berhasil!`, user: req.session.user });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ status: 'error', message: 'Kesalahan saat proses login admin.' });
  }
});

// POST /api/warga/login — Khusus Warga (otomatis untuk seluruh NIK tercantum dengan password default 12345678)
router.post('/warga/login', wargaLoginLimiter, async (req, res) => {
  const nikInput = String(req.body.nik || req.body.username || '').trim();
  const password = String(req.body.password || '');
  if (!nikInput || !password) {
    return res.status(400).json({ status: 'error', message: 'NIK dan password wajib diisi.' });
  }
  try {
    const lock = await checkAccountLock(nikInput);
    if (lock.locked) {
      return res.status(423).json({
        status: 'error',
        message: `Akun NIK terkunci sementara selama ${lock.remainingMinutes} menit karena terlalu banyak gagal login.`
      });
    }

    // Tolak jika mencoba login menggunakan akun admin/operator di beranda
    const [staffCheck] = await pool.query('SELECT id FROM users WHERE username = ?', [nikInput]);
    if (staffCheck.length > 0) {
      return res.status(403).json({ status: 'error', message: 'Akun Admin/Operator tidak dapat login lewat Beranda. Silakan gunakan halaman Login Admin (/admin/login).' });
    }

    const [wargaRows] = await pool.query(
      "SELECT `COL 1` AS nik, `COL 2` AS nama, pin FROM siak_gunungwangi WHERE `COL 1` = ? AND `COL 1` NOT LIKE '%NIK%'",
      [nikInput]
    );
    if (wargaRows.length === 0) {
      return res.status(401).json({ status: 'error', message: 'NIK belum tercantum di data kependudukan desa.' });
    }

    const warga = wargaRows[0];
    const ok = await verifyWargaPassword(warga.pin, password);
    if (!ok) {
      const fail = await recordLoginFailure(nikInput, req);
      return res.status(fail.lockedNow ? 423 : 401).json({ status: 'error', message: 'Password salah. (Password bawaan: 12345678)' });
    }

    await clearAccountLock(nikInput);
    await regenerateSessionWithUser(req, { username: warga.nik, nama: warga.nama, role: 'user' });
    return res.json({ status: 'success', message: `Selamat datang, ${warga.nama}!`, user: req.session.user });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ status: 'error', message: 'Kesalahan saat proses login warga.' });
  }
});

router.post('/login', loginLimiter, async (req, res) => {
  const { username, password } = req.body;
  if (!username) return res.status(400).json({ status: 'error', message: 'Username/NIK diperlukan' });
  const uname = String(username).trim();

  try {
    const lock = await checkAccountLock(uname);
    if (lock.locked) {
      return res.status(423).json({ status: 'error', message: `Akun terkunci sementara (${lock.remainingMinutes} menit tersisa).` });
    }

    // 1. Cek tabel users (Admin & Operator)
    const [adminRows] = await pool.query('SELECT * FROM users WHERE username = ?', [uname]);
    if (adminRows.length > 0) {
      const user = adminRows[0];
      const isValid = await bcrypt.compare(password || '', user.password);
      if (isValid) {
        await clearAccountLock(uname);
        await regenerateSessionWithUser(req, { id: user.id, username: user.username, nama: user.nama, role: user.role });
        return res.json({ status: 'success', message: `Login ${user.role} berhasil!`, user: req.session.user });
      }
      await recordLoginFailure(uname, req);
      return res.status(401).json({ status: 'error', message: 'Password salah.' });
    }

    // 2. Cek tabel warga (Siak Gunungwangi, default password: 12345678)
    const [wargaRows] = await pool.query(
      "SELECT `COL 1` AS nik, `COL 2` AS nama, pin FROM siak_gunungwangi WHERE `COL 1` = ? AND `COL 1` NOT LIKE '%NIK%'",
      [uname]
    );
    if (wargaRows.length > 0) {
      const warga = wargaRows[0];
      const pinMatch = await verifyWargaPassword(warga.pin, password);
      if (pinMatch) {
        await clearAccountLock(uname);
        await regenerateSessionWithUser(req, { username: warga.nik, nama: warga.nama, role: 'user' });
        return res.json({ status: 'success', message: `Selamat datang, ${warga.nama}!`, user: req.session.user });
      }
      await recordLoginFailure(uname, req);
      return res.status(401).json({ status: 'error', message: 'Password salah. (Default: 12345678)' });
    }

    return res.status(401).json({ status: 'error', message: 'User/NIK tidak ditemukan.' });
  } catch (error) { 
    console.error(error);
    return res.status(500).json({ status: 'error', message: 'Kesalahan saat proses login.' }); 
  }
});

router.post('/logout', async (req, res) => {
  const sid = req.sessionID;
  await markSessionLoggedOut(sid);
  req.session.destroy(() => {
    res.clearCookie('desa_gw.sid');
    res.json({ status: 'success', message: 'Logout berhasil.' });
  });
});
router.get('/auth/status', (req, res) => { res.json({ loggedIn: !!(req.session && req.session.user), user: req.session?.user || null }); });

router.post('/change-password', requireOperatorOrAdmin, async (req, res) => {
  const { oldPassword, newPassword } = req.body;
  if (!newPassword || newPassword.length < 5) return res.status(400).json({ status: 'error', message: 'Password baru minimal 5 karakter.' });
  const weakList = ['12345', '123456', '12345678', 'password', 'admin', 'admin123', 'qwerty'];
  if (weakList.includes(String(newPassword).trim().toLowerCase())) {
    return res.status(400).json({ status: 'error', message: 'Password terlalu umum/lemah. Gunakan kombinasi huruf, angka, dan simbol.' });
  }

  try {
    const [rows] = await pool.query('SELECT password FROM users WHERE username = ?', [req.session.user.username]);
    if (rows.length === 0) return res.status(404).json({ status: 'error', message: 'User tidak ditemukan.' });

    const isValid = await bcrypt.compare(oldPassword, rows[0].password);
    if (!isValid) return res.status(400).json({ status: 'error', message: 'Password lama tidak sesuai.' });

    const newHash = await bcrypt.hash(newPassword, 10);
    await pool.query('UPDATE users SET password = ? WHERE username = ?', [newHash, req.session.user.username]);
    await revokeUserOtherSessions(req.session.user.username, req.sessionID);
    
    res.json({ status: 'success', message: 'Password berhasil diubah & semua sesi perangkat lain telah dicabut!' });
  } catch (err) { 
    console.error(err);
    res.status(500).json({ status: 'error', message: 'Gagal menyimpan password' }); 
  }
});

router.get('/berita', async (req, res) => {
  try {
    const kategori = req.query.kategori || '';
    let query = 'SELECT * FROM berita ORDER BY id DESC';
    let params = [];
    if (kategori) {
      query = 'SELECT * FROM berita WHERE kategori = ? ORDER BY id DESC';
      params = [kategori];
    }
    const [rows] = await pool.query(query, params);
    res.json({ status: 'success', data: rows });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal mengambil data berita' });
  }
});

router.get('/berita/:id', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM berita WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ status: 'error', message: 'Berita tidak ditemukan.' });
    // Update views counter
    await pool.query('UPDATE berita SET views = views + 1 WHERE id = ?', [req.params.id]);
    rows[0].views += 1;
    res.json({ status: 'success', data: rows[0] });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal mengambil detail berita' });
  }
});

router.post('/berita/upload', requireOperatorOrAdmin, upload.single('gambar'), validateMagicBytesMiddleware('image'), (req, res) => {
  if (!req.file) return res.status(400).json({ status: 'error', message: 'Tidak ada file yang diunggah' });
  const fileUrl = '/images/berita/' + req.file.filename;
  res.json({ status: 'success', url: fileUrl });
});

router.post('/berita', requireOperatorOrAdmin, async (req, res) => {
  try {
    const d = req.body;
    const kategori = d.kategori || 'Berita Desa';
    const gambar = d.gambar || 'images/hero-bg.png';
    const tanggal = new Date().toISOString().split('T')[0];
    const penulis = (req.session && req.session.user && req.session.user.nama) ? req.session.user.nama : 'Admin';
    
    const [result] = await pool.query(
      'INSERT INTO berita (judul, kategori, konten, gambar, tanggal, penulis, views) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [d.judul, kategori, d.konten, gambar, tanggal, penulis, 0]
    );
    
    res.json({ status: 'success', message: 'Berita berhasil ditambahkan.', data: { id: result.insertId, judul: d.judul } });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menambah berita' });
  }
});

router.put('/berita/:id', requireOperatorOrAdmin, async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM berita WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ status: 'error', message: 'Berita tidak ditemukan.' });
    
    const d = req.body;
    const updates = [];
    const params = [];
    if (d.judul) { updates.push('judul = ?'); params.push(d.judul); }
    if (d.kategori) { updates.push('kategori = ?'); params.push(d.kategori); }
    if (d.konten) { updates.push('konten = ?'); params.push(d.konten); }
    if (d.gambar) { updates.push('gambar = ?'); params.push(d.gambar); }
    
    if (updates.length > 0) {
      params.push(req.params.id);
      await pool.query(`UPDATE berita SET ${updates.join(', ')} WHERE id = ?`, params);
    }
    
    res.json({ status: 'success', message: 'Berita berhasil diperbarui.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal memperbarui berita' });
  }
});

router.delete('/berita/:id', requireAdmin, async (req, res) => {
  try {
    const [result] = await pool.query('DELETE FROM berita WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Berita tidak ditemukan.' });
    res.json({ status: 'success', message: 'Berita berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menghapus berita' });
  }
});

router.get('/agenda', async (req, res) => {
  try {
    await ensureExtraTables();
    const [rows] = await pool.query({ sql: 'SELECT * FROM agenda ORDER BY tanggal ASC', dateStrings: ['DATE'] });
    res.json({ status: 'success', data: rows });
  } catch (err) {
    res.json({ status: 'success', source: 'contoh', data: dummyAgenda });
  }
});

router.get('/lembaga', (req, res) => res.json({ status: 'success', data: dummyLembaga }));
router.get('/lembaga/:key', (req, res) => { const l = dummyLembaga[req.params.key]; if (!l) return res.status(404).json({ status: 'error', message: 'Lembaga tidak ditemukan.' }); res.json({ status: 'success', data: l }); });

router.get('/apbdes', async (req, res) => {
  try {
    await ensureExtraTables();
    const tahun = parseInt(req.query.tahun) || 2026;
    const [items] = await pool.query('SELECT * FROM apbdes_item WHERE tahun = ? ORDER BY id ASC', [tahun]);
    const [hist] = await pool.query('SELECT tahun, pendapatan, belanja, realisasi_persen FROM apbdes_historis ORDER BY tahun ASC');
    const pendapatan = items.filter(i => i.tipe === 'pendapatan').map(i => ({ id: i.id, sumber: i.nama, anggaran: Number(i.anggaran), realisasi: Number(i.realisasi) }));
    const belanja = items.filter(i => i.tipe === 'belanja').map(i => ({ id: i.id, bidang: i.nama, anggaran: Number(i.anggaran), realisasi: Number(i.realisasi) }));
    res.json({
      status: 'success',
      data: {
        tahun,
        pendapatan,
        belanja,
        historis: hist.map(h => ({ tahun: h.tahun, pendapatan: Number(h.pendapatan), belanja: Number(h.belanja), realisasi_persen: Number(h.realisasi_persen) }))
      }
    });
  } catch (err) {
    res.json({ status: 'success', data: dummyAPBDes });
  }
});

router.get('/notifikasi', async (req, res) => {
  try {
    await ensureExtraTables();
    const isStaff = isStaffSession(req);
    const notifs = [];
    try {
      const [pengumuman] = await pool.query(
        'SELECT id, judul, isi, prioritas, tautan, tanggal FROM pengumuman_desa WHERE aktif = 1 ORDER BY FIELD(prioritas, "Darurat", "Penting", "Normal"), tanggal DESC, id DESC LIMIT 3'
      );
      pengumuman.forEach(pm => {
        notifs.push({
          id: 'pm-' + pm.id,
          judul: pm.prioritas === 'Darurat' ? `[DARURAT] ${pm.judul}` : pm.judul,
          pesan: pm.isi,
          waktu: new Date(pm.tanggal).toISOString().split('T')[0],
          dibaca: pm.prioritas === 'Normal',
          icon: pm.prioritas === 'Darurat' ? 'ti-alert-triangle' : 'ti-speakerphone',
          url: pm.tautan || '/'
        });
      });
    } catch (_) {}

    const [surat] = await pool.query("SELECT id, jenis, pemohon, tanggal FROM permohonan_surat WHERE status = 'Menunggu' ORDER BY tanggal DESC, CAST(SUBSTRING(id, 6) AS UNSIGNED) DESC LIMIT 3");
    surat.forEach(s => {
      const displayPemohon = isStaff ? s.pemohon : maskNameValue(s.pemohon);
      notifs.push({
        id: 'srt-' + s.id,
        judul: `Permohonan ${s.jenis}`,
        pesan: `${displayPemohon} (${s.id}) menunggu diproses`,
        waktu: new Date(s.tanggal).toISOString().split('T')[0],
        dibaca: false,
        icon: 'ti-mail',
        url: '/surat'
      });
    });

    const [pgd] = await pool.query("SELECT id, subjek, nama, tanggal FROM pengaduan WHERE status = 'Dikirim' ORDER BY tanggal DESC, CAST(SUBSTRING(id, 6) AS UNSIGNED) DESC LIMIT 3");
    pgd.forEach(p => {
      const displayNama = isStaff ? p.nama : maskNameValue(p.nama);
      notifs.push({
        id: 'pgd-' + p.id,
        judul: 'Pengaduan baru masuk',
        pesan: `${p.subjek} oleh ${displayNama}`,
        waktu: new Date(p.tanggal).toISOString().split('T')[0],
        dibaca: false,
        icon: 'ti-message-report',
        url: '/pengaduan'
      });
    });

    const [ag] = await pool.query('SELECT id, judul, tanggal FROM agenda WHERE tanggal >= CURDATE() ORDER BY tanggal ASC LIMIT 2');
    ag.forEach(a => {
      notifs.push({
        id: 'ag-' + a.id,
        judul: 'Agenda Mendatang',
        pesan: a.judul,
        waktu: new Date(a.tanggal).toISOString().split('T')[0],
        dibaca: true,
        icon: 'ti-calendar',
        url: '/agenda'
      });
    });

    res.json({ status: 'success', data: notifs.length > 0 ? notifs : dummyNotifikasi });
  } catch (err) {
    res.json({ status: 'success', data: dummyNotifikasi });
  }
});

router.get('/hukum', async (req, res) => {
  try {
    await ensureExtraTables();
    const [rows] = await pool.query('SELECT * FROM produk_hukum ORDER BY tanggal DESC, id DESC');
    res.json({ status: 'success', data: rows.map(r => ({ ...r, tanggal: new Date(r.tanggal).toISOString().split('T')[0] })) });
  } catch (err) {
    res.json({ status: 'success', data: dummyHukum });
  }
});

router.get('/info', async (req, res) => {
  try {
    await ensureExtraTables();
    const [rows] = await pool.query('SELECT * FROM info_publik ORDER BY tahun DESC, id DESC');
    res.json({ status: 'success', data: rows });
  } catch (err) {
    res.json({ status: 'success', data: dummyInfo });
  }
});

router.get('/arsip', async (req, res) => {
  try {
    await ensureExtraTables();
    const [rows] = await pool.query('SELECT * FROM arsip_desa ORDER BY tahun DESC, id DESC');
    res.json({ status: 'success', data: rows });
  } catch (err) {
    res.json({ status: 'success', data: dummyArsip });
  }
});

router.get('/galeri', async (req, res) => {
  try {
    let dbRows = [];
    try {
      await ensureExtraTables();
      const [rows] = await pool.query('SELECT * FROM galeri ORDER BY id DESC');
      dbRows = rows || [];
    } catch (_) {
      dbRows = dummyGaleri || [];
    }

    // Metadata judul & kategori rapi untuk foto-foto yang tersedia di folder
    const knownMeta = {
      'kebun-kopi.jpeg': { judul: 'Kebun Kopi Desa Gunungwangi', kategori: 'Potensi Desa', deskripsi: 'Hamparan tanaman kopi rakyat di lereng Gunung Ciremai.' },
      'perkebunan-kopi.jpeg': { judul: 'Perkebunan Kopi Rakyat Argapura', kategori: 'Potensi Desa', deskripsi: 'Komoditas unggulan perkebunan kopi warga Desa Gunungwangi.' },
      'petani-sawah.jpeg': { judul: 'Aktivitas Petani di Persawahan', kategori: 'Kegiatan', deskripsi: 'Keseharian warga bercocok tanam di lahan pertanian desa.' },
      'terasering-gunung.jpeg': { judul: 'Panorama Terasering & Pegunungan', kategori: 'Pemandangan', deskripsi: 'Lanskap terasering hijau khas kaki Gunung Ciremai.' },
      'suasana-desa.jpeg': { judul: 'Suasana Alam Desa Gunungwangi', kategori: 'Pemandangan', deskripsi: 'Udara sejuk dan panorama perbukitan Desa Gunungwangi.' },
      'kegiatan-desa-1.jpeg': { judul: 'Kegiatan Gotong Royong & Kebersamaan Warga', kategori: 'Kegiatan', deskripsi: 'Dokumentasi kegiatan kemasyarakatan Desa Gunungwangi.' },
      'kegiatan-desa-2.jpeg': { judul: 'Kegiatan Kemasyarakatan Desa', kategori: 'Kegiatan', deskripsi: 'Partisipasi aktif warga dalam program pembangunan desa.' },
      'kegiatan-desa-3.jpeg': { judul: 'Dokumentasi Aktivitas Lapangan Desa', kategori: 'Kegiatan', deskripsi: 'Kolaborasi perangkat desa bersama masyarakat setempat.' },
      'kegiatan-desa-4.jpeg': { judul: 'Kegiatan Sosial & Pemberdayaan Warga', kategori: 'Kegiatan', deskripsi: 'Semangat kebersamaan masyarakat Desa Gunungwangi.' },
      'kkm-umc-duta-cilik-1.jpeg': { judul: 'Duta Cilik Peduli Lingkungan SDN Gunungwangi', kategori: 'Kegiatan KKM', deskripsi: 'Pembentukan Duta Cilik Peduli Sampah bersama KKM UMC.' },
      'kkm-umc-eco-garden-1.jpeg': { judul: 'Eco Garden Ruang Hijau Desa Gunungwangi', kategori: 'Kegiatan KKM', deskripsi: 'Pemanfaatan sampah plastik menjadi taman hijau produktif.' },
      'kkm-umc-eco-garden-2.jpeg': { judul: 'Penataan Eco Garden di Titik Blok Desa', kategori: 'Kegiatan KKM', deskripsi: 'Kolaborasi warga dan mahasiswa KKM UMC menata Eco Garden.' },
      'kkm-umc-hidroponik-botol-1.jpeg': { judul: 'Edukasi Budidaya Hidroponik Botol Bekas', kategori: 'Kegiatan KKM', deskripsi: 'Workshop ketahanan pangan hidroponik dari botol bekas.' },
      'kkm-umc-nugget-sayur-1.jpeg': { judul: 'Olahan Nugget Sayur PKK & KKM UMC', kategori: 'Kegiatan KKM', deskripsi: 'Inovasi produk bernilai jual dari hasil panen hidroponik.' },
      'hero-bg.png': { judul: 'Panorama Utama Desa Gunungwangi', kategori: 'Pemandangan', deskripsi: 'Pemandangan megah perbukitan hijau Desa Gunungwangi.' }
    };

    const formatFilenameTitle = (name) =>
      name
        .replace(/\.[^.]+$/, '')
        .replace(/[-_]+/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());

    const dbByPath = new Map();
    for (const r of dbRows) {
      const norm = '/' + String(r.gambar || '').replace(/^\/+/, '');
      dbByPath.set(norm.toLowerCase(), r);
    }

    const publicImgRoot = path.join(__dirname, '../public/images');
    const scanTargets = [
      { dir: path.join(publicImgRoot, 'galeri'), urlPrefix: '/images/galeri', defaultKategori: 'Galeri Desa' },
      { dir: path.join(publicImgRoot, 'berita'), urlPrefix: '/images/berita', defaultKategori: 'Kegiatan KKM' }
    ];

    const imgExts = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);
    const collected = [];
    const seenPaths = new Set();
    const seenBeritaSizes = new Set();
    let nextId = 1;

    const scanDirRecursive = (dir, urlPrefix, defaultKategori) => {
      if (!fs.existsSync(dir)) return;
      const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          scanDirRecursive(full, `${urlPrefix}/${entry.name}`, entry.name.replace(/[-_]+/g, ' '));
        } else {
          const ext = path.extname(entry.name).toLowerCase();
          if (!imgExts.has(ext)) continue;
          const lower = entry.name.toLowerCase();
          // Skip exact duplicate file in berita folder (kkm-umc-hidroponik.jpeg duplicates kkm-umc-hidroponik-botol-1.jpeg)
          if (urlPrefix.includes('/berita')) {
            const sz = fs.statSync(full).size;
            if (seenBeritaSizes.has(sz)) continue;
            seenBeritaSizes.add(sz);
          }
          const url = `${urlPrefix}/${entry.name}`;
          if (seenPaths.has(url.toLowerCase())) continue;
          seenPaths.add(url.toLowerCase());

          const dbRow = dbByPath.get(url.toLowerCase());
          const meta = knownMeta[lower] || {};
          collected.push({
            id: dbRow ? dbRow.id : nextId++,
            judul: meta.judul || (dbRow && dbRow.judul) || formatFilenameTitle(entry.name),
            kategori: meta.kategori || (dbRow && dbRow.kategori) || defaultKategori,
            deskripsi: meta.deskripsi || 'Dokumentasi visual Desa Gunungwangi, Kec. Argapura, Kab. Majalengka.',
            gambar: url
          });
        }
      }
    };

    for (const t of scanTargets) {
      scanDirRecursive(t.dir, t.urlPrefix, t.defaultKategori);
    }

    // Sertakan panorama utama jika tersedia
    const heroPath = path.join(publicImgRoot, 'hero-bg.png');
    if (fs.existsSync(heroPath) && !seenPaths.has('/images/hero-bg.png')) {
      seenPaths.add('/images/hero-bg.png');
      const m = knownMeta['hero-bg.png'];
      collected.unshift({
        id: 9001,
        judul: m.judul,
        kategori: m.kategori,
        deskripsi: m.deskripsi,
        gambar: '/images/hero-bg.png'
      });
    }

    // Tambahkan item DB lain yang mungkin memakai URL eksternal atau path berbeda
    for (const r of dbRows) {
      const norm = String(r.gambar || '').startsWith('http')
        ? r.gambar
        : '/' + String(r.gambar || '').replace(/^\/+/, '');
      if (norm && !seenPaths.has(norm.toLowerCase())) {
        seenPaths.add(norm.toLowerCase());
        collected.push({
          id: r.id,
          judul: r.judul,
          kategori: r.kategori || 'Galeri Desa',
          deskripsi: 'Dokumentasi Desa Gunungwangi.',
          gambar: norm
        });
      }
    }

    res.json({ status: 'success', total: collected.length, data: collected });
  } catch (err) {
    res.json({ status: 'success', data: dummyGaleri });
  }
});

router.get('/pembangunan', async (req, res) => {
  try {
    await ensureExtraTables();
    const [rows] = await pool.query('SELECT * FROM pembangunan ORDER BY tahun DESC, id DESC');
    res.json({ status: 'success', data: rows });
  } catch (err) {
    res.json({ status: 'success', data: dummyPembangunan });
  }
});

// =====================================================
// API BUMDes (Database)
// =====================================================
router.get('/bumdes', async (req, res) => {
  try {
    // Get profil BUMDes
    const [profil] = await pool.query('SELECT * FROM bumdes_profil LIMIT 1');
    if (profil.length === 0) return res.json({ status: 'success', data: null });

    const bumdes = profil[0];
    // Parse misi dari JSON string
    try { bumdes.misi = JSON.parse(bumdes.misi); } catch(e) { bumdes.misi = []; }
    // Format tanggal
    if (bumdes.tanggal_pendirian) bumdes.tanggal_pendirian = new Date(bumdes.tanggal_pendirian).toISOString().split('T')[0];

    // Get pengurus
    const [pengurus] = await pool.query('SELECT * FROM bumdes_pengurus WHERE bumdes_id = ? ORDER BY id', [bumdes.id]);
    bumdes.pengurus = pengurus;

    // Get unit usaha
    const [unitUsaha] = await pool.query('SELECT * FROM bumdes_unit_usaha WHERE bumdes_id = ? ORDER BY id', [bumdes.id]);
    bumdes.unit_usaha = unitUsaha;

    res.json({ status: 'success', data: bumdes });
  } catch (error) {
    console.error('Error fetching bumdes:', error);
    res.status(500).json({ status: 'error', message: 'Gagal mengambil data BUMDes' });
  }
});

router.get('/bumdes/dokumen', async (req, res) => {
  try {
    const [dokumen] = await pool.query(`
      SELECT d.*, p.nama AS bumdes_nama 
      FROM bumdes_dokumen d 
      JOIN bumdes_profil p ON d.bumdes_id = p.id 
      ORDER BY d.tanggal_upload DESC
    `);
    const formatted = dokumen.map(d => ({
      ...d,
      tanggal_upload: d.tanggal_upload ? new Date(d.tanggal_upload).toISOString().split('T')[0] : null,
      download_url: `/bumdes-files/${encodeURIComponent(d.file_path)}`
    }));
    res.json({ status: 'success', data: formatted });
  } catch (error) {
    console.error('Error fetching bumdes dokumen:', error);
    res.status(500).json({ status: 'error', message: 'Gagal mengambil dokumen BUMDes' });
  }
});

router.get('/bumdes/dokumen/:id/download', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT file_path, nama FROM bumdes_dokumen WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ status: 'error', message: 'Dokumen tidak ditemukan.' });
    res.redirect(`/bumdes-files/${encodeURIComponent(rows[0].file_path)}`);
  } catch (error) {
    res.status(500).json({ status: 'error', message: 'Gagal mengunduh dokumen' });
  }
});

// =====================================================
// API Bank Sampah (Database)
// =====================================================

// GET - Statistik Bank Sampah
router.get('/bank-sampah/stats', async (req, res) => {
  try {
    const [totalNasabah] = await pool.query('SELECT COUNT(*) AS total FROM bank_sampah_nasabah WHERE status = "Aktif"');
    const [totalSampah] = await pool.query('SELECT COALESCE(SUM(berat_kg), 0) AS total_kg FROM bank_sampah_transaksi WHERE jenis_transaksi = "setor"');
    const [totalNilai] = await pool.query('SELECT COALESCE(SUM(total_rp), 0) AS total_rp FROM bank_sampah_transaksi WHERE jenis_transaksi = "setor"');
    const [totalTransaksi] = await pool.query('SELECT COUNT(*) AS total FROM bank_sampah_transaksi');

    // Per kategori
    const [perKategori] = await pool.query(`
      SELECT k.nama_kategori, k.icon, k.warna, 
             COALESCE(SUM(t.berat_kg), 0) AS total_kg, 
             COALESCE(SUM(t.total_rp), 0) AS total_rp,
             COUNT(t.id) AS jumlah_transaksi
      FROM bank_sampah_kategori k
      LEFT JOIN bank_sampah_transaksi t ON k.id = t.kategori_id AND t.jenis_transaksi = 'setor'
      GROUP BY k.id, k.nama_kategori, k.icon, k.warna
      ORDER BY total_kg DESC
    `);

    // Per bulan (6 bulan terakhir)
    const [perBulan] = await pool.query(`
      SELECT DATE_FORMAT(tanggal, '%Y-%m') AS bulan,
             COALESCE(SUM(berat_kg), 0) AS total_kg,
             COALESCE(SUM(total_rp), 0) AS total_rp,
             COUNT(*) AS jumlah_transaksi
      FROM bank_sampah_transaksi
      WHERE tanggal >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH) AND jenis_transaksi = 'setor'
      GROUP BY DATE_FORMAT(tanggal, '%Y-%m')
      ORDER BY bulan ASC
    `);

    // Top 5 nasabah
    const [topNasabah] = await pool.query(`
      SELECT n.nama, n.saldo_kg, n.saldo_rp, n.alamat
      FROM bank_sampah_nasabah n
      WHERE n.status = 'Aktif'
      ORDER BY n.saldo_kg DESC
      LIMIT 5
    `);

    const isStaff = isStaffSession(req);
    const safeTopNasabah = isStaff
      ? topNasabah
      : topNasabah.map(n => ({
          nama: maskNameValue(n.nama),
          saldo_kg: n.saldo_kg,
          saldo_rp: null,
          alamat: 'Desa Gunungwangi'
        }));

    res.json({
      status: 'success',
      data: {
        total_nasabah: totalNasabah[0].total,
        total_sampah_kg: parseFloat(totalSampah[0].total_kg),
        total_nilai_rp: parseInt(totalNilai[0].total_rp),
        total_transaksi: totalTransaksi[0].total,
        per_kategori: perKategori,
        per_bulan: perBulan,
        top_nasabah: safeTopNasabah
      }
    });
  } catch (error) {
    console.error('Error fetching bank sampah stats:', error);
    res.status(500).json({ status: 'error', message: 'Gagal mengambil statistik bank sampah' });
  }
});

// GET - Daftar Nasabah
router.get('/bank-sampah/nasabah', async (req, res) => {
  try {
    const search = req.query.search || '';
    const isStaff = isStaffSession(req);
    let whereClause = 'WHERE 1=1';
    const params = [];
    if (search) {
      whereClause += ' AND (nama LIKE ? OR alamat LIKE ? OR no_hp LIKE ? OR rt LIKE ? OR rw LIKE ?)';
      params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
    }

    const [countResult] = await pool.query(`SELECT COUNT(*) AS total FROM bank_sampah_nasabah ${whereClause}`, params);
    const totalRows = countResult[0].total;

    const isPaginated = req.query.page !== undefined;
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
    const offset = (page - 1) * limit;
    const totalPages = Math.ceil(totalRows / limit);

    let query = `SELECT * FROM bank_sampah_nasabah ${whereClause} ORDER BY nama ASC`;
    let queryParams = [...params];

    if (isPaginated) {
      query += ` LIMIT ? OFFSET ?`;
      queryParams.push(limit, offset);
    }

    const [rows] = await pool.query(query, queryParams);
    const formatted = rows.map(r => {
      const tgl = r.tanggal_daftar ? new Date(r.tanggal_daftar).toISOString().split('T')[0] : null;
      if (isStaff) {
        return { ...r, saldo_kg: parseFloat(r.saldo_kg), tanggal_daftar: tgl };
      }
      return {
        id: r.id,
        nama: maskNameValue(r.nama),
        alamat: '[Terbatas]',
        rt: r.rt || '-',
        rw: r.rw || '-',
        no_hp: '[Terbatas]',
        saldo_kg: parseFloat(r.saldo_kg),
        saldo_rp: null,
        status: r.status,
        tanggal_daftar: tgl
      };
    });

    res.json({
      status: 'success',
      data: formatted,
      pagination: {
        current_page: page,
        total_pages: totalPages,
        total_rows: totalRows,
        per_page: limit,
        showing_from: totalRows > 0 ? (isPaginated ? offset + 1 : 1) : 0,
        showing_to: isPaginated ? Math.min(offset + limit, totalRows) : totalRows
      }
    });
  } catch (error) {
    console.error('Error fetching nasabah:', error);
    res.status(500).json({ status: 'error', message: 'Gagal mengambil daftar nasabah' });
  }
});

// POST - Daftar Nasabah Baru
router.post('/bank-sampah/nasabah', requireOperatorOrAdmin, async (req, res) => {
  const { nama, alamat, rt, rw, no_hp } = req.body;
  if (!nama) return res.status(400).json({ status: 'error', message: 'Nama nasabah wajib diisi.' });
  try {
    const today = new Date().toISOString().split('T')[0];
    const [result] = await pool.query(
      'INSERT INTO bank_sampah_nasabah (nama, alamat, rt, rw, no_hp, tanggal_daftar) VALUES (?, ?, ?, ?, ?, ?)',
      [nama, alamat || '', rt || '', rw || '', no_hp || '', today]
    );
    res.json({ status: 'success', message: 'Nasabah berhasil didaftarkan!', data: { id: result.insertId } });
  } catch (error) {
    console.error('Error adding nasabah:', error);
    res.status(500).json({ status: 'error', message: 'Gagal mendaftarkan nasabah' });
  }
});

// GET - Daftar Kategori Sampah
router.get('/bank-sampah/kategori', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM bank_sampah_kategori ORDER BY nama_kategori ASC');
    res.json({ status: 'success', data: rows });
  } catch (error) {
    console.error('Error fetching kategori:', error);
    res.status(500).json({ status: 'error', message: 'Gagal mengambil daftar kategori' });
  }
});

// POST - Tambah Kategori (Admin Only)
router.post('/bank-sampah/kategori', requireAdmin, async (req, res) => {
  const { nama_kategori, satuan, harga_per_kg, deskripsi, icon, warna } = req.body;
  if (!nama_kategori || !harga_per_kg) return res.status(400).json({ status: 'error', message: 'Nama kategori dan harga wajib diisi.' });
  try {
    const [result] = await pool.query(
      'INSERT INTO bank_sampah_kategori (nama_kategori, satuan, harga_per_kg, deskripsi, icon, warna) VALUES (?, ?, ?, ?, ?, ?)',
      [nama_kategori, satuan || 'kg', harga_per_kg, deskripsi || '', icon || 'ti-recycle', warna || '#10b981']
    );
    res.json({ status: 'success', message: 'Kategori berhasil ditambahkan!', data: { id: result.insertId } });
  } catch (error) {
    console.error('Error adding kategori:', error);
    res.status(500).json({ status: 'error', message: 'Gagal menambahkan kategori' });
  }
});

// POST - Catat Transaksi Setor/Tarik
router.post('/bank-sampah/transaksi', requireOperatorOrAdmin, async (req, res) => {
  const { nasabah_id, kategori_id, jenis_transaksi, berat_kg, catatan } = req.body;
  if (!nasabah_id || !kategori_id || !berat_kg) return res.status(400).json({ status: 'error', message: 'Nasabah, kategori, dan berat wajib diisi.' });

  const jenis = jenis_transaksi || 'setor';
  const berat = parseFloat(berat_kg);
  if (isNaN(berat) || berat <= 0) return res.status(400).json({ status: 'error', message: 'Berat harus angka positif.' });

  try {
    // Get harga per kg dari kategori
    const [kat] = await pool.query('SELECT harga_per_kg FROM bank_sampah_kategori WHERE id = ?', [kategori_id]);
    if (kat.length === 0) return res.status(404).json({ status: 'error', message: 'Kategori tidak ditemukan.' });

    const harga = kat[0].harga_per_kg;
    const totalRp = Math.round(berat * harga);
    const today = new Date().toISOString().split('T')[0];

    // Insert transaksi
    const petugasNama = (req.session && req.session.user && req.session.user.nama) ? req.session.user.nama : 'Admin';
    const [result] = await pool.query(
      'INSERT INTO bank_sampah_transaksi (nasabah_id, kategori_id, jenis_transaksi, berat_kg, total_rp, catatan, tanggal, petugas) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [nasabah_id, kategori_id, jenis, berat, totalRp, catatan || '', today, petugasNama]
    );

    // Update saldo nasabah
    if (jenis === 'setor') {
      await pool.query('UPDATE bank_sampah_nasabah SET saldo_kg = saldo_kg + ?, saldo_rp = saldo_rp + ? WHERE id = ?', [berat, totalRp, nasabah_id]);
    } else {
      await pool.query('UPDATE bank_sampah_nasabah SET saldo_kg = GREATEST(saldo_kg - ?, 0), saldo_rp = GREATEST(saldo_rp - ?, 0) WHERE id = ?', [berat, totalRp, nasabah_id]);
    }

    res.json({
      status: 'success',
      message: `Transaksi ${jenis} berhasil dicatat!`,
      data: { id: result.insertId, berat_kg: berat, total_rp: totalRp }
    });
  } catch (error) {
    console.error('Error adding transaksi:', error);
    res.status(500).json({ status: 'error', message: 'Gagal mencatat transaksi' });
  }
});

// GET - Riwayat Transaksi
router.get('/bank-sampah/transaksi', async (req, res) => {
  try {
    const nasabahId = req.query.nasabah_id || '';
    const limit = parseInt(req.query.limit) || 50;
    const isStaff = isStaffSession(req);

    let whereClause = 'WHERE 1=1';
    const params = [];
    if (nasabahId) { whereClause += ' AND t.nasabah_id = ?'; params.push(nasabahId); }

    const [rows] = await pool.query(`
      SELECT t.*, n.nama AS nasabah_nama, k.nama_kategori, k.icon, k.warna
      FROM bank_sampah_transaksi t
      JOIN bank_sampah_nasabah n ON t.nasabah_id = n.id
      JOIN bank_sampah_kategori k ON t.kategori_id = k.id
      ${whereClause}
      ORDER BY t.tanggal DESC, t.id DESC
      LIMIT ?
    `, [...params, limit]);

    const formatted = rows.map(r => {
      const base = {
        ...r,
        berat_kg: parseFloat(r.berat_kg),
        tanggal: r.tanggal ? new Date(r.tanggal).toISOString().split('T')[0] : null
      };
      if (!isStaff) {
        base.nasabah_nama = maskNameValue(r.nasabah_nama);
        base.catatan = '';
        base.petugas = 'Petugas';
      }
      return base;
    });

    res.json({ status: 'success', data: formatted });
  } catch (error) {
    console.error('Error fetching transaksi:', error);
    res.status(500).json({ status: 'error', message: 'Gagal mengambil riwayat transaksi' });
  }
});

// GET - Daftar Permintaan Jemput Sampah
router.get('/bank-sampah/jemput', async (req, res) => {
  try {
    await ensureExtraTables();
    const isStaff = isStaffSession(req);
    const [rows] = await pool.query('SELECT * FROM bank_sampah_jemput ORDER BY created_at DESC LIMIT 50');
    const formatted = rows.map(r => {
      const tgl = r.tanggal ? new Date(r.tanggal).toISOString().split('T')[0] : null;
      if (isStaff) {
        return { ...r, perkiraan_kg: parseFloat(r.perkiraan_kg || 0), tanggal: tgl };
      }
      return {
        id: r.id,
        kode_jemput: r.kode_jemput,
        nama_warga: maskNameValue(r.nama_warga),
        alamat: `RT ${r.rt || '-'} / RW ${r.rw || '-'}`,
        rt: r.rt || '-',
        rw: r.rw || '-',
        no_hp: '[Terbatas]',
        jenis_sampah: r.jenis_sampah,
        perkiraan_kg: parseFloat(r.perkiraan_kg || 0),
        jadwal_pilihan: r.jadwal_pilihan,
        catatan: '',
        status: r.status,
        tanggal: tgl
      };
    });
    res.json({ status: 'success', data: formatted });
  } catch (err) {
    console.error('Error fetching jemput sampah:', err);
    res.status(500).json({ status: 'error', message: 'Gagal mengambil data penjemputan sampah.' });
  }
});

// POST - Ajukan Permintaan Jemput Sampah (Publik / Warga)
router.post('/bank-sampah/jemput', async (req, res) => {
  const { nama_warga, alamat, rt, rw, no_hp, jenis_sampah, perkiraan_kg, jadwal_pilihan, catatan } = req.body;
  if (!nama_warga || !alamat || !jenis_sampah) {
    return res.status(400).json({ status: 'error', message: 'Nama warga, alamat/blok, dan jenis sampah wajib diisi.' });
  }
  try {
    await ensureExtraTables();
    const today = new Date().toISOString().split('T')[0];
    const [[cnt]] = await pool.query('SELECT COUNT(*) AS c FROM bank_sampah_jemput');
    const kode = `JMP-${String((cnt.c || 0) + 1).padStart(3, '0')}`;
    const kg = Math.max(0.5, Math.min(500, parseFloat(perkiraan_kg) || 1));
    const [result] = await pool.query(
      `INSERT INTO bank_sampah_jemput (kode_jemput, nama_warga, alamat, rt, rw, no_hp, jenis_sampah, perkiraan_kg, jadwal_pilihan, catatan, status, tanggal)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Menunggu', ?)`,
      [
        kode,
        String(nama_warga).trim(),
        String(alamat).trim(),
        String(rt || '-').trim(),
        String(rw || '-').trim(),
        String(no_hp || '').trim(),
        String(jenis_sampah).trim(),
        kg,
        String(jadwal_pilihan || 'Pagi (08:00 - 11:00 WIB)').trim(),
        String(catatan || '').trim(),
        today
      ]
    );
    res.json({
      status: 'success',
      message: `Permintaan jemput sampah berhasil diajukan! Kode: ${kode}`,
      data: { id: result.insertId, kode_jemput: kode }
    });
  } catch (err) {
    console.error('Error adding jemput sampah:', err);
    res.status(500).json({ status: 'error', message: 'Gagal mengajukan penjemputan sampah.' });
  }
});

// PUT - Update Status Penjemputan (Operator/Admin)
router.put('/bank-sampah/jemput/:id', requireOperatorOrAdmin, async (req, res) => {
  const { status } = req.body;
  const allowed = ['Menunggu', 'Dijadwalkan', 'Selesai', 'Dibatalkan'];
  if (!allowed.includes(status)) {
    return res.status(400).json({ status: 'error', message: 'Status tidak valid.' });
  }
  try {
    await ensureExtraTables();
    const [result] = await pool.query('UPDATE bank_sampah_jemput SET status = ? WHERE id = ?', [status, req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Data penjemputan tidak ditemukan.' });
    res.json({ status: 'success', message: `Status penjemputan diubah menjadi ${status}.` });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal memperbarui status penjemputan.' });
  }
});

// DELETE - Hapus Permintaan Penjemputan (Admin)
router.delete('/bank-sampah/jemput/:id', requireAdmin, async (req, res) => {
  try {
    await ensureExtraTables();
    const [result] = await pool.query('DELETE FROM bank_sampah_jemput WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Data tidak ditemukan.' });
    res.json({ status: 'success', message: 'Permintaan penjemputan berhasil dihapus.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menghapus permintaan.' });
  }
});

// GET - Data UMKM Lapak
router.get('/lapak', async (req, res) => {
  try {
    const isStaff = isStaffSession(req);
    const [rows] = await pool.query('SELECT * FROM umkm_lapak ORDER BY nama_pemilik ASC');
    const safeRows = isStaff
      ? rows
      : rows.map(r => ({
          ...r,
          nik: r.nik ? maskNikValue(r.nik) : null
        }));
    res.json({ status: 'success', data: safeRows });
  } catch (error) {
    console.error('Error fetching UMKM lapak:', error);
    res.status(500).json({ status: 'error', message: 'Gagal mengambil data UMKM' });
  }
});

// =====================================================
// API Bantuan Sosial (Bansos)
// =====================================================

// GET - Daftar Program Bansos
router.get('/bansos/programs', async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT p.*, 
             COUNT(b.id) AS total_penerima,
             SUM(CASE WHEN b.status_penyaluran = 'Sudah Disalurkan' THEN 1 ELSE 0 END) AS sudah_disalurkan
      FROM bansos_program p
      LEFT JOIN bansos_penerima b ON p.id = b.program_id
      GROUP BY p.id
      ORDER BY p.id
    `);
    res.json({ status: 'success', data: rows });
  } catch (error) {
    console.error('Error fetching bansos programs:', error);
    res.status(500).json({ status: 'error', message: 'Gagal mengambil data program bansos' });
  }
});

// GET - Statistik Bansos
router.get('/bansos/stats', async (req, res) => {
  try {
    // Total penerima unik (by NIK)
    const [totalUnik] = await pool.query('SELECT COUNT(DISTINCT nik) AS total FROM bansos_penerima');
    
    // Total penerima per program
    const [perProgram] = await pool.query(`
      SELECT p.singkatan, p.nama_program, p.warna, p.icon,
             COUNT(b.id) AS total_penerima,
             SUM(CASE WHEN b.status_penyaluran = 'Sudah Disalurkan' THEN 1 ELSE 0 END) AS sudah_disalurkan,
             SUM(CASE WHEN b.status_penyaluran = 'Belum Disalurkan' THEN 1 ELSE 0 END) AS belum_disalurkan
      FROM bansos_program p
      LEFT JOIN bansos_penerima b ON p.id = b.program_id
      GROUP BY p.id, p.singkatan, p.nama_program, p.warna, p.icon
      ORDER BY total_penerima DESC
    `);

    // Total seluruh record penyaluran
    const [totalAll] = await pool.query('SELECT COUNT(*) AS total FROM bansos_penerima');
    const [totalSalur] = await pool.query("SELECT COUNT(*) AS total FROM bansos_penerima WHERE status_penyaluran = 'Sudah Disalurkan'");

    // Distribusi per RW
    const [perRW] = await pool.query(`
      SELECT rw, COUNT(DISTINCT nik) AS total_penerima
      FROM bansos_penerima
      WHERE rw != '' AND rw IS NOT NULL
      GROUP BY rw
      ORDER BY rw
    `);

    res.json({
      status: 'success',
      data: {
        total_penerima_unik: totalUnik[0].total,
        total_penyaluran: totalAll[0].total,
        total_sudah_disalurkan: totalSalur[0].total,
        persen_penyaluran: totalAll[0].total > 0 
          ? Math.round((totalSalur[0].total / totalAll[0].total) * 100) 
          : 0,
        per_program: perProgram,
        per_rw: perRW
      }
    });
  } catch (error) {
    console.error('Error fetching bansos stats:', error);
    res.status(500).json({ status: 'error', message: 'Gagal mengambil statistik bansos' });
  }
});

// GET - Cek Penerima Bansos by NIK
router.get('/bansos/cek', async (req, res) => {
  const { nik } = req.query;
  if (!nik || nik.length < 10) {
    return res.status(400).json({ status: 'error', message: 'NIK harus minimal 10 digit.' });
  }

  try {
    const [rows] = await pool.query(`
      SELECT b.*, p.nama_program, p.singkatan, p.besaran, p.periode AS periode_program, 
             p.sumber_dana, p.icon, p.warna, p.status AS status_program
      FROM bansos_penerima b
      JOIN bansos_program p ON b.program_id = p.id
      WHERE b.nik = ?
      ORDER BY p.id
    `, [nik]);

    if (rows.length === 0) {
      return res.json({ 
        status: 'not_found', 
        message: 'NIK tidak terdaftar sebagai penerima bantuan sosial di Desa Gunungwangi.',
        nik: nik 
      });
    }

    // Format tanggal
    const formatted = rows.map(r => ({
      ...r,
      tanggal_penyaluran: r.tanggal_penyaluran 
        ? new Date(r.tanggal_penyaluran).toISOString().split('T')[0] 
        : null
    }));

    // Mask NIK for privacy (show only first 6 + last 4)
    const maskedNik = nik.substring(0, 6) + '******' + nik.substring(nik.length - 4);

    res.json({ 
      status: 'success', 
      data: {
        nik: maskedNik,
        nama: formatted[0].nama,
        alamat: formatted[0].alamat,
        rt: formatted[0].rt,
        rw: formatted[0].rw,
        total_program: formatted.length,
        programs: formatted
      }
    });
  } catch (error) {
    console.error('Error cek bansos:', error);
    res.status(500).json({ status: 'error', message: 'Gagal mengecek data bansos' });
  }
});

// GET - Daftar Penerima Bansos (Admin/Operator)
router.get('/bansos/penerima', requireOperatorOrAdmin, async (req, res) => {
  try {
    const programId = req.query.program_id || '';
    const search = req.query.search || '';
    
    let whereClause = 'WHERE 1=1';
    const params = [];
    
    if (programId) { whereClause += ' AND b.program_id = ?'; params.push(programId); }
    if (search) { whereClause += ' AND (b.nama LIKE ? OR b.nik LIKE ?)'; params.push(`%${search}%`, `%${search}%`); }

    const [rows] = await pool.query(`
      SELECT b.*, p.singkatan, p.nama_program
      FROM bansos_penerima b
      JOIN bansos_program p ON b.program_id = p.id
      ${whereClause}
      ORDER BY b.nama ASC
    `, params);

    const formatted = rows.map(r => ({
      ...r,
      tanggal_penyaluran: r.tanggal_penyaluran ? new Date(r.tanggal_penyaluran).toISOString().split('T')[0] : null
    }));

    res.json({ status: 'success', data: formatted });
  } catch (error) {
    console.error('Error fetching bansos penerima:', error);
    res.status(500).json({ status: 'error', message: 'Gagal mengambil data penerima' });
  }
});

// POST - Tambah Penerima Bansos (Admin)
router.post('/bansos/penerima', requireAdmin, async (req, res) => {
  const { program_id, nik, nama, alamat, rt, rw, status_penyaluran, tanggal_penyaluran, periode } = req.body;
  if (!program_id || !nik || !nama) {
    return res.status(400).json({ status: 'error', message: 'Program, NIK, dan Nama wajib diisi.' });
  }
  try {
    const [result] = await pool.query(
      `INSERT INTO bansos_penerima (program_id, nik, nama, alamat, rt, rw, status_penyaluran, tanggal_penyaluran, tahun_anggaran, periode) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [program_id, nik, nama, alamat || '', rt || '', rw || '', status_penyaluran || 'Belum Disalurkan', tanggal_penyaluran || null, 2026, periode || '']
    );
    res.json({ status: 'success', message: 'Penerima bansos berhasil ditambahkan.', data: { id: result.insertId } });
  } catch (error) {
    console.error('Error adding bansos penerima:', error);
    res.status(500).json({ status: 'error', message: 'Gagal menambahkan penerima' });
  }
});

// PUT - Update Status Penyaluran (Admin)
router.put('/bansos/penerima/:id', requireAdmin, async (req, res) => {
  try {
    const { status_penyaluran, tanggal_penyaluran } = req.body;
    const updates = [];
    const params = [];
    if (status_penyaluran) { updates.push('status_penyaluran = ?'); params.push(status_penyaluran); }
    if (tanggal_penyaluran) { updates.push('tanggal_penyaluran = ?'); params.push(tanggal_penyaluran); }
    
    if (updates.length === 0) return res.status(400).json({ status: 'error', message: 'Tidak ada data yang diubah.' });
    
    params.push(req.params.id);
    const [result] = await pool.query(`UPDATE bansos_penerima SET ${updates.join(', ')} WHERE id = ?`, params);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Data tidak ditemukan.' });
    
    res.json({ status: 'success', message: 'Status penyaluran berhasil diperbarui.' });
  } catch (error) {
    console.error('Error updating bansos:', error);
    res.status(500).json({ status: 'error', message: 'Gagal memperbarui data' });
  }
});

// DELETE - Hapus Penerima (Admin)
router.delete('/bansos/penerima/:id', requireAdmin, async (req, res) => {
  try {
    const [result] = await pool.query('DELETE FROM bansos_penerima WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Data tidak ditemukan.' });
    res.json({ status: 'success', message: 'Data penerima berhasil dihapus.' });
  } catch (error) {
    console.error('Error deleting bansos penerima:', error);
    res.status(500).json({ status: 'error', message: 'Gagal menghapus data' });
  }
});

// =====================================================
// API Musyawarah Desa (Musdes) Online
// =====================================================

// GET - Daftar Topik Musyawarah
router.get('/musdes', async (req, res) => {
  try {
    const kategori = req.query.kategori || '';
    const status = req.query.status || '';
    const search = req.query.search || '';

    let whereClause = 'WHERE 1=1';
    const params = [];
    if (kategori) { whereClause += ' AND t.kategori = ?'; params.push(kategori); }
    if (status) { whereClause += ' AND t.status = ?'; params.push(status); }
    if (search) { whereClause += ' AND (t.judul LIKE ? OR t.deskripsi LIKE ?)'; params.push(`%${search}%`, `%${search}%`); }

    const [rows] = await pool.query(`
      SELECT t.*, 
             COUNT(DISTINCT k.id) AS total_komentar,
             COUNT(DISTINCT p.id) AS total_polling
      FROM musdes_topik t
      LEFT JOIN musdes_komentar k ON t.id = k.topik_id
      LEFT JOIN musdes_polling p ON t.id = p.topik_id
      ${whereClause}
      GROUP BY t.id
      ORDER BY t.created_at DESC
    `, params);

    const formatted = rows.map(r => ({
      ...r,
      created_at: r.created_at ? new Date(r.created_at).toISOString() : null,
      updated_at: r.updated_at ? new Date(r.updated_at).toISOString() : null
    }));

    res.json({ status: 'success', data: formatted });
  } catch (error) {
    console.error('Error fetching musdes:', error);
    res.status(500).json({ status: 'error', message: 'Gagal mengambil data musyawarah' });
  }
});

// GET - Statistik Musdes
router.get('/musdes/stats', async (req, res) => {
  try {
    const [totalTopik] = await pool.query('SELECT COUNT(*) AS total FROM musdes_topik');
    const [topikAktif] = await pool.query("SELECT COUNT(*) AS total FROM musdes_topik WHERE status = 'Aktif'");
    const [totalKomentar] = await pool.query('SELECT COUNT(*) AS total FROM musdes_komentar');
    const [totalPolling] = await pool.query('SELECT COUNT(*) AS total FROM musdes_polling');
    const [pollingAktif] = await pool.query("SELECT COUNT(*) AS total FROM musdes_polling WHERE deadline IS NULL OR deadline > NOW()");
    const [totalVotes] = await pool.query('SELECT COUNT(*) AS total FROM musdes_votes');
    const [partisipanUnik] = await pool.query('SELECT COUNT(DISTINCT username) AS total FROM musdes_votes');

    res.json({
      status: 'success',
      data: {
        total_topik: totalTopik[0].total,
        topik_aktif: topikAktif[0].total,
        total_komentar: totalKomentar[0].total,
        total_polling: totalPolling[0].total,
        polling_aktif: pollingAktif[0].total,
        total_votes: totalVotes[0].total,
        partisipan_unik: partisipanUnik[0].total
      }
    });
  } catch (error) {
    console.error('Error fetching musdes stats:', error);
    res.status(500).json({ status: 'error', message: 'Gagal mengambil statistik musyawarah' });
  }
});

// GET - Detail Topik + Komentar + Polling
router.get('/musdes/:id', async (req, res) => {
  try {
    const [topikRows] = await pool.query('SELECT * FROM musdes_topik WHERE id = ?', [req.params.id]);
    if (topikRows.length === 0) return res.status(404).json({ status: 'error', message: 'Topik tidak ditemukan.' });

    const topik = topikRows[0];
    topik.created_at = topik.created_at ? new Date(topik.created_at).toISOString() : null;
    topik.updated_at = topik.updated_at ? new Date(topik.updated_at).toISOString() : null;

    // Get komentar (flat list, client handles nesting via parent_id)
    const [komentar] = await pool.query(
      'SELECT * FROM musdes_komentar WHERE topik_id = ? ORDER BY created_at ASC',
      [req.params.id]
    );
    topik.komentar = komentar.map(k => ({
      ...k,
      created_at: k.created_at ? new Date(k.created_at).toISOString() : null
    }));

    // Get polling(s)
    const [polling] = await pool.query(
      'SELECT * FROM musdes_polling WHERE topik_id = ? ORDER BY created_at DESC',
      [req.params.id]
    );

    // For each polling, get vote counts per option
    for (const p of polling) {
      try { p.opsi = JSON.parse(p.opsi); } catch(e) { p.opsi = []; }
      p.deadline = p.deadline ? new Date(p.deadline).toISOString() : null;

      const [votes] = await pool.query(
        'SELECT opsi_index, COUNT(*) AS jumlah FROM musdes_votes WHERE polling_id = ? GROUP BY opsi_index',
        [p.id]
      );
      p.vote_counts = {};
      votes.forEach(v => { p.vote_counts[v.opsi_index] = v.jumlah; });

      // Check if current user already voted
      if (req.session && req.session.user) {
        const [userVote] = await pool.query(
          'SELECT opsi_index FROM musdes_votes WHERE polling_id = ? AND username = ?',
          [p.id, req.session.user.username]
        );
        p.user_voted = userVote.length > 0 ? userVote[0].opsi_index : null;
      } else {
        p.user_voted = null;
      }
    }
    topik.polling = polling;

    res.json({ status: 'success', data: topik });
  } catch (error) {
    console.error('Error fetching musdes detail:', error);
    res.status(500).json({ status: 'error', message: 'Gagal mengambil detail musyawarah' });
  }
});

// POST - Buat Topik Baru (Admin/Operator)
router.post('/musdes', requireOperatorOrAdmin, async (req, res) => {
  const { judul, deskripsi, kategori, status: topikStatus } = req.body;
  if (!judul || !deskripsi) return res.status(400).json({ status: 'error', message: 'Judul dan deskripsi wajib diisi.' });

  try {
    const [result] = await pool.query(
      'INSERT INTO musdes_topik (judul, deskripsi, kategori, status, dibuat_oleh, role_pembuat) VALUES (?, ?, ?, ?, ?, ?)',
      [judul, deskripsi, kategori || 'Umum', topikStatus || 'Aktif', req.session.user.nama, req.session.user.role]
    );
    res.json({ status: 'success', message: 'Topik musyawarah berhasil dibuat!', data: { id: result.insertId } });
  } catch (error) {
    console.error('Error creating musdes:', error);
    res.status(500).json({ status: 'error', message: 'Gagal membuat topik musyawarah' });
  }
});

// PUT - Update Status Topik (Admin)
router.put('/musdes/:id', requireAdmin, async (req, res) => {
  try {
    const { status: newStatus, judul, deskripsi, kategori } = req.body;
    const updates = [];
    const params = [];
    if (newStatus) { updates.push('status = ?'); params.push(newStatus); }
    if (judul) { updates.push('judul = ?'); params.push(judul); }
    if (deskripsi) { updates.push('deskripsi = ?'); params.push(deskripsi); }
    if (kategori) { updates.push('kategori = ?'); params.push(kategori); }

    if (updates.length === 0) return res.status(400).json({ status: 'error', message: 'Tidak ada data yang diubah.' });

    params.push(req.params.id);
    const [result] = await pool.query(`UPDATE musdes_topik SET ${updates.join(', ')} WHERE id = ?`, params);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Topik tidak ditemukan.' });

    res.json({ status: 'success', message: 'Topik berhasil diperbarui.' });
  } catch (error) {
    console.error('Error updating musdes:', error);
    res.status(500).json({ status: 'error', message: 'Gagal memperbarui topik' });
  }
});

// DELETE - Hapus Topik (Admin)
router.delete('/musdes/:id', requireAdmin, async (req, res) => {
  try {
    const [result] = await pool.query('DELETE FROM musdes_topik WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Topik tidak ditemukan.' });
    res.json({ status: 'success', message: 'Topik musyawarah berhasil dihapus.' });
  } catch (error) {
    console.error('Error deleting musdes:', error);
    res.status(500).json({ status: 'error', message: 'Gagal menghapus topik' });
  }
});

// POST - Tambah Komentar (Login Required - Semua Role)
router.post('/musdes/:id/komentar', requireAuth, async (req, res) => {
  const { isi, parent_id } = req.body;
  if (!isi) return res.status(400).json({ status: 'error', message: 'Isi komentar wajib diisi.' });

  try {
    // Check topik exists and is active
    const [topik] = await pool.query('SELECT id, status FROM musdes_topik WHERE id = ?', [req.params.id]);
    if (topik.length === 0) return res.status(404).json({ status: 'error', message: 'Topik tidak ditemukan.' });
    if (topik[0].status === 'Ditutup') return res.status(400).json({ status: 'error', message: 'Topik sudah ditutup, tidak bisa menambah komentar.' });

    const [result] = await pool.query(
      'INSERT INTO musdes_komentar (topik_id, parent_id, nama, role_penulis, isi) VALUES (?, ?, ?, ?, ?)',
      [req.params.id, parent_id || null, req.session.user.nama, req.session.user.role, isi]
    );

    // Update komentar count
    await pool.query('UPDATE musdes_topik SET jumlah_komentar = jumlah_komentar + 1 WHERE id = ?', [req.params.id]);

    res.json({ status: 'success', message: 'Komentar berhasil ditambahkan!', data: { id: result.insertId } });
  } catch (error) {
    console.error('Error adding komentar:', error);
    res.status(500).json({ status: 'error', message: 'Gagal menambahkan komentar' });
  }
});

// POST - Buat Polling pada Topik (Admin/Operator)
router.post('/musdes/:id/polling', requireOperatorOrAdmin, async (req, res) => {
  const { judul, opsi, deadline } = req.body;
  if (!judul || !opsi || !Array.isArray(opsi) || opsi.length < 2) {
    return res.status(400).json({ status: 'error', message: 'Judul dan minimal 2 opsi wajib diisi.' });
  }

  try {
    // Check topik exists
    const [topik] = await pool.query('SELECT id FROM musdes_topik WHERE id = ?', [req.params.id]);
    if (topik.length === 0) return res.status(404).json({ status: 'error', message: 'Topik tidak ditemukan.' });

    const [result] = await pool.query(
      'INSERT INTO musdes_polling (topik_id, judul, opsi, deadline) VALUES (?, ?, ?, ?)',
      [req.params.id, judul, JSON.stringify(opsi), deadline || null]
    );

    res.json({ status: 'success', message: 'Polling berhasil dibuat!', data: { id: result.insertId } });
  } catch (error) {
    console.error('Error creating polling:', error);
    res.status(500).json({ status: 'error', message: 'Gagal membuat polling' });
  }
});

// POST - Vote pada Polling (Login Required)
router.post('/musdes/polling/:id/vote', requireAuth, async (req, res) => {
  const { opsi_index } = req.body;
  if (opsi_index === undefined || opsi_index === null) {
    return res.status(400).json({ status: 'error', message: 'Pilihan opsi wajib diisi.' });
  }

  try {
    // Check polling exists
    const [polling] = await pool.query('SELECT * FROM musdes_polling WHERE id = ?', [req.params.id]);
    if (polling.length === 0) return res.status(404).json({ status: 'error', message: 'Polling tidak ditemukan.' });

    const p = polling[0];
    let opsiArr;
    try { opsiArr = JSON.parse(p.opsi); } catch(e) { opsiArr = []; }

    // Validate opsi_index
    if (opsi_index < 0 || opsi_index >= opsiArr.length) {
      return res.status(400).json({ status: 'error', message: 'Pilihan opsi tidak valid.' });
    }

    // Check deadline
    if (p.deadline && new Date(p.deadline) < new Date()) {
      return res.status(400).json({ status: 'error', message: 'Polling sudah berakhir.' });
    }

    // Check if already voted
    const [existing] = await pool.query(
      'SELECT id FROM musdes_votes WHERE polling_id = ? AND username = ?',
      [req.params.id, req.session.user.username]
    );
    if (existing.length > 0) {
      return res.status(400).json({ status: 'error', message: 'Anda sudah memberikan suara pada polling ini.' });
    }

    // Insert vote
    await pool.query(
      'INSERT INTO musdes_votes (polling_id, username, opsi_index) VALUES (?, ?, ?)',
      [req.params.id, req.session.user.username, opsi_index]
    );

    // Update total votes
    await pool.query('UPDATE musdes_polling SET total_votes = total_votes + 1 WHERE id = ?', [req.params.id]);

    res.json({ status: 'success', message: 'Suara Anda berhasil dicatat!' });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ status: 'error', message: 'Anda sudah memberikan suara pada polling ini.' });
    }
    console.error('Error voting:', error);
    res.status(500).json({ status: 'error', message: 'Gagal mencatat suara' });
  }
});

// Sub-routers untuk Layanan Mandiri Warga, Manajemen Admin Terpadu & Keamanan Data
router.use(require('./warga'));
router.use(require('./admin_extra'));
router.use(require('./security'));

module.exports = router;
