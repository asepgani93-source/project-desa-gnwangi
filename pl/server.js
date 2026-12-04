// =====================================================
// Server Express - Desa Gunungwangi
// Backend server yang serve static files & API database
// =====================================================

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');
const session = require('express-session');
require('dotenv').config();

const { testConnection } = require('./db');
const { ensureExtraTables } = require('./db_migrations');
const apiRoutes = require('./routes/api');
const viewRoutes = require('./routes/views');

const app = express();
const PORT = process.env.PORT || 3000;

// =====================================================
// Live Reload (Development Only)
// =====================================================
if (process.env.NODE_ENV !== 'production') {
  try {
    const livereload = require('livereload');
    const connectLiveReload = require('connect-livereload');
    const liveReloadServer = livereload.createServer();
    liveReloadServer.watch([path.join(__dirname, 'public'), path.join(__dirname, 'views')]);
    app.use((req, res, next) => {
      // Skip livereload injection for API/export routes (binary files)
      if (req.path.startsWith('/api/')) return next();
      return connectLiveReload()(req, res, next);
    });
    liveReloadServer.server.once("connection", () => {
      setTimeout(() => { liveReloadServer.refresh("/"); }, 100);
    });
    console.log("[DEV] Live Reload enabled.");
  } catch (err) {
    console.log("[DEV] Livereload modules not found, skipping...");
  }
}

// =====================================================
// Middleware Keamanan HTTP & Sesi
// =====================================================
app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: false, // Disabled to keep inline scripts/styles in views functioning
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  frameguard: { action: 'sameorigin' },
  noSniff: true
}));
app.use((req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self), payment=()');
  next();
});
const allowedOrigins = (process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
app.use(cors({
  origin: (origin, cb) => {
    if (!origin) return cb(null, true); // Same-origin / server-side / curl
    try {
      const host = new URL(origin).hostname;
      if (host === 'localhost' || host === '127.0.0.1' || allowedOrigins.includes(origin)) {
        return cb(null, true);
      }
    } catch (_) {}
    return cb(null, false);
  },
  credentials: true
}));
app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));

// Session middleware for auth (hardened cookie flags)
app.use(session({
  name: 'desa_gw.sid',
  secret: process.env.SESSION_SECRET || 'desa-gunungwangi-secret-2026',
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 24 * 60 * 60 * 1000, // 24 hours
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production'
  }
}));

// Serve static files (HTML, CSS, JS, Images)
const staticOptions = process.env.NODE_ENV !== 'production' 
  ? { setHeaders: (res) => res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private') } 
  : {};
app.use(express.static(path.join(__dirname, 'public'), staticOptions));

// Serve file dokumen BUMDes (PDF)
app.use('/bumdes-files', express.static(path.join(__dirname, 'bumdes')));

// =====================================================
// Routes Configuration
// =====================================================
app.use('/api', apiRoutes);
app.use('/', viewRoutes);

// Catch-all (di-handle juga oleh viewRoutes, tapi untuk fallback absolute)
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'views', 'index.html')));

// =====================================================
// Start Server
// =====================================================
app.listen(PORT, async () => {
  console.log('');
  console.log('🏘️  ==========================================');
  console.log('    Server Desa Gunungwangi');
  console.log('    ==========================================');
  console.log(`🌐  URL:      http://localhost:${PORT}`);
  console.log(`📦  Database: ${process.env.DB_NAME}`);
  console.log('    ------------------------------------------');
  const connected = await testConnection();
  if (connected) {
    try { await ensureExtraTables(); } catch (e) { console.warn('⚠️ Migrasi tabel tambahan dilewati:', e.message); }
  }
  console.log('    ==========================================');
  console.log('');
});
