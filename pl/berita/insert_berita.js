const fs = require('fs');
const path = require('path');

const dummyPath = path.join(__dirname, 'data', 'dummy.js');
const htmlPath = path.join(__dirname, 'temp_docx', 'BERITA 1.html');

let dummyContent = fs.readFileSync(dummyPath, 'utf8');
let htmlContent = fs.readFileSync(htmlPath, 'utf8');

// The title is in the first <p><strong>...</strong></p>
const titleMatch = htmlContent.match(/<p><strong>(.*?)<\/strong><\/p>/);
const title = titleMatch ? titleMatch[1] : "Berita KKM UMC";

// We can remove the title from the content if we want, or leave it. Let's leave it.
// The image is '/images/berita/kkm-umc-hidroponik.jpeg'

const newBerita = {
  id: 4, // existing has 1,2,3
  judul: title,
  kategori: 'Kegiatan',
  konten: htmlContent,
  gambar: '/images/berita/kkm-umc-hidroponik.jpeg',
  tanggal: new Date().toISOString().split('T')[0],
  penulis: 'Admin',
  views: 0
};

const newBeritaStr = `  { 
    id: 4, 
    judul: \`${title}\`, 
    kategori: 'Kegiatan', 
    konten: \`${htmlContent.replace(/`/g, '\\`')}\`, 
    gambar: '/images/berita/kkm-umc-hidroponik.jpeg', 
    tanggal: '${new Date().toISOString().split('T')[0]}', 
    penulis: 'Admin', 
    views: 0 
  },\n`;

// Insert it at the top of dummyBerita array
dummyContent = dummyContent.replace('const dummyBerita = [', 'const dummyBerita = [\n' + newBeritaStr);

fs.writeFileSync(dummyPath, dummyContent, 'utf8');
console.log('Berita inserted successfully.');
