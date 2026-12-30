const jwt = require('jsonwebtoken');
const { requireAdmin: requireKey } = require('./auth');
const Admin = require('../models/Admin');

const secret = () => `${process.env.JWT_SECRET}:admin`;

module.exports = async (req, res, next) => {
  if (req.headers['x-admin-key']) return requireKey(req, res, next);
  const token = /(?:^|;\s*)medliveAdmin=([^;]+)/.exec(req.headers.cookie || '')?.[1];
  let id;
  try {
    id = jwt.verify(token, secret()).sub;
  } catch {
    return res.status(401).json({ error: 'Please log in as admin' });
  }
  const admin = await Admin.findById(id);
  if (!admin) return res.status(401).json({ error: 'Please log in as admin' });
  req.adminEmail = admin.email;
  next();
};

module.exports.secret = secret;
