const mongoose = require('mongoose');

const serviceSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, default: '', trim: true, maxlength: 600 },
    // Slot length. A slot is generated per appointment, so this also decides how
    // long the provider is busy for.
    durationMinutes: { type: Number, required: true, min: 5, max: 480 },
    price: { type: Number, default: 0, min: 0 },
    currency: { type: String, default: 'INR', trim: true, maxlength: 6 },
    location: { type: String, default: '', trim: true, maxlength: 120 },
    // Disabling hides the service from the customer portal without deleting history.
    active: { type: Boolean, default: true, index: true },
    // Marks rows created by seed.js.
    demo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

serviceSchema.index({ name: 'text', description: 'text' });

module.exports = mongoose.model('Service', serviceSchema);
