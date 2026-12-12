require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const db = require('./src/db/database');
const { COURSES } = require('./src/config/courses');
const authRoutes = require('./src/routes/authRoutes');
const studentRoutes = require('./src/routes/studentRoutes');
const adminRoutes = require('./src/routes/adminRoutes');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(
  helmet({
    contentSecurityPolicy: false,
  })
);
app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Static frontend files
app.use(express.static(path.join(__dirname, 'public')));

// Public health & courses endpoints
app.get('/api/health', (req, res) => {
  res.json({ ok: true, databaseMode: db.mode, timestamp: new Date().toISOString() });
});

app.get('/api/courses', (req, res) => {
  res.json({ courses: COURSES });
});

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/student', studentRoutes);
app.use('/api/admin', adminRoutes);

// 404 handler for unknown API routes
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled server error:', err);
  res.status(500).json({ error: 'Internal server error.' });
});

async function startServer() {
  await db.seedDefaults();
  app.listen(PORT, () => {
    console.log(`College Portal server running at http://localhost:${PORT} (DB mode: ${db.mode})`);
  });
}

if (require.main === module) {
  startServer();
}

module.exports = { app, startServer };
