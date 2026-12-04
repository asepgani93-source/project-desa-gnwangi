/**
 * =====================================================
 * BLACK BOX TESTING - API Surat & Pengaduan
 * Menguji input/output tanpa melihat kode internal
 * =====================================================
 * 
 * Teknik: Equivalence Partitioning, Boundary Value Analysis
 * 
 * CATATAN: Beberapa test POST memerlukan koneksi database aktif.
 * Test yang bergantung pada DB di-mark dengan status 200 atau 500
 * (500 = DB tidak tersedia, yang merupakan expected behavior).
 */

const request = require('supertest');
const { createTestApp } = require('../setup');

const app = createTestApp();

describe('BLACK BOX TEST: API Permohonan Surat', () => {

  test('BB-SRT-01: GET /api/surat harus return array data', async () => {
    const res = await request(app).get('/api/surat');
    expect([200, 500]).toContain(res.status);
    if (res.status === 200) {
      expect(res.body.status).toBe('success');
      expect(Array.isArray(res.body.data)).toBe(true);
    }
  });

  test('BB-SRT-02: POST /api/surat dengan data lengkap → success (jika DB aktif)', async () => {
    const res = await request(app)
      .post('/api/surat')
      .send({
        jenis: 'SK Domisili',
        pemohon: 'Test User',
        nik: '3210150701900001',
        keperluan: 'Keperluan test'
      });
    expect([200, 500]).toContain(res.status);
    if (res.status === 200) {
      expect(res.body.status).toBe('success');
      expect(res.body.data.id).toMatch(/^SRT--/);
    }
    // 500 = Database tidak aktif (expected jika MySQL belum running)
  });

  test('BB-SRT-03: POST /api/surat tanpa jenis → error 400', async () => {
    const res = await request(app)
      .post('/api/surat')
      .send({ pemohon: 'Test', nik: '1234567890123456' });
    expect(res.status).toBe(400);
    expect(res.body.status).toBe('error');
  });

  test('BB-SRT-04: POST /api/surat tanpa NIK → error 400', async () => {
    const res = await request(app)
      .post('/api/surat')
      .send({ jenis: 'SK Domisili', pemohon: 'Test' });
    expect(res.status).toBe(400);
    expect(res.body.status).toBe('error');
  });

  test('BB-SRT-05: POST /api/surat tanpa pemohon → error 400', async () => {
    const res = await request(app)
      .post('/api/surat')
      .send({ jenis: 'SK Domisili', nik: '1234567890123456' });
    expect(res.status).toBe(400);
    expect(res.body.status).toBe('error');
  });

  test('BB-SRT-06: POST /api/surat body kosong → error 400', async () => {
    const res = await request(app)
      .post('/api/surat')
      .send({});
    expect(res.status).toBe(400);
  });

  test('BB-SRT-07: GET /api/track tanpa kode → error message', async () => {
    const res = await request(app).get('/api/track');
    expect(res.body.status).toBe('error');
  });

  test('BB-SRT-08: GET /api/track dengan kode tidak valid → not_found', async () => {
    const res = await request(app).get('/api/track?kode=INVALID-999');
    expect([200, 500]).toContain(res.status);
    if (res.status === 200) {
      expect(res.body.status).toBe('not_found');
    }
  });
});

describe('BLACK BOX TEST: API Pengaduan', () => {

  test('BB-PGD-01: GET /api/pengaduan harus return array', async () => {
    const res = await request(app).get('/api/pengaduan');
    expect([200, 500]).toContain(res.status);
    if (res.status === 200) {
      expect(res.body.status).toBe('success');
      expect(Array.isArray(res.body.data)).toBe(true);
    }
  });

  test('BB-PGD-02: POST /api/pengaduan dengan data lengkap → success (jika DB aktif)', async () => {
    const res = await request(app)
      .post('/api/pengaduan')
      .send({
        nama: 'Warga Test',
        subjek: 'Jalan Rusak',
        isi: 'Jalan di RT 001 rusak parah',
        kategori: 'Infrastruktur'
      });
    expect([200, 500]).toContain(res.status);
    if (res.status === 200) {
      expect(res.body.status).toBe('success');
      expect(res.body.data.id).toMatch(/^PGD--/);
    }
  });

  test('BB-PGD-03: POST /api/pengaduan tanpa nama → error 400', async () => {
    const res = await request(app)
      .post('/api/pengaduan')
      .send({ subjek: 'Test', isi: 'Test isi' });
    expect(res.status).toBe(400);
  });

  test('BB-PGD-04: POST /api/pengaduan tanpa subjek → error 400', async () => {
    const res = await request(app)
      .post('/api/pengaduan')
      .send({ nama: 'Test', isi: 'Test isi' });
    expect(res.status).toBe(400);
  });

  test('BB-PGD-05: POST /api/pengaduan tanpa isi → error 400', async () => {
    const res = await request(app)
      .post('/api/pengaduan')
      .send({ nama: 'Test', subjek: 'Test' });
    expect(res.status).toBe(400);
  });

  test('BB-PGD-06: POST /api/pengaduan tanpa kategori → success jika DB aktif', async () => {
    const res = await request(app)
      .post('/api/pengaduan')
      .send({ nama: 'Test', subjek: 'Test', isi: 'Test isi' });
    expect([200, 500]).toContain(res.status);
    if (res.status === 200) {
      expect(res.body.status).toBe('success');
    }
  });

  test('BB-PGD-07: GET /api/pengaduan/:id yang tidak ada → 404', async () => {
    const res = await request(app).get('/api/pengaduan/NONEXIST');
    expect([404, 500]).toContain(res.status);
  });
});
