const express = require('express');
const request = require('supertest');
const { DatabaseSync } = require('node:sqlite');

jest.mock('../../db', () => ({ pool: { query: jest.fn() } }));
jest.mock('../../db_migrations', () => ({ ensureExtraTables: jest.fn() }));

const { pool } = require('../../db');
const app = express();
app.use(express.json());
app.use((req, res, next) => {
  req.session = { user: { role: req.get('role') || 'user', username: 'pemohon' } };
  next();
});
app.use('/api', require('../../routes/warga'));

let db;
beforeEach(() => {
  db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE permohonan_surat(id TEXT PRIMARY KEY, jenis TEXT, nik TEXT, status TEXT, nilai_layanan INTEGER);
    INSERT INTO permohonan_surat VALUES
    ('A','SK Usaha','pemohon','Selesai',NULL), ('B','SK Usaha','lain','Selesai',3),
    ('C','SK Usaha','pemohon','Menunggu',NULL)`);
  pool.query.mockImplementation(async (sql, params = []) => {
    const statement = db.prepare(sql);
    return sql.startsWith('UPDATE') ? [{ affectedRows: statement.run(...params).changes }] : [statement.all(...params)];
  });
});
afterEach(() => db.close());

const rate = (id, nilai) => request(app).put('/api/warga/surat/' + id + '/penilaian').send({ nilai });
test('mengubah penilaian lama memperbarui rata-rata tanpa menambah jumlah', async () => {
  await rate('A', 2).expect(200);
  await rate('A', 5).expect(200);
  const result = await request(app).get('/api/admin/penilaian-surat').set('role', 'operator').expect(200);
  expect(result.body.data).toEqual([{ jenis: 'SK Usaha', jumlah: 2, rata: 4 }]);
});
test('hanya pemilik surat selesai yang dapat memberi nilai 1 sampai 5', async () => {
  await rate('A', 6).expect(400);
  await rate('B', 5).expect(404);
  await rate('C', 5).expect(404);
  await request(app).get('/api/admin/penilaian-surat').expect(403);
});
