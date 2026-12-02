# Task 3 — Capstone: Service Booking & Appointment Platform

**Project:** BookWell — service booking and appointment platform
**Stack:** React (Vite) + Node/Express + MongoDB Atlas
**Live:** https://appointment-booking-web-eight.vercel.app · **API:** https://appointment-booking-api-eight.vercel.app/api/health

## What was built

A booking platform with two separate experiences:

- **Customer portal** — browse services, choose a day, see live free/booked slots, confirm a booking
  and get a reference, then view or cancel appointments from *My appointments*.
- **Admin dashboard** — overview counters, service management, slot generation for any service and
  day, and a searchable/filterable/paginated list of all bookings with the ability to cancel.

## Requirement checklist

| Requirement | How it is met |
|---|---|
| Prevent double-booking at the backend | Partial **unique index** in MongoDB on `Booking.slot` for `status: 'confirmed'`. Concurrent requests cannot both commit; the API maps the duplicate-key error to `409 Conflict`. Cancelling removes the booking from the index and frees the slot. |
| Separate admin and user areas | `/` renders `Admin.jsx` for `role: 'admin'` and `Portal.jsx` for customers. Roles are read from the database on every request; every admin route is guarded server-side. |
| Responsive UI, confirmations, cancellation | Responsive layouts with a mobile breakpoint, booking confirmation modal + reference, confirmation toast, and a cancellation flow that releases the slot immediately. |
| End-to-end live deployment + docs | API and web app deployed on Vercel with MongoDB Atlas; `README.md` documents setup, demo accounts, API and deployment. |

## Verification

52 automated checks passed locally, plus 29 more against the live deployment, including:

- 5 simultaneous bookings of one slot → exactly one `201`, four `409`s
- booking an already-taken slot → `409`; cancelling → slot free again → another customer books it
- customer blocked from admin endpoints (`403`), from cancelling someone else's booking (`403`)
- duplicate slot generation skipped, past dates rejected, booked slots not deletable
- CORS allowed for the web origin and rejected for a foreign origin

## Demo accounts

- Admin: `admin@bookwell.dev` / `Admin1234!`
- Customer: `customer@bookwell.dev` / `Customer1234!`
