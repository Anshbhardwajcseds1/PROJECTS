const mongoose = require('mongoose');

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

const pharmacySchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', unique: true, sparse: true },
    name: { type: String, required: true, trim: true },
    address: { type: String, required: true, trim: true },
    phone: { type: String, required: true, match: /^\+?[0-9\s-]{7,16}$/ },
    licenseNumber: { type: String, required: true, unique: true, trim: true },
    location: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: {
        type: [Number],
        required: true,
        validate: ([lng, lat]) => Math.abs(lng) <= 180 && Math.abs(lat) <= 90
      }
    },
    is24x7: { type: Boolean, default: false },
    openTime: { type: String, default: '08:00', match: timePattern },
    closeTime: { type: String, default: '22:00', match: timePattern },
    isVerified: { type: Boolean, default: false },
    rejection: { reason: String, at: Date },
    adminNote: { type: String, maxlength: 1000, default: '' },
    history: [{ _id: false, action: String, reason: String, by: String, at: { type: Date, default: Date.now } }],
    closure: {
      from: Date,
      reopenAt: Date,
      reason: { type: String, trim: true, maxlength: 100 }
    },
    statusNote: { type: String, trim: true, maxlength: 200, default: '' },
    statusUpdatedAt: { type: Date, default: Date.now }
  },
  { timestamps: true }
);

pharmacySchema.index({ location: '2dsphere' });

pharmacySchema.virtual('verificationStatus').get(function () {
  return this.isVerified ? 'approved' : this.rejection?.at ? 'rejected' : 'pending';
});

module.exports = mongoose.model('Pharmacy', pharmacySchema);
