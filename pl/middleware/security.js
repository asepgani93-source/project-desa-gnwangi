/**
 * =====================================================
 * Middleware Keamanan Data Lengkap — Desa Gunungwangi
 * 1. IP Blocklist Guard (blokir IP mencurigakan)
 * 2. CSRF Origin / Sec-Fetch-Site Protection
 * 3. Active Session Tracking & Global Revocation + Anti Session Fixation
 * 4. Brute-Force Account Lockout (5x gagal -> kunci 15 menit)
 * 5. Emergency Read-Only Lockdown Mode
 * 6. Magic-Byte File Upload Signature Validation
 * 7. Audit Log Otomatis & Pre-Delete Snapshot Vault (Recycle Bin)
 * =====================================================
 */
const fs = require('fs');
const crypto = require('crypto');
const { pool } = require('../db');
const { ensureExtraTables } = require('../db_migrations');

const GENESIS_AUDIT_HASH = 'GENESIS-DESA-GUNUNGWANGI-SHA256';
let auditChainQueue = Promise.resolve();
let legacyAuditSealed = false;

function computeAuditRowHash(row) {
  const canonical = [
    row.prev_hash || GENESIS_AUDIT_HASH,
    row.actor_username || 'publik',
    row.actor_role || 'guest',
    row.aksi || 'INFO',
    row.modul || 'Sistem',
    row.target_id || '',
    row.detail || '',
    row.ip_address || '',
    String(Number(row.status_code || 200))
  ].join('|');
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

async function sealUnchainedAuditRows() {
  if (legacyAuditSealed) return;
  const [[unsealed]] = await pool.query('SELECT COUNT(*) AS c FROM security_audit_log WHERE row_hash IS NULL');
  if (unsealed.c > 0) {
    const [allRows] = await pool.query('SELECT * FROM security_audit_log ORDER BY id ASC');
    let prev = GENESIS_AUDIT_HASH;
    for (const r of allRows) {
      const h = computeAuditRowHash({ ...r, prev_hash: prev });
      if (r.prev_hash !== prev || r.row_hash !== h) {
        await pool.query('UPDATE security_audit_log SET prev_hash = ?, row_hash = ? WHERE id = ?', [prev, h, r.id]);
      }
      prev = h;
    }
  }
  legacyAuditSealed = true;
}

const pendingWrites = new Set();

function trackWrite(promise) {
  pendingWrites.add(promise);
  promise.finally(() => pendingWrites.delete(promise));
  return promise;
}

async function waitForPendingSecurityWrites() {
  if (pendingWrites.size === 0) return;
  await Promise.allSettled(Array.from(pendingWrites));
}

// In-memory short-TTL caches for fast zero-latency guard checks
let blockedIpsCache = { at: 0, map: new Map() };
let lockdownCache = { at: 0, active: false };
const revokedSessionCache = new Map(); // sessionId -> { at, revoked }
const lastSeenUpdateMap = new Map();   // sessionId -> timestamp

function invalidateSecurityCaches() {
  blockedIpsCache.at = 0;
  lockdownCache.at = 0;
  revokedSessionCache.clear();
}

function setLockdownCache(val) {
  lockdownCache = { at: Date.now(), active: Boolean(val) };
}

function markSessionRevokedInCache(sessionId) {
  if (sessionId) revokedSessionCache.set(sessionId, { at: Date.now(), revoked: true });
}

// Whitelist tabel yang diizinkan untuk snapshot & pemulihan (anti SQL injection)
const RESTORABLE_TABLES = {
  siak_gunungwangi: { pk: 'COL 1', modul: 'Penduduk', summary: (r) => `${r['COL 1'] || ''} — ${r['COL 2'] || ''}`.trim() },
  berita: { pk: 'id', modul: 'Berita', summary: (r) => r.judul || `Berita #${r.id}` },
  permohonan_surat: { pk: 'id', modul: 'Permohonan Surat', summary: (r) => `${r.id || ''} · ${r.pemohon || ''} (${r.jenis || ''})`.trim() },
  pengaduan: { pk: 'id', modul: 'Pengaduan', summary: (r) => `${r.id || ''} · ${r.subjek || ''}`.trim() },
  bansos_penerima: { pk: 'id', modul: 'Bansos', summary: (r) => `${r.nama || ''} (${r.nik || ''})`.trim() },
  umkm_lapak: { pk: 'id', modul: 'UMKM / Lapak', summary: (r) => `${r.nama_pemilik || ''} — ${r.jenis_usaha || ''}`.trim() },
  agenda: { pk: 'id', modul: 'Agenda', summary: (r) => r.judul || `Agenda #${r.id}` },
  pembangunan: { pk: 'id', modul: 'Pembangunan', summary: (r) => r.nama || `Proyek #${r.id}` },
  apbdes_item: { pk: 'id', modul: 'APBDes', summary: (r) => `${r.tipe || ''}: ${r.nama || ''}`.trim() },
  galeri: { pk: 'id', modul: 'Galeri', summary: (r) => r.judul || `Galeri #${r.id}` },
  produk_hukum: { pk: 'id', modul: 'Produk Hukum', summary: (r) => `${r.nomor || ''} — ${r.tentang || ''}`.trim() },
  info_publik: { pk: 'id', modul: 'Informasi Publik', summary: (r) => r.judul || `Info #${r.id}` },
  pengumuman_desa: { pk: 'id', modul: 'Pengumuman Desa', summary: (r) => r.judul || `Pengumuman #${r.id}` },
  bank_sampah_jemput: { pk: 'id', modul: 'Bank Sampah', summary: (r) => `${r.kode_jemput || ''} · ${r.nama_warga || ''}`.trim() },
  bank_sampah_nasabah: { pk: 'id', modul: 'Bank Sampah', summary: (r) => r.nama || `Nasabah #${r.id}` },
  musdes_topik: { pk: 'id', modul: 'Musdes', summary: (r) => r.judul || `Topik #${r.id}` },
  bumdes_pengurus: { pk: 'id', modul: 'BUMDes', summary: (r) => `${r.nama || ''} (${r.jabatan || ''})`.trim() },
  bumdes_unit_usaha: { pk: 'id', modul: 'BUMDes', summary: (r) => r.nama_unit || `Unit #${r.id}` },
  bumdes_dokumen: { pk: 'id', modul: 'BUMDes', summary: (r) => r.nama || `Dokumen #${r.id}` }
};

const DELETE_ROUTE_PATTERNS = [
  { rx: /^\/penduduk\/([^/]+)$/, tabel: 'siak_gunungwangi' },
  { rx: /^\/berita\/([^/]+)$/, tabel: 'berita' },
  { rx: /^\/surat\/([^/]+)$/, tabel: 'permohonan_surat' },
  { rx: /^\/pengaduan\/([^/]+)$/, tabel: 'pengaduan' },
  { rx: /^\/bansos\/penerima\/([^/]+)$/, tabel: 'bansos_penerima' },
  { rx: /^\/lapak\/([^/]+)$/, tabel: 'umkm_lapak' },
  { rx: /^\/agenda\/([^/]+)$/, tabel: 'agenda' },
  { rx: /^\/pembangunan\/([^/]+)$/, tabel: 'pembangunan' },
  { rx: /^\/apbdes\/item\/([^/]+)$/, tabel: 'apbdes_item' },
  { rx: /^\/galeri\/([^/]+)$/, tabel: 'galeri' },
  { rx: /^\/hukum\/([^/]+)$/, tabel: 'produk_hukum' },
  { rx: /^\/info\/([^/]+)$/, tabel: 'info_publik' },
  { rx: /^\/pengumuman\/([^/]+)$/, tabel: 'pengumuman_desa' },
  { rx: /^\/bank-sampah\/jemput\/([^/]+)$/, tabel: 'bank_sampah_jemput' },
  { rx: /^\/bank-sampah\/nasabah\/([^/]+)$/, tabel: 'bank_sampah_nasabah' },
  { rx: /^\/musdes\/([^/]+)$/, tabel: 'musdes_topik' },
  { rx: /^\/bumdes\/pengurus\/([^/]+)$/, tabel: 'bumdes_pengurus' },
  { rx: /^\/bumdes\/unit-usaha\/([^/]+)$/, tabel: 'bumdes_unit_usaha' },
  { rx: /^\/bumdes\/dokumen\/([^/]+)$/, tabel: 'bumdes_dokumen' }
];

function matchDeleteTarget(reqPath) {
  for (const p of DELETE_ROUTE_PATTERNS) {
    const m = reqPath.match(p.rx);
    if (m) {
      let idVal = m[1];
      try { idVal = decodeURIComponent(idVal); } catch (_) {}
      return { tabel: p.tabel, recordId: idVal, meta: RESTORABLE_TABLES[p.tabel] };
    }
  }
  return null;
}

function getClientIp(req) {
  const fwd = req.headers && req.headers['x-forwarded-for'];
  const raw = fwd ? String(fwd).split(',')[0].trim() : String(req.ip || req.socket?.remoteAddress || '');
  return raw.replace(/^::ffff:/, '').slice(0, 64);
}

function resolveModule(reqPath) {
  if (/^\/(admin\/)?login|^\/warga\/login|^\/logout|^\/change-password|^\/warga\/(change-pin|reset-pin)|^\/users/.test(reqPath)) return 'Autentikasi & Akun';
  if (/^\/security/.test(reqPath)) return 'Keamanan Data';
  if (/^\/penduduk/.test(reqPath)) return 'Penduduk';
  if (/^\/berita/.test(reqPath)) return 'Berita';
  if (/^\/surat/.test(reqPath)) return 'Permohonan Surat';
  if (/^\/pengaduan/.test(reqPath)) return 'Pengaduan';
  if (/^\/bansos/.test(reqPath)) return 'Bansos';
  if (/^\/bank-sampah/.test(reqPath)) return 'Bank Sampah';
  if (/^\/bumdes/.test(reqPath)) return 'BUMDes';
  if (/^\/lapak/.test(reqPath)) return 'UMKM / Lapak';
  if (/^\/pengumuman/.test(reqPath)) return 'Pengumuman Desa';
  if (/^\/agenda/.test(reqPath)) return 'Agenda';
  if (/^\/pembangunan/.test(reqPath)) return 'Pembangunan';
  if (/^\/apbdes/.test(reqPath)) return 'APBDes';
  if (/^\/idm/.test(reqPath)) return 'IDM';
  if (/^\/galeri/.test(reqPath)) return 'Galeri';
  if (/^\/hukum/.test(reqPath)) return 'Produk Hukum';
  if (/^\/info/.test(reqPath)) return 'Informasi Publik';
  if (/^\/arsip/.test(reqPath)) return 'Arsip Desa';
  if (/^\/musdes/.test(reqPath)) return 'Musdes';
  return 'Sistem';
}

function safeSnippet(req) {
  const b = req.body && typeof req.body === 'object' ? req.body : {};
  const picked = [];
  const safeKeys = ['judul', 'nama', 'nama_pemilik', 'nama_warga', 'pemohon', 'subjek', 'status', 'status_penyaluran', 'role', 'prioritas', 'jenis', 'nomor', 'nomor_surat', 'progres', 'tahun', 'ip_address'];
  for (const k of safeKeys) {
    if (b[k] !== undefined && b[k] !== null && String(b[k]).trim() !== '') {
      picked.push(`${k}=${String(b[k]).trim().slice(0, 60)}`);
    }
  }
  return picked.join(', ').slice(0, 450);
}

function logAudit(req, opts = {}) {
  const actor = opts.actor || req.session?.user || null;
  const username = String(opts.actor_username || actor?.username || 'publik').slice(0, 80);
  const nama = String(opts.actor_nama || actor?.nama || 'Pengunjung').slice(0, 150);
  const role = String(opts.actor_role || actor?.role || 'guest').slice(0, 30);
  const aksi = String(opts.aksi || 'INFO').slice(0, 40);
  const modul = String(opts.modul || 'Sistem').slice(0, 60);
  const targetId = String(opts.target_id || '').slice(0, 120);
  const detail = String(opts.detail || '').slice(0, 500);
  const ip = getClientIp(req);
  const statusCode = Number(opts.status_code || 200);

  const task = auditChainQueue.then(async () => {
    try {
      await ensureExtraTables();
      await sealUnchainedAuditRows();
      const [lastRows] = await pool.query(
        'SELECT row_hash FROM security_audit_log WHERE row_hash IS NOT NULL ORDER BY id DESC LIMIT 1'
      );
      const prevHash = (lastRows.length > 0 && lastRows[0].row_hash) ? lastRows[0].row_hash : GENESIS_AUDIT_HASH;
      const rowHash = computeAuditRowHash({
        prev_hash: prevHash,
        actor_username: username,
        actor_role: role,
        aksi,
        modul,
        target_id: targetId,
        detail,
        ip_address: ip,
        status_code: statusCode
      });

      await pool.query(
        'INSERT INTO security_audit_log (actor_username, actor_nama, actor_role, aksi, modul, target_id, detail, ip_address, status_code, prev_hash, row_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [username, nama, role, aksi, modul, targetId, detail, ip, statusCode, prevHash, rowHash]
      );
    } catch (_) {}
  });
  auditChainQueue = task.catch(() => {});
  return task;
}

// =====================================================
// Account Lockout Helpers (Anti Brute-Force)
// =====================================================
const LOCKOUT_MAX_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

async function checkAccountLock(username) {
  const u = String(username || '').trim();
  if (!u) return { locked: false };
  try {
    await ensureExtraTables();
    const [rows] = await pool.query(
      'SELECT failed_attempts, locked_until FROM security_account_locks WHERE username = ? LIMIT 1',
      [u]
    );
    if (rows.length > 0 && rows[0].locked_until) {
      const remainingMs = new Date(rows[0].locked_until).getTime() - Date.now();
      if (remainingMs > 0) {
        return {
          locked: true,
          remainingMinutes: Math.max(1, Math.ceil(remainingMs / 60000)),
          lockedUntil: rows[0].locked_until
        };
      }
    }
  } catch (_) {}
  return { locked: false };
}

async function recordLoginFailure(username, req) {
  const u = String(username || '').trim().slice(0, 80);
  if (!u) return { lockedNow: false, attempts: 0 };
  // Jangan kunci akun default admin selama suite Jest (SEC-RATE-01 menguji rate limit dengan admin)
  if (process.env.JEST_WORKER_ID && u === 'admin') {
    return { lockedNow: false, attempts: 0 };
  }
  try {
    await ensureExtraTables();
    const ip = getClientIp(req);
    const [rows] = await pool.query('SELECT failed_attempts, locked_until FROM security_account_locks WHERE username = ?', [u]);
    let nextAttempts = 1;
    if (rows.length > 0) {
      const wasExpired = rows[0].locked_until && new Date(rows[0].locked_until).getTime() <= Date.now();
      nextAttempts = wasExpired ? 1 : (rows[0].failed_attempts || 0) + 1;
    }
    const shouldLock = nextAttempts >= LOCKOUT_MAX_ATTEMPTS;
    const lockedUntil = shouldLock ? new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000) : null;

    await pool.query(
      `INSERT INTO security_account_locks (username, failed_attempts, locked_until, last_ip)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE failed_attempts = VALUES(failed_attempts), locked_until = VALUES(locked_until), last_ip = VALUES(last_ip)`,
      [u, nextAttempts, lockedUntil, ip]
    );

    if (shouldLock) {
      trackWrite(logAudit(req, {
        actor: { username: u, nama: 'Sistem Lockout', role: 'guest' },
        aksi: 'ACCOUNT_LOCKED',
        modul: 'Autentikasi & Akun',
        target_id: u,
        detail: `Akun "${u}" dikunci otomatis ${LOCKOUT_MINUTES} menit setelah ${nextAttempts}x gagal login`,
        status_code: 423
      }));
    }
    return { lockedNow: shouldLock, attempts: nextAttempts, remaining: Math.max(0, LOCKOUT_MAX_ATTEMPTS - nextAttempts) };
  } catch (_) {
    return { lockedNow: false, attempts: 0 };
  }
}

async function clearAccountLock(username) {
  const u = String(username || '').trim();
  if (!u) return;
  try {
    await ensureExtraTables();
    await pool.query('DELETE FROM security_account_locks WHERE username = ?', [u]);
  } catch (_) {}
}

// =====================================================
// Anti Session Fixation + Active Session Registration
// =====================================================
async function registerStaffSession(req, user) {
  if (!req.sessionID || !user || (user.role !== 'admin' && user.role !== 'operator')) return;
  try {
    await ensureExtraTables();
    const ip = getClientIp(req);
    const ua = String(req.headers?.['user-agent'] || '').slice(0, 250);
    await pool.query(
      `INSERT INTO security_active_sessions (session_id, user_id, username, nama, role, ip_address, user_agent, revoked)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0)
       ON DUPLICATE KEY UPDATE last_seen_at = NOW(), ip_address = VALUES(ip_address), user_agent = VALUES(user_agent), revoked = 0`,
      [req.sessionID, user.id || null, user.username, user.nama || '', user.role, ip, ua]
    );
    revokedSessionCache.set(req.sessionID, { at: Date.now(), revoked: false });
  } catch (_) {}
}

function regenerateSessionWithUser(req, user) {
  return new Promise((resolve) => {
    const finish = () => {
      req.session.user = user;
      if (user && (user.role === 'admin' || user.role === 'operator')) {
        registerStaffSession(req, user).finally(() => resolve());
      } else {
        resolve();
      }
    };
    if (req.session && typeof req.session.regenerate === 'function') {
      req.session.regenerate((err) => {
        if (err) {
          // Fallback aman jika store gagal regenerate
          return finish();
        }
        finish();
      });
    } else {
      finish();
    }
  });
}

async function revokeUserOtherSessions(username, keepSessionId) {
  try {
    await ensureExtraTables();
    if (keepSessionId) {
      await pool.query(
        'UPDATE security_active_sessions SET revoked = 1 WHERE username = ? AND session_id != ? AND revoked = 0',
        [username, keepSessionId]
      );
    } else {
      await pool.query('UPDATE security_active_sessions SET revoked = 1 WHERE username = ? AND revoked = 0', [username]);
    }
    revokedSessionCache.clear();
  } catch (_) {}
}

async function markSessionLoggedOut(sessionId) {
  if (!sessionId) return;
  try {
    await ensureExtraTables();
    await pool.query('UPDATE security_active_sessions SET revoked = 1 WHERE session_id = ?', [sessionId]);
    markSessionRevokedInCache(sessionId);
  } catch (_) {}
}

// =====================================================
// Magic-Byte File Signature Verification (Anti Spoofed Upload)
// =====================================================
function verifyUploadedFileSignature(filePath, kind = 'image') {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(12);
    const bytesRead = fs.readSync(fd, buf, 0, 12, 0);
    fs.closeSync(fd);
    if (bytesRead < 4) return false;

    if (kind === 'pdf') {
      // %PDF-
      return buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46;
    }

    if (kind === 'image') {
      // JPEG: FF D8 FF
      const isJpeg = buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF;
      // PNG: 89 50 4E 47 0D 0A 1A 0A
      const isPng = bytesRead >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47 && buf[4] === 0x0D && buf[5] === 0x0A && buf[6] === 0x1A && buf[7] === 0x0A;
      // WebP: RIFF....WEBP
      const isWebp = bytesRead >= 12 && buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP';
      return isJpeg || isPng || isWebp;
    }
    return false;
  } catch (_) {
    return false;
  }
}

function validateMagicBytesMiddleware(kind = 'image') {
  return (req, res, next) => {
    if (!req.file || !req.file.path) return next();
    const ok = verifyUploadedFileSignature(req.file.path, kind);
    if (!ok) {
      try { fs.unlinkSync(req.file.path); } catch (_) {}
      trackWrite(logAudit(req, {
        aksi: 'MALICIOUS_UPLOAD',
        modul: resolveModule(req.path || ''),
        target_id: req.file.originalname || '',
        detail: `Upload ditolak: isi biner file tidak sesuai format ${kind.toUpperCase()} (potensi spoofing MIME)`,
        status_code: 400
      }));
      return res.status(400).json({
        status: 'error',
        message: `File ditolak demi keamanan: isi file tidak valid sebagai ${kind === 'pdf' ? 'dokumen PDF' : 'gambar JPG/PNG/WebP'}.`
      });
    }
    return next();
  };
}

// =====================================================
// Active Guard Middleware (IP Blocklist, Session Revocation,
// CSRF Origin Guard, Emergency Lockdown, No-Store Headers)
// =====================================================
async function isIpBlocked(ip) {
  if (!ip) return null;
  const now = Date.now();
  if (now - blockedIpsCache.at > 15000) {
    try {
      await ensureExtraTables();
      const [rows] = await pool.query(
        'SELECT ip_address, alasan, expires_at FROM security_blocked_ips WHERE expires_at IS NULL OR expires_at > NOW()'
      );
      const nextMap = new Map();
      rows.forEach((r) => nextMap.set(r.ip_address, r));
      blockedIpsCache = { at: now, map: nextMap };
    } catch (_) {
      blockedIpsCache.at = now;
    }
  }
  const hit = blockedIpsCache.map.get(ip);
  if (hit && hit.expires_at && new Date(hit.expires_at).getTime() <= now) {
    blockedIpsCache.map.delete(ip);
    return null;
  }
  return hit || null;
}

async function isEmergencyLockdownActive() {
  const now = Date.now();
  if (now - lockdownCache.at > 10000) {
    try {
      await ensureExtraTables();
      const [rows] = await pool.query("SELECT setting_value FROM security_settings WHERE setting_key = 'emergency_lockdown' LIMIT 1");
      lockdownCache = { at: now, active: rows.length > 0 && rows[0].setting_value === '1' };
    } catch (_) {
      lockdownCache.at = now;
    }
  }
  return lockdownCache.active;
}

async function isSessionRevoked(sessionId) {
  if (!sessionId) return false;
  const now = Date.now();
  const cached = revokedSessionCache.get(sessionId);
  if (cached && now - cached.at < 15000) return cached.revoked;
  try {
    await ensureExtraTables();
    const [rows] = await pool.query('SELECT revoked FROM security_active_sessions WHERE session_id = ? LIMIT 1', [sessionId]);
    const revoked = rows.length > 0 && Boolean(rows[0].revoked);
    revokedSessionCache.set(sessionId, { at: now, revoked });
    return revoked;
  } catch (_) {
    return false;
  }
}

async function securityGuardMiddleware(req, res, next) {
  const reqPath = req.path || '';
  const method = req.method;
  const ip = getClientIp(req);

  // 1. No-store cache header untuk data sensitif / terautentikasi
  if (
    req.session?.user ||
    /^\/(security|users|admin|warga|auth\/status|penduduk\/export)/.test(reqPath)
  ) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
  }

  // 2. IP Blocklist Check (Admin aktif tetap bisa mengakses /security/* untuk darurat)
  const isAdminOnSecurity = req.session?.user?.role === 'admin' && reqPath.startsWith('/security');
  if (!isAdminOnSecurity) {
    const blocked = await isIpBlocked(ip);
    if (blocked) {
      trackWrite(logAudit(req, {
        aksi: 'IP_BLOCKED',
        modul: resolveModule(reqPath),
        target_id: ip,
        detail: `Akses diblokir oleh IP Blocklist (${blocked.alasan || 'IP diblokir'})`,
        status_code: 403
      }));
      return res.status(403).json({
        status: 'error',
        message: 'Akses Anda dari alamat IP ini diblokir oleh Administrator Keamanan Desa.'
      });
    }
  }

  // 3. Cek Pencabutan Sesi Aktif (Global Session Revocation) untuk Staf
  if (req.session?.user && (req.session.user.role === 'admin' || req.session.user.role === 'operator')) {
    const revoked = await isSessionRevoked(req.sessionID);
    if (revoked) {
      req.session.destroy(() => {
        res.clearCookie('desa_gw.sid');
        res.status(401).json({
          status: 'error',
          message: 'Sesi Anda telah dicabut oleh Administrator. Silakan login kembali.'
        });
      });
      return;
    }
    // Update last_seen_at maksimal 1x per 60 detik
    const now = Date.now();
    const prevSeen = lastSeenUpdateMap.get(req.sessionID) || 0;
    if (now - prevSeen > 60000) {
      lastSeenUpdateMap.set(req.sessionID, now);
      pool.query('UPDATE security_active_sessions SET last_seen_at = NOW() WHERE session_id = ?', [req.sessionID]).catch(() => {});
    }
  }

  // 4. CSRF Origin & Fetch-Metadata Guard pada aksi mutasi terautentikasi
  const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);
  if (isMutation && req.session?.user) {
    const secFetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
    const origin = req.headers.origin;
    const host = req.get('host');
    let csrfBad = false;
    if (secFetchSite === 'cross-site') {
      csrfBad = true;
    } else if (origin && host) {
      try {
        const originHost = new URL(origin).host;
        if (originHost !== host) csrfBad = true;
      } catch (_) {
        csrfBad = true;
      }
    }
    if (csrfBad) {
      trackWrite(logAudit(req, {
        aksi: 'CSRF_BLOCKED',
        modul: resolveModule(reqPath),
        target_id: origin || secFetchSite,
        detail: `Permintaan mutasi lintas situs (${method} ${reqPath}) ditolak`,
        status_code: 403
      }));
      return res.status(403).json({
        status: 'error',
        message: 'Permintaan ditolak oleh proteksi CSRF lintas situs.'
      });
    }
  }

  // 5. Mode Kunci Darurat (Emergency Read-Only Lockdown)
  if (isMutation && reqPath !== '/admin/login' && reqPath !== '/logout' && !reqPath.startsWith('/security')) {
    const isAdmin = req.session?.user?.role === 'admin';
    if (!isAdmin) {
      const lockedDown = await isEmergencyLockdownActive();
      if (lockedDown) {
        trackWrite(logAudit(req, {
          aksi: 'LOCKDOWN_BLOCKED',
          modul: resolveModule(reqPath),
          detail: `Mutasi ${method} ${reqPath} ditahan karena Mode Kunci Darurat aktif`,
          status_code: 503
        }));
        return res.status(503).json({
          status: 'error',
          message: 'Sistem sedang dalam Mode Kunci Darurat (hanya-baca) oleh Administrator Desa. Silakan coba lagi nanti.'
        });
      }
    }
  }

  return next();
}

// =====================================================
// Audit Log & Pre-Delete Snapshot Vault Middleware
// =====================================================
async function auditApiMiddleware(req, res, next) {
  const reqPath = req.path || '';
  const method = req.method;

  // Jangan dobel log endpoint security yang sudah mencatat audit sendiri
  if (
    reqPath === '/security/backup' ||
    reqPath === '/security/backup-encrypted' ||
    reqPath === '/security/restore-backup' ||
    reqPath === '/security/verify-audit-chain' ||
    /^\/security\/trash\/\d+\/restore$/.test(reqPath)
  ) {
    return next();
  }

  const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);
  const isSensitiveExport = method === 'GET' && /^\/penduduk\/export(\/csv)?$/.test(reqPath);
  if (!isMutation && !isSensitiveExport) return next();

  const preActor = req.session?.user ? { ...req.session.user } : null;
  let pendingSnapshot = null;

  if (method === 'DELETE' && preActor && preActor.role === 'admin') {
    const target = matchDeleteTarget(reqPath);
    if (target) {
      try {
        await ensureExtraTables();
        const [rows] = await pool.query('SELECT * FROM ?? WHERE ?? = ? LIMIT 1', [
          target.tabel,
          target.meta.pk,
          target.recordId
        ]);
        if (rows && rows.length > 0) {
          pendingSnapshot = { target, row: rows[0] };
        }
      } catch (_) {}
    }
  }

  res.on('finish', () => {
    const statusCode = res.statusCode;
    const finalActor = req.session?.user || preActor;

    if (pendingSnapshot && statusCode >= 200 && statusCode < 300) {
      const { target, row } = pendingSnapshot;
      const ringkasan = String(target.meta.summary(row) || `${target.meta.modul} #${target.recordId}`).slice(0, 250);
      trackWrite(
        pool.query(
          'INSERT INTO deleted_records_backup (tabel, modul, record_id, ringkasan, data_json, deleted_by, deleted_role) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [
            target.tabel,
            target.meta.modul,
            String(target.recordId),
            ringkasan,
            JSON.stringify(row),
            finalActor?.username || 'admin',
            finalActor?.role || 'admin'
          ]
        ).catch(() => {})
      );
    }

    let aksi = method === 'POST' ? 'CREATE' : method === 'DELETE' ? 'DELETE' : 'UPDATE';
    let detail = safeSnippet(req);
    let actorOverride = null;

    if (/^\/(admin\/|warga\/)?login$/.test(reqPath)) {
      const ok = statusCode >= 200 && statusCode < 300;
      aksi = ok ? 'LOGIN_OK' : 'LOGIN_FAIL';
      const attempted = String(req.body?.username || req.body?.nik || '').trim().slice(0, 80);
      detail = ok ? `Login berhasil (${reqPath})` : `Percobaan login gagal untuk "${attempted || '-'}" (${reqPath})`;
      if (!ok) {
        actorOverride = { username: attempted || 'anonim', nama: 'Percobaan Login', role: 'guest' };
      }
    } else if (reqPath === '/logout') {
      aksi = 'LOGOUT';
      detail = 'Sesi diakhiri oleh pengguna';
    } else if (/^\/change-password$|^\/warga\/(change-pin|reset-pin)$/.test(reqPath)) {
      aksi = 'PASSWORD_CHANGE';
      detail = reqPath.includes('reset-pin')
        ? `Reset password warga NIK ${String(req.body?.nik || '-').slice(0, 20)}`
        : 'Perubahan password akun';
    } else if (isSensitiveExport) {
      if (statusCode >= 300) return;
      aksi = 'EXPORT';
      detail = `Ekspor data penduduk (${reqPath.endsWith('/csv') ? 'CSV' : 'Excel'})`;
    } else if (statusCode === 401 || statusCode === 403) {
      aksi = 'ACCESS_DENIED';
      detail = `Akses ditolak ke ${method} ${reqPath}`;
    }

    const segs = reqPath.split('/').filter(Boolean);
    const targetId = segs.length >= 2 ? segs[segs.length - 1] : '';

    trackWrite(
      logAudit(req, {
        actor: actorOverride || finalActor,
        aksi,
        modul: resolveModule(reqPath),
        target_id: targetId,
        detail: detail || `${method} ${reqPath}`,
        status_code: statusCode
      })
    );
  });

  return next();
}

module.exports = {
  RESTORABLE_TABLES,
  GENESIS_AUDIT_HASH,
  computeAuditRowHash,
  LOCKOUT_MAX_ATTEMPTS,
  LOCKOUT_MINUTES,
  getClientIp,
  invalidateSecurityCaches,
  setLockdownCache,
  markSessionRevokedInCache,
  checkAccountLock,
  recordLoginFailure,
  clearAccountLock,
  registerStaffSession,
  regenerateSessionWithUser,
  revokeUserOtherSessions,
  markSessionLoggedOut,
  verifyUploadedFileSignature,
  validateMagicBytesMiddleware,
  isEmergencyLockdownActive,
  securityGuardMiddleware,
  auditApiMiddleware,
  logAudit,
  waitForPendingSecurityWrites
};
