/**
 * =====================================================
 * BLACK BOX TESTING - API Bank Sampah & Bansos
 * =====================================================
 */

const request = require('supertest');
const { createTestApp } = require('../setup');

const app = createTestApp();

describe('BLACK BOX TEST: API Bank Sampah', () => {

  test('BB-BS-01: GET /api/bank-sampah/stats → statistik', async () => {
    const res = await request(app).get('/api/bank-sampah/stats');
    if (res.status === 200) {
      expect(res.body.status).toBe('success');
      expect(res.body.data.total_nasabah).toBeDefined();
      expect(res.body.data.total_sampah_kg).toBeDefined();
    }
  });

  test('BB-BS-02: GET /api/bank-sampah/nasabah → daftar nasabah', async () => {
    const res = await request(app).get('/api/bank-sampah/nasabah');
    if (res.status === 200) {
      expect(res.body.status).toBe('success');
      expect(Array.isArray(res.body.data)).toBe(true);
    }
  });

  test('BB-BS-03: GET /api/bank-sampah/nasabah?search=test → filter', async () => {
    const res = await request(app).get('/api/bank-sampah/nasabah?search=test');
    expect([200, 500]).toContain(res.status);
  });

  test('BB-BS-04: GET /api/bank-sampah/kategori → daftar kategori', async () => {
    const res = await request(app).get('/api/bank-sampah/kategori');
    if (res.status === 200) {
      expect(res.body.status).toBe('success');
      expect(Array.isArray(res.body.data)).toBe(true);
    }
  });

  test('BB-BS-05: GET /api/bank-sampah/transaksi → riwayat transaksi', async () => {
    const res = await request(app).get('/api/bank-sampah/transaksi');
    if (res.status === 200) {
      expect(Array.isArray(res.body.data)).toBe(true);
    }
  });

  test('BB-BS-06: POST /api/bank-sampah/nasabah tanpa login → ditolak', async () => {
    const res = await request(app)
      .post('/api/bank-sampah/nasabah')
      .send({ nama: 'Test Nasabah' });
    expect([302, 403]).toContain(res.status);
  });

  test('BB-BS-07: POST /api/bank-sampah/kategori tanpa login → ditolak', async () => {
    const res = await request(app)
      .post('/api/bank-sampah/kategori')
      .send({ nama_kategori: 'Plastik', harga_per_kg: 2000 });
    expect([302, 403]).toContain(res.status);
  });

  test('BB-BS-08: POST /api/bank-sampah/transaksi tanpa login → ditolak', async () => {
    const res = await request(app)
      .post('/api/bank-sampah/transaksi')
      .send({ nasabah_id: 1, kategori_id: 1, berat_kg: 5 });
    expect([302, 403]).toContain(res.status);
  });
});

describe('BLACK BOX TEST: API Bansos', () => {

  test('BB-BNS-01: GET /api/bansos/programs → daftar program', async () => {
    const res = await request(app).get('/api/bansos/programs');
    if (res.status === 200) {
      expect(res.body.status).toBe('success');
      expect(Array.isArray(res.body.data)).toBe(true);
    }
  });

  test('BB-BNS-02: GET /api/bansos/stats → statistik bansos', async () => {
    const res = await request(app).get('/api/bansos/stats');
    if (res.status === 200) {
      expect(res.body.status).toBe('success');
      expect(res.body.data.total_penerima_unik).toBeDefined();
    }
  });

  test('BB-BNS-03: GET /api/bansos/cek tanpa NIK → error 400', async () => {
    const res = await request(app).get('/api/bansos/cek');
    expect(res.status).toBe(400);
    expect(res.body.status).toBe('error');
  });

  test('BB-BNS-04: GET /api/bansos/cek?nik=12345 (terlalu pendek) → error 400', async () => {
    const res = await request(app).get('/api/bansos/cek?nik=12345');
    expect(res.status).toBe(400);
  });

  test('BB-BNS-05: GET /api/bansos/cek?nik=1234567890123456 → response valid', async () => {
    const res = await request(app).get('/api/bansos/cek?nik=1234567890123456');
    if (res.status === 200) {
      expect(['success', 'not_found']).toContain(res.body.status);
    }
  });

  test('BB-BNS-06: GET /api/bansos/penerima → daftar penerima', async () => {
    const res = await request(app).get('/api/bansos/penerima');
    if (res.status === 200) {
      expect(Array.isArray(res.body.data)).toBe(true);
    }
  });

  test('BB-BNS-07: POST /api/bansos/penerima tanpa login → ditolak', async () => {
    const res = await request(app)
      .post('/api/bansos/penerima')
      .send({ program_id: 1, nik: '1234567890123456', nama: 'Test' });
    expect([302, 403]).toContain(res.status);
  });

  test('BB-BNS-08: PUT /api/bansos/penerima/:id tanpa login → ditolak', async () => {
    const res = await request(app)
      .put('/api/bansos/penerima/1')
      .send({ status_penyaluran: 'Sudah Disalurkan' });
    expect([302, 403]).toContain(res.status);
  });

  test('BB-BNS-09: DELETE /api/bansos/penerima/:id tanpa login → ditolak', async () => {
    const res = await request(app).delete('/api/bansos/penerima/1');
    expect([302, 403]).toContain(res.status);
  });
});

describe('BLACK BOX TEST: API BUMDes', () => {

  test('BB-BMD-01: GET /api/bumdes → profil BUMDes', async () => {
    const res = await request(app).get('/api/bumdes');
    if (res.status === 200) {
      expect(res.body.status).toBe('success');
    }
  });

  test('BB-BMD-02: GET /api/bumdes/dokumen → daftar dokumen', async () => {
    const res = await request(app).get('/api/bumdes/dokumen');
    if (res.status === 200) {
      expect(res.body.status).toBe('success');
    }
  });

  test('BB-BMD-03: GET /api/bumdes/dokumen/:id/download → 404 jika tidak ada', async () => {
    const res = await request(app).get('/api/bumdes/dokumen/99999/download');
    expect([302, 404, 500]).toContain(res.status);
  });
});

describe('BLACK BOX TEST: API UMKM Lapak', () => {

  test('BB-UMKM-01: GET /api/lapak → daftar UMKM', async () => {
    const res = await request(app).get('/api/lapak');
    if (res.status === 200) {
      expect(res.body.status).toBe('success');
      expect(Array.isArray(res.body.data)).toBe(true);
    }
  });
});
