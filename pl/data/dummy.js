// --- Berita Dummy ---
let dummyBerita = [
  { id: 1, judul: 'Kegiatan Musyawarah Rencana Pembangunan Desa Gunungwangi Tahun 2026', kategori: 'Berita Desa', konten: 'Pada tanggal 25 Juli 2026, Pemerintah Desa Gunungwangi mengadakan Musyawarah Rencana Pembangunan (Musrenbang) Desa Tahun 2026. Kegiatan ini dihadiri oleh seluruh perangkat desa, BPD, tokoh masyarakat, dan perwakilan warga dari setiap RT/RW. Dalam musyawarah ini dibahas prioritas pembangunan desa untuk tahun anggaran 2026 meliputi pembangunan infrastruktur jalan, perbaikan saluran irigasi, dan pengembangan BUMDes.', gambar: 'images/hero-bg.png', tanggal: '2026-07-25', penulis: 'Admin', views: 142 },
  { id: 2, judul: 'Penyaluran Bantuan Langsung Tunai Dana Desa Tahap II Tahun 2026', kategori: 'Kegiatan', konten: 'Pemerintah Desa Gunungwangi telah menyalurkan Bantuan Langsung Tunai Dana Desa (BLT-DD) Tahap II Tahun 2026 kepada 85 Keluarga Penerima Manfaat (KPM). Penyaluran dilaksanakan di Balai Desa Gunungwangi dengan menerapkan protokol yang ketat. Setiap KPM menerima bantuan sebesar Rp 300.000 per bulan selama 3 bulan.', gambar: 'images/hero-bg.png', tanggal: '2026-07-20', penulis: 'Admin', views: 98 },
  { id: 3, judul: 'Sosialisasi Program MUDA (Maju, Unggul, Digital, Akuntabel) Desa Gunungwangi', kategori: 'Pengumuman', konten: 'Desa Gunungwangi menjadi salah satu desa percontohan dalam Program MUDA (Maju, Unggul, Digital, Akuntabel) yang dicanangkan oleh Kementerian Desa, PDT, dan Transmigrasi. Program ini bertujuan untuk mendorong transformasi digital di tingkat desa. Sosialisasi dilaksanakan pada tanggal 15 Juli 2026 dan dihadiri oleh seluruh perangkat desa serta perwakilan masyarakat.', gambar: 'images/hero-bg.png', tanggal: '2026-07-15', penulis: 'Admin', views: 76 },
  { id: 4, judul: 'Posyandu Balita dan Lansia Bulan Juli 2026', kategori: 'Kegiatan', konten: 'Kegiatan Posyandu Balita dan Lansia rutin dilaksanakan setiap bulan di Desa Gunungwangi. Pada bulan Juli 2026, kegiatan dilaksanakan di 6 pos pelayanan yang tersebar di setiap dusun. Kegiatan meliputi penimbangan balita, pemberian vitamin A, pemeriksaan kesehatan lansia, dan penyuluhan gizi.', gambar: 'images/hero-bg.png', tanggal: '2026-07-10', penulis: 'Admin', views: 54 },
  { id: 5, judul: 'Pembangunan Jalan Rabat Beton RW 003 Selesai Dikerjakan', kategori: 'Berita Desa', konten: 'Pembangunan jalan rabat beton sepanjang 500 meter di wilayah RW 003 Desa Gunungwangi telah selesai dikerjakan. Proyek yang didanai dari Dana Desa Tahun 2026 ini dimulai pada bulan Mei dan selesai pada bulan Juli 2026. Jalan ini menghubungkan dusun Cibeureum dengan jalan utama desa.', gambar: 'images/hero-bg.png', tanggal: '2026-07-05', penulis: 'Admin', views: 89 }
];

// --- Surat Dummy ---
let dummySurat = [
  { id: 'SRT-2026-001', jenis: 'SK Domisili', pemohon: 'Ahmad Suryadi', nik: '3210150701900001', tanggal: '2026-07-20', status: 'Selesai' },
  { id: 'SRT-2026-002', jenis: 'SK Tidak Mampu', pemohon: 'Siti Nurjanah', nik: '3210155503850002', tanggal: '2026-07-22', status: 'Selesai' },
  { id: 'SRT-2026-003', jenis: 'Surat Pengantar', pemohon: 'Dedi Kurniawan', nik: '3210151204780003', tanggal: '2026-08-01', status: 'Diproses' },
  { id: 'SRT-2026-004', jenis: 'SK Usaha', pemohon: 'Rina Marlina', nik: '3210156708920004', tanggal: '2026-08-15', status: 'Menunggu' }
];

// --- Pengaduan Dummy ---
let dummyPengaduan = [
  { id: 'PGD-2026-001', nama: 'Warga RT 003', subjek: 'Jalan Rusak di Gang Mawar', isi: 'Jalan di Gang Mawar RT 003 RW 001 sudah rusak parah dan berlubang. Mohon segera diperbaiki karena membahayakan pengendara motor, terutama saat malam hari.', kategori: 'Infrastruktur', tanggal: '2026-07-10', status: 'Selesai', balasan: 'Terima kasih atas laporannya. Perbaikan jalan sudah dijadwalkan pada bulan Agustus 2026 menggunakan Dana Desa.' },
  { id: 'PGD-2026-002', nama: 'Ibu-ibu PKK RW 005', subjek: 'Permintaan Penerangan Jalan Umum', isi: 'Kami warga RW 005 memohon pemasangan lampu penerangan jalan umum (PJU) di sepanjang jalan dusun Sukamanah. Saat malam hari sangat gelap dan rawan tindak kejahatan.', kategori: 'Infrastruktur', tanggal: '2026-07-18', status: 'Diproses', balasan: 'Permohonan sedang dikoordinasikan dengan PLN untuk pemasangan PJU.' },
  { id: 'PGD-2026-003', nama: 'Karang Taruna RW 002', subjek: 'Usulan Lapangan Olahraga', isi: 'Kami mengusulkan pembangunan lapangan olahraga di lahan kosong milik desa di RW 002 untuk kegiatan kepemudaan dan olahraga warga.', kategori: 'Fasilitas Umum', tanggal: '2026-08-05', status: 'Dikirim', balasan: '' }
];

// --- Agenda Dummy ---
let dummyAgenda = [
  { id: 1, judul: 'Upacara HUT RI ke-81', tanggal: '2026-08-17', waktu: '07:00', lokasi: 'Lapangan Desa Gunungwangi', deskripsi: 'Upacara bendera memperingati Hari Kemerdekaan RI ke-81', kategori: 'Upacara' },
  { id: 2, judul: 'Posyandu Balita', tanggal: '2026-08-20', waktu: '08:00', lokasi: 'Balai Desa Gunungwangi', deskripsi: 'Kegiatan posyandu rutin balita bulan Agustus', kategori: 'Kesehatan' },
  { id: 3, judul: 'Rapat Koordinasi Perangkat Desa', tanggal: '2026-08-25', waktu: '09:00', lokasi: 'Kantor Desa Gunungwangi', deskripsi: 'Rapat koordinasi bulanan perangkat desa', kategori: 'Rapat' },
  { id: 4, judul: 'Musyawarah Dusun Cibeureum', tanggal: '2026-09-01', waktu: '13:00', lokasi: 'Balai RW 003', deskripsi: 'Musyawarah warga dusun Cibeureum membahas program kerja triwulan IV', kategori: 'Musyawarah' },
  { id: 5, judul: 'Lomba 17 Agustus', tanggal: '2026-08-18', waktu: '08:00', lokasi: 'Lapangan Desa', deskripsi: 'Perlombaan menyambut HUT RI: balap karung, makan kerupuk, tarik tambang', kategori: 'Kegiatan' },
  { id: 6, judul: 'Pelatihan Digital Marketing BUMDes', tanggal: '2026-09-10', waktu: '09:00', lokasi: 'Aula Desa Gunungwangi', deskripsi: 'Pelatihan pemasaran digital untuk pengurus BUMDes dan pelaku UMKM desa', kategori: 'Pelatihan' },
  { id: 7, judul: 'Kerja Bakti Bersih Desa', tanggal: '2026-09-15', waktu: '06:30', lokasi: 'Seluruh Wilayah Desa', deskripsi: 'Kerja bakti membersihkan lingkungan desa', kategori: 'Kegiatan' },
  { id: 8, judul: 'Tahun Baru 2026', tanggal: '2026-01-01', waktu: '00:00', lokasi: 'Nasional', deskripsi: 'Hari Libur Nasional Tahun Baru Masehi', kategori: 'Hari Nasional' },
  { id: 9, judul: 'Isra Mikraj', tanggal: '2026-02-14', waktu: '00:00', lokasi: 'Nasional', deskripsi: 'Hari Libur Nasional Isra Mikraj Nabi Muhammad SAW', kategori: 'Hari Nasional' },
  { id: 10, judul: 'Tahun Baru Imlek', tanggal: '2026-02-17', waktu: '00:00', lokasi: 'Nasional', deskripsi: 'Hari Libur Nasional Tahun Baru Imlek', kategori: 'Hari Nasional' },
  { id: 11, judul: 'Hari Suci Nyepi', tanggal: '2026-03-20', waktu: '00:00', lokasi: 'Nasional', deskripsi: 'Hari Libur Nasional Hari Suci Nyepi', kategori: 'Hari Nasional' },
  { id: 12, judul: 'Hari Raya Idul Fitri', tanggal: '2026-04-10', waktu: '00:00', lokasi: 'Nasional', deskripsi: 'Hari Libur Nasional Hari Raya Idul Fitri', kategori: 'Hari Nasional' },
  { id: 13, judul: 'Hari Buruh Internasional', tanggal: '2026-05-01', waktu: '00:00', lokasi: 'Nasional', deskripsi: 'Hari Libur Nasional Hari Buruh', kategori: 'Hari Nasional' },
  { id: 14, judul: 'Kenaikan Yesus Kristus', tanggal: '2026-05-14', waktu: '00:00', lokasi: 'Nasional', deskripsi: 'Hari Libur Nasional Kenaikan Yesus Kristus', kategori: 'Hari Nasional' },
  { id: 15, judul: 'Hari Waisak', tanggal: '2026-05-31', waktu: '00:00', lokasi: 'Nasional', deskripsi: 'Hari Libur Nasional Hari Waisak', kategori: 'Hari Nasional' },
  { id: 16, judul: 'Hari Lahir Pancasila', tanggal: '2026-06-01', waktu: '00:00', lokasi: 'Nasional', deskripsi: 'Hari Libur Nasional Hari Lahir Pancasila', kategori: 'Hari Nasional' },
  { id: 17, judul: 'Hari Raya Idul Adha', tanggal: '2026-06-17', waktu: '00:00', lokasi: 'Nasional', deskripsi: 'Hari Libur Nasional Hari Raya Idul Adha', kategori: 'Hari Nasional' },
  { id: 18, judul: 'Tahun Baru Islam', tanggal: '2026-07-07', waktu: '00:00', lokasi: 'Nasional', deskripsi: 'Hari Libur Nasional Tahun Baru Islam', kategori: 'Hari Nasional' },
  { id: 19, judul: 'Hari Kemerdekaan RI', tanggal: '2026-08-17', waktu: '00:00', lokasi: 'Nasional', deskripsi: 'Hari Libur Nasional Kemerdekaan Republik Indonesia', kategori: 'Hari Nasional' },
  { id: 20, judul: 'Maulid Nabi Muhammad SAW', tanggal: '2026-09-15', waktu: '00:00', lokasi: 'Nasional', deskripsi: 'Hari Libur Nasional Maulid Nabi', kategori: 'Hari Nasional' },
  { id: 21, judul: 'Hari Raya Natal', tanggal: '2026-12-25', waktu: '00:00', lokasi: 'Nasional', deskripsi: 'Hari Libur Nasional Hari Raya Natal', kategori: 'Hari Nasional' }
];

// --- Lembaga Dummy ---
const dummyLembaga = {
  bpd: {
    nama: 'Badan Permusyawaratan Desa (BPD)', deskripsi: 'BPD merupakan lembaga yang melaksanakan fungsi pemerintahan yang anggotanya merupakan wakil dari penduduk desa.', anggota: [
      { nama: 'H. Ujang Suherman', jabatan: 'Ketua BPD', foto: '' },
      { nama: 'Asep Saepudin', jabatan: 'Wakil Ketua', foto: '' },
      { nama: 'Entin Supriatin', jabatan: 'Sekretaris', foto: '' },
      { nama: 'Dede Suhendar', jabatan: 'Anggota', foto: '' },
      { nama: 'Yayat Ruhiyat', jabatan: 'Anggota', foto: '' }
    ]
  },
  pkk: {
    nama: 'Tim Penggerak PKK Desa', deskripsi: 'PKK adalah gerakan pembangunan masyarakat yang tumbuh dari bawah dengan wanita sebagai penggerak.', anggota: [
      { nama: 'Ibu Neng Tita', jabatan: 'Ketua TP PKK', foto: '' },
      { nama: 'Ibu Imas Masitoh', jabatan: 'Wakil Ketua', foto: '' },
      { nama: 'Ibu Yeti Suryati', jabatan: 'Sekretaris', foto: '' },
      { nama: 'Ibu Cucu Nurhasanah', jabatan: 'Bendahara', foto: '' }
    ]
  },
  karangtaruna: {
    nama: 'Karang Taruna', deskripsi: 'Karang Taruna adalah organisasi kepemudaan yang bergerak di bidang kesejahteraan sosial.', anggota: [
      { nama: 'Rizki Maulana', jabatan: 'Ketua', foto: '' },
      { nama: 'Dian Permana', jabatan: 'Wakil Ketua', foto: '' },
      { nama: 'Sri Mulyani', jabatan: 'Sekretaris', foto: '' },
      { nama: 'Agus Setiawan', jabatan: 'Bendahara', foto: '' }
    ]
  },
  lpmd: {
    nama: 'LPMD (Lembaga Pemberdayaan Masyarakat Desa)', deskripsi: 'LPMD bertugas menyusun rencana pembangunan secara partisipatif dan menggerakkan swadaya gotong royong masyarakat.', anggota: [
      { nama: 'H. Encep Supriatna', jabatan: 'Ketua', foto: '' },
      { nama: 'Tatang Sopandi', jabatan: 'Wakil Ketua', foto: '' },
      { nama: 'Nana Suryana', jabatan: 'Sekretaris', foto: '' }
    ]
  },
  linmas: {
    nama: 'Satuan Linmas Desa', deskripsi: 'Satuan Perlindungan Masyarakat (Linmas) bertugas membantu penanganan bencana dan menjaga keamanan lingkungan.', anggota: [
      { nama: 'Endang Suhendar', jabatan: 'Komandan', foto: '' },
      { nama: 'Ade Koswara', jabatan: 'Wakil Komandan', foto: '' },
      { nama: 'Cecep Hidayat', jabatan: 'Anggota', foto: '' }
    ]
  }
};

// --- APBDes Dummy ---
const dummyAPBDes = {
  tahun: 2026,
  pendapatan: [
    { sumber: 'Dana Desa (DD)', anggaran: 1250000000, realisasi: 875000000 },
    { sumber: 'Alokasi Dana Desa (ADD)', anggaran: 450000000, realisasi: 337500000 },
    { sumber: 'Bagi Hasil Pajak & Retribusi', anggaran: 125000000, realisasi: 93750000 },
    { sumber: 'Pendapatan Asli Desa (PADes)', anggaran: 75000000, realisasi: 48750000 },
    { sumber: 'Bantuan Keuangan Provinsi', anggaran: 100000000, realisasi: 50000000 }
  ],
  belanja: [
    { bidang: 'Penyelenggaraan Pemerintahan', anggaran: 450000000, realisasi: 382500000 },
    { bidang: 'Pembangunan Desa', anggaran: 850000000, realisasi: 595000000 },
    { bidang: 'Pembinaan Kemasyarakatan', anggaran: 175000000, realisasi: 131250000 },
    { bidang: 'Pemberdayaan Masyarakat', anggaran: 350000000, realisasi: 192500000 },
    { bidang: 'Penanggulangan Bencana & Darurat', anggaran: 175000000, realisasi: 52500000 }
  ],
  historis: [
    { tahun: 2024, pendapatan: 1800000000, belanja: 1750000000, realisasi_persen: 94.2 },
    { tahun: 2025, pendapatan: 1900000000, belanja: 1850000000, realisasi_persen: 96.5 },
    { tahun: 2026, pendapatan: 2000000000, belanja: 1950000000, realisasi_persen: 68.0 }
  ]
};

// --- Notifikasi Dummy ---
const dummyNotifikasi = [
  { id: 1, judul: 'Pengajuan surat baru', pesan: 'Dedi Kurniawan mengajukan Surat Pengantar', waktu: '2 jam lalu', dibaca: false, icon: 'ti-mail' },
  { id: 2, judul: 'Pengaduan masuk', pesan: 'Pengaduan baru dari Karang Taruna RW 002', waktu: '5 jam lalu', dibaca: false, icon: 'ti-message-report' },
  { id: 3, judul: 'Agenda besok', pesan: 'Rapat Koordinasi Perangkat Desa jam 09:00', waktu: '1 hari lalu', dibaca: true, icon: 'ti-calendar' },
  { id: 4, judul: 'Data penduduk diperbarui', pesan: '3 data penduduk baru ditambahkan', waktu: '2 hari lalu', dibaca: true, icon: 'ti-users' }
];

// --- Hukum Dummy ---
const dummyHukum = [
  { id: 1, jenis: 'Peraturan Desa', nomor: '03 Tahun 2026', tentang: 'Pengelolaan Sampah Desa Gunungwangi', tanggal: '2026-03-20', file: '/dokumen/perdes_pengelolaan_sampah.pdf' },
  { id: 2, jenis: 'Peraturan Daerah', nomor: '03 Tahun 2023', tentang: 'Pengelolaan Sampah', tanggal: '2023-01-01', file: '/dokumen/perda3_2023_pengelolaansampah.pdf' },
  { id: 3, jenis: 'Undang-Undang', nomor: '18 Tahun 2008', tentang: 'Pengelolaan Sampah', tanggal: '2008-05-07', file: '/dokumen/uu_18_2008.pdf' }
];

// --- Info Publik Dummy ---
const dummyInfo = [
  { id: 1, judul: 'Laporan Realisasi APBDes 2025', kategori: 'Laporan Keuangan', tahun: 2025, file: '#' },
  { id: 2, judul: 'Rencana Kerja Pemerintah Desa (RKPDes) 2026', kategori: 'Dokumen Perencanaan', tahun: 2026, file: '#' }
];

const dummyLapak = [
  { id: 1, nama: 'Kopi Bubuk Asli Gunungwangi', penjual: 'BUMDes Maju Bersama', harga: 25000, gambar: '/images/hero-bg.png', deskripsi: 'Kopi bubuk robusta petik merah.' },
  { id: 2, nama: 'Anyaman Bambu Tradisional', penjual: 'Kelompok Pengrajin', harga: 50000, gambar: '/images/hero-bg.png', deskripsi: 'Anyaman bambu untuk dekorasi dan fungsi.' },
  { id: 3, nama: 'Keripik Pisang Manis', penjual: 'Ibu Ani', harga: 15000, gambar: '/images/hero-bg.png', deskripsi: 'Keripik pisang manis gurih khas desa.' }
];

// --- Arsip Desa Dummy ---
const dummyArsip = [
  { id: 1, nama: 'Peta Blok Tanah Kas Desa', jenis: 'Arsip Tanah', tahun: 2020 },
  { id: 2, nama: 'SK Penetapan Batas Desa', jenis: 'Arsip Kewilayahan', tahun: 2018 }
];

// --- Galeri Desa Gunungwangi ---
const dummyGaleri = [
  { id: 1, judul: 'Kebun Kopi Desa Gunungwangi', kategori: 'Potensi Desa', gambar: 'images/galeri/kebun-kopi.jpeg' },
  { id: 2, judul: 'Perkebunan Kopi Rakyat', kategori: 'Potensi Desa', gambar: 'images/galeri/perkebunan-kopi.jpeg' },
  { id: 3, judul: 'Petani Bekerja di Sawah', kategori: 'Kegiatan', gambar: 'images/galeri/petani-sawah.jpeg' },
  { id: 4, judul: 'Pemandangan Terasering & Gunung', kategori: 'Potensi Desa', gambar: 'images/galeri/terasering-gunung.jpeg' },
  { id: 5, judul: 'Suasana Sore Desa Gunungwangi', kategori: 'Pemandangan', gambar: 'images/galeri/suasana-desa.jpeg' },
  { id: 6, judul: 'Kegiatan Desa 1', kategori: 'Kegiatan', gambar: 'images/galeri/kegiatan-desa-1.jpeg' },
  { id: 7, judul: 'Kegiatan Desa 2', kategori: 'Kegiatan', gambar: 'images/galeri/kegiatan-desa-2.jpeg' },
  { id: 8, judul: 'Kegiatan Desa 3', kategori: 'Kegiatan', gambar: 'images/galeri/kegiatan-desa-3.jpeg' },
  { id: 9, judul: 'Kegiatan Desa 4', kategori: 'Kegiatan', gambar: 'images/galeri/kegiatan-desa-4.jpeg' }
];

// --- Pembangunan Dummy ---
const dummyPembangunan = [
  { id: 1, nama: 'Pembangunan Rabat Beton Cibeureum', lokasi: 'Dusun Cibeureum', sumber_dana: 'Dana Desa', anggaran: 120000000, progres: 100, tahun: 2026 },
  { id: 2, nama: 'Rehab Posyandu Melati', lokasi: 'Dusun Manis', sumber_dana: 'Bantuan Provinsi', anggaran: 50000000, progres: 45, tahun: 2026 },
  { id: 3, nama: 'Pembuatan Sumur Bor', lokasi: 'Dusun Pahing', sumber_dana: 'Dana Desa', anggaran: 35000000, progres: 0, tahun: 2026 }
];

module.exports = {
  dummyBerita,
  dummySurat,
  dummyPengaduan,
  dummyAgenda,
  dummyLembaga,
  dummyAPBDes,
  dummyNotifikasi,
  dummyHukum,
  dummyInfo,
  dummyLapak,
  dummyArsip,
  dummyGaleri,
  dummyPembangunan
};
