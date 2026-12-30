const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const requireOwner = (req, res, next) => {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  try {
    req.userId = jwt.verify(token, process.env.JWT_SECRET).sub;
    next();
  } catch {
    res.status(401).json({ error: 'Please log in again' });
  }
};

const hash = (value) => crypto.createHash('sha256').update(String(value)).digest();

const requireAdmin = (req, res, next) => {
  const key = req.headers['x-admin-key'];
  if (key && crypto.timingSafeEqual(hash(key), hash(process.env.ADMIN_KEY))) return next();
  res.status(403).json({ error: 'Admin access denied' });
};

module.exports = { requireOwner, requireAdmin };
