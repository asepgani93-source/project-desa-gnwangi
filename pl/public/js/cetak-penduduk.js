function cetakDaftarPenduduk(rows, filter) {
  if (!rows.length) {
    alert('Tidak ada data penduduk yang cocok untuk dicetak.');
    return;
  }
  document.getElementById('cetakPendudukFrame')?.remove();
  const frame = document.createElement('iframe');
  frame.id = 'cetakPendudukFrame';
  frame.title = 'Laporan data kependudukan';
  frame.tabIndex = -1;
  frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:297mm;height:210mm;border:0';
  document.body.append(frame);
  const doc = frame.contentDocument;
  doc.open();
  doc.write(`<!doctype html><html lang="id"><head><meta charset="utf-8">
    <title>Daftar Penduduk Desa Gunungwangi</title>
    <style>
      @page { size: A4 landscape; margin: 12mm; }
      body { margin: 0; color: #18261f; font: 9pt/1.35 Arial, sans-serif; }
      h1 { margin: 1mm 0; font-size: 19pt; }
      header { border-bottom: 1.5pt solid #315740; padding-bottom: 2mm; }
      p { margin: 1mm 0; }
      table { width: 100%; table-layout: fixed; border-collapse: collapse; }
      thead { display: table-header-group; }
      th, td { padding: 1.5mm 1mm; vertical-align: top; text-align: left; border-bottom: .5pt solid #becac2; overflow-wrap: anywhere; }
      th { font-size: 8pt; border-bottom: 1pt solid #52695a; }
      td:nth-child(2), td:nth-child(6) { white-space: nowrap; font-variant-numeric: tabular-nums; }
      tr { break-inside: avoid; }
      th:first-child, td:first-child { text-align: right; }
    </style></head><body><header><b>Pemerintah Desa Gunungwangi</b><h1>Daftar Penduduk</h1>
    <p id="ringkasan"></p><p id="filter"></p></header>
    <table><colgroup></colgroup><thead><tr></tr></thead><tbody></tbody></table></body></html>`);
  doc.close();
  const tanggal = new Date().toLocaleDateString('id-ID', {dateStyle: 'long'});
  doc.getElementById('ringkasan').textContent = 'Dicetak ' + tanggal + '  •  ' + rows.length.toLocaleString('id-ID') + ' penduduk';
  if (filter) doc.getElementById('filter').textContent = 'Pencarian / filter: ' + filter;
  const columns = [
    ['No.', 4], ['NIK', 15], ['Nama lengkap', 18], ['L/P', 4], ['Tempat lahir', 11],
    ['Tanggal lahir', 9], ['Agama', 8], ['Status perkawinan', 11], ['Pekerjaan', 13], ['RT/RW', 7]
  ];
  const group = doc.querySelector('colgroup');
  const head = doc.querySelector('thead tr');
  for (const [label, width] of columns) {
    const col = doc.createElement('col');
    col.style.width = width + '%';
    group.append(col);
    const th = doc.createElement('th');
    th.scope = 'col';
    th.textContent = label;
    head.append(th);
  }
  const body = doc.querySelector('tbody');
  rows.forEach((row, index) => {
    const tr = body.insertRow();
    const values = [index + 1, row.nik, row.nama, row.jk, row.tempat_lahir, row.tgl_lahir,
      row.agama, row.status, row.pekerjaan, (row.rt || '–') + '/' + (row.rw || '–')];
    for (const value of values) tr.insertCell().textContent = value || '–';
  });
  frame.contentWindow.addEventListener('afterprint', () => setTimeout(() => frame.remove(), 0), {once: true});
  frame.contentWindow.focus();
  frame.contentWindow.print();
}
