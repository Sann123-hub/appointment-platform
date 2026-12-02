const router = require('express').Router();
const Booking = require('../models/Booking');
const Slot = require('../models/Slot');
const Service = require('../models/Service');
const auth = require('../middleware/auth');
const { requireAdmin } = require('../middleware/auth');
const { asyncHandler } = require('../utils/asyncHandler');
const { todayStr } = require('../utils/time');

router.use(auth);

// GET /api/meta/stats — the admin overview cards
router.get(
  '/stats',
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const today = todayStr();
    const [services, activeServices, upcomingSlots, todayBookings, upcoming, cancelled, totalBookings] =
      await Promise.all([
        Service.countDocuments({}),
        Service.countDocuments({ active: true }),
        Slot.countDocuments({ date: { $gte: today }, active: true }),
        Booking.countDocuments({ date: today, status: 'confirmed' }),
        Booking.countDocuments({ date: { $gte: today }, status: 'confirmed' }),
        Booking.countDocuments({ status: 'cancelled' }),
        Booking.countDocuments({}),
      ]);

    res.json({ services, activeServices, upcomingSlots, todayBookings, upcoming, cancelled, totalBookings, today });
  })
);

module.exports = router;
