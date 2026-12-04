function agendaCalendar(item, source) {
  const escapeText = value => String(value || '')
    .replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n')
    .replace(/,/g, '\\,').replace(/;/g, '\\;');
  const timestamp = date => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const time = /^([01]?\d|2[0-3])[:.]([0-5]\d)(?::[0-5]\d)?(?:\s*WIB)?$/i.exec(String(item.waktu || '').trim());
  let start = 'DTSTART;VALUE=DATE:' + item.tanggal.replace(/-/g, '');
  if (time && !(item.kategori === 'Hari Nasional' && Number(time[1]) === 0 && time[2] === '00')) {
    const local = item.tanggal + 'T' + time[1].padStart(2, '0') + ':' + time[2] + ':00+07:00';
    start = 'DTSTART:' + timestamp(new Date(local));
  }
  const description = [item.deskripsi, !time && item.waktu ? 'Waktu: ' + item.waktu : ''].filter(Boolean).join('\n');
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Desa Gunungwangi//Agenda//ID',
    'BEGIN:VEVENT', 'UID:' + source + '-' + Number(item.id) + '@agenda.gunungwangi',
    'DTSTAMP:' + timestamp(new Date()), start, 'SUMMARY:' + escapeText(item.judul),
    'LOCATION:' + escapeText(item.lokasi), 'DESCRIPTION:' + escapeText(description),
    'END:VEVENT', 'END:VCALENDAR'
  ];
  // iCalendar membatasi setiap baris hingga 75 oktet, termasuk spasi lanjutan.
  const encoder = new TextEncoder();
  return lines.map(line => {
    let result = '', size = 0;
    for (const char of line) {
      const bytes = encoder.encode(char).length;
      if (size + bytes > 75) {
        result += '\r\n ';
        size = 1;
      }
      result += char;
      size += bytes;
    }
    return result;
  }).join('\r\n') + '\r\n';
}
