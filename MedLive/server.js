require('dotenv').config();
const http = require('http');
const path = require('path');
const express = require('express');
const connectDB = require('./config/db');

const missing = ['MONGO_URI', 'JWT_SECRET', 'ADMIN_KEY'].filter((key) => !process.env[key]);
if (missing.length) {
  console.error(`Missing environment variables: ${missing.join(', ')}`);
  process.exit(1);
}

const weak = ['JWT_SECRET', 'ADMIN_KEY'].filter((key) => process.env[key].length < 32 || process.env[key].startsWith('replace_'));
if (weak.length) {
  console.error(`Use a random value of 32+ characters for: ${weak.join(', ')}`);
  process.exit(1);
}

const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'strict-origin-when-cross-origin' });
  next();
});
app.use(express.json({ limit: '10kb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/pharmacies', require('./routes/pharmacies'));
app.use('/api/owner', require('./routes/owner'));
app.use('/api/admin', require('./routes/admin'));

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

app.use((err, req, res, next) => {
  if (err.code === 11000) return res.status(409).json({ error: 'Email or license number already registered' });
  if (['ValidationError', 'CastError'].includes(err.name)) return res.status(400).json({ error: err.message });
  if (err.status < 500) return res.status(err.status).json({ error: 'Invalid request' });
  console.error(err);
  res.status(500).json({ error: 'Server error' });
});

const server = http.createServer(app);
const port = process.env.PORT || 5000;

connectDB()
  .then(() => require('./models/Pharmacy').init())
  .then(() => server.listen(port, () => console.log(`MedLive running on http://localhost:${port}`)))
  .catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
