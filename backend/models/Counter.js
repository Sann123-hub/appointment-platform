const mongoose = require('mongoose');

// One document per sequence. $inc is atomic, so two bookings created at the same
// time can never receive the same reference.
const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 },
});

module.exports = mongoose.model('Counter', counterSchema);
