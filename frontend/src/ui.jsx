export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const todayStr = () => new Date().toISOString().slice(0, 10);

export function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// '2026-12-05' -> 'Sat, 5 Dec'
export function formatDate(dateStr, { withYear = false } = {}) {
  if (!dateStr) return '—';
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  const base = `${WEEKDAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  return withYear ? `${base} ${d.getUTCFullYear()}` : base;
}

export const money = (amount, currency = 'INR') => {
  const symbol = currency === 'INR' ? '₹' : currency === 'USD' ? '$' : `${currency} `;
  return `${symbol}${Number(amount || 0).toLocaleString('en-IN')}`;
};

export const duration = (mins) =>
  mins >= 60 ? `${Math.floor(mins / 60)} hr${mins % 60 ? ` ${mins % 60} min` : ''}` : `${mins} min`;

export const isPast = (dateStr) => dateStr < todayStr();

export function StatusBadge({ status }) {
  return <span className={`badge ${status === 'cancelled' ? 'st-cancelled' : 'st-confirmed'}`}>{status}</span>;
}

const initials = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('') || '?';

const hueFor = (name = '') => {
  let h = 0;
  for (let i = 0; i < name.length; i += 1) h = (h * 31 + name.charCodeAt(i)) % 360;
  return h;
};

export function Avatar({ name, size = 30 }) {
  const hue = hueFor(name);
  return (
    <span
      className="avatar"
      title={name}
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.4),
        background: `hsl(${hue} 60% 92%)`,
        color: `hsl(${hue} 52% 30%)`,
      }}
    >
      {initials(name)}
    </span>
  );
}

export function Modal({ title, subtitle, onClose, children, footer, wide }) {
  return (
    <div className="overlay" onMouseDown={onClose} role="presentation">
      <div
        className={`modal${wide ? ' modal-wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className="modal-head">
          <div>
            <h2>{title}</h2>
            {subtitle ? <p className="modal-sub">{subtitle}</p> : null}
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>
        <div className="modal-body">{children}</div>
        {footer ? <footer className="modal-foot">{footer}</footer> : null}
      </div>
    </div>
  );
}

export function Pagination({ meta, onPage, disabled }) {
  if (!meta || meta.total === 0) return null;
  const from = (meta.page - 1) * meta.limit + 1;
  const to = Math.min(meta.page * meta.limit, meta.total);
  return (
    <nav className="pager" aria-label="Pagination">
      <span className="pager-info">
        {from}–{to} of {meta.total}
      </span>
      <div className="pager-buttons">
        <button className="btn ghost" onClick={() => onPage(meta.page - 1)} disabled={disabled || !meta.hasPrev}>
          ← Prev
        </button>
        <span className="pager-page">
          Page {meta.page} / {meta.pages}
        </span>
        <button className="btn ghost" onClick={() => onPage(meta.page + 1)} disabled={disabled || !meta.hasNext}>
          Next →
        </button>
      </div>
    </nav>
  );
}

export function Empty({ icon = '◍', title, hint }) {
  return (
    <div className="empty">
      <span className="empty-icon" aria-hidden="true">
        {icon}
      </span>
      <strong>{title}</strong>
      {hint ? <span>{hint}</span> : null}
    </div>
  );
}

export function Spinner({ label = 'Loading…' }) {
  return (
    <div className="spinner" role="status">
      <i aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function Toast({ message, tone = 'ok', onClose }) {
  if (!message) return null;
  return (
    <div className={`toast ${tone}`} role="status">
      <span>{message}</span>
      <button className="icon-btn" onClick={onClose} aria-label="Dismiss">
        ✕
      </button>
    </div>
  );
}
