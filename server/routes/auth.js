const express = require('express');
const router  = express.Router();
const { v4: uuid } = require('uuid');
const { queries } = require('../db');
const { hashPassword, verifyPassword, signAccessToken, signRefreshToken, verifyRefreshToken, refreshExpiresAt } = require('../auth');
const { rateLimit } = require('../middleware');

// ─── Register ─────────────────────────────────────────────────────────────────
router.post('/register', rateLimit(10, 60000), async (req, res) => {
  const { email, username, password } = req.body;

  if (!email || !username || !password)
    return res.status(400).json({ error: 'email, username, password required' });

  if (password.length < 6)
    return res.status(400).json({ error: 'Password must be at least 6 characters' });

  const existing = queries.findUserByEmail.get(email);
  if (existing) return res.status(409).json({ error: 'Email already registered' });

  const id   = uuid();
  const hash = await hashPassword(password);

  queries.createUser.run(id, email.toLowerCase().trim(), username.trim(), hash);

  // Create default labels for new user
  const defaultLabels = [
    { name: 'Bug', color: '#ef4444' },
    { name: 'Feature', color: '#6366f1' },
    { name: 'Design', color: '#ec4899' },
    { name: 'Research', color: '#f59e0b' },
    { name: 'Urgent', color: '#f97316' }
  ];
  defaultLabels.forEach(l => queries.createLabel.run(uuid(), l.name, l.color, id));

  const accessToken  = signAccessToken({ id, email, username });
  const refreshToken = signRefreshToken({ id });
  const tokenId      = uuid();

  queries.createToken.run(tokenId, id, refreshToken, refreshExpiresAt());

  res.cookie('refreshToken', refreshToken, {
    httpOnly: true, sameSite: 'Lax', maxAge: 7 * 24 * 3600 * 1000
  });

  res.status(201).json({
    accessToken,
    user: { id, email, username }
  });
});

// ─── Login ────────────────────────────────────────────────────────────────────
router.post('/login', rateLimit(20, 60000), async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'email and password required' });

  const user = queries.findUserByEmail.get(email.toLowerCase().trim());
  if (!user) return res.status(401).json({ error: 'Invalid credentials' });

  const valid = await verifyPassword(password, user.password);
  if (!valid) return res.status(401).json({ error: 'Invalid credentials' });

  const accessToken  = signAccessToken({ id: user.id, email: user.email, username: user.username });
  const refreshToken = signRefreshToken({ id: user.id });
  const tokenId      = uuid();

  queries.createToken.run(tokenId, user.id, refreshToken, refreshExpiresAt());

  res.cookie('refreshToken', refreshToken, {
    httpOnly: true, sameSite: 'Lax', maxAge: 7 * 24 * 3600 * 1000
  });

  res.json({
    accessToken,
    user: { id: user.id, email: user.email, username: user.username }
  });
});

// ─── Refresh ──────────────────────────────────────────────────────────────────
router.post('/refresh', (req, res) => {
  const token = req.cookies?.refreshToken;
  if (!token) return res.status(401).json({ error: 'No refresh token' });

  let payload;
  try { payload = verifyRefreshToken(token); }
  catch { return res.status(401).json({ error: 'Invalid or expired refresh token' }); }

  const record = queries.findToken.get(token);
  if (!record) return res.status(401).json({ error: 'Refresh token revoked' });

  const user = queries.findUserById.get(payload.id);
  if (!user) return res.status(401).json({ error: 'User not found' });

  const accessToken = signAccessToken({ id: user.id, email: user.email, username: user.username });
  res.json({ accessToken });
});

// ─── Logout ───────────────────────────────────────────────────────────────────
router.post('/logout', (req, res) => {
  const token = req.cookies?.refreshToken;
  if (token) queries.deleteToken.run(token);
  res.clearCookie('refreshToken');
  res.json({ message: 'Logged out' });
});

// ─── Me ───────────────────────────────────────────────────────────────────────
router.get('/me', require('../middleware').requireAuth, (req, res) => {
  const user = queries.findUserById.get(req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user });
});

module.exports = router;
