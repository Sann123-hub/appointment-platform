const router = require('express').Router();
const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const Slot = require('../models/Slot');
const Service = require('../models/Service');
const auth = require('../middleware/auth');
const { isAdmin } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../utils/asyncHandler');
const { isPastDate, isValidDate, toTime } = require('../utils/time');

router.use(auth);

const populate = (q) =>
  q
    .populate('service', 'name durationMinutes price currency location active')
    .populate('user', 'name email phone')
    .populate('slot', 'date startMinutes endMinutes');

const shape = (b) => {
  const obj = b.toObject ? b.toObject({ virtuals: true }) : b;
  return {
    ...obj,
    id: String(obj._id),
    startTime: toTime(obj.startMinutes),
    endTime: toTime(obj.endMinutes),
    service: obj.service ? { ...obj.service, id: String(obj.service._id || obj.service) } : null,
    user: obj.user ? { ...obj.user, id: String(obj.user._id || obj.user) } : null,
  };
};

// POST /api/bookings  { slotId, note }
// Double-booking is prevented by the partial unique index on Booking.slot — the
// pre-check below only exists to give a friendly message in the common case.
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const { slotId } = req.body;
    if (!mongoose.isValidObjectId(slotId)) throw new HttpError(400, 'A valid slotId is required');

    const slot = await Slot.findOne({ _id: slotId, active: true }).populate('service');
    if (!slot) throw new HttpError(404, 'That slot no longer exists');
    if (!slot.service || !slot.service.active) throw new HttpError(409, 'That service is no longer available');
    if (isPastDate(slot.date)) throw new HttpError(400, 'That slot is in the past');

    const already = await Booking.exists({ slot: slot._id, status: 'confirmed' });
    if (already) throw new HttpError(409, 'That slot is already booked, please choose another');

    let booking;
    try {
      booking = await Booking.create({
        user: req.user._id,
        service: slot.service._id,
        slot: slot._id,
        date: slot.date,
        startMinutes: slot.startMinutes,
        endMinutes: slot.endMinutes,
        note: String(req.body.note || '').trim().slice(0, 400),
        status: 'confirmed',
      });
    } catch (e) {
      // E11000 = the database refused a second confirmed booking for this slot,
      // which is exactly the concurrent-request case.
      if (e.code === 11000) {
        throw new HttpError(409, 'That slot was just booked by someone else, please choose another');
      }
      throw e;
    }

    res.status(201).json(shape(await populate(Booking.findById(booking._id))));
  })
);

// GET /api/bookings/mine — the customer portal list
router.get(
  '/mine',
  asyncHandler(async (req, res) => {
    const items = await populate(Booking.find({ user: req.user._id })).sort({ date: 1, startMinutes: 1 });
    res.json({ items: items.map(shape) });
  })
);

// GET /api/bookings — admin list with filters + pagination
router.get(
  '/',
  asyncHandler(async (req, res) => {
    if (!isAdmin(req.user)) throw new HttpError(403, 'Administrator access required');

    const page = Math.max(Number(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(req.query.limit) || 10, 1), 50);
    const filter = {};

    if (['confirmed', 'cancelled'].includes(req.query.status)) filter.status = req.query.status;
    if (isValidDate(req.query.date)) filter.date = req.query.date;
    if (mongoose.isValidObjectId(req.query.serviceId)) filter.service = req.query.serviceId;

    const term = String(req.query.q || '').trim();
    if (term) {
      if (term.length > 60) throw new HttpError(400, 'Search term is too long');
      filter.$or = [{ reference: new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }];
    }

    const [items, total] = await Promise.all([
      populate(Booking.find(filter)).sort({ date: -1, startMinutes: -1 }).skip((page - 1) * limit).limit(limit),
      Booking.countDocuments(filter),
    ]);

    const pages = Math.max(Math.ceil(total / limit), 1);
    res.json({
      items: items.map(shape),
      meta: { page, limit, total, pages, hasNext: page < pages, hasPrev: page > 1 },
    });
  })
);

// PATCH /api/bookings/:id/cancel — owner or admin. Cancelling flips the status,
// which removes the row from the partial unique index and frees the slot.
router.patch(
  '/:id/cancel',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(400, 'Invalid booking id');
    const booking = await Booking.findById(req.params.id);
    if (!booking) throw new HttpError(404, 'Booking not found');

    const owns = String(booking.user) === req.userId;
    if (!owns && !isAdmin(req.user)) throw new HttpError(403, 'You can only cancel your own booking');
    if (booking.status === 'cancelled') throw new HttpError(409, 'That booking is already cancelled');

    booking.status = 'cancelled';
    booking.cancelledAt = new Date();
    await booking.save();

    res.json(shape(await populate(Booking.findById(booking._id))));
  })
);

module.exports = router;
module.exports.shape = shape;
