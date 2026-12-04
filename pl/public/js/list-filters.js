// Isi pilihan dari data yang benar-benar tersedia, pertahankan opsi "Semua".
function populateFilter(select, values, descending = false) {
  const options = [...new Set(values.filter(v => v != null && v !== '').map(String))];
  options.sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
  if (descending) options.reverse();
  for (const value of options) select.add(new Option(value, value));
}
