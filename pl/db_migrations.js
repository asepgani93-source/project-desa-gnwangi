const { pool } = require('./db');
const {
  dummyAgenda,
  dummyAPBDes,
  dummyHukum,
  dummyInfo,
  dummyArsip,
  dummyGaleri,
  dummyPembangunan
} = require('./data/dummy');

let migrationPromise = null;

/**
 * Menambahkan kolom ke tabel secara aman jika belum tersedia.
 */
async function addColumnSafe(table, columnDef) {
  try {
    await pool.query(`ALTER TABLE ${table} ADD COLUMN ${columnDef}`);
  } catch (err) {
    if (err.code !== 'ER_DUP_FIELDNAME' && err.code !== 'ER_NO_SUCH_TABLE') {
      console.warn(`⚠️ Gagal alter ${table} (${columnDef}):`, err.message);
    }
  }
}

/**
 * Memastikan seluruh tabel fitur tambahan tersedia dan terisi data awal jika kosong.
 * Menggunakan singleton promise agar aman dipanggil berkali-kali atau secara paralel.
 */
function ensureExtraTables() {
  if (!migrationPromise) {
    migrationPromise = runMigrations().catch((err) => {
      migrationPromise = null;
      throw err;
    });
  }
  return migrationPromise;
}

async function runMigrations() {
  // Tambahan kolom opsional pada permohonan_surat
  await addColumnSafe('permohonan_surat', 'nomor_surat VARCHAR(100) DEFAULT NULL');
  await addColumnSafe('permohonan_surat', 'catatan_admin TEXT DEFAULT NULL');
  await addColumnSafe('permohonan_surat', 'nilai_layanan TINYINT UNSIGNED DEFAULT NULL');

  // 1. Agenda Kegiatan
  await pool.query(`
    CREATE TABLE IF NOT EXISTS agenda (
      id INT AUTO_INCREMENT PRIMARY KEY,
      judul VARCHAR(255) NOT NULL,
      tanggal DATE NOT NULL,
      waktu VARCHAR(20) DEFAULT '08:00',
      lokasi VARCHAR(255) DEFAULT '-',
      deskripsi TEXT,
      kategori VARCHAR(100) DEFAULT 'Kegiatan',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  const [agCount] = await pool.query('SELECT COUNT(*) AS c FROM agenda');
  if (agCount[0].c === 0) {
    for (const a of dummyAgenda) {
      await pool.query(
        'INSERT INTO agenda (judul, tanggal, waktu, lokasi, deskripsi, kategori) VALUES (?, ?, ?, ?, ?, ?)',
        [a.judul, a.tanggal, a.waktu || '08:00', a.lokasi || '-', a.deskripsi || '', a.kategori || 'Kegiatan']
      );
    }
  }

  // 2. Pembangunan Desa
  await pool.query(`
    CREATE TABLE IF NOT EXISTS pembangunan (
      id INT AUTO_INCREMENT PRIMARY KEY,
      nama VARCHAR(255) NOT NULL,
      lokasi VARCHAR(255) NOT NULL,
      sumber_dana VARCHAR(150) DEFAULT 'Dana Desa',
      anggaran BIGINT DEFAULT 0,
      progres INT DEFAULT 0,
      tahun INT DEFAULT 2026,
      keterangan TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  const [pmbCount] = await pool.query('SELECT COUNT(*) AS c FROM pembangunan');
  if (pmbCount[0].c === 0) {
    for (const p of dummyPembangunan) {
      await pool.query(
        'INSERT INTO pembangunan (nama, lokasi, sumber_dana, anggaran, progres, tahun) VALUES (?, ?, ?, ?, ?, ?)',
        [p.nama, p.lokasi, p.sumber_dana, p.anggaran || 0, p.progres || 0, p.tahun || 2026]
      );
    }
  }

  // 3. Galeri Desa
  await pool.query(`
    CREATE TABLE IF NOT EXISTS galeri (
      id INT AUTO_INCREMENT PRIMARY KEY,
      judul VARCHAR(255) NOT NULL,
      kategori VARCHAR(100) DEFAULT 'Kegiatan',
      gambar VARCHAR(500) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  const [galCount] = await pool.query('SELECT COUNT(*) AS c FROM galeri');
  if (galCount[0].c === 0) {
    for (const g of dummyGaleri) {
      await pool.query(
        'INSERT INTO galeri (judul, kategori, gambar) VALUES (?, ?, ?)',
        [g.judul, g.kategori || 'Kegiatan', g.gambar]
      );
    }
  }

  // 4. Produk Hukum
  await pool.query(`
    CREATE TABLE IF NOT EXISTS produk_hukum (
      id INT AUTO_INCREMENT PRIMARY KEY,
      jenis VARCHAR(100) NOT NULL,
      nomor VARCHAR(100) NOT NULL,
      tentang TEXT NOT NULL,
      tanggal DATE NOT NULL,
      file VARCHAR(500) DEFAULT '#',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  const [hkmCount] = await pool.query('SELECT COUNT(*) AS c FROM produk_hukum');
  if (hkmCount[0].c === 0) {
    for (const h of dummyHukum) {
      await pool.query(
        'INSERT INTO produk_hukum (jenis, nomor, tentang, tanggal, file) VALUES (?, ?, ?, ?, ?)',
        [h.jenis, h.nomor, h.tentang, h.tanggal, h.file || '#']
      );
    }
  }

  // 5. Info Publik
  await pool.query(`
    CREATE TABLE IF NOT EXISTS info_publik (
      id INT AUTO_INCREMENT PRIMARY KEY,
      judul VARCHAR(255) NOT NULL,
      kategori VARCHAR(100) DEFAULT 'Dokumen Publik',
      tahun INT DEFAULT 2026,
      file VARCHAR(500) DEFAULT '#',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  const [infCount] = await pool.query('SELECT COUNT(*) AS c FROM info_publik');
  if (infCount[0].c === 0) {
    for (const i of dummyInfo) {
      await pool.query(
        'INSERT INTO info_publik (judul, kategori, tahun, file) VALUES (?, ?, ?, ?)',
        [i.judul, i.kategori, i.tahun || 2026, i.file || '#']
      );
    }
  }

  // 6. Arsip Desa & Permohonan Akses Arsip
  await pool.query(`
    CREATE TABLE IF NOT EXISTS arsip_desa (
      id INT AUTO_INCREMENT PRIMARY KEY,
      nama VARCHAR(255) NOT NULL,
      jenis VARCHAR(100) NOT NULL,
      tahun INT DEFAULT 2026,
      keterangan TEXT,
      file VARCHAR(500) DEFAULT '',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS permohonan_akses_arsip (
      id INT AUTO_INCREMENT PRIMARY KEY,
      arsip_id INT NOT NULL,
      nama_pemohon VARCHAR(150) NOT NULL,
      nik VARCHAR(20) NOT NULL,
      keperluan TEXT,
      status ENUM('Menunggu', 'Disetujui', 'Ditolak') DEFAULT 'Menunggu',
      catatan_admin TEXT,
      tanggal DATE NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  try {
    await pool.query('ALTER TABLE permohonan_akses_arsip ADD COLUMN kode_resi CHAR(28) UNIQUE');
  } catch (err) {
    if (err.code !== 'ER_DUP_FIELDNAME') throw err;
  }

  const [arsCount] = await pool.query('SELECT COUNT(*) AS c FROM arsip_desa');
  if (arsCount[0].c === 0) {
    for (const a of dummyArsip) {
      await pool.query(
        'INSERT INTO arsip_desa (nama, jenis, tahun) VALUES (?, ?, ?)',
        [a.nama, a.jenis, a.tahun || 2026]
      );
    }
  }

  // 7. APBDes (Pendapatan, Belanja, Historis)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS apbdes_item (
      id INT AUTO_INCREMENT PRIMARY KEY,
      tahun INT NOT NULL DEFAULT 2026,
      tipe ENUM('pendapatan', 'belanja') NOT NULL,
      nama VARCHAR(255) NOT NULL,
      anggaran BIGINT DEFAULT 0,
      realisasi BIGINT DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS apbdes_historis (
      id INT AUTO_INCREMENT PRIMARY KEY,
      tahun INT UNIQUE NOT NULL,
      pendapatan BIGINT DEFAULT 0,
      belanja BIGINT DEFAULT 0,
      realisasi_persen DECIMAL(5,2) DEFAULT 0
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  const [apbCount] = await pool.query('SELECT COUNT(*) AS c FROM apbdes_item');
  if (apbCount[0].c === 0) {
    for (const p of dummyAPBDes.pendapatan) {
      await pool.query(
        'INSERT INTO apbdes_item (tahun, tipe, nama, anggaran, realisasi) VALUES (?, ?, ?, ?, ?)',
        [dummyAPBDes.tahun, 'pendapatan', p.sumber, p.anggaran, p.realisasi]
      );
    }
    for (const b of dummyAPBDes.belanja) {
      await pool.query(
        'INSERT INTO apbdes_item (tahun, tipe, nama, anggaran, realisasi) VALUES (?, ?, ?, ?, ?)',
        [dummyAPBDes.tahun, 'belanja', b.bidang, b.anggaran, b.realisasi]
      );
    }
  }

  const [histCount] = await pool.query('SELECT COUNT(*) AS c FROM apbdes_historis');
  if (histCount[0].c === 0) {
    for (const h of dummyAPBDes.historis) {
      await pool.query(
        'INSERT INTO apbdes_historis (tahun, pendapatan, belanja, realisasi_persen) VALUES (?, ?, ?, ?)',
        [h.tahun, h.pendapatan, h.belanja, h.realisasi_persen]
      );
    }
  }

  // 8. IDM (Indeks Desa Membangun)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS idm_data (
      id INT AUTO_INCREMENT PRIMARY KEY,
      tahun INT UNIQUE NOT NULL,
      skor_idm DECIMAL(6,4) NOT NULL,
      status_desa VARCHAR(100) NOT NULL,
      iks DECIMAL(6,4) NOT NULL,
      ike DECIMAL(6,4) NOT NULL,
      ikl DECIMAL(6,4) NOT NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  const [idmCount] = await pool.query('SELECT COUNT(*) AS c FROM idm_data');
  if (idmCount[0].c === 0) {
    const initialIdm = [
      [2024, 0.6450, 'Tertinggal', 0.6500, 0.5800, 0.7050],
      [2025, 0.6780, 'Berkembang', 0.6900, 0.6200, 0.7240],
      [2026, 0.7025, 'Berkembang', 0.7200, 0.6500, 0.7375]
    ];
    for (const row of initialIdm) {
      await pool.query(
        'INSERT INTO idm_data (tahun, skor_idm, status_desa, iks, ike, ikl) VALUES (?, ?, ?, ?, ?, ?)',
        row
      );
    }
  }

  // 9. Pengumuman Resmi Desa (tampil di Notifikasi Publik & dikelola di Admin)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS pengumuman_desa (
      id INT AUTO_INCREMENT PRIMARY KEY,
      judul VARCHAR(255) NOT NULL,
      isi TEXT NOT NULL,
      prioritas ENUM('Normal', 'Penting', 'Darurat') DEFAULT 'Normal',
      tautan VARCHAR(255) DEFAULT '/',
      aktif TINYINT(1) DEFAULT 1,
      tanggal DATE NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  const [pngCount] = await pool.query('SELECT COUNT(*) AS c FROM pengumuman_desa');
  if (pngCount[0].c === 0) {
    const today = new Date().toISOString().split('T')[0];
    const seedPengumuman = [
      ['Jadwal Pelayanan Kantor Desa', 'Pelayanan administrasi & surat menyurat buka Senin–Jumat pukul 08.00–16.00 WIB. Warga dapat mengajukan surat secara online lewat e-Surat.', 'Penting', '/surat', 1, today],
      ['Penimbangan Rutin Bank Sampah', 'Pos Bank Sampah Desa Gunungwangi melayani penyetoran sampah terpilah setiap Senin, Rabu, Jumat, dan Sabtu.', 'Normal', '/bank-sampah', 1, today]
    ];
    for (const p of seedPengumuman) {
      await pool.query(
        'INSERT INTO pengumuman_desa (judul, isi, prioritas, tautan, aktif, tanggal) VALUES (?, ?, ?, ?, ?, ?)',
        p
      );
    }
  }

  // 10. Permintaan Penjemputan Sampah (Bank Sampah)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS bank_sampah_jemput (
      id INT AUTO_INCREMENT PRIMARY KEY,
      kode_jemput VARCHAR(30) UNIQUE NOT NULL,
      nama_warga VARCHAR(150) NOT NULL,
      alamat VARCHAR(255) NOT NULL,
      rt VARCHAR(10) DEFAULT '-',
      rw VARCHAR(10) DEFAULT '-',
      no_hp VARCHAR(30) DEFAULT '',
      jenis_sampah VARCHAR(150) NOT NULL,
      perkiraan_kg DECIMAL(6,2) DEFAULT 1.00,
      jadwal_pilihan VARCHAR(100) DEFAULT 'Pagi (08:00 - 11:00 WIB)',
      catatan TEXT,
      status ENUM('Menunggu', 'Dijadwalkan', 'Selesai', 'Dibatalkan') DEFAULT 'Menunggu',
      tanggal DATE NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  // 11. Audit Log Keamanan & Aktivitas Data
  await pool.query(`
    CREATE TABLE IF NOT EXISTS security_audit_log (
      id INT AUTO_INCREMENT PRIMARY KEY,
      waktu TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      actor_username VARCHAR(80) DEFAULT 'publik',
      actor_nama VARCHAR(150) DEFAULT 'Pengunjung',
      actor_role VARCHAR(30) DEFAULT 'guest',
      aksi VARCHAR(40) NOT NULL,
      modul VARCHAR(60) NOT NULL,
      target_id VARCHAR(120) DEFAULT '',
      detail VARCHAR(500) DEFAULT '',
      ip_address VARCHAR(64) DEFAULT '',
      status_code INT DEFAULT 200,
      INDEX idx_sec_waktu (waktu),
      INDEX idx_sec_aksi (aksi),
      INDEX idx_sec_modul (modul)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  // 12. Arsip Pemulihan Data Terhapus (Recycle Bin / Snapshot Vault)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS deleted_records_backup (
      id INT AUTO_INCREMENT PRIMARY KEY,
      tabel VARCHAR(80) NOT NULL,
      modul VARCHAR(80) NOT NULL,
      record_id VARCHAR(120) NOT NULL,
      ringkasan VARCHAR(255) DEFAULT '',
      data_json LONGTEXT NOT NULL,
      deleted_by VARCHAR(80) DEFAULT '',
      deleted_role VARCHAR(30) DEFAULT '',
      deleted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      restored_at TIMESTAMP NULL DEFAULT NULL,
      restored_by VARCHAR(80) DEFAULT NULL,
      INDEX idx_del_at (deleted_at),
      INDEX idx_del_tabel (tabel)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  // 13. Pelacakan Sesi Staf Aktif & Pencabutan Sesi (Global Session Revocation)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS security_active_sessions (
      session_id VARCHAR(128) PRIMARY KEY,
      user_id INT DEFAULT NULL,
      username VARCHAR(80) NOT NULL,
      nama VARCHAR(150) DEFAULT '',
      role VARCHAR(30) DEFAULT 'operator',
      ip_address VARCHAR(64) DEFAULT '',
      user_agent VARCHAR(255) DEFAULT '',
      login_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      last_seen_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      revoked TINYINT(1) DEFAULT 0,
      INDEX idx_sess_user (username),
      INDEX idx_sess_revoked (revoked)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  // 14. Daftar Blokir IP Mencurigakan (IP Blocklist)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS security_blocked_ips (
      id INT AUTO_INCREMENT PRIMARY KEY,
      ip_address VARCHAR(64) UNIQUE NOT NULL,
      alasan VARCHAR(255) DEFAULT '',
      blocked_by VARCHAR(80) DEFAULT '',
      expires_at TIMESTAMP NULL DEFAULT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  // 15. Penguncian Akun Anti Brute-Force (Account Lockout)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS security_account_locks (
      username VARCHAR(80) PRIMARY KEY,
      failed_attempts INT DEFAULT 0,
      locked_until TIMESTAMP NULL DEFAULT NULL,
      last_ip VARCHAR(64) DEFAULT '',
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  // 16. Pengaturan Keamanan Sistem (termasuk Mode Kunci Darurat / Lockdown)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS security_settings (
      setting_key VARCHAR(80) PRIMARY KEY,
      setting_value VARCHAR(255) NOT NULL,
      updated_by VARCHAR(80) DEFAULT '',
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
  `);

  await pool.query(
    "INSERT IGNORE INTO security_settings (setting_key, setting_value, updated_by) VALUES ('emergency_lockdown', '0', 'system')"
  );

  // 17. Kolom rantai hash kriptografi (tamper-evident hash chain) pada security_audit_log
  await addColumnSafe('security_audit_log', 'prev_hash VARCHAR(64) DEFAULT NULL');
  await addColumnSafe('security_audit_log', 'row_hash VARCHAR(64) DEFAULT NULL');
  await addColumnSafe('umkm_lapak', 'koordinat VARCHAR(48) DEFAULT NULL');
}

module.exports = { ensureExtraTables, addColumnSafe };

