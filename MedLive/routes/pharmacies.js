const router = require('express').Router();
const Pharmacy = require('../models/Pharmacy');
const { toView } = require('../utils/status');

router.get('/', async (req, res) => {
  const { lat, lng, q, openNow, verified247, radius = 10 } = req.query;
  const filter = { 'rejection.at': null };
  let origin = null;

  if (lat && lng) {
    origin = [Number(lng), Number(lat)];
    const km = Math.min(Math.max(Number(radius) || 10, 0.1), 100);
    if (!origin.every(Number.isFinite) || Math.abs(origin[0]) > 180 || Math.abs(origin[1]) > 90) {
      return res.status(400).json({ error: 'Invalid coordinates' });
    }
    filter.location = {
      $near: { $geometry: { type: 'Point', coordinates: origin }, $maxDistance: km * 1000 }
    };
  }

  if (q) {
    const pattern = new RegExp(String(q).slice(0, 60).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: pattern }, { address: pattern }];
  }

  if (verified247 === 'true') Object.assign(filter, { is24x7: true, isVerified: true });

  const query = Pharmacy.find(filter).limit(200);
  if (!origin) query.sort({ name: 1 });

  let results = (await query).map((p) => toView(p, origin));
  if (openNow === 'true') results = results.filter((p) => p.status === 'OPEN');
  res.json(results);
});

router.get('/:id', async (req, res) => {
  const pharmacy = await Pharmacy.findOne({ _id: req.params.id, 'rejection.at': null });
  if (!pharmacy) return res.status(404).json({ error: 'Pharmacy not found' });
  res.json(toView(pharmacy));
});

module.exports = router;
