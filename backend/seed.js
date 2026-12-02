require('dotenv').config();
const dns = require('dns');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const User = require('./models/User');
const Service = require('./models/Service');
const Slot = require('./models/Slot');
const Booking = require('./models/Booking');
const { addDays, todayStr, toTime } = require('./utils/time');

// Documented in the README and printed by this script: reviewers must be able to
// reach both the customer portal and the admin dashboard without signing up.
const ADMIN = { name: 'Aarav Mehta', email: 'admin@bookwell.dev', password: 'Admin1234!', role: 'admin' };
const CUSTOMER = {
  name: 'Priya Sharma',
  email: 'customer@bookwell.dev',
  password: 'Customer1234!',
  role: 'customer',
  phone: '98765 43210',
};
const CUSTOMER2 = {
  name: 'Rahul Verma',
  email: 'rahul@bookwell.dev',
  password: 'Customer1234!',
  role: 'customer',
  phone: '91234 56789',
};

const SERVICES = [
  {
    name: 'General Consultation',
    description: 'A 30-minute consultation with our senior physician. Bring any previous reports.',
    durationMinutes: 30,
    price: 500,
    location: 'Clinic — Room 2',
  },
  {
    name: 'Dental Checkup',
    description: 'Routine dental examination with a cleaning and a written summary of findings.',
    durationMinutes: 30,
    price: 800,
    location: 'Clinic — Dental Suite',
  },
  {
    name: 'Full Body Massage',
    description: 'Sixty minutes of full-body therapy with a certified therapist.',
    durationMinutes: 60,
    price: 1800,
    location: 'Wellness — Room 1',
  },
  {
    name: 'Physiotherapy Session',
    description: 'Guided mobility and strengthening session for back, knee or shoulder pain.',
    durationMinutes: 45,
    price: 1200,
    location: 'Rehab — Floor 1',
  },
  {
    name: 'Home AC Service',
    description: 'Deep clean and gas check for one split AC unit at your address.',
    durationMinutes: 90,
    price: 1000,
    location: 'At your address',
  },
];

async function connect() {
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error('MONGO_URI is not set — copy .env.example to .env first.');
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  } catch (e) {
    const configured = process.env.DNS_SERVERS ?? '8.8.8.8,1.1.1.1';
    const servers = configured.split(',').map((s) => s.trim()).filter(Boolean);
    if (e.code !== 'ECONNREFUSED' && !/querySrv|ENOTFOUND|ETIMEOUT/.test(e.message)) throw e;
    console.warn(`SRV lookup failed (${e.code || e.message}); retrying via ${servers.join(', ')}`);
    dns.setServers(servers);
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  }
  console.log('MongoDB connected');
}

// Builds the day's slots: two blocks, stepped by the service duration so two
// appointments can never overlap.
function timesFor(durationMinutes) {
  const starts = [];
  for (let m = 10 * 60; m + durationMinutes <= 12 * 60; m += durationMinutes) starts.push(m);
  for (let m = 15 * 60; m + durationMinutes <= 17 * 60; m += durationMinutes) starts.push(m);
  return starts;
}

(async () => {
  await connect();

  // Indexes must exist before demo bookings are inserted, otherwise the
  // double-booking guard would not be in place yet.
  await Promise.all([User.syncIndexes(), Service.syncIndexes(), Slot.syncIndexes(), Booking.syncIndexes()]);
  console.log('indexes synced (including one confirmed booking per slot)');

  const users = {};
  for (const person of [ADMIN, CUSTOMER, CUSTOMER2]) {
    users[person.role + person.email] = await User.findOneAndUpdate(
      { email: person.email },
      {
        name: person.name,
        email: person.email,
        role: person.role,
        phone: person.phone || '',
        password: await bcrypt.hash(person.password, 10),
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
  }
  const admin = users['admin' + ADMIN.email];
  const customer = users['customer' + CUSTOMER.email];
  const customer2 = users['customer' + CUSTOMER2.email];
  console.log(`users ready: ${ADMIN.email}, ${CUSTOMER.email}, ${CUSTOMER2.email}`);

  // Only seeded data is replaced; anything created through the UI is preserved.
  const demoBookings = await Booking.find({ demo: true }).select('_id');
  await Booking.deleteMany({ demo: true });
  await Slot.deleteMany({ demo: true });
  await Service.deleteMany({ demo: true });
  console.log(`removed ${demoBookings.length} previous demo booking(s)`);

  const services = [];
  for (const s of SERVICES) {
    services.push(await Service.create({ ...s, active: true, demo: true }));
  }

  const today = todayStr();
  const slotDocs = [];
  for (const service of services) {
    for (let day = 0; day < 8; day += 1) {
      const date = addDays(today, day);
      const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
      if (weekday === 0) continue; // closed on Sundays
      for (const startMinutes of timesFor(service.durationMinutes)) {
        slotDocs.push({
          service: service._id,
          date,
          startMinutes,
          endMinutes: startMinutes + service.durationMinutes,
          active: true,
          demo: true,
        });
      }
    }
  }
  await Slot.insertMany(slotDocs, { ordered: false });
  console.log(`seeded ${slotDocs.length} slots across ${services.length} services`);

  // A few bookings so the dashboards are not empty on first load.
  const book = async (serviceIndex, dateOffset, startMinutes, user, status) => {
    const service = services[serviceIndex];
    const date = addDays(today, dateOffset);
    const slot = await Slot.findOne({ service: service._id, date, startMinutes, demo: true });
    if (!slot) return null;
    return Booking.create({
      user: user._id,
      service: service._id,
      slot: slot._id,
      date,
      startMinutes: slot.startMinutes,
      endMinutes: slot.endMinutes,
      status,
      demo: true,
      cancelledAt: status === 'cancelled' ? new Date() : null,
      note: status === 'cancelled' ? 'Rescheduling to next week.' : '',
    });
  };

  await book(0, 0, 10 * 60, customer, 'confirmed');
  await book(1, 1, 15 * 60, customer, 'confirmed');
  await book(2, 2, 10 * 60, customer, 'cancelled');
  await book(0, 1, 10 * 60, customer2, 'confirmed');
  await book(3, 2, 15 * 60, customer2, 'confirmed');

  const confirmed = await Booking.countDocuments({ status: 'confirmed' });
  console.log(`seeded bookings (${confirmed} confirmed in total)`);

  console.log('\nDemo sign-in');
  console.log(`  admin    : ${ADMIN.email} / ${ADMIN.password}`);
  console.log(`  customer : ${CUSTOMER.email} / ${CUSTOMER.password}`);
  console.log(`  customer : ${CUSTOMER2.email} / ${CUSTOMER2.password}`);
  console.log(`\nExample slot ids start ${toTime(10 * 60)} on ${today}`);

  await mongoose.disconnect();
})().catch(async (e) => {
  console.error('Seed failed:', e.message);
  try {
    await mongoose.disconnect();
  } catch {}
  process.exit(1);
});
