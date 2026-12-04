const express = require('express');
const router = express.Router();
const path = require('path');
const { requireWarga, requireStaffPage } = require('../middleware/auth');

// Halaman Login Khusus Admin & Operator (terpisah dari login warga di beranda)
router.get('/admin/login', (req, res) => res.sendFile(path.join(__dirname, '../views', 'login.html')));

// Halaman yang membutuhkan akses Admin / Operator (strict role boundary)
router.get('/admin', requireStaffPage(['admin', 'operator']), (req, res) => res.sendFile(path.join(__dirname, '../views', 'admin-panel.html')));
router.get('/admin-berita', requireStaffPage(['admin', 'operator']), (req, res) => res.sendFile(path.join(__dirname, '../views/berita', 'admin-berita.html')));
router.get('/admin-penduduk', requireStaffPage(['admin', 'operator']), (req, res) => res.sendFile(path.join(__dirname, '../views', 'admin-penduduk.html')));

// Halaman Layanan Mandiri Khusus Warga (role === 'user')
router.get('/layanan-mandiri', requireWarga, (req, res) => res.sendFile(path.join(__dirname, '../views', 'layanan-mandiri.html')));
router.get('/cetak-surat', (req, res) => res.sendFile(path.join(__dirname, '../views', 'cetak-surat.html')));

// Halaman Berita Publik
router.get('/berita', (req, res) => res.sendFile(path.join(__dirname, '../views/berita', 'berita.html')));

// Halaman Publik Lainnya
const pages = ['penduduk','dashboard','profil','sejarah-visi-misi','struktur-organisasi','gambaran-umum','apbdes','lembaga','surat','pengaduan','agenda','login','idm','peta','hukum','info','lapak','arsip','galeri','pembangunan','bumdes','bank-sampah','bansos','musdes'];
pages.forEach(page => {
  router.get(`/${page}`, (req, res) => res.sendFile(path.join(__dirname, '../views', `${page}.html`)));
});

router.get('/', (req, res) => res.sendFile(path.join(__dirname, '../views', 'index.html')));

module.exports = router;
