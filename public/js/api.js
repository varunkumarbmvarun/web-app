const API_BASE = '';

const AuthStorage = {
  getToken() {
    return localStorage.getItem('clg_token');
  },
  getUser() {
    try {
      return JSON.parse(localStorage.getItem('clg_user') || 'null');
    } catch {
      return null;
    }
  },
  save(token, user) {
    localStorage.setItem('clg_token', token);
    localStorage.setItem('clg_user', JSON.stringify(user));
  },
  clear() {
    localStorage.removeItem('clg_token');
    localStorage.removeItem('clg_user');
  },
};

async function apiFetch(path, options = {}) {
  const token = AuthStorage.getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Request failed');
    err.status = res.status;
    throw err;
  }
  return data;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatINR(val) {
  return '₹' + Number(val || 0).toLocaleString('en-IN');
}

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return escapeHtml(iso);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function statusBadge(status) {
  const s = String(status || 'Pending');
  const lower = s.toLowerCase();
  let cls = 'badge-pending';
  if (['approved', 'success', 'paid'].includes(lower)) cls = 'badge-approved';
  else if (['rejected', 'failed'].includes(lower)) cls = 'badge-rejected';
  return `<span class="badge ${cls}">${escapeHtml(s)}</span>`;
}

function showAlert(el, message, type = 'error') {
  if (!el) return;
  el.textContent = message;
  el.className = `alert show alert-${type}`;
}

function hideAlert(el) {
  if (!el) return;
  el.className = 'alert';
  el.textContent = '';
}
