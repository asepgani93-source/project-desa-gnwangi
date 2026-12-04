function isApiRequest(req) {
  return (req.path && req.path.startsWith('/api/')) || (req.originalUrl && req.originalUrl.startsWith('/api/'));
}

function requireAuth(req, res, next) {
  if (req.session && req.session.user) return next();
  if (isApiRequest(req)) return res.status(401).json({ status: 'error', message: 'Silakan login terlebih dahulu.' });
  res.redirect('/login');
}

function requireAdmin(req, res, next) {
  if (req.session && req.session.user && req.session.user.role === 'admin') return next();
  if (isApiRequest(req)) return res.status(403).json({ status: 'error', message: 'Akses ditolak. Hanya untuk Admin.' });
  res.redirect('/login');
}

function requireOperatorOrAdmin(req, res, next) {
  if (req.session && req.session.user && (req.session.user.role === 'admin' || req.session.user.role === 'operator')) return next();
  if (isApiRequest(req)) return res.status(403).json({ status: 'error', message: 'Akses ditolak. Membutuhkan akses Admin atau Operator.' });
  res.redirect('/login');
}

/**
 * Khusus Warga (role === 'user').
 * Memblokir akses dari akun Admin/Operator maupun pengunjung belum login.
 */
function requireWarga(req, res, next) {
  const user = req.session && req.session.user;
  const isApi = isApiRequest(req);
  if (!user) {
    if (isApi) return res.status(401).json({ status: 'error', message: 'Silakan login warga terlebih dahulu.' });
    return res.redirect('/#layanan-mandiri');
  }
  if (user.role !== 'user') {
    if (isApi) return res.status(403).json({ status: 'error', message: 'Akses khusus portal warga.' });
    return res.redirect('/admin');
  }
  return next();
}

/**
 * Middleware halaman khusus Admin / Operator (strict role boundary).
 * Menolak warga yang sudah login agar tidak dapat membuka halaman admin.
 */
function requireStaffPage(allowedRoles = ['admin', 'operator']) {
  return (req, res, next) => {
    const user = req.session && req.session.user;
    if (!user) return res.redirect('/admin/login');
    if (allowedRoles.includes(user.role)) return next();

    const backUrl = user.role === 'user' ? '/layanan-mandiri' : '/admin';
    const backLabel = user.role === 'user' ? 'Kembali ke Portal Warga' : 'Kembali ke Panel Admin';
    return res.status(403).send(`<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Akses Ditolak</title><style>body{font-family:system-ui,sans-serif;background:#f5f6f7;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0}.box{background:#fff;padding:2rem;border-radius:12px;max-width:440px;text-align:center;box-shadow:0 10px 25px rgba(0,0,0,.1)}h1{color:#dc2626;margin:0 0 .5rem;font-size:1.35rem}p{color:#475569;margin:0 0 1.25rem;line-height:1.5}a{display:inline-block;background:#166534;color:#fff;padding:.65rem 1.25rem;border-radius:8px;text-decoration:none;font-weight:600}</style></head><body><div class="box"><h1>403 - Akses Ditolak</h1><p>Halaman ini dibatasi khusus untuk perangkat desa yang berwenang. Akun Anda tidak memiliki hak akses.</p><a href="${backUrl}">${backLabel}</a></div></body></html>`);
  };
}

module.exports = {
  requireAuth,
  requireAdmin,
  requireOperatorOrAdmin,
  requireWarga,
  requireStaffPage
};
