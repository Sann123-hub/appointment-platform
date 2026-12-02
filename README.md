# BookWell — Service Booking & Appointment Platform

A full-stack appointment booking app. Customers pick a service and a free time slot and get an
instant confirmed booking with a reference; administrators define services and the slots that can be
booked, and manage every booking from a separate dashboard.

Two people can never hold the same slot — that rule is enforced by the database, not by application
code that can race.

**Stack:** React + Vite (frontend) · Node.js + Express + Mongoose (API) · MongoDB Atlas (database)

---

## Live demo

| | URL |
|---|---|
| Web app | https://appointment-booking-web-eight.vercel.app |
| API health | https://appointment-booking-api-eight.vercel.app/api/health |
| Source | https://github.com/Sann123-hub/appointment-platform |

### Demo accounts

| Role | Email | Password |
|---|---|---|
| Admin | `admin@bookwell.dev` | `Admin1234!` |
| Customer | `customer@bookwell.dev` | `Customer1234!` |
| Customer | `rahul@bookwell.dev` | `Customer1234!` |

The sign-in page has one-click buttons that fill in the demo credentials. New self-registered
accounts are always customers; admin accounts come from `seed.js`.

---

## What it does

### Customer portal (`customer` role)

- Browse active services with duration, price and location.
- Pick a day from a 10-day strip, then see only that day's slots with **FREE / BOOKED** state —
  availability is re-read from the API for the chosen service and day.
- Confirm a booking in a modal, which shows the service, date, time and price before submitting.
- Get an instant confirmation with a reference like `APT-1042`.
- **My appointments** lists every booking with status; confirmed bookings can be cancelled, which
  immediately releases the slot back into availability.

### Admin dashboard (`admin` role)

- **Overview** — bookings today, upcoming bookings, free slots ahead, cancellations, plus the latest
  bookings with customer name, service, date and status.
- **Services** — create, edit, enable/disable and delete services (duration, price, location,
  description).
- **Availability** — choose a service, a date and a time range, and open a whole day of slots in one
  action. The interval cannot be shorter than the service duration, so appointments cannot overlap.
  Booked slots cannot be deleted; free ones can.
- **Bookings** — searchable, filterable (status, date, service) and paginated list of all bookings,
  with the option to cancel on a customer's behalf.

---

## How double-booking is prevented

Availability checks in the UI are only a convenience — two people can click the same slot at the same
moment. The real guard lives in MongoDB:

```js
// backend/models/Booking.js
bookingSchema.index(
  { slot: 1 },
  { unique: true, partialFilterExpression: { status: 'confirmed' }, name: 'one_confirmed_booking_per_slot' }
);
```

- The unique index is **partial**: it only covers documents whose `status` is `confirmed`.
- MongoDB therefore refuses a second confirmed booking for the same slot at the write level. Two
  concurrent requests cannot both succeed, whatever order the application code runs in.
- The API catches the duplicate-key error (`E11000`) and returns **409 Conflict** with a message the
  UI shows: *"That slot was just booked by someone else, please choose another."*
- Cancelling sets `status: 'cancelled'`, so the document leaves the index and the slot becomes
  bookable again by anyone.

A pre-check (`Booking.exists`) runs first only to give a friendlier message in the common case; the
index is what actually decides.

**Verified locally:** five simultaneous `POST /api/bookings` requests for the same slot produced
exactly one `201` and four `409`s, and the slot displayed as booked afterwards. Cancelling it freed
the slot and another account could then book it.

Slots also carry a unique index on `{ service, date, startMinutes }`, so the same slot cannot be
defined twice, and dates are stored as `YYYY-MM-DD` strings with times as minutes-from-midnight so
nothing shifts with the server timezone.

---

## Running locally

Requirements: Node.js 18+, a MongoDB connection string (Atlas or local).

### 1. API

```bash
cd backend
npm install
cp .env.example .env      # then fill in MONGO_URI and JWT_SECRET
npm run seed              # demo users, 5 services, 8 days of slots, sample bookings
npm run dev               # http://localhost:5000
```

`backend/.env`

| Variable | Purpose |
|---|---|
| `PORT` | API port (default `5000`) |
| `MONGO_URI` | MongoDB Atlas / local connection string |
| `JWT_SECRET` | Secret used to sign session tokens |
| `JWT_EXPIRES_IN` | Token lifetime, default `7d` |
| `CLIENT_URL` | Comma-separated origins allowed by CORS |
| `DNS_SERVERS` | Optional; fallback resolvers if the Atlas SRV lookup is refused locally |

`npm run seed` is safe to re-run: it replaces only rows it created itself (`demo: true`) and leaves
anything created through the UI alone.

### 2. Frontend

```bash
cd frontend
npm install
cp .env.example .env      # VITE_API_URL=http://localhost:5000/api
npm run dev               # http://localhost:5173
```

`VITE_API_URL` is inlined at build time, so it must be set before `npm run build` as well as for the
dev server.

---

## API reference

All endpoints are under `/api`. Except for health, registration and login, every request needs
`Authorization: Bearer <token>`.

| Method | Endpoint | Access | Description |
|---|---|---|---|
| GET | `/health` | public | Service + database status |
| POST | `/auth/register` | public | Create a customer account → `{ token, user }` |
| POST | `/auth/login` | public | Sign in → `{ token, user }` |
| GET | `/auth/me` | any | Current user |
| GET | `/services?q=&all=1` | any | Active services (admins may pass `all=1`) |
| POST | `/services` | admin | Create a service |
| PUT | `/services/:id` | admin | Update a service (incl. `active`) |
| DELETE | `/services/:id` | admin | Delete, or disable if it has upcoming bookings |
| GET | `/slots?serviceId=&date=` | any | Slots for a service/day with `booked` state |
| POST | `/slots` | admin | Generate slots for a date/range |
| DELETE | `/slots/:id` | admin | Remove a free slot (409 if booked) |
| POST | `/bookings` | customer | Book a slot → `201` or `409` if taken |
| GET | `/bookings/mine` | customer | Own bookings |
| GET | `/bookings?status=&date=&serviceId=&q=&page=&limit=` | admin | All bookings, paginated |
| PATCH | `/bookings/:id/cancel` | owner / admin | Cancel and release the slot |
| GET | `/meta/stats` | admin | Dashboard counters |

Example booking:

```bash
curl -X POST https://<api-host>/api/bookings \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"slotId":"<slot _id>"}'
```

---

## Project structure

```
backend/
  models/        User, Service, Slot, Booking, Counter
  routes/        auth, services, slots, bookings, meta
  middleware/    JWT auth + admin guard
  utils/         async error wrapper, date/time helpers
  server.js      Express app; lazy cached DB connect (serverless-safe)
  seed.js        demo data
frontend/
  src/Auth.jsx   sign in / register
  src/Portal.jsx customer portal
  src/Admin.jsx  admin dashboard (Overview, Services, Availability, Bookings)
  src/api.js     fetch wrapper + token storage
  src/ui.jsx     shared UI pieces
```

Roles are checked on the server from the database on every request, never from the token payload or
the request body, so a customer cannot reach admin endpoints by editing a request.

---

## Deployment (Vercel, two projects)

The API and the web app deploy separately.

**API** (root directory `backend`): set `MONGO_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, and
`CLIENT_URL` to the deployed web origin. `server.js` exports the Express app and skips
`app.listen` when `process.env.VERCEL` is set.

**Web** (root directory `frontend`): set `VITE_API_URL` to `https://<api-host>/api` and rebuild — the
value is baked into the bundle.

After the first deploy, run `node seed.js` once with the production `MONGO_URI` to create the demo
accounts and slots.

---

## Limitations

- Payments are not implemented; prices are shown for information only.
- Notifications are in-app only (no email or SMS).
- Slot times are wall-clock times for the venue; the app stores no timezone per service.
- Single admin role — there is no per-staff calendar or staff assignment.
- Cancelling is allowed up to the start of the appointment day; there is no cut-off window.
