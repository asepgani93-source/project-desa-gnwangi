/**
 * =====================================================
 * INTEGRATION TESTING - Fitur Tambahan & Panel Terpadu
 * =====================================================
 */

const request = require('supertest');
const { createTestApp } = require('../setup');
const { pool } = require('../../db');

const app = createTestApp();

describe('INTEGRATION TEST: Halaman Baru & Otorisasi', () => {
  test('NEW-PAGE-01: GET /cetak-surat mengembalikan 200 + HTML', async () => {
    const res = await request(app).get('/cetak-surat');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/html/);
  });

  test('NEW-PAGE-02: GET /admin tanpa login redirect ke /admin/login', async () => {
    const res = await request(app).get('/admin');
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/admin/login');
  });

  test('NEW-PAGE-03: GET /layanan-mandiri tanpa login redirect ke /#layanan-mandiri', async () => {
    const res = await request(app).get('/layanan-mandiri');
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/#layanan-mandiri');
  });

  test('NEW-PAGE-03B: GET /admin/login tersedia (200 OK)', async () => {
    const res = await request(app).get('/admin/login');
    expect(res.status).toBe(200);
  });

  test('NEW-AUTH-01: Endpoint admin baru menolak akses tanpa login', async () => {
    const endpoints = [
      request(app).get('/api/admin/summary'),
      request(app).get('/api/users'),
      request(app).post('/api/lapak').send({ nama_pemilik: 'Test', jenis_usaha: 'Test' }),
      request(app).post('/api/agenda').send({ judul: 'Test', tanggal: '2026-12-01' }),
      request(app).post('/api/idm').send({ tahun: 2026, skor_idm: 0.7, status_desa: 'Maju' })
    ];
    const results = await Promise.all(endpoints);
    results.forEach(res => {
      expect([302, 403]).toContain(res.status);
    });
  });
});

describe('INTEGRATION TEST: Layanan Mandiri Warga, Surat/Pengaduan & Admin CRUD', () => {
  const adminAgent = request.agent(app);
  const wargaAgent = request.agent(app);
  let sampleNik = null;

  beforeAll(async () => {
    await adminAgent.post('/api/admin/login').send({ username: 'admin', password: 'admin123' });
    const [rows] = await pool.query("SELECT `COL 1` AS nik FROM siak_gunungwangi WHERE `COL 1` NOT LIKE '%NIK%' LIMIT 1");
    if (rows.length > 0) sampleNik = rows[0].nik;
  });

  test('NEW-PAGE-04: Admin dapat mengakses GET /admin & GET /api/admin/summary', async () => {
    const pageRes = await adminAgent.get('/admin');
    expect(pageRes.status).toBe(200);

    const sumRes = await adminAgent.get('/api/admin/summary');
    expect(sumRes.status).toBe(200);
    expect(sumRes.body.status).toBe('success');
    expect(sumRes.body.data).toHaveProperty('surat_menunggu');
  });

  test('NEW-WARGA-01: Login warga (default 12345678) -> Profil -> Ubah Password -> Reset oleh Admin', async () => {
    if (!sampleNik) return;

    // Pastikan password kembali ke default dulu (12345678)
    await adminAgent.post('/api/warga/reset-pin').send({ nik: sampleNik });

    const loginRes = await wargaAgent.post('/api/warga/login').send({ nik: sampleNik, password: '12345678' });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.role).toBe('user');

    const pageRes = await wargaAgent.get('/layanan-mandiri');
    expect(pageRes.status).toBe(200);

    const profRes = await wargaAgent.get('/api/warga/profil');
    expect(profRes.status).toBe(200);
    expect(profRes.body.data.profil.nik).toBe(sampleNik);

    const chgRes = await wargaAgent.post('/api/warga/change-pin').send({ oldPin: '12345678', newPin: 'warga2026' });
    expect(chgRes.status).toBe(200);
    expect(chgRes.body.status).toBe('success');

    // Verifikasi login menggunakan password baru yang ter-hash bcrypt
    const reLoginAgent = request.agent(app);
    const reLoginRes = await reLoginAgent.post('/api/warga/login').send({ nik: sampleNik, password: 'warga2026' });
    expect(reLoginRes.status).toBe(200);

    // Kembalikan password ke default (12345678) agar data tetap bersih
    const rstRes = await adminAgent.post('/api/warga/reset-pin').send({ nik: sampleNik });
    expect(rstRes.status).toBe(200);
  });

  test('NEW-AUTH-ISOLATION-01: Pembatasan form login & akses halaman/API antara Warga dan Admin', async () => {
    if (!sampleNik) return;

    // 1. Admin tidak bisa login via endpoint form warga
    const adminViaWarga = await request(app).post('/api/warga/login').send({ nik: 'admin', password: 'admin123' });
    expect(adminViaWarga.status).toBe(403);

    // 2. Warga NIK tidak bisa login via endpoint form admin
    const wargaViaAdmin = await request(app).post('/api/admin/login').send({ username: sampleNik, password: '12345678' });
    expect(wargaViaAdmin.status).toBe(403);

    // 3. Warga yang sudah login diblokir (403) saat mengakses halaman & API admin
    const [p1, p2, p3, a1, a2, a3, a4] = await Promise.all([
      wargaAgent.get('/admin'),
      wargaAgent.get('/admin-penduduk'),
      wargaAgent.get('/admin-berita'),
      wargaAgent.get('/api/admin/summary'),
      wargaAgent.post('/api/penduduk').send({ nik: '0000', nama: 'Test' }),
      wargaAgent.post('/api/lapak').send({ nama_pemilik: 'Test', jenis_usaha: 'Test' }),
      wargaAgent.get('/api/users')
    ]);
    [p1, p2, p3, a1, a2, a3, a4].forEach(r => expect(r.status).toBe(403));

    // 4. Admin dialihkan dari /layanan-mandiri & ditolak (403) pada API khusus warga
    const admWargaPage = await adminAgent.get('/layanan-mandiri');
    expect(admWargaPage.status).toBe(302);
    expect(admWargaPage.headers.location).toBe('/admin');

    const admWargaApi = await adminAgent.get('/api/warga/profil');
    expect(admWargaApi.status).toBe(403);
  });

  test('NEW-SURAT-PRIVACY-01: Masking NIK publik & pembatasan cetak GET /api/surat/:id', async () => {
    if (!sampleNik) return;

    const createRes = await request(app).post('/api/surat').send({
      jenis: 'SK Domisili',
      pemohon: 'Pemilik Sah Surat',
      nik: sampleNik,
      keperluan: 'Uji privasi surat'
    });
    expect(createRes.status).toBe(200);
    const srtId = createRes.body.data.id;

    // Publik melihat NIK termasking dan is_owner=false
    const pubList = await request(app).get('/api/surat');
    const pubRow = (pubList.body.data || []).find(r => r.id === srtId);
    expect(pubRow).toBeDefined();
    expect(pubRow.nik).toContain('******');
    expect(pubRow.is_owner).toBe(false);

    // Publik / bukan pemilik ditolak mencetak surat (403)
    const pubDetail = await request(app).get(`/api/surat/${srtId}`);
    expect(pubDetail.status).toBe(403);

    // Pemilik sah (wargaAgent) & Admin boleh mencetak surat (200)
    const ownerDetail = await wargaAgent.get(`/api/surat/${srtId}`);
    expect(ownerDetail.status).toBe(200);

    const adminDetail = await adminAgent.get(`/api/surat/${srtId}`);
    expect(adminDetail.status).toBe(200);

    await adminAgent.delete(`/api/surat/${srtId}`);
  });

  test('NEW-SURAT-01: Proses surat oleh admin & lacak resi', async () => {
    const createRes = await request(app).post('/api/surat').send({
      jenis: 'SK Domisili',
      pemohon: 'Test Fitur Baru',
      nik: '3210041507890099',
      keperluan: 'Pengujian cetak surat'
    });
    expect(createRes.status).toBe(200);
    const srtId = createRes.body.data.id;

    const updRes = await adminAgent.put(`/api/surat/${srtId}`).send({
      status: 'Selesai',
      nomor_surat: '470/TEST/2026',
      catatan_admin: 'Sudah ditandatangani'
    });
    expect(updRes.status).toBe(200);

    const trackRes = await request(app).get(`/api/track?kode=${srtId}`);
    expect(trackRes.status).toBe(200);
    expect(trackRes.body.data.status).toBe('Selesai');
    expect(trackRes.body.data.nomor_surat).toBe('470/TEST/2026');

    const delRes = await adminAgent.delete(`/api/surat/${srtId}`);
    expect(delRes.status).toBe(200);
  });

  test('NEW-PGD-01: Tanggapi pengaduan oleh admin & lacak resi PGD', async () => {
    const createRes = await request(app).post('/api/pengaduan').send({
      nama: 'Pelapor Test',
      subjek: 'Uji Lacak Pengaduan',
      isi: 'Isi pengaduan uji coba',
      kategori: 'Pelayanan'
    });
    expect(createRes.status).toBe(200);
    const pgdId = createRes.body.data.id;

    const updRes = await adminAgent.put(`/api/pengaduan/${pgdId}`).send({
      status: 'Selesai',
      balasan: 'Sudah ditindaklanjuti petugas.'
    });
    expect(updRes.status).toBe(200);

    const trackRes = await request(app).get(`/api/track?kode=${pgdId}`);
    expect(trackRes.status).toBe(200);
    expect(trackRes.body.status).toBe('success');
    expect(trackRes.body.data.balasan).toBe('Sudah ditindaklanjuti petugas.');

    const delRes = await adminAgent.delete(`/api/pengaduan/${pgdId}`);
    expect(delRes.status).toBe(200);
  });

  test('NEW-CRUD-01: CRUD UMKM Lapak, Agenda, Pembangunan & IDM', async () => {
    // Lapak
    const lpAdd = await adminAgent.post('/api/lapak').send({ nama_pemilik: 'UMKM Test', jenis_usaha: 'Kuliner Test' });
    expect(lpAdd.status).toBe(200);
    const lpId = lpAdd.body.data.id;
    const lpUpd = await adminAgent.put(`/api/lapak/${lpId}`).send({ jenis_usaha: 'Kuliner Updated' });
    expect(lpUpd.status).toBe(200);
    const lpDel = await adminAgent.delete(`/api/lapak/${lpId}`);
    expect(lpDel.status).toBe(200);

    // Agenda
    const agAdd = await adminAgent.post('/api/agenda').send({ judul: 'Agenda Test', tanggal: '2026-12-20' });
    expect(agAdd.status).toBe(200);
    const agDel = await adminAgent.delete(`/api/agenda/${agAdd.body.data.id}`);
    expect(agDel.status).toBe(200);

    // Pembangunan
    const pmAdd = await adminAgent.post('/api/pembangunan').send({ nama: 'Proyek Test', lokasi: 'RW 01', progres: 20 });
    expect(pmAdd.status).toBe(200);
    const pmUpd = await adminAgent.put(`/api/pembangunan/${pmAdd.body.data.id}`).send({ progres: 80 });
    expect(pmUpd.status).toBe(200);
    const pmDel = await adminAgent.delete(`/api/pembangunan/${pmAdd.body.data.id}`);
    expect(pmDel.status).toBe(200);

    // IDM
    const idmGet = await request(app).get('/api/idm');
    expect(idmGet.status).toBe(200);
    expect(Array.isArray(idmGet.body.data)).toBe(true);

    // Users CRUD
    const uAdd = await adminAgent.post('/api/users').send({ username: 'op_test_temp', nama: 'Op Temp', password: 'password123', role: 'operator' });
    expect(uAdd.status).toBe(200);
    const uList = await adminAgent.get('/api/users');
    expect(uList.body.data.some(u => u.username === 'op_test_temp')).toBe(true);
    const uDel = await adminAgent.delete(`/api/users/${uAdd.body.data.id}`);
    expect(uDel.status).toBe(200);
  });

  test('NEW-ARSIP-01: Warga ajukan akses arsip & Admin memproses', async () => {
    const arList = await request(app).get('/api/arsip');
    expect(arList.status).toBe(200);
    const firstArsip = arList.body.data[0];

    const reqRes = await request(app).post(`/api/arsip/${firstArsip.id}/request`).send({
      nama_pemohon: 'Pemohon Test',
      nik: '3210041507890061',
      keperluan: 'Keperluan verifikasi'
    });
    expect(reqRes.status).toBe(200);
    const reqId = reqRes.body.data.id;

    const updRes = await adminAgent.put(`/api/arsip/requests/${reqId}`).send({ status: 'Disetujui' });
    expect(updRes.status).toBe(200);

    await pool.query('DELETE FROM permohonan_akses_arsip WHERE id = ?', [reqId]);
  });

  test('NEW-PUBLIC-PRIVACY-01: Pemisahan data publik vs rahasia (Penduduk, Export, Bansos, Bank Sampah)', async () => {
    // 1. Publik melihat GET /api/penduduk dengan PII disensor/disembunyikan
    const pubPdk = await request(app).get('/api/penduduk?limit=2');
    expect(pubPdk.status).toBe(200);
    if (pubPdk.body.data && pubPdk.body.data.length > 0) {
      const row = pubPdk.body.data[0];
      expect(row.nik).toContain('******');
      expect(row.nama_ibu).toBe('[Terbatas]');
      expect(row.nama_ayah).toBe('[Terbatas]');
      expect(row.tempat_lahir).toBe('[Terbatas]');
      expect(row.tgl_lahir).toBe('[Terbatas]');
      expect(row.alamat).toBe('[Terbatas]');
      if (row.no_kk && row.no_kk !== '[Terbatas]') expect(row.no_kk).toContain('********');
    }

    // Admin melihat data penduduk utuh (unmasked)
    const admPdk = await adminAgent.get('/api/penduduk?limit=2');
    expect(admPdk.status).toBe(200);
    if (admPdk.body.data && admPdk.body.data.length > 0) {
      expect(admPdk.body.data[0].nik).not.toContain('******');
    }

    // 2. Export data penduduk (Excel/CSV) hanya untuk Admin/Operator
    const [pubExpXls, pubExpCsv, wrgExpXls, admExpCsv] = await Promise.all([
      request(app).get('/api/penduduk/export'),
      request(app).get('/api/penduduk/export/csv'),
      wargaAgent.get('/api/penduduk/export'),
      adminAgent.get('/api/penduduk/export/csv')
    ]);
    expect(pubExpXls.status).toBe(403);
    expect(pubExpCsv.status).toBe(403);
    expect(wrgExpXls.status).toBe(403);
    expect(admExpCsv.status).toBe(200);

    // 3. Daftar seluruh penerima Bansos (GET /api/bansos/penerima) hanya untuk Admin/Operator
    const [pubBns, wrgBns, admBns] = await Promise.all([
      request(app).get('/api/bansos/penerima'),
      wargaAgent.get('/api/bansos/penerima'),
      adminAgent.get('/api/bansos/penerima')
    ]);
    expect(pubBns.status).toBe(403);
    expect(wrgBns.status).toBe(403);
    expect(admBns.status).toBe(200);

    // 4. Nasabah Bank Sampah menyembunyikan no_hp, alamat, dan saldo_rp dari publik
    const pubNs = await request(app).get('/api/bank-sampah/nasabah');
    expect(pubNs.status).toBe(200);
    if (pubNs.body.data && pubNs.body.data.length > 0) {
      expect(pubNs.body.data[0].no_hp).toBe('[Terbatas]');
      expect(pubNs.body.data[0].alamat).toBe('[Terbatas]');
      expect(pubNs.body.data[0].saldo_rp).toBeNull();
    }
  });
});

