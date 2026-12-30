const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const Admin = require('../models/Admin');
const Pharmacy = require('../models/Pharmacy');
const requireAdmin = require('../middleware/admin');
const { toView } = require('../utils/status');

const cookie = () => ({ httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/api/admin' });

router.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 100, skip: (req) => !req.headers['x-admin-key'] }));

router.post('/login', rateLimit({ windowMs: 15 * 60 * 1000, limit: 10 }), async (req, res) => {
  const { email, password } = req.body || {};
  const admin = await Admin.findOne({ email: String(email || '').trim().toLowerCase() }).select('+passwordHash');
  if (!admin || !(await bcrypt.compare(String(password || ''), admin.passwordHash))) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  const token = jwt.sign({ sub: admin.id }, requireAdmin.secret(), { expiresIn: '1h' });
  res.cookie('medliveAdmin', token, { ...cookie(), maxAge: 3600000 }).json({ email: admin.email });
});

router.post('/logout', (req, res) => res.clearCookie('medliveAdmin', cookie()).json({ ok: true }));

router.use(requireAdmin);

const row = (p) => ({
  ...toView(p),
  licenseNumber: p.licenseNumber,
  owner: p.owner ? { name: p.owner.name, email: p.owner.email } : null,
  verificationStatus: p.verificationStatus,
  rejectionReason: p.rejection?.reason,
  adminNote: p.adminNote,
  history: p.history,
  createdAt: p.createdAt
});

router.get('/stats', async (req, res) => {
  const all = (await Pharmacy.find()).map(row);
  const count = (test) => all.filter(test).length;
  res.json({
    total: all.length,
    verified: count((p) => p.verificationStatus === 'approved'),
    pending: count((p) => p.verificationStatus === 'pending'),
    rejected: count((p) => p.verificationStatus === 'rejected'),
    open: count((p) => p.status === 'OPEN'),
    closed: count((p) => p.status !== 'OPEN')
  });
});

router.get('/pharmacies', async (req, res) => {
  const { page, q, verification, status } = req.query;
  if (!page) return res.json(await Pharmacy.find().sort({ isVerified: 1, createdAt: -1 }));

  const filter = {
    approved: { isVerified: true },
    pending: { isVerified: { $ne: true }, 'rejection.at': null },
    rejected: { isVerified: { $ne: true }, 'rejection.at': { $ne: null } }
  }[verification] || {};
  if (q) filter.name = new RegExp(String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

  let items = (await Pharmacy.find(filter).populate('owner', 'name email').sort({ createdAt: -1 })).map(row);
  if (status === 'open') items = items.filter((p) => p.status === 'OPEN');
  if (status === 'closed') items = items.filter((p) => p.status !== 'OPEN');

  const pages = Math.max(1, Math.ceil(items.length / 10));
  const current = Math.min(Math.max(parseInt(page, 10) || 1, 1), pages);
  res.json({ items: items.slice((current - 1) * 10, current * 10), total: items.length, page: current, pages });
});

const decide = async (req, res, action) => {
  const reason = String(req.body?.reason || '').trim();
  if (action === 'rejected' && (reason.length < 3 || reason.length > 200)) {
    return res.status(400).json({ error: 'Enter a rejection reason of 3 to 200 characters' });
  }
  const pharmacy = await Pharmacy.findById(req.params.id);
  if (!pharmacy) return res.status(404).json({ error: 'Pharmacy not found' });
  if (action === 'revoked' && !pharmacy.isVerified) return res.status(409).json({ error: 'Only approved pharmacies can be revoked' });
  pharmacy.isVerified = action === 'approved';
  pharmacy.rejection = action === 'rejected' ? { reason, at: new Date() } : undefined;
  pharmacy.history.push({ action, reason, by: req.adminEmail || 'api-key' });
  await pharmacy.save();
  res.json(pharmacy);
};

router.patch('/pharmacies/:id/verify', (req, res) => {
  if (typeof req.body?.isVerified !== 'boolean') return res.status(400).json({ error: 'isVerified must be true or false' });
  return decide(req, res, req.body.isVerified ? 'approved' : 'revoked');
});

router.patch('/pharmacies/:id/reject', (req, res) => decide(req, res, 'rejected'));

router.patch('/pharmacies/:id/note', async (req, res) => {
  const note = req.body?.note;
  if (typeof note !== 'string' || note.length > 1000) return res.status(400).json({ error: 'Note must be up to 1000 characters' });
  const pharmacy = await Pharmacy.findByIdAndUpdate(req.params.id, { adminNote: note }, { new: true });
  if (!pharmacy) return res.status(404).json({ error: 'Pharmacy not found' });
  res.json({ ok: true });
});

module.exports = router;
