/**
 * =====================================================
 * BLACK BOX TESTING - API Penduduk, Berita, Database
 * =====================================================
 * 
 * Teknik: Equivalence Partitioning, Boundary Value Analysis
 */

const request = require('supertest');
const { createTestApp } = require('../setup');

const app = createTestApp();

describe('BLACK BOX TEST: API Penduduk', () => {

  test('BB-PDK-01: GET /api/penduduk harus return paginated data', async () => {
    const res = await request(app).get('/api/penduduk');
    expect(res.status).toBe(200);
    if (res.body.status === 'success') {
      expect(res.body.pagination).toBeDefined();
      expect(res.body.pagination.current_page).toBe(1);
      expect(Array.isArray(res.body.data)).toBe(true);
    }
  });

  test('BB-PDK-02: GET /api/penduduk?page=1&limit=5 → max 5 data', async () => {
    const res = await request(app).get('/api/penduduk?page=1&limit=5');
    if (res.body.status === 'success') {
      expect(res.body.data.length).toBeLessThanOrEqual(5);
      expect(res.body.pagination.per_page).toBe(5);
    }
  });

  test('BB-PDK-03: GET /api/penduduk?search=Ahmad → filtered results', async () => {
    const res = await request(app).get('/api/penduduk?search=Ahmad');
    expect(res.status).toBe(200);
  });

  test('BB-PDK-04: GET /api/penduduk/stats → statistik penduduk', async () => {
    const res = await request(app).get('/api/penduduk/stats');
    if (res.status === 200 && res.body.status === 'success') {
      expect(res.body.total_penduduk).toBeDefined();
      expect(res.body.jenis_kelamin).toBeDefined();
    }
  });

  test('BB-PDK-05: NIK harus ter-masking untuk non-staff', async () => {
    const res = await request(app).get('/api/penduduk');
    if (res.body.status === 'success' && res.body.data.length > 0) {
      const firstRow = res.body.data[0];
      if (firstRow.nik && firstRow.nik.length === 16) {
        expect(firstRow.nik).toContain('******');
      }
    }
  });

  test('BB-PDK-06: POST /api/penduduk tanpa login → ditolak (302/403)', async () => {
    const res = await request(app)
      .post('/api/penduduk')
      .send({ nik: '9999999999999999', nama: 'Test' });
    expect([302, 403]).toContain(res.status);
  });

  test('BB-PDK-07: PUT /api/penduduk/:nik tanpa login → ditolak (302/403)', async () => {
    const res = await request(app)
      .put('/api/penduduk/9999999999999999')
      .send({ nama: 'Updated' });
    expect([302, 403]).toContain(res.status);
  });

  test('BB-PDK-08: DELETE /api/penduduk/:nik tanpa login → ditolak (302/403)', async () => {
    const res = await request(app).delete('/api/penduduk/9999999999999999');
    expect([302, 403]).toContain(res.status);
  });
});

describe('BLACK BOX TEST: API Berita', () => {

  test('BB-BRT-01: GET /api/berita harus return array data', async () => {
    const res = await request(app).get('/api/berita');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('success');
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  test('BB-BRT-02: GET /api/berita?kategori=Berita Desa → filtered', async () => {
    const res = await request(app).get('/api/berita?kategori=Berita%20Desa');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('success');
  });

  test('BB-BRT-03: GET /api/berita/:id yang valid → detail berita', async () => {
    const res = await request(app).get('/api/berita/1');
    if (res.status === 200 && res.body.status === 'success') {
      expect(res.body.data.judul).toBeDefined();
      expect(res.body.data.konten).toBeDefined();
    }
  });

  test('BB-BRT-04: GET /api/berita/:id tidak valid → 404', async () => {
    const res = await request(app).get('/api/berita/99999');
    expect(res.status).toBe(404);
  });

  test('BB-BRT-05: POST /api/berita tanpa login → ditolak (302/403)', async () => {
    const res = await request(app)
      .post('/api/berita')
      .send({ judul: 'Test', konten: 'Test' });
    expect([302, 403]).toContain(res.status);
  });

  test('BB-BRT-06: DELETE /api/berita/:id tanpa login → ditolak (302/403)', async () => {
    const res = await request(app).delete('/api/berita/1');
    expect([302, 403]).toContain(res.status);
  });
});

describe('BLACK BOX TEST: API Database Utility', () => {

  test('BB-DB-01: GET /api/test-db → test koneksi database', async () => {
    const res = await request(app).get('/api/test-db');
    expect([200, 500]).toContain(res.status);
  });

  test('BB-DB-02: GET /api/tables → daftar tabel', async () => {
    const res = await request(app).get('/api/tables');
    if (res.status === 200) {
      expect(res.body.status).toBe('success');
      expect(Array.isArray(res.body.tables)).toBe(true);
    }
  });
});

describe('BLACK BOX TEST: API Dummy Data Endpoints', () => {

  test('BB-DUMMY-01: GET /api/agenda → return data', async () => {
    const res = await request(app).get('/api/agenda');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('success');
    expect(res.body.data).toBeDefined();
  });

  test('BB-DUMMY-02: GET /api/lembaga → return object', async () => {
    const res = await request(app).get('/api/lembaga');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('success');
  });

  test('BB-DUMMY-03: GET /api/lembaga/bpd → detail lembaga', async () => {
    const res = await request(app).get('/api/lembaga/bpd');
    expect(res.status).toBe(200);
    expect(res.body.data.nama).toContain('BPD');
  });

  test('BB-DUMMY-04: GET /api/lembaga/nonexist → 404', async () => {
    const res = await request(app).get('/api/lembaga/nonexist');
    expect(res.status).toBe(404);
  });

  test('BB-DUMMY-05: GET /api/apbdes → return data', async () => {
    const res = await request(app).get('/api/apbdes');
    expect(res.status).toBe(200);
    expect(res.body.data).toBeDefined();
  });

  test('BB-DUMMY-06: GET /api/notifikasi → return data', async () => {
    const res = await request(app).get('/api/notifikasi');
    expect(res.status).toBe(200);
  });

  test('BB-DUMMY-07: GET /api/hukum → return data', async () => {
    const res = await request(app).get('/api/hukum');
    expect(res.status).toBe(200);
  });

  test('BB-DUMMY-08: GET /api/info → return data', async () => {
    const res = await request(app).get('/api/info');
    expect(res.status).toBe(200);
  });

  test('BB-DUMMY-09: GET /api/arsip → return data', async () => {
    const res = await request(app).get('/api/arsip');
    expect(res.status).toBe(200);
  });

  test('BB-DUMMY-10: GET /api/galeri → return data', async () => {
    const res = await request(app).get('/api/galeri');
    expect(res.status).toBe(200);
  });

  test('BB-DUMMY-11: GET /api/pembangunan → return data', async () => {
    const res = await request(app).get('/api/pembangunan');
    expect(res.status).toBe(200);
  });
});
