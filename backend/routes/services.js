const router = require('express').Router();
const mongoose = require('mongoose');
const Service = require('../models/Service');
const Slot = require('../models/Slot');
const Booking = require('../models/Booking');
const auth = require('../middleware/auth');
const { requireAdmin } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../utils/asyncHandler');
const { todayStr } = require('../utils/time');

router.use(auth);

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// GET /api/services?all=1&q=  — customers only ever see active services.
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const filter = {};
    if (!(req.user.role === 'admin' && req.query.all === '1')) filter.active = true;
    const term = String(req.query.q || '').trim();
    if (term) {
      if (term.length > 80) throw new HttpError(400, 'Search term is too long');
      const rx = new RegExp(escapeRegex(term), 'i');
      filter.$or = [{ name: rx }, { description: rx }];
    }
    const items = await Service.find(filter).sort({ active: -1, name: 1 });
    res.json({ items });
  })
);

function readService(body) {
  const name = String(body.name || '').trim();
  const durationMinutes = Number(body.durationMinutes);
  const price = body.price === undefined || body.price === '' ? 0 : Number(body.price);

  if (!name) throw new HttpError(400, 'Service name is required');
  if (name.length > 80) throw new HttpError(400, 'Service name is too long');
  if (!Number.isFinite(durationMinutes) || durationMinutes < 5 || durationMinutes > 480) {
    throw new HttpError(400, 'Duration must be between 5 and 480 minutes');
  }
  if (!Number.isFinite(price) || price < 0) throw new HttpError(400, 'Price cannot be negative');

  return {
    name,
    durationMinutes,
    price: Math.round(price * 100) / 100,
    description: String(body.description || '').trim().slice(0, 600),
    location: String(body.location || '').trim().slice(0, 120),
    currency: String(body.currency || 'INR').trim().slice(0, 6).toUpperCase(),
  };
}

router.post(
  '/',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const data = readService(req.body);
    const service = await Service.create(data);
    res.status(201).json(service);
  })
);

router.put(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(400, 'Invalid service id');
    const service = await Service.findById(req.params.id);
    if (!service) throw new HttpError(404, 'Service not found');

    const data = readService({ ...service.toObject(), ...req.body });
    if (req.body.durationMinutes !== undefined && Number(req.body.durationMinutes) !== service.durationMinutes) {
      // Existing slots keep their length; open ones would otherwise disagree with
      // the service duration, so only unused slots are regenerated in the UI.
      data.durationMinutes = Number(req.body.durationMinutes);
    }
    Object.assign(service, data);
    if (req.body.active !== undefined) service.active = Boolean(req.body.active);
    await service.save();
    res.json(service);
  })
);

// DELETE keeps history: a service with confirmed bookings is disabled, not removed.
router.delete(
  '/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(400, 'Invalid service id');
    const service = await Service.findById(req.params.id);
    if (!service) throw new HttpError(404, 'Service not found');

    const confirmed = await Booking.countDocuments({
      service: service._id,
      status: 'confirmed',
      date: { $gte: todayStr() },
    });
    if (confirmed > 0) {
      service.active = false;
      await service.save();
      return res.json({
        message: `Service has ${confirmed} upcoming booking(s), so it was disabled instead of deleted`,
        disabled: true,
      });
    }

    await Slot.deleteMany({ service: service._id });
    await Booking.deleteMany({ service: service._id });
    await Service.deleteOne({ _id: service._id });
    res.json({ message: 'Service deleted', deleted: true });
  })
);

module.exports = router;
