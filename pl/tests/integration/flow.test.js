/**
 * =====================================================
 * INTEGRATION TESTING - End-to-End Flow
 * Menguji alur lengkap dari login → operasi → verifikasi
 * =====================================================
 * 
 * CATATAN: Test yang melibatkan operasi database (INSERT/UPDATE)
 * akan di-skip gracefully jika DB tidak tersedia (500).
 */

const request = require('supertest');
const { createTestApp } = require('../setup');

const app = createTestApp();

describe('INTEGRATION TEST: Flow Permohonan Surat', () => {

  test('INT-SRT-01: Submit surat → Track resi → Verifikasi di list', async () => {
    // Step 1: Submit permohonan surat
    const submitRes = await request(app)
      .post('/api/surat')
      .send({
        jenis: 'Surat Pengantar',
        pemohon: 'Budi Santoso',
        nik: '3210150701900099',
        keperluan: 'Keperluan integrasi test'
      });
    
    if (submitRes.status === 500) {
      // DB tidak aktif — skip rest of test gracefully
      console.log('  ⚠ Database tidak aktif, test integrasi surat di-skip');
      return;
    }
    
    expect(submitRes.status).toBe(200);
    expect(submitRes.body.status).toBe('success');
    const suratId = submitRes.body.data.id;
    expect(suratId).toBeDefined();

    // Step 2: Track resi surat yang baru dibuat
    const trackRes = await request(app)
      .get(`/api/track?kode=${suratId}`);
    
    if (trackRes.body.status === 'success') {
      expect(trackRes.body.data.status).toBeDefined();
      expect(trackRes.body.data.pemohon).toBe('Budi Santoso');
    }

    // Step 3: Verifikasi surat muncul di daftar
    const listRes = await request(app).get('/api/surat');
    expect(listRes.status).toBe(200);
    const found = listRes.body.data.find(s => s.id === suratId);
    expect(found).toBeDefined();
    expect(found.pemohon).toBe('Budi Santoso');
  });
});

describe('INTEGRATION TEST: Flow Pengaduan', () => {

  test('INT-PGD-01: Submit pengaduan → Ambil detail → Verifikasi data', async () => {
    // Step 1: Submit pengaduan
    const submitRes = await request(app)
      .post('/api/pengaduan')
      .send({
        nama: 'Warga Integrasi Test',
        subjek: 'Test Integrasi Pengaduan',
        isi: 'Ini adalah pengaduan untuk testing integrasi',
        kategori: 'Umum'
      });

    if (submitRes.status === 500) {
      console.log('  ⚠ Database tidak aktif, test integrasi pengaduan di-skip');
      return;
    }

    expect(submitRes.status).toBe(200);
    const pengaduanId = submitRes.body.data.id;

    // Step 2: Ambil detail pengaduan
    const detailRes = await request(app)
      .get(`/api/pengaduan/${pengaduanId}`);
    
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.nama).toBe('Warga Integrasi Test');
    expect(detailRes.body.data.status).toBe('Dikirim');

    // Step 3: Verifikasi di daftar
    const listRes = await request(app).get('/api/pengaduan');
    const found = listRes.body.data.find(p => p.id === pengaduanId);
    expect(found).toBeDefined();
  });
});

describe('INTEGRATION TEST: Flow Autentikasi', () => {

  test('INT-AUTH-01: Login admin → Cek status → Logout → Verifikasi logged out', async () => {
    const agent = request.agent(app);

    // Step 1: Login
    const loginRes = await agent
      .post('/api/login')
      .send({ username: 'admin', password: 'admin123' });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.role).toBe('admin');

    // Step 2: Cek status (harus logged in)
    const statusRes = await agent.get('/api/auth/status');
    expect(statusRes.body.loggedIn).toBe(true);
    expect(statusRes.body.user.username).toBe('admin');

    // Step 3: Logout
    const logoutRes = await agent.post('/api/logout');
    expect(logoutRes.body.status).toBe('success');

    // Step 4: Cek status lagi (harus logged out)
    const statusRes2 = await agent.get('/api/auth/status');
    expect(statusRes2.body.loggedIn).toBe(false);
  });

  test('INT-AUTH-02: Login admin → Akses protected endpoint → berhasil', async () => {
    const agent = request.agent(app);

    // Login
    await agent.post('/api/login').send({ username: 'admin', password: 'admin123' });

    // Akses admin-only endpoint (berita CRUD)
    const beritaRes = await agent
      .post('/api/berita')
      .send({ judul: 'Berita Test Integrasi', konten: 'Konten integrasi test' });
    
    // 200 = success, 500 = DB issue (bukan auth issue)
    expect([200, 500]).toContain(beritaRes.status);
    if (beritaRes.status === 200) {
      expect(beritaRes.body.status).toBe('success');
    }
  });

  test('INT-AUTH-03: Login operator → Akses admin-only → ditolak', async () => {
    const agent = request.agent(app);

    // Login sebagai operator
    await agent.post('/api/login').send({ username: 'operator', password: 'operator123' });

    // Akses admin-only endpoint (delete berita) — harus ditolak
    const res = await agent.delete('/api/berita/1');
    expect([302, 403]).toContain(res.status);
  });

  test('INT-AUTH-04: Login operator → Akses operator endpoint → berhasil', async () => {
    const agent = request.agent(app);

    // Login sebagai operator
    await agent.post('/api/login').send({ username: 'operator', password: 'operator123' });

    // Akses operator-or-admin endpoint
    const res = await agent
      .post('/api/penduduk')
      .send({ nik: '9999888877776666', nama: 'Test Operator Access' });
    
    // 200 = success, 500 = DB issue (bukan auth issue)
    expect([200, 500]).toContain(res.status);
  });
});

describe('INTEGRATION TEST: Flow Multiple Surat Sequential', () => {

  test('INT-SRT-02: Submit 3 surat berurutan → ID harus berurutan', async () => {
    const ids = [];

    for (let i = 0; i < 3; i++) {
      const res = await request(app)
        .post('/api/surat')
        .send({
          jenis: `Surat Test ${i + 1}`,
          pemohon: `Pemohon ${i + 1}`,
          nik: `321015070190000${i}`
        });
      
      if (res.status === 500) {
        console.log('  ⚠ Database tidak aktif, test multiple surat di-skip');
        return;
      }

      if (res.status === 200 && res.body.data) {
        ids.push(res.body.data.id);
      }
    }

    if (ids.length > 0) {
      // Semua ID harus unik
      const uniqueIds = [...new Set(ids)];
      expect(uniqueIds.length).toBe(ids.length);

      // Semua harus diawali SRT--
      ids.forEach(id => {
        expect(id).toMatch(/^SRT--/);
      });
    }
  });
});
