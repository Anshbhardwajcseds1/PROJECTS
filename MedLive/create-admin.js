require('dotenv').config();
const readline = require('readline/promises');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const connectDB = require('./config/db');
const Admin = require('./models/Admin');

(async () => {
  const input = readline.createInterface({ input: process.stdin, output: process.stdout });
  const email = (await input.question('Admin email: ')).trim().toLowerCase();
  const password = await input.question('Admin password (12+ characters): ');
  input.close();
  if (!/^\S+@\S+\.\S+$/.test(email) || password.length < 12) throw new Error('Invalid email or password too short');
  await connectDB();
  await Admin.updateOne({ email }, { passwordHash: await bcrypt.hash(password, 12) }, { upsert: true });
  console.log('Admin saved');
})()
  .catch((err) => { console.error(err.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
