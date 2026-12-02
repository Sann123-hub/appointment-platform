import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import {
  addDays,
  Avatar,
  duration,
  Empty,
  formatDate,
  isPast,
  Modal,
  money,
  Spinner,
  StatusBadge,
  todayStr,
  Toast,
} from './ui.jsx';

const DATE_COUNT = 10;

export default function Portal({ user, onLogout }) {
  const [tab, setTab] = useState('book');
  const [services, setServices] = useState([]);
  const [loadingServices, setLoadingServices] = useState(true);
  const [service, setService] = useState(null);
  const [date, setDate] = useState(todayStr());
  const [slots, setSlots] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotError, setSlotError] = useState('');

  const [pendingSlot, setPendingSlot] = useState(null);
  const [note, setNote] = useState('');
  const [booking, setBooking] = useState(false);
  const [bookError, setBookError] = useState('');
  const [confirmation, setConfirmation] = useState(null);

  const [myBookings, setMyBookings] = useState([]);
  const [loadingMine, setLoadingMine] = useState(true);
  const [toast, setToast] = useState(null);

  const dates = Array.from({ length: DATE_COUNT }, (_, i) => addDays(todayStr(), i));

  useEffect(() => {
    api
      .services()
      .then((d) => {
        setServices(d.items);
        if (d.items.length) setService(d.items[0]);
      })
      .catch((e) => setToast({ message: e.message, tone: 'error' }))
      .finally(() => setLoadingServices(false));
  }, []);

  const loadMyBookings = useCallback(() => {
    setLoadingMine(true);
    api
      .myBookings()
      .then((d) => setMyBookings(d.items))
      .catch((e) => setToast({ message: e.message, tone: 'error' }))
      .finally(() => setLoadingMine(false));
  }, []);

  useEffect(() => {
    loadMyBookings();
  }, [loadMyBookings]);

  const loadSlots = useCallback(() => {
    if (!service) return;
    setLoadingSlots(true);
    setSlotError('');
    api
      .slots({ serviceId: service._id || service.id, date })
      .then((d) => setSlots(d.slots))
      .catch((e) => {
        setSlots([]);
        setSlotError(e.message);
      })
      .finally(() => setLoadingSlots(false));
  }, [service, date]);

  useEffect(() => {
    loadSlots();
  }, [loadSlots]);

  const openSlot = (slot) => {
    setNote('');
    setBookError('');
    setPendingSlot(slot);
  };

  async function confirmBooking() {
    setBooking(true);
    setBookError('');
    try {
      const created = await api.book({ slotId: pendingSlot.id, note });
      setPendingSlot(null);
      setConfirmation(created);
      loadSlots();
      loadMyBookings();
    } catch (e) {
      setBookError(e.message);
      // A 409 means someone else took it — refresh so the grid shows the truth.
      if (e.status === 409) loadSlots();
    } finally {
      setBooking(false);
    }
  }

  async function cancelBooking(b) {
    if (!window.confirm(`Cancel ${b.service?.name} on ${formatDate(b.date)} at ${b.startTime}?`)) return;
    try {
      await api.cancelBooking(b.id);
      setToast({ message: 'Booking cancelled — the slot is free again.', tone: 'ok' });
      loadMyBookings();
      loadSlots();
    } catch (e) {
      setToast({ message: e.message, tone: 'error' });
    }
  }

  const available = slots.filter((s) => !s.booked && !isPast(s.date)).length;
  const upcoming = myBookings.filter((b) => b.status === 'confirmed' && b.date >= todayStr());

  return (
    <div className="shell">
      <header className="topnav">
        <div className="brand">
          <span className="brand-mark">◷</span>
          <span>
            Book<b>Well</b>
          </span>
        </div>

        <nav className="topnav-tabs">
          <button className={`nav-tab${tab === 'book' ? ' active' : ''}`} onClick={() => setTab('book')}>
            Book a service
          </button>
          <button className={`nav-tab${tab === 'appointments' ? ' active' : ''}`} onClick={() => setTab('appointments')}>
            My appointments
            {upcoming.length ? <span className="pill">{upcoming.length}</span> : null}
          </button>
        </nav>

        <div className="topnav-user">
          <Avatar name={user.name} size={30} />
          <div className="user-meta">
            <strong>{user.name}</strong>
            <span>Customer</span>
          </div>
          <button className="icon-btn" onClick={onLogout} title="Sign out" aria-label="Sign out">
            ⏻
          </button>
        </div>
      </header>

      <main className="page">
        {tab === 'book' ? (
          <>
            <section className="page-head">
              <div>
                <h1>Book an appointment</h1>
                <p className="muted">Choose a service, then a free time slot. Confirmation is instant.</p>
              </div>
              {service ? (
                <div className="head-note">
                  <strong>{available}</strong>
                  <span>slots free on {formatDate(date)}</span>
                </div>
              ) : null}
            </section>

            {loadingServices ? (
              <Spinner label="Loading services…" />
            ) : services.length === 0 ? (
              <Empty icon="◷" title="No services available yet" hint="An administrator needs to add a service first." />
            ) : (
              <>
                <section className="service-grid">
                  {services.map((s) => {
                    const id = s._id || s.id;
                    const selected = (service?._id || service?.id) === id;
                    return (
                      <button
                        key={id}
                        className={`service-card${selected ? ' selected' : ''}`}
                        onClick={() => setService(s)}
                        aria-pressed={selected}
                      >
                        <span className="service-top">
                          <span className="service-name">{s.name}</span>
                          <span className="service-price">{money(s.price, s.currency)}</span>
                        </span>
                        <span className="service-desc">{s.description}</span>
                        <span className="service-meta">
                          <span>{duration(s.durationMinutes)}</span>
                          {s.location ? <span>· {s.location}</span> : null}
                        </span>
                      </button>
                    );
                  })}
                </section>

                <section className="panel">
                  <h2>Pick a day</h2>
                  <div className="date-strip">
                    {dates.map((d) => (
                      <button
                        key={d}
                        className={`date-chip${d === date ? ' active' : ''}`}
                        onClick={() => setDate(d)}
                        aria-pressed={d === date}
                      >
                        <span className="date-dow">{formatDate(d).split(',')[0]}</span>
                        <span className="date-num">{formatDate(d).split(' ')[1]}</span>
                        <span className="date-mon">{formatDate(d).split(' ')[2]}</span>
                      </button>
                    ))}
                  </div>

                  <div className="slot-head">
                    <h3>
                      {service?.name} · {formatDate(date, { withYear: true })}
                    </h3>
                    <span className="muted">{service ? duration(service.durationMinutes) + ' per appointment' : ''}</span>
                  </div>

                  {slotError ? <div className="alert error">{slotError}</div> : null}

                  {loadingSlots ? (
                    <Spinner label="Checking availability…" />
                  ) : slots.length === 0 ? (
                    <Empty icon="◷" title="No slots on this day" hint="Try another day — the provider has not opened this date." />
                  ) : (
                    <div className="slot-grid">
                      {slots.map((s) => {
                        const taken = s.booked || isPast(s.date);
                        return (
                          <button
                            key={s.id}
                            className={`slot${taken ? ' taken' : ''}`}
                            disabled={taken}
                            onClick={() => openSlot(s)}
                            title={s.booked ? 'Already booked' : isPast(s.date) ? 'Past date' : 'Select this slot'}
                          >
                            <span className="slot-time">{s.startTime}</span>
                            <span className="slot-state">{s.booked ? 'Booked' : isPast(s.date) ? 'Past' : 'Free'}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
              </>
            )}
          </>
        ) : (
          <>
            <section className="page-head">
              <div>
                <h1>My appointments</h1>
                <p className="muted">Cancel an appointment and the slot is released for someone else.</p>
              </div>
            </section>

            {loadingMine ? (
              <Spinner label="Loading your appointments…" />
            ) : myBookings.length === 0 ? (
              <Empty icon="◷" title="No appointments yet" hint="Book your first one from the “Book a service” tab." />
            ) : (
              <div className="booking-list">
                {myBookings.map((b) => (
                  <article key={b.id} className={`booking-card${b.status === 'cancelled' ? ' is-cancelled' : ''}`}>
                    <div className="booking-when">
                      <span className="booking-date">{formatDate(b.date, { withYear: true })}</span>
                      <span className="booking-time">
                        {b.startTime} – {b.endTime}
                      </span>
                    </div>
                    <div className="booking-main">
                      <div className="booking-title">
                        <strong>{b.service?.name || 'Service removed'}</strong>
                        <StatusBadge status={b.status} />
                      </div>
                      <span className="muted">
                        {b.service ? `${duration(b.service.durationMinutes)} · ${money(b.service.price, b.service.currency)}` : ''}
                        {b.service?.location ? ` · ${b.service.location}` : ''}
                      </span>
                      <span className="mono muted">Ref {b.reference}</span>
                      {b.note ? <span className="booking-note">“{b.note}”</span> : null}
                    </div>
                    <div className="booking-actions">
                      {b.status === 'confirmed' && !isPast(b.date) ? (
                        <button className="btn danger" onClick={() => cancelBooking(b)}>
                          Cancel
                        </button>
                      ) : b.status === 'cancelled' ? (
                        <span className="muted small">Cancelled</span>
                      ) : (
                        <span className="muted small">Completed</span>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        )}
      </main>

      {pendingSlot ? (
        <Modal
          title="Confirm your appointment"
          subtitle="Check the details before booking."
          onClose={() => setPendingSlot(null)}
          footer={
            <>
              <button className="btn ghost" onClick={() => setPendingSlot(null)} disabled={booking}>
                Back
              </button>
              <button className="btn primary" onClick={confirmBooking} disabled={booking}>
                {booking ? 'Booking…' : 'Confirm booking'}
              </button>
            </>
          }
        >
          {bookError ? <div className="alert error">{bookError}</div> : null}
          <dl className="summary">
            <div>
              <dt>Service</dt>
              <dd>{service?.name}</dd>
            </div>
            <div>
              <dt>Date</dt>
              <dd>{formatDate(pendingSlot.date, { withYear: true })}</dd>
            </div>
            <div>
              <dt>Time</dt>
              <dd>
                {pendingSlot.startTime} – {pendingSlot.endTime}
              </dd>
            </div>
            <div>
              <dt>Price</dt>
              <dd>{service ? money(service.price, service.currency) : '—'}</dd>
            </div>
            <div>
              <dt>Booked for</dt>
              <dd>{user.name}</dd>
            </div>
          </dl>
          <label className="field">
            <span>Anything we should know? (optional)</span>
            <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Notes for the provider…" />
          </label>
        </Modal>
      ) : null}

      {confirmation ? (
        <Modal
          title="Appointment confirmed"
          onClose={() => setConfirmation(null)}
          footer={
            <button className="btn primary" onClick={() => setConfirmation(null)}>
              Done
            </button>
          }
        >
          <div className="confirm-hero">
            <span className="confirm-check" aria-hidden="true">
              ✓
            </span>
            <div>
              <strong>
                {confirmation.service?.name} · {formatDate(confirmation.date, { withYear: true })}
              </strong>
              <span className="muted">
                {confirmation.startTime} – {confirmation.endTime}
              </span>
            </div>
          </div>
          <p className="muted">
            Your booking reference is <strong className="mono">{confirmation.reference}</strong>. You can cancel it from
            “My appointments” and the slot will be released.
          </p>
        </Modal>
      ) : null}

      <Toast message={toast?.message} tone={toast?.tone} onClose={() => setToast(null)} />
    </div>
  );
}
