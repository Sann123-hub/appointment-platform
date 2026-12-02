import { useState } from 'react';
import { api, setToken } from './api.js';

const DEMO = [
  { label: 'Admin', email: 'admin@bookwell.dev', password: 'Admin1234!' },
  { label: 'Customer', email: 'customer@bookwell.dev', password: 'Customer1234!' },
];

export default function Auth({ onAuth, notice }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const payload =
        mode === 'login'
          ? { email: form.email, password: form.password }
          : { name: form.name, email: form.email, password: form.password, phone: form.phone };
      const result = mode === 'login' ? await api.login(payload) : await api.register(payload);
      setToken(result.token);
      onAuth(result.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function useDemo(account) {
    setMode('login');
    setForm((f) => ({ ...f, email: account.email, password: account.password }));
    setError('');
  }

  return (
    <div className="auth-page">
      <div className="auth-shell">
        <aside className="auth-aside">
          <div className="brand brand-light">
            <span className="brand-mark">◷</span>
            <span>
              Book<b>Well</b>
            </span>
          </div>
          <h1>Book your next appointment in under a minute.</h1>
          <p>
            Pick a service, see which time slots are actually free, and confirm. Two people can never
            take the same slot — the database refuses it.
          </p>
          <ul className="auth-points">
            <li>Live slot availability for every service</li>
            <li>Instant confirmation with a booking reference</li>
            <li>Cancel any time and the slot is released</li>
          </ul>
        </aside>

        <div className="auth-card">
          <h2>{mode === 'login' ? 'Sign in' : 'Create your account'}</h2>
          <p className="auth-sub">
            {mode === 'login' ? 'Use a demo account below, or your own.' : 'New accounts are customer accounts.'}
          </p>

          {notice ? <div className="alert info">{notice}</div> : null}
          {error ? <div className="alert error">{error}</div> : null}

          <form onSubmit={submit} className="auth-form">
            {mode === 'register' ? (
              <label className="field">
                <span>Full name</span>
                <input value={form.name} onChange={set('name')} placeholder="Priya Sharma" autoComplete="name" required />
              </label>
            ) : null}

            <label className="field">
              <span>Email</span>
              <input
                type="email"
                value={form.email}
                onChange={set('email')}
                placeholder="you@example.com"
                autoComplete="email"
                required
              />
            </label>

            {mode === 'register' ? (
              <label className="field">
                <span>Phone (optional)</span>
                <input value={form.phone} onChange={set('phone')} placeholder="98765 43210" autoComplete="tel" />
              </label>
            ) : null}

            <label className="field">
              <span>Password</span>
              <input
                type="password"
                value={form.password}
                onChange={set('password')}
                placeholder="At least 6 characters"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                minLength={6}
                required
              />
            </label>

            <button className="btn primary block" disabled={busy}>
              {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
            </button>
          </form>

          <button className="link-btn" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
            {mode === 'login' ? 'New customer? Create an account' : 'Already have an account? Sign in'}
          </button>

          <div className="demo-box">
            <span className="demo-title">Demo accounts (also in the README)</span>
            {DEMO.map((d) => (
              <button key={d.email} className="demo-row" onClick={() => useDemo(d)}>
                <span className="demo-role">{d.label}</span>
                <code>{d.email}</code>
                <span className="demo-fill">use →</span>
              </button>
            ))}
            <span className="demo-pass">
              Admin <code>Admin1234!</code> · Customer <code>Customer1234!</code>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
