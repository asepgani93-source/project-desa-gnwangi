// =====================================================
// Database Connection Module
// Menggunakan mysql2 dengan connection pool & promises
// + Auto-Start MySQL (XAMPP / Standalone) jika belum aktif
// =====================================================

const mysql = require('mysql2/promise');
const net = require('net');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
require('dotenv').config();

const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT, 10) || 3306;
const DB_USER = process.env.DB_USER || 'root';
const DB_PASSWORD = process.env.DB_PASSWORD || '';
const DB_NAME = process.env.DB_NAME || 'gunungwangi';

// Helper: periksa apakah port database sedang aktif & menerima koneksi
function isPortReachable(port, host = '127.0.0.1', timeout = 750) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(timeout);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => {
      socket.destroy();
      resolve(false);
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.connect(port, host);
  });
}

// Helper: otomatis menyalakan MySQL (XAMPP) di latar belakang jika belum aktif
async function ensureMySQLRunning() {
  // Hanya jalankan auto-start untuk host lokal
  if (DB_HOST !== 'localhost' && DB_HOST !== '127.0.0.1' && DB_HOST !== '::1') {
    return true;
  }

  const isUp = await isPortReachable(DB_PORT, '127.0.0.1');
  if (isUp) {
    return true; // Sudah aktif
  }

  console.log('⚡ Database MySQL belum aktif. Mengaktifkan MySQL secara otomatis di latar belakang...');

  // Cari lokasi mysqld.exe
  const candidates = [
    process.env.MYSQL_PATH,
    'C:\\xampp\\mysql\\bin\\mysqld.exe',
    'D:\\xampp\\mysql\\bin\\mysqld.exe',
    'E:\\xampp\\mysql\\bin\\mysqld.exe',
    'C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin\\mysqld.exe',
    'C:\\Program Files\\MySQL\\MySQL Server 8.4\\bin\\mysqld.exe'
  ].filter(Boolean);

  let mysqldPath = null;
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      mysqldPath = p;
      break;
    }
  }

  if (!mysqldPath) {
    console.warn('⚠️ Path mysqld.exe tidak ditemukan di C:\\xampp\\mysql\\bin\\mysqld.exe');
    return false;
  }

  // Tentukan direktori kerja XAMPP & file my.ini
  const binDir = path.dirname(mysqldPath);
  const xamppDir = path.dirname(binDir); // misal C:\xampp
  const iniPath = path.join(binDir, 'my.ini');
  const args = fs.existsSync(iniPath)
    ? [`--defaults-file=${iniPath}`, '--standalone']
    : ['--standalone'];

  try {
    const child = spawn(mysqldPath, args, {
      cwd: xamppDir,
      detached: true,
      stdio: 'ignore',
      windowsHide: true
    });
    child.unref();

    // Tunggu sampai MySQL siap menerima koneksi (hingga 6 detik)
    for (let i = 0; i < 15; i++) {
      await new Promise((r) => setTimeout(r, 400));
      const ready = await isPortReachable(DB_PORT, '127.0.0.1');
      if (ready) {
        console.log('🚀 MySQL berhasil diaktifkan secara otomatis!');
        return true;
      }
    }
  } catch (err) {
    console.error('❌ Gagal menjalankan MySQL otomatis:', err.message);
  }

  return false;
}

// Mulai pengecekan di background saat module di-load
const autoStartPromise = ensureMySQLRunning();

// Buat connection pool untuk performa yang lebih baik
const pool = mysql.createPool({
  host: DB_HOST,
  user: DB_USER,
  password: DB_PASSWORD,
  database: DB_NAME,
  port: DB_PORT,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// Test koneksi saat module di-load / dipanggil
async function testConnection() {
  await autoStartPromise;
  try {
    const connection = await pool.getConnection();
    console.log('✅ Berhasil terhubung ke database MySQL:', DB_NAME);
    connection.release();
    return true;
  } catch (error) {
    // Beri 1 kesempatan retry bila MySQL baru saja selesai booting
    try {
      await ensureMySQLRunning();
      await new Promise((r) => setTimeout(r, 800));
      const connection = await pool.getConnection();
      console.log('✅ Berhasil terhubung ke database MySQL:', DB_NAME);
      connection.release();
      return true;
    } catch (retryErr) {
      console.error('❌ Gagal terhubung ke database MySQL:', retryErr.message);
      return false;
    }
  }
}

module.exports = { pool, testConnection, ensureMySQLRunning };
