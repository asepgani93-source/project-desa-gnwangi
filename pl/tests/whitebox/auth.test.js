/**
 * =====================================================
 * WHITE BOX TESTING - Auth Middleware
 * Menguji alur internal (branch coverage) middleware
 * =====================================================
 * 
 * Teknik: Statement Coverage, Branch Coverage, Path Coverage
 * Target: middleware/auth.js — 3 fungsi middleware
 */

const { requireAuth, requireAdmin, requireOperatorOrAdmin } = require('../../middleware/auth');

// Helper: Buat mock request, response, next
function createMocks(sessionData = null, pathPrefix = '/api/') {
  const req = {
    session: sessionData ? { user: sessionData } : null,
    path: pathPrefix + 'test'
  };
  const res = {
    statusCode: 200,
    jsonData: null,
    redirectUrl: null,
    status(code) { this.statusCode = code; return this; },
    json(data) { this.jsonData = data; return this; },
    redirect(url) { this.redirectUrl = url; return this; }
  };
  const next = jest.fn();
  return { req, res, next };
}

describe('WHITE BOX TEST: Auth Middleware', () => {
  
  // =====================================================
  // requireAuth() — 4 branch paths
  // =====================================================
  describe('requireAuth()', () => {
    
    test('WB-AUTH-01: Harus memanggil next() jika session & user ada', () => {
      const { req, res, next } = createMocks({ username: 'admin', role: 'admin' });
      requireAuth(req, res, next);
      expect(next).toHaveBeenCalled();
      expect(res.statusCode).toBe(200);
    });

    test('WB-AUTH-02: Harus return 401 JSON jika belum login (path API)', () => {
      const { req, res, next } = createMocks(null, '/api/');
      requireAuth(req, res, next);
      expect(next).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(401);
      expect(res.jsonData.status).toBe('error');
      expect(res.jsonData.message).toContain('login');
    });

    test('WB-AUTH-03: Harus redirect ke /login jika belum login (path non-API)', () => {
      const req = { session: null, path: '/admin-berita' };
      const res = {
        statusCode: 200, redirectUrl: null,
        status(code) { this.statusCode = code; return this; },
        redirect(url) { this.redirectUrl = url; },
        json(data) { this.jsonData = data; }
      };
      const next = jest.fn();
      requireAuth(req, res, next);
      expect(next).not.toHaveBeenCalled();
      expect(res.redirectUrl).toBe('/login');
    });

    test('WB-AUTH-04: Harus return 401 jika session ada tapi user null', () => {
      const req = { session: { user: null }, path: '/api/test' };
      const res = {
        statusCode: 200, jsonData: null,
        status(code) { this.statusCode = code; return this; },
        json(data) { this.jsonData = data; }
      };
      const next = jest.fn();
      requireAuth(req, res, next);
      expect(next).not.toHaveBeenCalled();
    });
  });

  // =====================================================
  // requireAdmin() — 4 branch paths
  // =====================================================
  describe('requireAdmin()', () => {
    
    test('WB-ADMIN-01: Harus next() jika role === admin', () => {
      const { req, res, next } = createMocks({ username: 'admin', role: 'admin' });
      requireAdmin(req, res, next);
      expect(next).toHaveBeenCalled();
    });

    test('WB-ADMIN-02: Harus return 403 jika role === operator (API path)', () => {
      const { req, res, next } = createMocks({ username: 'operator', role: 'operator' });
      requireAdmin(req, res, next);
      expect(next).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(403);
      expect(res.jsonData.message).toContain('Admin');
    });

    test('WB-ADMIN-03: Harus return 403 jika role === user (API path)', () => {
      const { req, res, next } = createMocks({ username: 'warga', role: 'user' });
      requireAdmin(req, res, next);
      expect(next).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(403);
    });

    test('WB-ADMIN-04: Harus redirect ke /login jika belum login (non-API path)', () => {
      const req = { session: null, path: '/admin-berita' };
      const res = {
        statusCode: 200, redirectUrl: null,
        status(code) { this.statusCode = code; return this; },
        redirect(url) { this.redirectUrl = url; },
        json(data) { this.jsonData = data; }
      };
      const next = jest.fn();
      requireAdmin(req, res, next);
      expect(res.redirectUrl).toBe('/login');
    });

    test('WB-ADMIN-05: Harus return 403 jika session null (API path)', () => {
      const { req, res, next } = createMocks(null, '/api/');
      requireAdmin(req, res, next);
      expect(next).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(403);
    });
  });

  // =====================================================
  // requireOperatorOrAdmin() — 5 branch paths
  // =====================================================
  describe('requireOperatorOrAdmin()', () => {
    
    test('WB-OPADM-01: Harus next() jika role === admin', () => {
      const { req, res, next } = createMocks({ username: 'admin', role: 'admin' });
      requireOperatorOrAdmin(req, res, next);
      expect(next).toHaveBeenCalled();
    });

    test('WB-OPADM-02: Harus next() jika role === operator', () => {
      const { req, res, next } = createMocks({ username: 'operator', role: 'operator' });
      requireOperatorOrAdmin(req, res, next);
      expect(next).toHaveBeenCalled();
    });

    test('WB-OPADM-03: Harus return 403 jika role === user (API path)', () => {
      const { req, res, next } = createMocks({ username: 'warga', role: 'user' });
      requireOperatorOrAdmin(req, res, next);
      expect(next).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(403);
      expect(res.jsonData.message).toContain('Operator');
    });

    test('WB-OPADM-04: Harus redirect jika tidak login (non-API path)', () => {
      const req = { session: null, path: '/admin-penduduk' };
      const res = {
        statusCode: 200, redirectUrl: null,
        status(code) { this.statusCode = code; return this; },
        redirect(url) { this.redirectUrl = url; },
        json(data) { this.jsonData = data; }
      };
      const next = jest.fn();
      requireOperatorOrAdmin(req, res, next);
      expect(res.redirectUrl).toBe('/login');
    });

    test('WB-OPADM-05: Harus return 403 jika session null (API path)', () => {
      const { req, res, next } = createMocks(null, '/api/');
      requireOperatorOrAdmin(req, res, next);
      expect(next).not.toHaveBeenCalled();
      expect(res.statusCode).toBe(403);
    });
  });
});
