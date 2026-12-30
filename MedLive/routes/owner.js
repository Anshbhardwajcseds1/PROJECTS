const router = require('express').Router();
const Pharmacy = require('../models/Pharmacy');
const { requireOwner } = require('../middleware/auth');
const { toView } = require('../utils/status');

router.use(requireOwner);

const load = async (req, res, next) => {
  req.pharmacy = await Pharmacy.findOne({ owner: req.userId });
  if (!req.pharmacy) return res.status(404).json({ error: 'No pharmacy registered yet' });
  next();
};

const details = (body = {}) => {
  const fields = ['name', 'address', 'phone', 'licenseNumber', 'is24x7', 'openTime', 'closeTime'];
  const data = Object.fromEntries(fields.filter((f) => body[f] !== undefined).map((f) => [f, body[f]]));
  const hasValue = (v) => v !== undefined && v !== null && v !== '';
  if (hasValue(body.lat) && hasValue(body.lng)) {
    data.location = { type: 'Point', coordinates: [Number(body.lng), Number(body.lat)] };
  }
  return data;
};

const respond = async (res, pharmacy, code = 200) => {
  await pharmacy.save();
  res.status(code).json(toView(pharmacy));
};

router.get('/pharmacy', load, (req, res) =>
  res.json({
    ...toView(req.pharmacy),
    licenseNumber: req.pharmacy.licenseNumber,
    verificationStatus: req.pharmacy.verificationStatus,
    rejectionReason: req.pharmacy.rejection?.reason
  })
);

router.post('/pharmacy', async (req, res) => {
  if (await Pharmacy.exists({ owner: req.userId })) {
    return res.status(409).json({ error: 'You already registered a pharmacy' });
  }
  await respond(res, new Pharmacy({ ...details(req.body), owner: req.userId }), 201);
});

router.put('/pharmacy', load, async (req, res) => {
  req.pharmacy.set(details(req.body));
  if (['name', 'address', 'licenseNumber', 'location.coordinates'].some((f) => req.pharmacy.isModified(f))) {
    req.pharmacy.isVerified = false;
    req.pharmacy.history.push({ action: 'resubmitted', by: 'owner' });
  }
  await respond(res, req.pharmacy);
});

router.patch('/status', load, async (req, res) => {
  const { status, note } = req.body || {};
  if (!['OPEN', 'CLOSED'].includes(status)) {
    return res.status(400).json({ error: 'Status must be OPEN or CLOSED' });
  }
  req.pharmacy.closure = status === 'CLOSED' ? { from: new Date(), reason: 'Closed by owner' } : undefined;
  if (note !== undefined) req.pharmacy.statusNote = String(note);
  req.pharmacy.statusUpdatedAt = new Date();
  await respond(res, req.pharmacy);
});

router.put('/closure', load, async (req, res) => {
  const { from, reopenAt, reason, note } = req.body || {};
  const start = from ? new Date(from) : new Date();
  const end = new Date(reopenAt || '');
  if (!reason || !(end > start) || !(end > new Date())) {
    return res.status(400).json({ error: 'A reason and a future reopen time after the start are required' });
  }
  req.pharmacy.closure = { from: start, reopenAt: end, reason: String(reason) };
  if (note !== undefined) req.pharmacy.statusNote = String(note);
  req.pharmacy.statusUpdatedAt = new Date();
  await respond(res, req.pharmacy);
});

module.exports = router;
