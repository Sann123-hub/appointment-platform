const mongoose = require('mongoose');
// Required here (not only where bookings are created) so the model is always
// registered by the time the pre-save hook asks for it.
const Counter = require('./Counter');

const bookingSchema = new mongoose.Schema(
  {
    reference: { type: String, unique: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    service: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true, index: true },
    slot: { type: mongoose.Schema.Types.ObjectId, ref: 'Slot', required: true, index: true },
    // Denormalised so a booking still reads correctly if a slot is later edited.
    date: { type: String, required: true, index: true },
    startMinutes: { type: Number, required: true },
    endMinutes: { type: Number, required: true },
    status: { type: String, enum: ['confirmed', 'cancelled'], default: 'confirmed', index: true },
    note: { type: String, default: '', trim: true, maxlength: 400 },
    cancelledAt: { type: Date, default: null },
    demo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// THE double-booking guard. A partial unique index allows only one *confirmed*
// booking per slot, enforced by MongoDB itself — so two simultaneous requests
// cannot both win, no matter how the application code interleaves. Cancelled
// bookings are excluded, which is what frees the slot for someone else.
bookingSchema.index(
  { slot: 1 },
  { unique: true, partialFilterExpression: { status: 'confirmed' }, name: 'one_confirmed_booking_per_slot' }
);

bookingSchema.pre('save', async function assignReference(next) {
  if (this.reference) return next();
  try {
    const counter = await Counter.findByIdAndUpdate(
      'booking',
      { $inc: { seq: 1 } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    this.reference = `APT-${1000 + counter.seq}`;
    return next();
  } catch (e) {
    return next(e);
  }
});

module.exports = mongoose.model('Booking', bookingSchema);
