const express = require('express');
const request = require('supertest');

jest.mock('../../db', () => ({ pool: { query: jest.fn() } }));
jest.mock('../../db_migrations', () => ({ ensureExtraTables: jest.fn() }));

const { pool } = require('../../db');
const app = express();
app.use(express.json());
app.use((req, res, next) => {
  req.session = { user: { role: req.get('test-role') } };
  next();
});
app.use('/api', require('../../routes/admin_extra'));

const agenda = { judul: 'Rapat Dusun', tanggal: '2028-02-29', waktu: '14:00', lokasi: 'Balai RW', deskripsi: 'Pindah lokasi', kategori: 'Musyawarah' };
const edit = (role, body = agenda) => request(app).put('/api/agenda/17').set('test-role', role).send(body);

beforeEach(() => pool.query.mockReset());

test.each(['operator', 'admin'])('%s dapat mengubah seluruh rincian pada ID agenda yang sama', async role => {
  pool.query.mockResolvedValue([{ affectedRows: 1 }]);
  await edit(role).expect(200);
  expect(pool.query).toHaveBeenCalledWith(expect.stringMatching(/^UPDATE agenda .* WHERE id = \?$/), [
    agenda.judul, agenda.tanggal, agenda.waktu, agenda.lokasi, agenda.deskripsi, agenda.kategori, '17'
  ]);
});

test('warga tidak dapat mengedit agenda', async () => {
  await edit('user').expect(403);
  expect(pool.query).not.toHaveBeenCalled();
});

test('tanggal tidak valid ditolak sebelum penyimpanan', async () => {
  await edit('operator', { ...agenda, tanggal: '2027-02-29' }).expect(400);
  expect(pool.query).not.toHaveBeenCalled();
});

test('agenda yang sudah dihapus menghasilkan 404', async () => {
  pool.query.mockResolvedValue([{ affectedRows: 0 }]);
  await edit('admin').expect(404);
});
