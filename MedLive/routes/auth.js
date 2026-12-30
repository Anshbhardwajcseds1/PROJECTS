const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const User = require('../models/User');

router.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 30 }));

const session = (user) => ({
  token: jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { expiresIn: '7d' }),
  user: { name: user.name, email: user.email }
});

router.post('/register', async (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !email || String(password || '').length < 8 || Buffer.byteLength(String(password)) > 72) {
    return res.status(400).json({ error: 'Name, email and a password of 8 to 72 characters are required' });
  }
  const user = await User.create({
    name: String(name),
    email: String(email),
    passwordHash: await bcrypt.hash(String(password), 12)
  });
  res.status(201).json(session(user));
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body || {};
  const user = await User.findOne({ email: String(email || '').trim().toLowerCase() }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(String(password || ''), user.passwordHash))) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  res.json(session(user));
});

module.exports = router;
