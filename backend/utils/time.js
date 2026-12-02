const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// '09:30' -> 570. Returns null for anything that is not a real 24h time.
function toMinutes(value) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(value || '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

// 570 -> '09:30'
function toTime(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function isValidDate(value) {
  if (!DATE_RE.test(String(value || ''))) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

const todayStr = () => new Date().toISOString().slice(0, 10);

// Slots are compared by calendar date only. Mixing in clock time would mean a
// booking made at 23:50 IST is judged against a UTC server clock and can wrongly
// look "past", so only earlier dates are rejected.
const isPastDate = (date) => date < todayStr();

function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

module.exports = { DATE_RE, toMinutes, toTime, isValidDate, todayStr, isPastDate, addDays };
