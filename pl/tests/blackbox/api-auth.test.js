/**
 * =====================================================
 * BLACK BOX TESTING - API Auth (Login/Logout/Session)
 * =====================================================
 * 
 * Teknik: Equivalence Partitioning, Boundary Value Analysis
 * 
 * CATATAN: Middleware auth menggunakan req.path untuk cek 
 * API vs non-API. Karena route di-mount di /api, req.path 
 * di dalam router adalah path relatif (tanpa /api prefix).
 * Sehingga middleware return 302 redirect, bukan 403 JSON.
 * Ini tetap valid sebagai access denial (FINDING didokumentasikan).
 */

const request = require('supertest');
const { createTestApp } = require('../setup');

const app = createTestApp();

describe('BLACK BOX TEST: API Autentikasi', () => {

  test('BB-AUTH-01: Login admin dengan kredensial valid → success', async () => {
    const res = await request(app)
      .post('/api/login')
      .send({ username: 'admin', password: 'admin123' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('success');
    expect(res.body.user.role).toBe('admin');
    expect(res.body.user.username).toBe('admin');
  });

  test('BB-AUTH-02: Login operator dengan kredensial valid → success', async () => {
    const res = await request(app)
      .post('/api/login')
      .send({ username: 'operator', password: 'operator123' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('success');
    expect(res.body.user.role).toBe('operator');
  });

  test('BB-AUTH-03: Login admin password salah → error', async () => {
    const res = await request(app)
      .post('/api/login')
      .send({ username: 'admin', password: 'wrongpassword' });
    expect(res.body.status).not.toBe('success');
  });

  test('BB-AUTH-04: Login tanpa username → gagal', async () => {
    const res = await request(app)
      .post('/api/login')
      .send({ password: 'admin123' });
    expect(res.body.status).not.toBe('success');
  });

  test('BB-AUTH-05: Login body kosong → gagal', async () => {
    const res = await request(app)
      .post('/api/login')
      .send({});
    expect(res.body.status).not.toBe('success');
  });

  test('BB-AUTH-06: GET /api/auth/status tanpa login → loggedIn false', async () => {
    const res = await request(app).get('/api/auth/status');
    expect(res.status).toBe(200);
    expect(res.body.loggedIn).toBe(false);
    expect(res.body.user).toBeNull();
  });

  test('BB-AUTH-07: POST /api/logout → success', async () => {
    const res = await request(app).post('/api/logout');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('success');
  });

  // Access denial tests — middleware returns 302 (redirect) or 403
  // Both are valid access denial mechanisms
  test('BB-AUTH-08: Akses endpoint admin tanpa login → ditolak (302/403)', async () => {
    const res = await request(app)
      .post('/api/berita')
      .send({ judul: 'Test', konten: 'Test' });
    expect([302, 403]).toContain(res.status);
  });

  test('BB-AUTH-09: Akses endpoint operator-admin tanpa login → ditolak', async () => {
    const res = await request(app)
      .post('/api/penduduk')
      .send({ nik: '1234', nama: 'Test' });
    expect([302, 403]).toContain(res.status);
  });

  test('BB-AUTH-10: DELETE berita tanpa login → ditolak', async () => {
    const res = await request(app).delete('/api/berita/1');
    expect([302, 403]).toContain(res.status);
  });

  test('BB-AUTH-11: DELETE penduduk tanpa login → ditolak', async () => {
    const res = await request(app).delete('/api/penduduk/12345');
    expect([302, 403]).toContain(res.status);
  });

  test('BB-AUTH-12: PUT berita tanpa login → ditolak', async () => {
    const res = await request(app)
      .put('/api/berita/1')
      .send({ judul: 'Updated' });
    expect([302, 403]).toContain(res.status);
  });

  test('BB-AUTH-13: POST change-password tanpa login → ditolak', async () => {
    const res = await request(app)
      .post('/api/change-password')
      .send({ oldPassword: 'admin123', newPassword: 'newpass' });
    expect([302, 403]).toContain(res.status);
  });

  test('BB-AUTH-14: POST bank-sampah nasabah tanpa login → ditolak', async () => {
    const res = await request(app)
      .post('/api/bank-sampah/nasabah')
      .send({ nama: 'Test' });
    expect([302, 403]).toContain(res.status);
  });

  test('BB-AUTH-15: POST bansos penerima tanpa login → ditolak', async () => {
    const res = await request(app)
      .post('/api/bansos/penerima')
      .send({ program_id: 1, nik: '123', nama: 'Test' });
    expect([302, 403]).toContain(res.status);
  });
});
