const router = require('express').Router();
const mongoose = require('mongoose');
const Slot = require('../models/Slot');
const Service = require('../models/Service');
const Booking = require('../models/Booking');
const auth = require('../middleware/auth');
const { requireAdmin } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../utils/asyncHandler');
const { toMinutes, toTime, isValidDate, isPastDate, todayStr } = require('../utils/time');

router.use(auth);

// GET /api/slots?serviceId=&date=  — availability for one service/day.
// `booked` comes from confirmed bookings, so a cancelled booking frees its slot.
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { serviceId, date } = req.query;
    if (!mongoose.isValidObjectId(serviceId)) throw new HttpError(400, 'A valid serviceId is required');
    if (!isValidDate(date)) throw new HttpError(400, 'A date in YYYY-MM-DD format is required');

    const service = await Service.findById(serviceId);
    if (!service) throw new HttpError(404, 'Service not found');
    if (!service.active && req.user.role !== 'admin') throw new HttpError(409, 'That service is not available');

    const slots = await Slot.find({ service: serviceId, date, active: true }).sort({ startMinutes: 1 });
    const confirmed = await Booking.find({
      slot: { $in: slots.map((s) => s._id) },
      status: 'confirmed',
    })
      .select('slot user')
      .populate('user', 'name');

    const taken = new Map(confirmed.map((b) => [String(b.slot), b.user?.name || 'Reserved']));

    res.json({
      service: {
        id: String(service._id),
        name: service.name,
        durationMinutes: service.durationMinutes,
        price: service.price,
        currency: service.currency,
        location: service.location,
      },
      date,
      past: isPastDate(date),
      slots: slots.map((s) => ({
        id: String(s._id),
        date: s.date,
        startMinutes: s.startMinutes,
        endMinutes: s.endMinutes,
        startTime: toTime(s.startMinutes),
        endTime: toTime(s.endMinutes),
        booked: taken.has(String(s._id)),
        // Who booked is only shown to admins.
        bookedBy: req.user.role === 'admin' ? taken.get(String(s._id)) || null : undefined,
      })),
    });
  })
);

// POST /api/slots  { serviceId, date, startTime, intervalMinutes?, count? }
// Generates consecutive slots from a start time, so an admin can define a whole
// day in one request instead of one slot at a time.
router.post(
  '/',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const { serviceId, date } = req.body;
    if (!mongoose.isValidObjectId(serviceId)) throw new HttpError(400, 'A valid serviceId is required');
    if (!isValidDate(date)) throw new HttpError(400, 'Date must be YYYY-MM-DD');
    if (isPastDate(date)) throw new HttpError(400, 'Cannot create slots in the past');

    const service = await Service.findById(serviceId);
    if (!service) throw new HttpError(404, 'Service not found');

    const startMinutes = toMinutes(req.body.startTime);
    if (startMinutes === null) throw new HttpError(400, 'Start time must be HH:MM');

    // Either an explicit count of slots, or an end time to fill up to.
    const requested = Number(req.body.count || 0);
    const endMinutes = toMinutes(req.body.endTime);
    const intervalMinutes = Number(req.body.intervalMinutes) || service.durationMinutes;

    if (intervalMinutes < service.durationMinutes) {
      throw new HttpError(
        400,
        `Interval must be at least the ${service.durationMinutes}-minute service duration so appointments cannot overlap`
      );
    }

    let total;
    if (requested > 0) {
      total = Math.min(requested, 40);
    } else if (endMinutes !== null && endMinutes > startMinutes) {
      total = Math.floor((endMinutes - startMinutes) / intervalMinutes);
    } else {
      total = 1; // a single slot at startTime
    }
    if (total <= 0) throw new HttpError(400, 'That range produces no slots');

    const docs = [];
    for (let i = 0; i < total; i += 1) {
      const start = startMinutes + i * intervalMinutes;
      const end = start + service.durationMinutes;
      if (end > 1440) break;
      docs.push({ service: service._id, date, startMinutes: start, endMinutes: end });
    }
    if (!docs.length) throw new HttpError(400, 'Those slots would run past midnight');

    const before = await Slot.countDocuments({ service: service._id, date });
    // unordered bulk insert: duplicates hit the unique index and are reported,
    // the rest still get created.
    let inserted = 0;
    let duplicates = 0;
    try {
      const result = await Slot.insertMany(docs, { ordered: false });
      inserted = result.length;
    } catch (e) {
      inserted = e.result?.insertedCount ?? e.insertedDocs?.length ?? 0;
      duplicates = e.writeErrors?.length ?? 0;
    }
    const created = await Slot.countDocuments({ service: service._id, date });

    res.status(201).json({
      message: `${inserted} slot(s) created, ${duplicates || Math.max(created - before - inserted, 0)} already existed`,
      inserted,
      duplicates,
      totalForDay: created,
    });
  })
);

// DELETE /api/slots/:id — refused while a confirmed booking holds it.
router.delete(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(400, 'Invalid slot id');
    const slot = await Slot.findById(req.params.id);
    if (!slot) throw new HttpError(404, 'Slot not found');

    const booked = await Booking.exists({ slot: slot._id, status: 'confirmed' });
    if (booked) throw new HttpError(409, 'That slot is booked — cancel the booking first');

    await Slot.deleteOne({ _id: slot._id });
    res.json({ message: 'Slot removed', id: String(slot._id) });
  })
);

module.exports = router;
