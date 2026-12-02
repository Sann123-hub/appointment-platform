// Base URL is inlined at build time. On Vercel it must be the deployed API
// origin, e.g. https://<api-host>/api
const BASE = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/+$/, '');
const TOKEN_KEY = 'bw_token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t) => {
  // Only this key is touched — never localStorage.clear().
  if (t) localStorage.setItem(TOKEN_KEY, t);
  else localStorage.removeItem(TOKEN_KEY);
};

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function request(path, { method = 'GET', body } = {}) {
  const token = getToken();
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the API. Check your connection and try again.');
  }

  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    throw new ApiError(res.status, (data && data.message) || `Request failed (${res.status})`);
  }
  return data;
}

const qs = (params = {}) => {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === '' || v === null || v === undefined || v === false) return;
    search.set(k, String(v));
  });
  const s = search.toString();
  return s ? `?${s}` : '';
};

export const api = {
  login: (body) => request('/auth/login', { method: 'POST', body }),
  register: (body) => request('/auth/register', { method: 'POST', body }),
  me: () => request('/auth/me'),

  services: (params) => request(`/services${qs(params)}`),
  createService: (body) => request('/services', { method: 'POST', body }),
  updateService: (id, body) => request(`/services/${id}`, { method: 'PUT', body }),
  deleteService: (id) => request(`/services/${id}`, { method: 'DELETE' }),

  slots: (params) => request(`/slots${qs(params)}`),
  createSlots: (body) => request('/slots', { method: 'POST', body }),
  deleteSlot: (id) => request(`/slots/${id}`, { method: 'DELETE' }),

  book: (body) => request('/bookings', { method: 'POST', body }),
  myBookings: () => request('/bookings/mine'),
  allBookings: (params) => request(`/bookings${qs(params)}`),
  cancelBooking: (id) => request(`/bookings/${id}/cancel`, { method: 'PATCH' }),

  stats: () => request('/meta/stats'),
};
