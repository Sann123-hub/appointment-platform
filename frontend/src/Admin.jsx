import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import {
  Avatar,
  duration,
  Empty,
  formatDate,
  isPast,
  Modal,
  money,
  Pagination,
  Spinner,
  StatusBadge,
  Toast,
  todayStr,
} from './ui.jsx';

const TABS = [
  { key: 'overview', label: 'Overview', icon: '▤' },
  { key: 'services', label: 'Services', icon: '⛭' },
  { key: 'availability', label: 'Availability', icon: '◷' },
  { key: 'bookings', label: 'Bookings', icon: '☰' },
];

export default function Admin({ user, onLogout }) {
  const [tab, setTab] = useState('overview');
  const [toast, setToast] = useState(null);

  const notify = useCallback((message, tone = 'ok') => setToast({ message, tone }), []);

  return (
    <div className="admin">
      <aside className="side">
        <div className="brand brand-light">
          <span className="brand-mark">◷</span>
          <span>
            Book<b>Well</b>
          </span>
        </div>
        <span className="side-caption">Admin dashboard</span>

        <nav className="side-nav">
          {TABS.map((t) => (
            <button key={t.key} className={`side-link${tab === t.key ? ' active' : ''}`} onClick={() => setTab(t.key)}>
              <span aria-hidden="true">{t.icon}</span>
              <span>{t.label}</span>
            </button>
          ))}
        </nav>

        <div className="side-user">
          <Avatar name={user.name} size={34} />
          <div className="side-user-main">
            <strong>{user.name}</strong>
            <span className="role-chip">Admin</span>
          </div>
          <button className="icon-btn" onClick={onLogout} title="Sign out" aria-label="Sign out">
            ⏻
          </button>
        </div>
      </aside>

      <main className="admin-main">
        {tab === 'overview' ? <Overview onNavigate={setTab} notify={notify} /> : null}
        {tab === 'services' ? <Services notify={notify} /> : null}
        {tab === 'availability' ? <Availability notify={notify} /> : null}
        {tab === 'bookings' ? <Bookings notify={notify} /> : null}
      </main>

      <Toast message={toast?.message} tone={toast?.tone} onClose={() => setToast(null)} />
    </div>
  );
}

function Overview({ onNavigate, notify }) {
  const [stats, setStats] = useState(null);
  const [recent, setRecent] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    Promise.all([api.stats(), api.allBookings({ limit: 5 })])
      .then(([s, b]) => {
        if (!alive) return;
        setStats(s);
        setRecent(b.items);
      })
      .catch((e) => notify(e.message, 'error'))
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [notify]);

  if (loading || !stats) return <Spinner label="Loading dashboard…" />;

  return (
    <>
      <section className="page-head">
        <div>
          <h1>Overview</h1>
          <p className="muted">Everything happening across your services today.</p>
        </div>
        <div className="head-actions">
          <button className="btn ghost" onClick={() => onNavigate('services')}>
            Manage services
          </button>
          <button className="btn primary" onClick={() => onNavigate('availability')}>
            Open slots
          </button>
        </div>
      </section>

      <section className="stats">
        <StatCard label="Bookings today" value={stats.todayBookings} tone="accent" />
        <StatCard label="Upcoming" value={stats.upcoming} tone="ok" />
        <StatCard label="Free slots ahead" value={stats.upcomingSlots} tone="info" />
        <StatCard label="Cancelled" value={stats.cancelled} tone="muted" />
      </section>

      <section className="panel">
        <h2>Recent bookings</h2>
        {recent.length === 0 ? (
          <Empty icon="☰" title="No bookings yet" hint="Customers will appear here as soon as they book." />
        ) : (
          <div className="table">
            <div className="table-head">
              <span>Reference</span>
              <span>Customer</span>
              <span>Service</span>
              <span>When</span>
              <span>Status</span>
            </div>
            {recent.map((b) => (
              <div key={b.id} className="table-row">
                <span className="mono">{b.reference}</span>
                <span>{b.user?.name || '—'}</span>
                <span>{b.service?.name || '—'}</span>
                <span>
                  {formatDate(b.date)} · {b.startTime}
                </span>
                <span>
                  <StatusBadge status={b.status} />
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

function StatCard({ label, value, tone }) {
  return (
    <div className={`stat stat-${tone}`}>
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
    </div>
  );
}

function Services({ notify }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    api
      .services({ all: 1 })
      .then((d) => setItems(d.items))
      .catch((e) => notify(e.message, 'error'))
      .finally(() => setLoading(false));
  }, [notify]);

  useEffect(() => {
    load();
  }, [load]);

  async function toggleActive(service) {
    setBusy(service._id);
    try {
      await api.updateService(service._id, { active: !service.active });
      notify(`${service.name} ${service.active ? 'hidden from' : 'visible in'} the customer portal`);
      load();
    } catch (e) {
      notify(e.message, 'error');
    } finally {
      setBusy('');
    }
  }

  async function remove(service) {
    if (!window.confirm(`Delete ${service.name}? Services with upcoming bookings are disabled instead.`)) return;
    try {
      const result = await api.deleteService(service._id);
      notify(result.message);
      load();
    } catch (e) {
      notify(e.message, 'error');
    }
  }

  return (
    <>
      <section className="page-head">
        <div>
          <h1>Services</h1>
          <p className="muted">What customers can book, how long it takes and what it costs.</p>
        </div>
        <button className="btn primary" onClick={() => setEditing({})}>
          + New service
        </button>
      </section>

      {loading ? (
        <Spinner label="Loading services…" />
      ) : items.length === 0 ? (
        <Empty icon="⛭" title="No services yet" hint="Create your first service to start taking bookings." />
      ) : (
        <div className="service-admin">
          {items.map((s) => (
            <article key={s._id} className={`admin-card${s.active ? '' : ' inactive'}`}>
              <div className="admin-card-main">
                <div className="admin-card-title">
                  <strong>{s.name}</strong>
                  <span className={`badge ${s.active ? 'st-confirmed' : 'st-cancelled'}`}>
                    {s.active ? 'active' : 'hidden'}
                  </span>
                </div>
                <span className="muted">{s.description || 'No description'}</span>
                <span className="chips">
                  <span className="chip">{duration(s.durationMinutes)}</span>
                  <span className="chip">{money(s.price, s.currency)}</span>
                  {s.location ? <span className="chip">{s.location}</span> : null}
                </span>
              </div>
              <div className="admin-card-actions">
                <button className="btn ghost sm" onClick={() => setEditing(s)}>
                  Edit
                </button>
                <button className="btn ghost sm" onClick={() => toggleActive(s)} disabled={busy === s._id}>
                  {s.active ? 'Hide' : 'Show'}
                </button>
                <button className="btn danger sm" onClick={() => remove(s)}>
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {editing ? (
        <ServiceForm
          service={editing._id ? editing : null}
          onClose={() => setEditing(null)}
          onSaved={(msg) => {
            setEditing(null);
            notify(msg);
            load();
          }}
        />
      ) : null}
    </>
  );
}

function ServiceForm({ service, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: service?.name || '',
    description: service?.description || '',
    durationMinutes: service?.durationMinutes || 30,
    price: service?.price ?? 0,
    location: service?.location || '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function save(e) {
    e?.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (service) {
        await api.updateService(service._id, form);
        onSaved(`${form.name} updated`);
      } else {
        await api.createService(form);
        onSaved(`${form.name} created`);
      }
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal
      title={service ? 'Edit service' : 'New service'}
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn primary" onClick={save} disabled={busy}>
            {busy ? 'Saving…' : service ? 'Save changes' : 'Create service'}
          </button>
        </>
      }
    >
      <form className="form" onSubmit={save}>
        {error ? <div className="alert error">{error}</div> : null}
        <label className="field">
          <span>Name</span>
          <input value={form.name} onChange={set('name')} placeholder="Dental checkup" maxLength={80} required />
        </label>
        <label className="field">
          <span>Description</span>
          <textarea rows={3} value={form.description} onChange={set('description')} placeholder="What the customer gets" />
        </label>
        <div className="form-grid">
          <label className="field">
            <span>Duration (minutes)</span>
            <input
              type="number"
              min={5}
              max={480}
              step={5}
              value={form.durationMinutes}
              onChange={set('durationMinutes')}
              required
            />
          </label>
          <label className="field">
            <span>Price</span>
            <input type="number" min={0} step={50} value={form.price} onChange={set('price')} />
          </label>
        </div>
        <label className="field">
          <span>Location (optional)</span>
          <input value={form.location} onChange={set('location')} placeholder="Clinic — Room 2" maxLength={120} />
        </label>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

function Availability({ notify }) {
  const [services, setServices] = useState([]);
  const [serviceId, setServiceId] = useState('');
  const [date, setDate] = useState(todayStr());
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ startTime: '09:00', endTime: '17:00', intervalMinutes: '' });
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .services({ all: 1 })
      .then((d) => {
        setServices(d.items);
        const first = d.items.find((s) => s.active) || d.items[0];
        if (first) setServiceId(first._id);
      })
      .catch((e) => notify(e.message, 'error'));
  }, [notify]);

  const selected = services.find((s) => s._id === serviceId);

  const loadSlots = useCallback(() => {
    if (!serviceId || !date) return;
    setLoading(true);
    api
      .slots({ serviceId, date })
      .then((d) => setSlots(d.slots))
      .catch((e) => {
        setSlots([]);
        setError(e.message);
      })
      .finally(() => setLoading(false));
  }, [serviceId, date]);

  useEffect(() => {
    loadSlots();
  }, [loadSlots]);

  async function generate(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await api.createSlots({
        serviceId,
        date,
        startTime: form.startTime,
        endTime: form.endTime,
        intervalMinutes: Number(form.intervalMinutes) || selected?.durationMinutes,
      });
      notify(result.message);
      loadSlots();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function removeSlot(slot) {
    try {
      await api.deleteSlot(slot.id);
      notify(`Removed ${slot.startTime} slot`);
      loadSlots();
    } catch (e) {
      notify(e.message, 'error');
    }
  }

  return (
    <>
      <section className="page-head">
        <div>
          <h1>Availability</h1>
          <p className="muted">Open time slots for a service and a day. Booked slots cannot be removed.</p>
        </div>
      </section>

      <section className="panel">
        <div className="form-grid three">
          <label className="field">
            <span>Service</span>
            <select value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
              {services.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name}
                  {s.active ? '' : ' (hidden)'}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Date</span>
            <input type="date" value={date} min={todayStr()} onChange={(e) => setDate(e.target.value)} />
          </label>
          <div className="field">
            <span>Selected day</span>
            <div className="meta-value">{formatDate(date, { withYear: true })}</div>
          </div>
        </div>

        <form className="generate" onSubmit={generate}>
          <label className="field">
            <span>From</span>
            <input
              type="time"
              value={form.startTime}
              onChange={(e) => setForm((f) => ({ ...f, startTime: e.target.value }))}
            />
          </label>
          <label className="field">
            <span>To</span>
            <input type="time" value={form.endTime} onChange={(e) => setForm((f) => ({ ...f, endTime: e.target.value }))} />
          </label>
          <label className="field">
            <span>Interval (min)</span>
            <input
              type="number"
              min={selected?.durationMinutes || 5}
              step={5}
              value={form.intervalMinutes}
              placeholder={String(selected?.durationMinutes || 30)}
              onChange={(e) => setForm((f) => ({ ...f, intervalMinutes: e.target.value }))}
            />
          </label>
          <button className="btn primary" disabled={busy || !serviceId}>
            {busy ? 'Creating…' : 'Open slots'}
          </button>
        </form>
        {selected ? (
          <p className="muted small">
            Each appointment lasts {duration(selected.durationMinutes)}, so the interval cannot be shorter than that.
          </p>
        ) : null}
        {error ? <div className="alert error">{error}</div> : null}
      </section>

      <section className="panel">
        <h2>
          Slots on {formatDate(date)} <span className="muted">({slots.length})</span>
        </h2>
        {loading ? (
          <Spinner label="Loading slots…" />
        ) : slots.length === 0 ? (
          <Empty icon="◷" title="No slots for this day" hint="Use the form above to open some." />
        ) : (
          <div className="slot-admin-grid">
            {slots.map((s) => (
              <div key={s.id} className={`slot-admin${s.booked ? ' booked' : ''}`}>
                <span className="slot-time">{s.startTime}</span>
                <span className="slot-state">{s.booked ? `Booked${s.bookedBy ? ` · ${s.bookedBy}` : ''}` : 'Free'}</span>
                <button className="link-btn danger" onClick={() => removeSlot(s)} disabled={s.booked || isPast(date)}>
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

function Bookings({ notify }) {
  const [filters, setFilters] = useState({ status: '', date: '', q: '', page: 1 });
  const [search, setSearch] = useState('');
  const [data, setData] = useState({ items: [], meta: null });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => setFilters((f) => ({ ...f, q: search.trim(), page: 1 })), 320);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(() => {
    setLoading(true);
    api
      .allBookings({ ...filters, limit: 10 })
      .then(setData)
      .catch((e) => notify(e.message, 'error'))
      .finally(() => setLoading(false));
  }, [filters, notify]);

  useEffect(() => {
    load();
  }, [load]);

  async function cancel(b) {
    if (!window.confirm(`Cancel ${b.reference}? The slot becomes available again.`)) return;
    try {
      await api.cancelBooking(b.id);
      notify(`Booking ${b.reference} cancelled`);
      load();
    } catch (e) {
      notify(e.message, 'error');
    }
  }

  return (
    <>
      <section className="page-head">
        <div>
          <h1>Bookings</h1>
          <p className="muted">Every appointment, with the ability to cancel on a customer's behalf.</p>
        </div>
      </section>

      <section className="toolbar">
        <div className="search">
          <span aria-hidden="true">⌕</span>
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by reference (APT-1001)…" />
        </div>
        <select value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}>
          <option value="">All statuses</option>
          <option value="confirmed">Confirmed</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <input
          type="date"
          value={filters.date}
          onChange={(e) => setFilters((f) => ({ ...f, date: e.target.value, page: 1 }))}
          aria-label="Filter by date"
        />
        {filters.date || filters.status || filters.q ? (
          <button
            className="btn ghost"
            onClick={() => {
              setSearch('');
              setFilters({ status: '', date: '', q: '', page: 1 });
            }}
          >
            Clear
          </button>
        ) : null}
      </section>

      <section className="panel">
        {loading && !data.items.length ? (
          <Spinner label="Loading bookings…" />
        ) : data.items.length === 0 ? (
          <Empty icon="☰" title="No bookings match" hint="Try clearing the filters." />
        ) : (
          <div className={`table${loading ? ' is-loading' : ''}`}>
            <div className="table-head">
              <span>Reference</span>
              <span>Customer</span>
              <span>Service</span>
              <span>When</span>
              <span>Status</span>
              <span />
            </div>
            {data.items.map((b) => (
              <div key={b.id} className="table-row">
                <span className="mono">{b.reference}</span>
                <span>
                  <span className="cell-person">
                    <Avatar name={b.user?.name || '?'} size={22} />
                    {b.user?.name || '—'}
                  </span>
                </span>
                <span>{b.service?.name || '—'}</span>
                <span>
                  {formatDate(b.date)} · {b.startTime}
                </span>
                <span>
                  <StatusBadge status={b.status} />
                </span>
                <span className="cell-action">
                  {b.status === 'confirmed' && !isPast(b.date) ? (
                    <button className="link-btn danger" onClick={() => cancel(b)}>
                      Cancel
                    </button>
                  ) : null}
                </span>
              </div>
            ))}
          </div>
        )}
        <Pagination meta={data.meta} disabled={loading} onPage={(page) => setFilters((f) => ({ ...f, page }))} />
      </section>
    </>
  );
}
