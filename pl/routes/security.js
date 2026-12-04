/**
 * =====================================================
 * API Pusat Keamanan & Forensik Data — Desa Gunungwangi
 * - Ringkasan & Skor Kesehatan Keamanan (11 Pilar)
 * - Analitik Tren Aktivitas vs. Ancaman 7 Hari & Top Modul
 * - Rantai Hash Kriptografi Log Audit (SHA-256 Tamper-Evident)
 * - Arsip Pemulihan Data Terhapus + Inspeksi Detail Snapshot
 * - Backup JSON (SHA-256), Backup Terenkripsi (AES-256-GCM),
 *   Verifikator, & Pemulihan Selektif Tabel dari File Backup
 * - Manajemen Sesi Staf Aktif, Firewall IP Blocklist,
 *   Pembuka Kunci Akun Brute-Force, & Mode Kunci Darurat
 * =====================================================
 */
const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { pool } = require('../db');
const { requireAdmin } = require('../middleware/auth');
const { ensureExtraTables } = require('../db_migrations');
const {
  RESTORABLE_TABLES,
  GENESIS_AUDIT_HASH,
  computeAuditRowHash,
  getClientIp,
  invalidateSecurityCaches,
  setLockdownCache,
  markSessionRevokedInCache,
  isEmergencyLockdownActive,
  logAudit,
  waitForPendingSecurityWrites
} = require('../middleware/security');

const BACKUP_TABLES = [
  'siak_gunungwangi',
  'berita',
  'permohonan_surat',
  'pengaduan',
  'bansos_program',
  'bansos_penerima',
  'umkm_lapak',
  'bumdes_profil',
  'bumdes_pengurus',
  'bumdes_unit_usaha',
  'bumdes_dokumen',
  'agenda',
  'pembangunan',
  'apbdes_item',
  'apbdes_historis',
  'idm_data',
  'galeri',
  'produk_hukum',
  'info_publik',
  'arsip_desa',
  'permohonan_akses_arsip',
  'pengumuman_desa',
  'bank_sampah_nasabah',
  'bank_sampah_kategori',
  'bank_sampah_transaksi',
  'bank_sampah_jemput',
  'musdes_topik'
];

const THREAT_ACTIONS = [
  'LOGIN_FAIL',
  'ACCESS_DENIED',
  'ACCOUNT_LOCKED',
  'CSRF_BLOCKED',
  'IP_BLOCKED',
  'MALICIOUS_UPLOAD',
  'LOCKDOWN_BLOCKED'
];

function computeSha256(obj) {
  return crypto.createHash('sha256').update(JSON.stringify(obj)).digest('hex');
}

async function sealAndVerifyAuditChain() {
  await ensureExtraTables();
  await waitForPendingSecurityWrites();

  const [rows] = await pool.query('SELECT * FROM security_audit_log ORDER BY id ASC');
  let expectedPrev = GENESIS_AUDIT_HASH;
  let sealedLegacy = 0;

  for (const r of rows) {
    if (!r.row_hash) {
      const computed = computeAuditRowHash({ ...r, prev_hash: expectedPrev });
      await pool.query('UPDATE security_audit_log SET prev_hash = ?, row_hash = ? WHERE id = ?', [expectedPrev, computed, r.id]);
      r.prev_hash = expectedPrev;
      r.row_hash = computed;
      sealedLegacy++;
    } else {
      const recomputed = computeAuditRowHash(r);
      if (r.prev_hash !== expectedPrev || r.row_hash !== recomputed) {
        return {
          valid: false,
          total_checked: rows.length,
          sealed_legacy: sealedLegacy,
          broken_at_id: r.id,
          expected_prev: expectedPrev,
          actual_prev: r.prev_hash,
          head_hash: rows[rows.length - 1]?.row_hash || GENESIS_AUDIT_HASH
        };
      }
    }
    expectedPrev = r.row_hash;
  }

  return {
    valid: true,
    total_checked: rows.length,
    sealed_legacy: sealedLegacy,
    broken_at_id: null,
    genesis_hash: GENESIS_AUDIT_HASH,
    head_hash: expectedPrev
  };
}

async function buildBackupPayload(username) {
  await ensureExtraTables();
  const tablesData = {};
  const rowCounts = {};
  let totalRecords = 0;

  for (const tbl of BACKUP_TABLES) {
    try {
      const [rows] = await pool.query('SELECT * FROM ??', [tbl]);
      const sanitizedRows = tbl === 'siak_gunungwangi'
        ? rows.map(({ pin, ...rest }) => rest)
        : rows;
      tablesData[tbl] = sanitizedRows;
      rowCounts[tbl] = sanitizedRows.length;
      totalRecords += sanitizedRows.length;
    } catch (_) {}
  }

  const generatedAt = new Date().toISOString();
  const payload = {
    meta: {
      aplikasi: 'Sistem Informasi Desa Gunungwangi',
      versi_format: '1.0',
      dibuat_pada: generatedAt,
      dibuat_oleh: username,
      jumlah_tabel: Object.keys(tablesData).length,
      total_baris: totalRecords,
      catatan: 'Kredensial akun (password/PIN) dikecualikan demi keamanan.'
    },
    row_counts: rowCounts,
    tables: tablesData
  };
  const checksum = computeSha256(payload);
  return { payload, checksum, generatedAt, totalRecords, tableCount: Object.keys(tablesData).length };
}

function decryptBackupEnvelope(encryptedBackup, passphrase) {
  if (!encryptedBackup || encryptedBackup.format !== 'DESA-GW-ENC-V1') {
    throw new Error('Format file backup terenkripsi tidak dikenali (harus DESA-GW-ENC-V1).');
  }
  const salt = Buffer.from(encryptedBackup.salt_hex, 'hex');
  const iv = Buffer.from(encryptedBackup.iv_hex, 'hex');
  const authTag = Buffer.from(encryptedBackup.tag_hex, 'hex');
  const ciphertext = Buffer.from(encryptedBackup.ciphertext_b64, 'base64');

  const key = crypto.scryptSync(String(passphrase || ''), salt, 32, { N: 16384, r: 8, p: 1 });
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  const decryptedStr = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  return JSON.parse(decryptedStr);
}

// =====================================================
// 1. GET /api/security/overview — Kesehatan Keamanan (11 Pilar)
// =====================================================
router.get('/security/overview', requireAdmin, async (req, res) => {
  try {
    await ensureExtraTables();
    await waitForPendingSecurityWrites();

    const chainReport = await sealAndVerifyAuditChain();

    const [[auditTotal]] = await pool.query('SELECT COUNT(*) AS c FROM security_audit_log');
    const [[audit24h]] = await pool.query('SELECT COUNT(*) AS c FROM security_audit_log WHERE waktu >= NOW() - INTERVAL 1 DAY');
    const [[loginFail24h]] = await pool.query("SELECT COUNT(*) AS c FROM security_audit_log WHERE aksi = 'LOGIN_FAIL' AND waktu >= NOW() - INTERVAL 1 DAY");
    const [[threat24h]] = await pool.query(
      `SELECT COUNT(*) AS c FROM security_audit_log WHERE aksi IN (${THREAT_ACTIONS.map(() => '?').join(',')}) AND waktu >= NOW() - INTERVAL 1 DAY`,
      THREAT_ACTIONS
    );
    const [[trashActive]] = await pool.query('SELECT COUNT(*) AS c FROM deleted_records_backup WHERE restored_at IS NULL');
    const [[trashTotal]] = await pool.query('SELECT COUNT(*) AS c FROM deleted_records_backup');
    const [[activeSessions]] = await pool.query('SELECT COUNT(*) AS c FROM security_active_sessions WHERE revoked = 0 AND last_seen_at >= NOW() - INTERVAL 1 DAY');
    const [[blockedIps]] = await pool.query('SELECT COUNT(*) AS c FROM security_blocked_ips WHERE expires_at IS NULL OR expires_at > NOW()');
    const [[lockedAccounts]] = await pool.query('SELECT COUNT(*) AS c FROM security_account_locks WHERE locked_until > NOW()');
    const emergencyLockdown = await isEmergencyLockdownActive();

    const [lastBackupRows] = await pool.query(
      "SELECT waktu, actor_username, aksi, detail FROM security_audit_log WHERE aksi IN ('BACKUP', 'BACKUP_ENCRYPTED') ORDER BY id DESC LIMIT 1"
    );
    const lastBackup = lastBackupRows.length > 0 ? lastBackupRows[0] : null;

    let wargaTotal = 0;
    let wargaCustomPin = 0;
    try {
      const [[wt]] = await pool.query("SELECT COUNT(*) AS c FROM siak_gunungwangi WHERE `COL 1` NOT LIKE '%NIK%'");
      const [[wc]] = await pool.query("SELECT COUNT(*) AS c FROM siak_gunungwangi WHERE `COL 1` NOT LIKE '%NIK%' AND pin IS NOT NULL AND pin != ''");
      wargaTotal = wt.c || 0;
      wargaCustomPin = wc.c || 0;
    } catch (_) {}

    let adminUsesDefaultPwd = false;
    try {
      const [admRows] = await pool.query("SELECT password FROM users WHERE username = 'admin' LIMIT 1");
      if (admRows.length > 0 && admRows[0].password) {
        adminUsesDefaultPwd = await bcrypt.compare('admin123', admRows[0].password);
      }
    } catch (_) {}

    const hasCustomSessionSecret = Boolean(process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16);
    const hasRecentBackup = Boolean(lastBackup && (Date.now() - new Date(lastBackup.waktu).getTime()) < 7 * 24 * 60 * 60 * 1000);
    const lowLoginFails = (loginFail24h.c || 0) < 10;

    const checks = [
      {
        id: 'cookie_hardening',
        label: 'Proteksi Cookie Sesi, Anti Session-Fixation & Security Headers',
        status: 'ok',
        detail: 'HttpOnly, SameSite=Lax, regenerasi Session ID saat login, X-Frame-Options, Referrer-Policy, Permissions-Policy, dan Cache-Control no-store aktif.'
      },
      {
        id: 'csrf_cors',
        label: 'Proteksi CSRF Lintas-Situs (Origin + Sec-Fetch-Site) & CORS Terbatas',
        status: 'ok',
        detail: 'Permintaan mutasi lintas situs diblokir otomatis dan CORS dibatasi ke domain terpercaya.'
      },
      {
        id: 'rate_lockout',
        label: 'Anti Brute-Force: Rate Limiter, Lockout 5x Gagal & IP Blocklist',
        status: 'ok',
        detail: 'Akun otomatis terkunci 15 menit setelah 5x salah password; Admin dapat memblokir IP mencurigakan.'
      },
      {
        id: 'upload_magic',
        label: 'Validasi Magic-Byte Upload File (Anti Spoofing MIME)',
        status: 'ok',
        detail: 'Setiap upload gambar (JPG/PNG/WebP) dan dokumen PDF diperiksa tanda tangan biner aslinya.'
      },
      {
        id: 'double_confirm',
        label: 'Konfirmasi Berulang 2-Tahap & Arsip Pemulihan (Recycle Bin)',
        status: 'ok',
        detail: 'Seluruh aksi ubah/hapus dilindungi konfirmasi 2 tahap & snapshot pemulihan 1-klik.'
      },
      {
        id: 'nik_privacy',
        label: 'Masking Privasi NIK & Data Pribadi Publik (UU PDP)',
        status: 'ok',
        detail: 'NIK, No. KK, dan nama warga disamarkan otomatis pada endpoint publik non-staf.'
      },
      {
        id: 'audit_hash_chain',
        label: 'Rantai Hash Kriptografi Log Audit (SHA-256 Tamper-Evident)',
        status: chainReport.valid ? 'ok' : 'danger',
        detail: chainReport.valid
          ? `Seluruh ${chainReport.total_checked} entri audit terverifikasi utuh (Head: ${String(chainReport.head_hash).slice(0, 16)}...).`
          : `PERINGATAN: Rantai hash terputus/termodifikasi pada ID log #${chainReport.broken_at_id}!`
      },
      {
        id: 'admin_password',
        label: 'Kekuatan Password Akun Administrator Utama',
        status: adminUsesDefaultPwd ? 'warn' : 'ok',
        detail: adminUsesDefaultPwd
          ? 'Password akun admin masih standar bawaan. Disarankan segera diganti melalui menu Akun & PIN Warga.'
          : 'Password akun admin sudah diubah dari bawaan dan tersimpan terenkripsi (bcrypt).'
      },
      {
        id: 'session_secret',
        label: 'Kunci Enkripsi Sesi (.env SESSION_SECRET)',
        status: hasCustomSessionSecret ? 'ok' : 'warn',
        detail: hasCustomSessionSecret
          ? 'SESSION_SECRET khusus sudah dikonfigurasi di file lingkungan (.env).'
          : 'Disarankan menambahkan variabel SESSION_SECRET acak (>=16 karakter) di file .env untuk lingkungan produksi.'
      },
      {
        id: 'backup_freshness',
        label: 'Cadangan Database Terverifikasi (SHA-256 / AES-256-GCM)',
        status: hasRecentBackup ? 'ok' : 'warn',
        detail: lastBackup
          ? `Backup terakhir (${lastBackup.aksi}) pada ${new Date(lastBackup.waktu).toLocaleString('id-ID')} oleh ${lastBackup.actor_username}.`
          : 'Belum ada catatan unduhan backup database. Unduh backup terenkripsi secara berkala.'
      },
      {
        id: 'login_anomaly',
        label: 'Pemantauan Percobaan Login Gagal & Ancaman (24 Jam)',
        status: lowLoginFails ? 'ok' : 'danger',
        detail: `${loginFail24h.c || 0} gagal login dan ${threat24h.c || 0} total insiden keamanan dalam 24 jam terakhir.`
      }
    ];

    const okCount = checks.filter((c) => c.status === 'ok').length;
    const score = Math.round((okCount / checks.length) * 100);

    res.json({
      status: 'success',
      data: {
        score,
        pillars_ok: okCount,
        pillars_total: checks.length,
        emergency_lockdown: emergencyLockdown,
        current_ip: getClientIp(req),
        audit_total: auditTotal.c || 0,
        audit_24h: audit24h.c || 0,
        login_fail_24h: loginFail24h.c || 0,
        threat_24h: threat24h.c || 0,
        trash_active: trashActive.c || 0,
        trash_total: trashTotal.c || 0,
        active_sessions_count: activeSessions.c || 0,
        blocked_ips_count: blockedIps.c || 0,
        locked_accounts_count: lockedAccounts.c || 0,
        warga_total: wargaTotal,
        warga_custom_pin: wargaCustomPin,
        warga_default_pin: Math.max(0, wargaTotal - wargaCustomPin),
        chain: {
          valid: chainReport.valid,
          total_checked: chainReport.total_checked,
          head_hash: chainReport.head_hash,
          broken_at_id: chainReport.broken_at_id
        },
        last_backup: lastBackup ? {
          waktu: lastBackup.waktu,
          actor: lastBackup.actor_username,
          aksi: lastBackup.aksi,
          detail: lastBackup.detail
        } : null,
        checks
      }
    });
  } catch (err) {
    console.error('Error security overview:', err);
    res.status(500).json({ status: 'error', message: 'Gagal memuat ringkasan keamanan data.' });
  }
});

// =====================================================
// 2. GET /api/security/analytics — Tren 7 Hari & Distribusi Modul
// =====================================================
router.get('/security/analytics', requireAdmin, async (req, res) => {
  try {
    await ensureExtraTables();
    await waitForPendingSecurityWrites();

    const [dailyRows] = await pool.query(
      `SELECT DATE_FORMAT(waktu, '%Y-%m-%d') AS tgl,
              SUM(CASE WHEN aksi IN (${THREAT_ACTIONS.map(() => '?').join(',')}) THEN 1 ELSE 0 END) AS threats,
              SUM(CASE WHEN aksi NOT IN (${THREAT_ACTIONS.map(() => '?').join(',')}) THEN 1 ELSE 0 END) AS normals
       FROM security_audit_log
       WHERE waktu >= CURDATE() - INTERVAL 6 DAY
       GROUP BY DATE_FORMAT(waktu, '%Y-%m-%d')
       ORDER BY tgl ASC`,
      [...THREAT_ACTIONS, ...THREAT_ACTIONS]
    );

    const mapByDate = new Map(dailyRows.map((r) => [r.tgl, { normal: Number(r.normals || 0), threat: Number(r.threats || 0) }]));
    const timeline = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const label = new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: '2-digit', month: 'short' }).format(d);
      const val = mapByDate.get(iso) || { normal: 0, threat: 0 };
      timeline.push({ tanggal: iso, label, normal: val.normal, threat: val.threat, total: val.normal + val.threat });
    }

    const [modRows] = await pool.query(
      `SELECT modul, COUNT(*) AS jumlah
       FROM security_audit_log
       WHERE waktu >= NOW() - INTERVAL 7 DAY
       GROUP BY modul
       ORDER BY jumlah DESC
       LIMIT 6`
    );

    const [aksiRows] = await pool.query(
      `SELECT aksi, COUNT(*) AS jumlah
       FROM security_audit_log
       WHERE waktu >= NOW() - INTERVAL 7 DAY
       GROUP BY aksi
       ORDER BY jumlah DESC
       LIMIT 8`
    );

    res.json({
      status: 'success',
      data: {
        timeline,
        top_modules: modRows.map((m) => ({ modul: m.modul, jumlah: Number(m.jumlah || 0) })),
        by_aksi: aksiRows.map((a) => ({ aksi: a.aksi, jumlah: Number(a.jumlah || 0) }))
      }
    });
  } catch (err) {
    console.error('Error security analytics:', err);
    res.status(500).json({ status: 'error', message: 'Gagal memuat analitik keamanan.' });
  }
});

// =====================================================
// 3. POST /api/security/verify-audit-chain — Verifikasi Forensik Rantai Hash
// =====================================================
router.post('/security/verify-audit-chain', requireAdmin, async (req, res) => {
  try {
    const report = await sealAndVerifyAuditChain();
    await logAudit(req, {
      aksi: 'AUDIT_VERIFY',
      modul: 'Keamanan Data',
      target_id: String(report.head_hash || '').slice(0, 12),
      detail: report.valid
        ? `Verifikasi rantai hash SHA-256 lulus (${report.total_checked} log utuh)`
        : `PERINGATAN: Rantai hash rusak pada ID #${report.broken_at_id}`,
      status_code: 200
    });
    res.json({
      status: 'success',
      ...report,
      message: report.valid
        ? `Rantai Hash SHA-256 VALID: seluruh ${report.total_checked} log audit utuh dan belum pernah dimodifikasi.`
        : `PERINGATAN FORENSIK: Terdeteksi perubahan/pemutusan rantai hash pada entri audit ID #${report.broken_at_id}!`
    });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal memverifikasi rantai hash audit.' });
  }
});

// =====================================================
// 4. GET /api/security/audit — Log Audit Aktivitas
// =====================================================
router.get('/security/audit', requireAdmin, async (req, res) => {
  try {
    await ensureExtraTables();
    await waitForPendingSecurityWrites();

    const aksi = String(req.query.aksi || '').trim();
    const modul = String(req.query.modul || '').trim();
    const search = String(req.query.search || '').trim();
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 100, 10), 500);

    const where = [];
    const params = [];
    if (aksi) { where.push('aksi = ?'); params.push(aksi); }
    if (modul) { where.push('modul = ?'); params.push(modul); }
    if (search) {
      where.push('(actor_username LIKE ? OR actor_nama LIKE ? OR modul LIKE ? OR target_id LIKE ? OR detail LIKE ? OR ip_address LIKE ?)');
      const like = `%${search}%`;
      params.push(like, like, like, like, like, like);
    }

    const sql = `SELECT * FROM security_audit_log ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC LIMIT ?`;
    params.push(limit);

    const [rows] = await pool.query(sql, params);
    res.json({ status: 'success', data: rows });
  } catch (err) {
    console.error('Error security audit:', err);
    res.status(500).json({ status: 'error', message: 'Gagal memuat log audit keamanan.' });
  }
});

// =====================================================
// 5. Arsip Pemulihan Data Terhapus (Recycle Bin + Detail + Restore)
// =====================================================
router.get('/security/trash', requireAdmin, async (req, res) => {
  try {
    await ensureExtraTables();
    await waitForPendingSecurityWrites();

    const onlyActive = req.query.active === '1';
    const sql = `
      SELECT id, tabel, modul, record_id, ringkasan, deleted_by, deleted_role, deleted_at, restored_at, restored_by
      FROM deleted_records_backup
      ${onlyActive ? 'WHERE restored_at IS NULL' : ''}
      ORDER BY id DESC
      LIMIT 150
    `;
    const [rows] = await pool.query(sql);
    res.json({ status: 'success', data: rows });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal memuat arsip pemulihan data.' });
  }
});

router.get('/security/trash/:id', requireAdmin, async (req, res) => {
  try {
    await ensureExtraTables();
    const [rows] = await pool.query('SELECT * FROM deleted_records_backup WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ status: 'error', message: 'Snapshot tidak ditemukan.' });
    const snap = rows[0];
    let parsed = {};
    try { parsed = JSON.parse(snap.data_json || '{}'); } catch (_) {}
    // Jangan tampilkan hash pin warga jika ada
    if (parsed && Object.prototype.hasOwnProperty.call(parsed, 'pin')) {
      parsed.pin = parsed.pin ? '[Terenkripsi bcrypt]' : '[Default]';
    }
    res.json({
      status: 'success',
      data: {
        id: snap.id,
        tabel: snap.tabel,
        modul: snap.modul,
        record_id: snap.record_id,
        ringkasan: snap.ringkasan,
        deleted_by: snap.deleted_by,
        deleted_role: snap.deleted_role,
        deleted_at: snap.deleted_at,
        restored_at: snap.restored_at,
        restored_by: snap.restored_by,
        fields: parsed
      }
    });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal memuat detail snapshot.' });
  }
});

router.post('/security/trash/:id/restore', requireAdmin, async (req, res) => {
  try {
    await ensureExtraTables();
    const [rows] = await pool.query('SELECT * FROM deleted_records_backup WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ status: 'error', message: 'Snapshot data terhapus tidak ditemukan.' });
    const snap = rows[0];
    if (snap.restored_at) return res.status(400).json({ status: 'error', message: 'Data ini sudah pernah dipulihkan sebelumnya.' });

    if (!Object.prototype.hasOwnProperty.call(RESTORABLE_TABLES, snap.tabel)) {
      return res.status(400).json({ status: 'error', message: 'Tabel ini tidak diizinkan untuk pemulihan otomatis.' });
    }

    let recordData;
    try { recordData = JSON.parse(snap.data_json); } catch (_) {
      return res.status(400).json({ status: 'error', message: 'Format snapshot rusak dan tidak dapat dibaca.' });
    }

    const [descRows] = await pool.query('DESCRIBE ??', [snap.tabel]);
    const validColMap = new Map(descRows.map((c) => [c.Field, c.Type]));

    const cols = [];
    const vals = [];
    for (const [k, v] of Object.entries(recordData)) {
      if (!validColMap.has(k)) continue;
      cols.push(k);
      const colType = String(validColMap.get(k) || '').toLowerCase();
      if (v && typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(v)) {
        if (colType === 'date') vals.push(v.slice(0, 10));
        else if (colType.includes('timestamp') || colType.includes('datetime')) vals.push(v.slice(0, 19).replace('T', ' '));
        else vals.push(v);
      } else {
        vals.push(v);
      }
    }

    if (cols.length === 0) return res.status(400).json({ status: 'error', message: 'Tidak ada kolom valid untuk dipulihkan.' });

    const colSql = cols.map((c) => '`' + c.replace(/`/g, '') + '`').join(', ');
    const placeholders = cols.map(() => '?').join(', ');

    try {
      await pool.query(`INSERT INTO \`${snap.tabel}\` (${colSql}) VALUES (${placeholders})`, vals);
    } catch (insErr) {
      if (insErr.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({ status: 'error', message: 'Gagal memulihkan: data dengan ID/NIK yang sama sudah ada kembali di database.' });
      }
      throw insErr;
    }

    await pool.query('UPDATE deleted_records_backup SET restored_at = NOW(), restored_by = ? WHERE id = ?', [req.session.user.username, snap.id]);
    await logAudit(req, {
      aksi: 'RESTORE',
      modul: snap.modul,
      target_id: snap.record_id,
      detail: `Memulihkan data "${snap.ringkasan}" ke tabel ${snap.tabel}`,
      status_code: 200
    });

    res.json({ status: 'success', message: `Data "${snap.ringkasan}" berhasil dipulihkan ke ${snap.modul}!` });
  } catch (err) {
    console.error('Error restoring record:', err);
    res.status(500).json({ status: 'error', message: 'Gagal memulihkan data dari arsip.' });
  }
});

router.delete('/security/trash/:id', requireAdmin, async (req, res) => {
  try {
    await ensureExtraTables();
    const [result] = await pool.query('DELETE FROM deleted_records_backup WHERE id = ?', [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Arsip tidak ditemukan.' });
    res.json({ status: 'success', message: 'Snapshot berhasil dihapus permanen dari Arsip Pemulihan.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal menghapus snapshot.' });
  }
});

// =====================================================
// 6. Sesi Staf Aktif & Pencabutan Sesi (Session Revocation)
// =====================================================
router.get('/security/sessions', requireAdmin, async (req, res) => {
  try {
    await ensureExtraTables();
    const [rows] = await pool.query(
      'SELECT session_id, username, nama, role, ip_address, user_agent, login_at, last_seen_at FROM security_active_sessions WHERE revoked = 0 AND last_seen_at >= NOW() - INTERVAL 7 DAY ORDER BY last_seen_at DESC LIMIT 50'
    );
    const data = rows.map((r) => ({
      ...r,
      session_short: r.session_id.slice(0, 10) + '...',
      is_current: r.session_id === req.sessionID
    }));
    res.json({ status: 'success', data });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal memuat daftar sesi aktif.' });
  }
});

router.post('/security/sessions/revoke-others', requireAdmin, async (req, res) => {
  try {
    await ensureExtraTables();
    const [result] = await pool.query(
      'UPDATE security_active_sessions SET revoked = 1 WHERE session_id != ? AND revoked = 0',
      [req.sessionID]
    );
    invalidateSecurityCaches();
    await logAudit(req, {
      aksi: 'SESSION_REVOKE_ALL',
      modul: 'Keamanan Data',
      detail: `Mencabut paksa ${result.affectedRows} sesi staf aktif di perangkat lain`,
      status_code: 200
    });
    res.json({ status: 'success', message: `${result.affectedRows} sesi perangkat lain berhasil dicabut paksa.` });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal mencabut sesi lain.' });
  }
});

router.post('/security/sessions/:sid/revoke', requireAdmin, async (req, res) => {
  try {
    await ensureExtraTables();
    const sid = req.params.sid;
    if (sid === req.sessionID) {
      return res.status(400).json({ status: 'error', message: 'Tidak dapat mencabut sesi Anda sendiri. Gunakan tombol Keluar.' });
    }
    const [result] = await pool.query('UPDATE security_active_sessions SET revoked = 1 WHERE session_id = ?', [sid]);
    if (result.affectedRows === 0) return res.status(404).json({ status: 'error', message: 'Sesi tidak ditemukan.' });
    markSessionRevokedInCache(sid);
    await logAudit(req, {
      aksi: 'SESSION_REVOKE',
      modul: 'Keamanan Data',
      target_id: sid.slice(0, 12),
      detail: `Mencabut paksa sesi ${sid.slice(0, 12)}...`,
      status_code: 200
    });
    res.json({ status: 'success', message: 'Sesi berhasil dicabut paksa.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal mencabut sesi.' });
  }
});

// =====================================================
// 7. IP Blocklist & Pengelolaan Akun Terkunci (Lockout)
// =====================================================
router.get('/security/access-controls', requireAdmin, async (req, res) => {
  try {
    await ensureExtraTables();
    const [blockedIps] = await pool.query(
      'SELECT * FROM security_blocked_ips WHERE expires_at IS NULL OR expires_at > NOW() ORDER BY id DESC'
    );
    const [lockedAccounts] = await pool.query(
      'SELECT username, failed_attempts, locked_until, last_ip, updated_at FROM security_account_locks WHERE locked_until > NOW() ORDER BY locked_until DESC'
    );
    res.json({ status: 'success', data: { blocked_ips: blockedIps, locked_accounts: lockedAccounts, current_ip: getClientIp(req) } });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal memuat daftar blokir IP & akun terkunci.' });
  }
});

router.post('/security/blocked-ips', requireAdmin, async (req, res) => {
  const ip = String(req.body?.ip_address || '').trim().replace(/^::ffff:/, '');
  const alasan = String(req.body?.alasan || 'Aktivitas mencurigakan').trim().slice(0, 250);
  const hours = parseInt(req.body?.duration_hours, 10) || 0;

  if (!ip || ip.length > 64 || !/^[0-9a-fA-F:.]+$/.test(ip)) {
    return res.status(400).json({ status: 'error', message: 'Format alamat IP tidak valid.' });
  }
  const myIp = getClientIp(req);
  if (ip === '127.0.0.1' || ip === '::1' || ip === myIp) {
    return res.status(400).json({ status: 'error', message: 'Tidak dapat memblokir alamat IP lokal/perangkat Anda sendiri.' });
  }

  try {
    await ensureExtraTables();
    const expiresAt = hours > 0 ? new Date(Date.now() + hours * 3600 * 1000) : null;
    await pool.query(
      `INSERT INTO security_blocked_ips (ip_address, alasan, blocked_by, expires_at)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE alasan = VALUES(alasan), blocked_by = VALUES(blocked_by), expires_at = VALUES(expires_at)`,
      [ip, alasan, req.session.user.username, expiresAt]
    );
    invalidateSecurityCaches();
    await logAudit(req, {
      aksi: 'IP_BLOCK',
      modul: 'Keamanan Data',
      target_id: ip,
      detail: `Memblokir IP ${ip} (${alasan})${hours > 0 ? ` selama ${hours} jam` : ' permanen'}`,
      status_code: 200
    });
    res.json({ status: 'success', message: `Alamat IP ${ip} berhasil diblokir.` });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal memblokir alamat IP.' });
  }
});

router.delete('/security/blocked-ips/:id', requireAdmin, async (req, res) => {
  try {
    await ensureExtraTables();
    const [rows] = await pool.query('SELECT ip_address FROM security_blocked_ips WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ status: 'error', message: 'IP tidak ditemukan di daftar blokir.' });
    await pool.query('DELETE FROM security_blocked_ips WHERE id = ?', [req.params.id]);
    invalidateSecurityCaches();
    await logAudit(req, {
      aksi: 'IP_UNBLOCK',
      modul: 'Keamanan Data',
      target_id: rows[0].ip_address,
      detail: `Membuka blokir IP ${rows[0].ip_address}`,
      status_code: 200
    });
    res.json({ status: 'success', message: `Blokir untuk IP ${rows[0].ip_address} berhasil dibuka.` });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal membuka blokir IP.' });
  }
});

router.post('/security/unlock-account', requireAdmin, async (req, res) => {
  const username = String(req.body?.username || '').trim();
  if (!username) return res.status(400).json({ status: 'error', message: 'Username wajib diisi.' });
  try {
    await ensureExtraTables();
    await pool.query('DELETE FROM security_account_locks WHERE username = ?', [username]);
    await logAudit(req, {
      aksi: 'ACCOUNT_UNLOCK',
      modul: 'Autentikasi & Akun',
      target_id: username,
      detail: `Membuka kunci akun "${username}" secara manual`,
      status_code: 200
    });
    res.json({ status: 'success', message: `Kunci sementara untuk akun "${username}" berhasil dibuka.` });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal membuka kunci akun.' });
  }
});

// =====================================================
// 8. Mode Kunci Darurat (Emergency Read-Only Lockdown)
// =====================================================
router.post('/security/lockdown', requireAdmin, async (req, res) => {
  const enabled = Boolean(req.body && req.body.enabled);
  try {
    await ensureExtraTables();
    await pool.query(
      `INSERT INTO security_settings (setting_key, setting_value, updated_by)
       VALUES ('emergency_lockdown', ?, ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by)`,
      [enabled ? '1' : '0', req.session.user.username]
    );
    setLockdownCache(enabled);
    await logAudit(req, {
      aksi: enabled ? 'LOCKDOWN_ON' : 'LOCKDOWN_OFF',
      modul: 'Keamanan Data',
      detail: enabled
        ? 'Mengaktifkan Mode Kunci Darurat (seluruh mutasi data non-admin dibekukan)'
        : 'Menonaktifkan Mode Kunci Darurat (layanan kembali normal)',
      status_code: 200
    });
    res.json({
      status: 'success',
      emergency_lockdown: enabled,
      message: enabled
        ? 'Mode Kunci Darurat AKTIF — seluruh perubahan data dari Operator & publik dibekukan sementara.'
        : 'Mode Kunci Darurat DINONAKTIFKAN — sistem kembali beroperasi normal.'
    });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal mengubah status Mode Kunci Darurat.' });
  }
});

// =====================================================
// 9. Backup JSON (SHA-256), Terenkripsi (AES-256-GCM),
//    Verifikasi, & Pemulihan Selektif Tabel dari Backup
// =====================================================
router.get('/security/backup', requireAdmin, async (req, res) => {
  try {
    const { payload, checksum, generatedAt, totalRecords, tableCount } = await buildBackupPayload(req.session.user.username);
    const fullBackup = { ...payload, checksum_sha256: checksum };

    await logAudit(req, {
      aksi: 'BACKUP',
      modul: 'Keamanan Data',
      target_id: checksum.slice(0, 12),
      detail: `Backup JSON ${tableCount} tabel (${totalRecords} baris) · SHA-256: ${checksum.slice(0, 16)}...`,
      status_code: 200
    });

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="backup-desa-gunungwangi-${generatedAt.slice(0, 10)}.json"`);
    res.setHeader('X-Backup-Checksum', checksum);
    res.send(JSON.stringify(fullBackup, null, 2));
  } catch (err) {
    console.error('Error generating backup:', err);
    res.status(500).json({ status: 'error', message: 'Gagal membuat file backup database.' });
  }
});

router.post('/security/backup-encrypted', requireAdmin, async (req, res) => {
  const passphrase = String(req.body?.passphrase || '');
  if (passphrase.length < 8) {
    return res.status(400).json({ status: 'error', message: 'Kata sandi enkripsi backup minimal 8 karakter.' });
  }
  try {
    const { payload, checksum, generatedAt, totalRecords, tableCount } = await buildBackupPayload(req.session.user.username);
    const plaintext = JSON.stringify({ ...payload, checksum_sha256: checksum });

    const salt = crypto.randomBytes(16);
    const iv = crypto.randomBytes(12);
    const key = crypto.scryptSync(passphrase, salt, 32, { N: 16384, r: 8, p: 1 });
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();

    const envelope = {
      format: 'DESA-GW-ENC-V1',
      cipher: 'aes-256-gcm',
      kdf: 'scrypt-N16384-r8-p1',
      meta_public: {
        aplikasi: payload.meta.aplikasi,
        dibuat_pada: generatedAt,
        dibuat_oleh: req.session.user.username,
        jumlah_tabel: tableCount,
        total_baris: totalRecords
      },
      salt_hex: salt.toString('hex'),
      iv_hex: iv.toString('hex'),
      tag_hex: authTag.toString('hex'),
      ciphertext_b64: encrypted.toString('base64')
    };

    await logAudit(req, {
      aksi: 'BACKUP_ENCRYPTED',
      modul: 'Keamanan Data',
      target_id: checksum.slice(0, 12),
      detail: `Backup Terenkripsi AES-256-GCM ${tableCount} tabel (${totalRecords} baris) · SHA-256: ${checksum.slice(0, 16)}...`,
      status_code: 200
    });

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="backup-terenkripsi-desa-gunungwangi-${generatedAt.slice(0, 10)}.desa.enc.json"`);
    res.setHeader('X-Backup-Checksum', checksum);
    res.send(JSON.stringify(envelope, null, 2));
  } catch (err) {
    console.error('Error encrypted backup:', err);
    res.status(500).json({ status: 'error', message: 'Gagal membuat backup terenkripsi AES-256-GCM.' });
  }
});

router.post('/security/verify-backup', requireAdmin, async (req, res) => {
  try {
    const { meta, row_counts, tables, checksum_sha256 } = req.body || {};
    if (!meta || !tables || !checksum_sha256) {
      return res.status(400).json({ status: 'error', message: 'Struktur file backup tidak valid atau tidak memiliki checksum SHA-256.' });
    }
    const expected = computeSha256({ meta, row_counts, tables });
    const valid = expected === String(checksum_sha256).trim().toLowerCase();
    res.json({
      status: 'success',
      valid,
      computed_sha256: expected,
      declared_sha256: checksum_sha256,
      meta,
      row_counts,
      message: valid
        ? 'Integritas TERVERIFIKASI: File backup asli dan tidak mengalami modifikasi/kerusakan.'
        : 'PERINGATAN INTEGRITAS: Checksum SHA-256 tidak cocok! File backup mungkin telah diubah atau rusak.'
    });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Gagal memverifikasi integritas backup.' });
  }
});

router.post('/security/decrypt-backup', requireAdmin, async (req, res) => {
  const { encrypted_backup, passphrase } = req.body || {};
  if (!encrypted_backup || encrypted_backup.format !== 'DESA-GW-ENC-V1') {
    return res.status(400).json({ status: 'error', message: 'Format file backup terenkripsi tidak dikenali (harus DESA-GW-ENC-V1).' });
  }
  if (!passphrase) {
    return res.status(400).json({ status: 'error', message: 'Kata sandi dekripsi wajib diisi.' });
  }
  try {
    const inner = decryptBackupEnvelope(encrypted_backup, passphrase);
    const expectedHash = computeSha256({ meta: inner.meta, row_counts: inner.row_counts, tables: inner.tables });
    const valid = expectedHash === String(inner.checksum_sha256 || '').trim().toLowerCase();

    res.json({
      status: 'success',
      valid,
      checksum_sha256: expectedHash,
      meta: inner.meta,
      row_counts: inner.row_counts,
      message: valid
        ? 'Dekripsi AES-256-GCM & verifikasi SHA-256 BERHASIL! File backup terenkripsi asli dan utuh.'
        : 'Dekripsi berhasil namun checksum SHA-256 internal tidak cocok!'
    });
  } catch (err) {
    res.status(400).json({
      status: 'error',
      valid: false,
      message: 'Dekripsi gagal: kata sandi salah atau file backup terenkripsi telah dimodifikasi/rusak (GCM AuthTag tidak cocok).'
    });
  }
});

// Pemulihan Selektif Aman (INSERT IGNORE) dari File Backup JSON / AES-256-GCM
router.post('/security/restore-backup', requireAdmin, async (req, res) => {
  try {
    await ensureExtraTables();
    let backupObj = req.body?.backup_data || null;
    if (req.body?.encrypted_backup) {
      try {
        backupObj = decryptBackupEnvelope(req.body.encrypted_backup, req.body.passphrase);
      } catch (decErr) {
        return res.status(400).json({ status: 'error', message: 'Kata sandi backup terenkripsi salah atau file rusak.' });
      }
    }

    if (!backupObj || !backupObj.meta || !backupObj.tables || !backupObj.checksum_sha256) {
      return res.status(400).json({ status: 'error', message: 'Data backup tidak lengkap atau belum terverifikasi.' });
    }

    const expectedHash = computeSha256({
      meta: backupObj.meta,
      row_counts: backupObj.row_counts,
      tables: backupObj.tables
    });
    if (expectedHash !== String(backupObj.checksum_sha256).trim().toLowerCase()) {
      return res.status(400).json({ status: 'error', message: 'Pemulihan dibatalkan demi keamanan: Checksum SHA-256 file backup tidak cocok!' });
    }

    const requested = Array.isArray(req.body?.selected_tables) && req.body.selected_tables.length > 0
      ? req.body.selected_tables
      : Object.keys(backupObj.tables);

    // Filter ketat hanya tabel dalam whitelist BACKUP_TABLES
    const targetTables = requested.filter((t) => BACKUP_TABLES.includes(t) && Array.isArray(backupObj.tables[t]));
    if (targetTables.length === 0) {
      return res.status(400).json({ status: 'error', message: 'Tidak ada tabel valid yang dipilih untuk dipulihkan.' });
    }

    let restoredRows = 0;
    let skippedExisting = 0;

    for (const tbl of targetTables) {
      const rows = backupObj.tables[tbl];
      if (!rows || rows.length === 0) continue;

      const [descRows] = await pool.query('DESCRIBE ??', [tbl]);
      const validColMap = new Map(descRows.map((c) => [c.Field, c.Type]));

      for (const row of rows) {
        const cols = [];
        const vals = [];
        for (const [k, v] of Object.entries(row)) {
          if (!validColMap.has(k) || k === 'pin') continue;
          cols.push(k);
          const colType = String(validColMap.get(k) || '').toLowerCase();
          if (v && typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(v)) {
            if (colType === 'date') vals.push(v.slice(0, 10));
            else if (colType.includes('timestamp') || colType.includes('datetime')) vals.push(v.slice(0, 19).replace('T', ' '));
            else vals.push(v);
          } else {
            vals.push(v);
          }
        }
        if (cols.length === 0) continue;
        const colSql = cols.map((c) => '`' + c.replace(/`/g, '') + '`').join(', ');
        const placeholders = cols.map(() => '?').join(', ');
        const [ins] = await pool.query(`INSERT IGNORE INTO \`${tbl}\` (${colSql}) VALUES (${placeholders})`, vals);
        if (ins.affectedRows > 0) restoredRows += ins.affectedRows;
        else skippedExisting++;
      }
    }

    await logAudit(req, {
      aksi: 'RESTORE_BACKUP',
      modul: 'Keamanan Data',
      target_id: expectedHash.slice(0, 12),
      detail: `Memulihkan ${restoredRows} baris hilang pada ${targetTables.length} tabel (${skippedExisting} baris aktif dipertahankan)`,
      status_code: 200
    });

    res.json({
      status: 'success',
      restored_rows: restoredRows,
      skipped_existing: skippedExisting,
      tables_processed: targetTables.length,
      message: `Pemulihan aman selesai: ${restoredRows} baris hilang berhasil dipulihkan (${skippedExisting} data aktif yang sudah ada tetap terjaga).`
    });
  } catch (err) {
    console.error('Error restore-backup:', err);
    res.status(500).json({ status: 'error', message: 'Gagal memulihkan tabel dari file backup.' });
  }
});

module.exports = router;
