const API_BASE = (() => {
  const path = window.location.pathname || '';
  const idx = path.indexOf('/public/');
  if (idx !== -1) {
    return path.slice(0, idx + '/public'.length);
  }
  return '';
})();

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

function apiFetch(path, options = {}) {
  const token = AuthStorage.getToken();
  const headers = {
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return new Promise((resolve, reject) => {
    $.ajax({
      url: `${API_BASE}${path}`,
      method: options.method || 'GET',
      contentType: 'application/json',
      dataType: 'json',
      headers,
      data: options.body !== undefined ? options.body : undefined,
    })
      .done((data) => resolve(data))
      .fail((xhr) => {
        const msg =
          (xhr.responseJSON && xhr.responseJSON.error) ||
          'Request failed';
        const err = new Error(msg);
        err.status = xhr.status;
        reject(err);
      });
  });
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
  const $el = $(el);
  if (!$el.length) return;
  $el.text(message).attr('class', `alert show alert-${type}`);
}

function hideAlert(el) {
  const $el = $(el);
  if (!$el.length) return;
  $el.attr('class', 'alert').text('');
}
