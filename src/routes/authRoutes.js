const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db/database');
const { signToken, requireAuth } = require('../middleware/auth');
const { sanitizeText, isValidEmail } = require('../utils/sanitize');

const router = express.Router();

// POST /api/auth/register (Student registration)
router.post('/register', async (req, res) => {
  try {
    const fullName = sanitizeText(req.body.fullName || '', 120);
    const email = sanitizeText(req.body.email || '', 160).toLowerCase();
    const password = String(req.body.password || '');

    if (!fullName || fullName.length < 2) {
      return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const existing = await db.findUserByEmail(email);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await db.createUser({
      email,
      passwordHash,
      fullName,
      role: 'student',
    });

    const token = signToken(user);
    return res.status(201).json({
      message: 'Student account created successfully.',
      token,
      user,
    });
  } catch (err) {
    console.error('Register error:', err);
    return res.status(500).json({ error: 'Unable to register student account.' });
  }
});

// POST /api/auth/login (Role-enforced for Student Login & Admin Login pages)
router.post('/login', async (req, res) => {
  try {
    const email = sanitizeText(req.body.email || '', 160).toLowerCase();
    const password = String(req.body.password || '');
    const expectedRole = req.body.role === 'admin' ? 'admin' : 'student';

    if (!isValidEmail(email) || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = await db.findUserByEmail(email);
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (user.role !== expectedRole) {
      return res.status(403).json({
        error: `This account is registered as ${user.role}. Please use the ${user.role} login page.`,
      });
    }

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const safeUser = {
      id: user.id,
      email: user.email,
      full_name: user.full_name,
      role: user.role,
    };
    const token = signToken(safeUser);
    return res.json({
      message: 'Login successful.',
      token,
      user: safeUser,
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Login failed due to a server error.' });
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, async (req, res) => {
  try {
    const user = await db.findUserById(req.user.id);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }
    return res.json({ user });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch user session.' });
  }
});

module.exports = router;
