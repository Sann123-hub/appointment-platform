const mongoose = require('mongoose');

// A slot is a single bookable window for one service: date + start time + duration.
// Dates are stored as 'YYYY-MM-DD' strings and times as minutes from midnight, so
// comparisons never shift with the server timezone the way Date objects can.
const slotSchema = new mongoose.Schema(
  {
    service: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true, index: true },
    date: { type: String, required: true, index: true },
    startMinutes: { type: Number, required: true, min: 0, max: 1439 },
    endMinutes: { type: Number, required: true, min: 5, max: 1440 },
    active: { type: Boolean, default: true },
    demo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// One row per service/date/start: the database refuses duplicate slot definitions.
slotSchema.index({ service: 1, date: 1, startMinutes: 1 }, { unique: true });

slotSchema.virtual('startTime').get(function startTime() {
  const h = Math.floor(this.startMinutes / 60);
  const m = this.startMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
});

slotSchema.virtual('endTime').get(function endTime() {
  const h = Math.floor(this.endMinutes / 60);
  const m = this.endMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
});

module.exports = mongoose.model('Slot', slotSchema);
