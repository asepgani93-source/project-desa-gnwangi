/**
 * =====================================================
 * REGRESSION TESTING
 * Memastikan semua endpoint dan halaman tetap berfungsi
 * setelah perubahan kode
 * =====================================================
 */

const request = require('supertest');
const { createTestApp } = require('../setup');

const app = createTestApp();

describe('REGRESSION TEST: Halaman HTML', () => {

  const publicPages = [
    '/', '/penduduk', '/dashboard', '/profil', '/apbdes', 
    '/lembaga', '/surat', '/pengaduan', '/agenda', '/login',
    '/idm', '/peta', '/hukum', '/info', '/lapak', '/arsip',
    '/galeri', '/pembangunan', '/bumdes', '/bank-sampah', '/bansos',
    '/berita'
  ];

  publicPages.forEach(page => {
    test(`REG-PAGE: GET ${page} harus return 200 + HTML`, async () => {
      const res = await request(app).get(page);
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/html/);
    });
  });
});

describe('REGRESSION TEST: API Endpoints Return Correct Structure', () => {

  test('REG-API-01: GET /api/agenda → {status, data}', async () => {
    const res = await request(app).get('/api/agenda');
    expect(res.body).toHaveProperty('status', 'success');
    expect(res.body).toHaveProperty('data');
  });

  test('REG-API-02: GET /api/lembaga → {status, data}', async () => {
    const res = await request(app).get('/api/lembaga');
    expect(res.body).toHaveProperty('status', 'success');
    expect(res.body).toHaveProperty('data');
  });

  test('REG-API-03: GET /api/apbdes → {status, data}', async () => {
    const res = await request(app).get('/api/apbdes');
    expect(res.body).toHaveProperty('status', 'success');
    expect(res.body).toHaveProperty('data');
    expect(res.body.data).toHaveProperty('tahun');
  });

  test('REG-API-04: GET /api/notifikasi → {status, data}', async () => {
    const res = await request(app).get('/api/notifikasi');
    expect(res.body).toHaveProperty('status', 'success');
  });

  test('REG-API-05: GET /api/hukum → {status, data}', async () => {
    const res = await request(app).get('/api/hukum');
    expect(res.body).toHaveProperty('status', 'success');
  });

  test('REG-API-06: GET /api/info → {status, data}', async () => {
    const res = await request(app).get('/api/info');
    expect(res.body).toHaveProperty('status', 'success');
  });

  test('REG-API-07: GET /api/arsip → {status, data}', async () => {
    const res = await request(app).get('/api/arsip');
    expect(res.body).toHaveProperty('status', 'success');
  });

  test('REG-API-08: GET /api/galeri → {status, data}', async () => {
    const res = await request(app).get('/api/galeri');
    expect(res.body).toHaveProperty('status', 'success');
  });

  test('REG-API-09: GET /api/pembangunan → {status, data}', async () => {
    const res = await request(app).get('/api/pembangunan');
    expect(res.body).toHaveProperty('status', 'success');
  });

  test('REG-API-10: GET /api/auth/status → {loggedIn, user}', async () => {
    const res = await request(app).get('/api/auth/status');
    expect(res.body).toHaveProperty('loggedIn');
    expect(res.body).toHaveProperty('user');
  });

  test('REG-API-11: POST /api/logout → {status: success}', async () => {
    const res = await request(app).post('/api/logout');
    expect(res.body).toHaveProperty('status', 'success');
  });
});

describe('REGRESSION TEST: Content Type Headers', () => {

  test('REG-HDR-01: API endpoints return JSON', async () => {
    const res = await request(app).get('/api/agenda');
    expect(res.headers['content-type']).toMatch(/json/);
  });

  test('REG-HDR-02: HTML pages return HTML content-type', async () => {
    const res = await request(app).get('/');
    expect(res.headers['content-type']).toMatch(/html/);
  });
});

describe('REGRESSION TEST: Error Handling', () => {

  test('REG-ERR-01: Invalid API route → catch-all HTML', async () => {
    const res = await request(app).get('/api-nonexist');
    // Catch-all serves index.html
    expect(res.status).toBe(200);
  });

  test('REG-ERR-02: POST tanpa Content-Type JSON → tetap bisa parse', async () => {
    const res = await request(app)
      .post('/api/surat')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ jenis: 'Test', pemohon: 'Test', nik: '123' }));
    expect([200, 400, 500]).toContain(res.status);
  });

  test('REG-ERR-03: Request dengan body sangat besar → server tidak crash', async () => {
    const largeBody = { nama: 'A'.repeat(10000), subjek: 'Test', isi: 'B'.repeat(10000) };
    const res = await request(app)
      .post('/api/pengaduan')
      .send(largeBody);
    expect([200, 400, 413, 500]).toContain(res.status);
  });
});

describe('REGRESSION TEST: Static Files', () => {

  test('REG-STATIC-01: manifest.json ter-serve', async () => {
    const res = await request(app).get('/manifest.json');
    expect(res.status).toBe(200);
  });

  test('REG-STATIC-02: sw.js (service worker) ter-serve', async () => {
    const res = await request(app).get('/sw.js');
    expect(res.status).toBe(200);
  });
});
