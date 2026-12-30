require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const connectDB = require('./config/db');
const User = require('./models/User');
const Pharmacy = require('./models/Pharmacy');

const ownerPassword = process.env.SEED_OWNER_PASSWORD;
if (!ownerPassword || ownerPassword.length < 12) {
  console.error('Set SEED_OWNER_PASSWORD to a value of at least 12 characters before seeding.');
  process.exit(1);
}

const lat = Number(process.env.SEED_LAT || 29.2183);
const lng = Number(process.env.SEED_LNG || 79.513);
const day = 86400000;

const samples = [
  ['City Care Medicos (Demo)', 'Main Market', 0.002, 0.001, { is24x7: true, isVerified: true }],
  ['Sanjeevani Pharmacy (Demo)', 'Station Road', -0.006, 0.004, { isVerified: true, closure: { from: new Date(), reopenAt: new Date(Date.now() + 2 * day), reason: 'Closed for Wedding' } }],
  ['LifeLine Medical Store (Demo)', 'Hospital Road', 0.009, -0.007, { is24x7: true, isVerified: true, statusNote: 'Night counter at side gate' }],
  ['Gupta Medical Hall (Demo)', 'Civil Lines', -0.012, -0.01, {}],
  ['Apna Chemist (Demo)', 'Bus Stand', 0.018, 0.015, { isVerified: true, closure: { from: new Date(), reopenAt: new Date(Date.now() + day), reason: 'Stock Refill' } }],
  ['HealthPoint Drugs (Demo)', 'Ring Road', -0.025, 0.022, { is24x7: true }]
];

(async () => {
  await connectDB();
  await Promise.all([User.init(), Pharmacy.init()]);
  await Pharmacy.deleteMany({ licenseNumber: /^DEMO-/ });
  await User.deleteMany({ email: 'owner@medlive.test' });

  const owner = await User.create({
    name: 'Demo Owner',
    email: 'owner@medlive.test',
    passwordHash: await bcrypt.hash(ownerPassword, 12)
  });

  await Pharmacy.create(
    samples.map(([name, area, dLat, dLng, extra], i) => ({
      name,
      address: `${area} (sample address)`,
      phone: `+91 00000 0000${i + 1}`,
      licenseNumber: `DEMO-${i + 1}`,
      location: { type: 'Point', coordinates: [lng + dLng, lat + dLat] },
      ...(i === 0 && { owner: owner._id }),
      ...extra
    }))
  );

  console.log('Seeded 6 demo pharmacies. Owner login: owner@medlive.test');
  await mongoose.disconnect();
})().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect();
  process.exit(1);
});
