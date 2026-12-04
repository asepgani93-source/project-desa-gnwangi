require('dotenv').config();
const { pool } = require('./db');
const bcrypt = require('bcryptjs');
const { dummyBerita } = require('./data/dummy');
const { ensureExtraTables } = require('./db_migrations');

async function initDB() {
  try {
    console.log('Memulai inisialisasi database...');

    // Tabel Permohonan Surat
    const createSuratTable = `
      CREATE TABLE IF NOT EXISTS permohonan_surat (
        id VARCHAR(20) PRIMARY KEY,
        jenis VARCHAR(100) NOT NULL,
        pemohon VARCHAR(150) NOT NULL,
        nik VARCHAR(20) NOT NULL,
        keperluan TEXT,
        tanggal DATE NOT NULL,
        status VARCHAR(50) DEFAULT 'Menunggu'
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `;
    
    // Tabel Pengaduan
    const createPengaduanTable = `
      CREATE TABLE IF NOT EXISTS pengaduan (
        id VARCHAR(20) PRIMARY KEY,
        nama VARCHAR(150) NOT NULL,
        subjek VARCHAR(150) NOT NULL,
        isi TEXT NOT NULL,
        kategori VARCHAR(100) NOT NULL,
        tanggal DATE NOT NULL,
        status VARCHAR(50) DEFAULT 'Dikirim',
        balasan TEXT
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `;

    // Tabel Users (Admin / Operator)
    const createUsersTable = `
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        username VARCHAR(50) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        nama VARCHAR(150) NOT NULL,
        role ENUM('admin', 'operator') NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `;

    // Tabel BUMDes Profil
    const createBumdesProfilTable = `
      CREATE TABLE IF NOT EXISTS bumdes_profil (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nama VARCHAR(200) NOT NULL,
        nomor_ahu VARCHAR(100),
        tanggal_pendirian DATE,
        alamat TEXT,
        visi TEXT,
        misi TEXT,
        logo VARCHAR(255),
        status ENUM('Aktif', 'Tidak Aktif') DEFAULT 'Aktif',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `;

    // Tabel BUMDes Pengurus
    const createBumdesPengurusTable = `
      CREATE TABLE IF NOT EXISTS bumdes_pengurus (
        id INT AUTO_INCREMENT PRIMARY KEY,
        bumdes_id INT NOT NULL,
        nama VARCHAR(150) NOT NULL,
        jabatan VARCHAR(100) NOT NULL,
        periode VARCHAR(50),
        foto VARCHAR(255),
        no_hp VARCHAR(20),
        FOREIGN KEY (bumdes_id) REFERENCES bumdes_profil(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `;

    // Tabel BUMDes Unit Usaha
    const createBumdesUnitUsahaTable = `
      CREATE TABLE IF NOT EXISTS bumdes_unit_usaha (
        id INT AUTO_INCREMENT PRIMARY KEY,
        bumdes_id INT NOT NULL,
        nama_unit VARCHAR(200) NOT NULL,
        jenis VARCHAR(100),
        deskripsi TEXT,
        modal BIGINT DEFAULT 0,
        pendapatan BIGINT DEFAULT 0,
        status ENUM('Aktif', 'Tidak Aktif', 'Perencanaan') DEFAULT 'Aktif',
        FOREIGN KEY (bumdes_id) REFERENCES bumdes_profil(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `;

    // Tabel BUMDes Dokumen
    const createBumdesDokumenTable = `
      CREATE TABLE IF NOT EXISTS bumdes_dokumen (
        id INT AUTO_INCREMENT PRIMARY KEY,
        bumdes_id INT NOT NULL,
        nama VARCHAR(200) NOT NULL,
        jenis VARCHAR(100),
        file_path VARCHAR(500),
        tanggal_upload DATE,
        FOREIGN KEY (bumdes_id) REFERENCES bumdes_profil(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `;

    console.log('Mengeksekusi query pembuatan tabel permohonan_surat...');
    await pool.query(createSuratTable);
    console.log('✅ Tabel permohonan_surat berhasil dibuat (atau sudah ada).');

    console.log('Mengeksekusi query pembuatan tabel pengaduan...');
    await pool.query(createPengaduanTable);
    console.log('✅ Tabel pengaduan berhasil dibuat (atau sudah ada).');

    console.log('Mengeksekusi query pembuatan tabel users...');
    await pool.query(createUsersTable);
    console.log('✅ Tabel users berhasil dibuat (atau sudah ada).');

    console.log('Menambahkan kolom PIN pada siak_gunungwangi (jika belum ada)...');
    try {
      await pool.query('ALTER TABLE siak_gunungwangi ADD COLUMN pin VARCHAR(255) DEFAULT NULL');
      console.log('✅ Kolom PIN berhasil ditambahkan ke siak_gunungwangi.');
    } catch (err) {
      if (err.code === 'ER_DUP_FIELDNAME') {
        console.log('✅ Kolom PIN sudah ada pada siak_gunungwangi.');
      } else {
        console.log('⚠️ Tabel siak_gunungwangi mungkin belum ada (akan diabaikan jika dummy data). Error:', err.message);
      }
    }

    console.log('Mengeksekusi query pembuatan tabel bumdes_profil...');
    await pool.query(createBumdesProfilTable);
    console.log('✅ Tabel bumdes_profil berhasil dibuat (atau sudah ada).');

    console.log('Mengeksekusi query pembuatan tabel bumdes_pengurus...');
    await pool.query(createBumdesPengurusTable);
    console.log('✅ Tabel bumdes_pengurus berhasil dibuat (atau sudah ada).');

    console.log('Mengeksekusi query pembuatan tabel bumdes_unit_usaha...');
    await pool.query(createBumdesUnitUsahaTable);
    console.log('✅ Tabel bumdes_unit_usaha berhasil dibuat (atau sudah ada).');

    console.log('Mengeksekusi query pembuatan tabel bumdes_dokumen...');
    await pool.query(createBumdesDokumenTable);
    console.log('✅ Tabel bumdes_dokumen berhasil dibuat (atau sudah ada).');

    // =====================================================
    // Tabel Bank Sampah
    // =====================================================

    // Tabel Nasabah Bank Sampah
    const createBankSampahNasabahTable = `
      CREATE TABLE IF NOT EXISTS bank_sampah_nasabah (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nama VARCHAR(150) NOT NULL,
        alamat TEXT,
        rt VARCHAR(5),
        rw VARCHAR(5),
        no_hp VARCHAR(20),
        saldo_kg DECIMAL(10,2) DEFAULT 0,
        saldo_rp BIGINT DEFAULT 0,
        tanggal_daftar DATE NOT NULL,
        status ENUM('Aktif', 'Tidak Aktif') DEFAULT 'Aktif',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `;

    // Tabel Kategori Sampah
    const createBankSampahKategoriTable = `
      CREATE TABLE IF NOT EXISTS bank_sampah_kategori (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nama_kategori VARCHAR(100) NOT NULL,
        satuan VARCHAR(20) DEFAULT 'kg',
        harga_per_kg INT NOT NULL DEFAULT 0,
        deskripsi TEXT,
        icon VARCHAR(50) DEFAULT 'ti-recycle',
        warna VARCHAR(20) DEFAULT '#10b981',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `;

    // Tabel Transaksi Bank Sampah
    const createBankSampahTransaksiTable = `
      CREATE TABLE IF NOT EXISTS bank_sampah_transaksi (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nasabah_id INT NOT NULL,
        kategori_id INT NOT NULL,
        jenis_transaksi ENUM('setor', 'tarik') DEFAULT 'setor',
        berat_kg DECIMAL(10,2) NOT NULL DEFAULT 0,
        total_rp BIGINT NOT NULL DEFAULT 0,
        catatan TEXT,
        tanggal DATE NOT NULL,
        petugas VARCHAR(100) DEFAULT 'Admin',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (nasabah_id) REFERENCES bank_sampah_nasabah(id) ON DELETE CASCADE,
        FOREIGN KEY (kategori_id) REFERENCES bank_sampah_kategori(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `;

    console.log('Mengeksekusi query pembuatan tabel bank_sampah_nasabah...');
    await pool.query(createBankSampahNasabahTable);
    console.log('✅ Tabel bank_sampah_nasabah berhasil dibuat (atau sudah ada).');

    console.log('Mengeksekusi query pembuatan tabel bank_sampah_kategori...');
    await pool.query(createBankSampahKategoriTable);
    console.log('✅ Tabel bank_sampah_kategori berhasil dibuat (atau sudah ada).');

    console.log('Mengeksekusi query pembuatan tabel bank_sampah_transaksi...');
    await pool.query(createBankSampahTransaksiTable);
    console.log('✅ Tabel bank_sampah_transaksi berhasil dibuat (atau sudah ada).');

    // Tabel Berita
    const createBeritaTable = `
      CREATE TABLE IF NOT EXISTS berita (
        id INT AUTO_INCREMENT PRIMARY KEY,
        judul VARCHAR(255) NOT NULL,
        kategori VARCHAR(100) DEFAULT 'Berita Desa',
        konten LONGTEXT NOT NULL,
        gambar VARCHAR(255) DEFAULT 'images/hero-bg.png',
        tanggal DATE NOT NULL,
        penulis VARCHAR(100) DEFAULT 'Admin',
        views INT DEFAULT 0
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `;
    console.log('Mengeksekusi query pembuatan tabel berita...');
    await pool.query(createBeritaTable);
    console.log('✅ Tabel berita berhasil dibuat.');

    // Seeding dummy berita
    console.log('Mengecek data di tabel berita...');
    const [rowsBerita] = await pool.query('SELECT COUNT(*) as count FROM berita');
    if (rowsBerita[0].count === 0) {
      console.log('Tabel berita masih kosong, melakukan seeding...');
      for (const b of dummyBerita) {
        await pool.query(
          'INSERT INTO berita (id, judul, kategori, konten, gambar, tanggal, penulis, views) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          [b.id, b.judul, b.kategori, b.konten, b.gambar, b.tanggal, b.penulis, b.views]
        );
      }
      console.log('✅ Seeding tabel berita berhasil.');
    } else {
      console.log('Tabel berita sudah memiliki data, melewati seeding.');
    }

    // =====================================================
    // Tabel Bantuan Sosial (Bansos)
    // =====================================================

    // Tabel Program Bansos
    const createBansosProgramTable = `
      CREATE TABLE IF NOT EXISTS bansos_program (
        id INT AUTO_INCREMENT PRIMARY KEY,
        nama_program VARCHAR(200) NOT NULL,
        singkatan VARCHAR(50),
        sumber_dana VARCHAR(100),
        deskripsi TEXT,
        besaran VARCHAR(100),
        periode VARCHAR(50),
        icon VARCHAR(50) DEFAULT 'ti-heart-handshake',
        warna VARCHAR(20) DEFAULT '#0891b2',
        status ENUM('Aktif', 'Selesai', 'Ditangguhkan') DEFAULT 'Aktif',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `;

    // Tabel Penerima Bansos
    const createBansosPenerimaTable = `
      CREATE TABLE IF NOT EXISTS bansos_penerima (
        id INT AUTO_INCREMENT PRIMARY KEY,
        program_id INT NOT NULL,
        nik VARCHAR(20) NOT NULL,
        nama VARCHAR(150) NOT NULL,
        alamat TEXT,
        rt VARCHAR(5),
        rw VARCHAR(5),
        status_penyaluran ENUM('Belum Disalurkan', 'Sudah Disalurkan', 'Dikembalikan') DEFAULT 'Belum Disalurkan',
        tanggal_penyaluran DATE,
        tahun_anggaran INT DEFAULT 2026,
        periode VARCHAR(50),
        keterangan TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (program_id) REFERENCES bansos_program(id) ON DELETE CASCADE,
        INDEX idx_nik (nik),
        INDEX idx_program (program_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `;

    console.log('Mengeksekusi query pembuatan tabel bansos_program...');
    await pool.query(createBansosProgramTable);
    console.log('✅ Tabel bansos_program berhasil dibuat (atau sudah ada).');

    console.log('Mengeksekusi query pembuatan tabel bansos_penerima...');
    await pool.query(createBansosPenerimaTable);
    console.log('Proses Inisialisasi Bank Sampah Selesai.');

    // =====================================================
    // Tabel Musyawarah Desa (Musdes) Online
    // =====================================================

    // Tabel Topik Musyawarah
    const createMusdesTopikTable = `
      CREATE TABLE IF NOT EXISTS musdes_topik (
        id INT AUTO_INCREMENT PRIMARY KEY,
        judul VARCHAR(255) NOT NULL,
        deskripsi TEXT NOT NULL,
        kategori VARCHAR(100) DEFAULT 'Umum',
        status ENUM('Aktif', 'Ditutup', 'Terjadwal') DEFAULT 'Aktif',
        dibuat_oleh VARCHAR(150) NOT NULL,
        role_pembuat ENUM('admin', 'operator', 'user') DEFAULT 'admin',
        jumlah_komentar INT DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `;

    // Tabel Komentar Musyawarah
    const createMusdesKomentarTable = `
      CREATE TABLE IF NOT EXISTS musdes_komentar (
        id INT AUTO_INCREMENT PRIMARY KEY,
        topik_id INT NOT NULL,
        parent_id INT DEFAULT NULL,
        nama VARCHAR(150) NOT NULL,
        role_penulis ENUM('admin', 'operator', 'user') DEFAULT 'user',
        isi TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (topik_id) REFERENCES musdes_topik(id) ON DELETE CASCADE,
        FOREIGN KEY (parent_id) REFERENCES musdes_komentar(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `;

    // Tabel Polling Musyawarah
    const createMusdesPollingTable = `
      CREATE TABLE IF NOT EXISTS musdes_polling (
        id INT AUTO_INCREMENT PRIMARY KEY,
        topik_id INT NOT NULL,
        judul VARCHAR(255) NOT NULL,
        opsi JSON NOT NULL,
        deadline DATETIME DEFAULT NULL,
        total_votes INT DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (topik_id) REFERENCES musdes_topik(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `;

    // Tabel Votes Individual
    const createMusdesVotesTable = `
      CREATE TABLE IF NOT EXISTS musdes_votes (
        id INT AUTO_INCREMENT PRIMARY KEY,
        polling_id INT NOT NULL,
        username VARCHAR(50) NOT NULL,
        opsi_index INT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (polling_id) REFERENCES musdes_polling(id) ON DELETE CASCADE,
        UNIQUE KEY unique_vote (polling_id, username)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `;

    console.log('Mengeksekusi query pembuatan tabel musdes_topik...');
    await pool.query(createMusdesTopikTable);
    console.log('✅ Tabel musdes_topik berhasil dibuat (atau sudah ada).');

    console.log('Mengeksekusi query pembuatan tabel musdes_komentar...');
    await pool.query(createMusdesKomentarTable);
    console.log('✅ Tabel musdes_komentar berhasil dibuat (atau sudah ada).');

    console.log('Mengeksekusi query pembuatan tabel musdes_polling...');
    await pool.query(createMusdesPollingTable);
    console.log('✅ Tabel musdes_polling berhasil dibuat (atau sudah ada).');

    console.log('Mengeksekusi query pembuatan tabel musdes_votes...');
    await pool.query(createMusdesVotesTable);
    console.log('✅ Tabel musdes_votes berhasil dibuat (atau sudah ada).');

    // =====================================================
    // Seeding Users (Admin & Operator)
    // =====================================================
    console.log('Memeriksa akun admin & operator...');
    const [existingUsers] = await pool.query('SELECT username FROM users');
    if (existingUsers.length === 0) {
      const adminPassword = process.env.ADMIN_PASSWORD || 'admin123';
      const adminHash = await bcrypt.hash(adminPassword, 10);
      const operatorHash = await bcrypt.hash('operator123', 10);
      
      await pool.query('INSERT INTO users (username, password, nama, role) VALUES (?, ?, ?, ?)', ['admin', adminHash, 'Administrator Desa', 'admin']);
      await pool.query('INSERT INTO users (username, password, nama, role) VALUES (?, ?, ?, ?)', ['operator', operatorHash, 'Operator Desa', 'operator']);
      console.log('✅ Akun admin dan operator berhasil di-seed.');
    } else {
      console.log('✅ Akun admin dan operator sudah ada.');
    }

    console.log('Menjalankan migrasi tabel fitur tambahan...');
    await ensureExtraTables();
    console.log('✅ Tabel fitur tambahan siap.');

  } catch (error) {
    console.error('❌ Gagal inisialisasi database:', error);
  } finally {
    process.exit();
  }
}

initDB();
