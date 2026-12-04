/**
 * =====================================================
 * Test Helper - Setup Express App untuk Testing
 * Membuat instance app tanpa listen (untuk Supertest)
 * =====================================================
 */

const express = require('express');
const session = require('express-session');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const apiRoutes = require('../routes/api');
const viewRoutes = require('../routes/views');

function createTestApp() {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '25mb' }));
  app.use(express.urlencoded({ extended: true, limit: '25mb' }));

  app.use(session({
    secret: 'test-secret-key',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 24 * 60 * 60 * 1000 }
  }));

  app.use(express.static(path.join(__dirname, '../public')));
  app.use('/bumdes-files', express.static(path.join(__dirname, '../bumdes')));

  app.use('/api', apiRoutes);
  app.use('/', viewRoutes);

  app.get('*', (req, res) => res.sendFile(path.join(__dirname, '../views', 'index.html')));

  return app;
}

module.exports = { createTestApp };
