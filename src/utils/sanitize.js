const crypto = require('crypto');

function sanitizeText(value, maxLen = 500) {
  if (typeof value !== 'string') return '';
  return value
    .trim()
    .replace(/[<>]/g, (ch) => (ch === '<' ? '&lt;' : '&gt;'))
    .slice(0, maxLen);
}

function sanitizeObject(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
  const clean = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = sanitizeText(String(k), 60);
    if (typeof v === 'string') {
      clean[key] = sanitizeText(v, 300);
    } else if (typeof v === 'number' || typeof v === 'boolean') {
      clean[key] = v;
    }
  }
  return clean;
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || '').trim());
}

function isValidMobile(mobile) {
  return /^[0-9]{10,15}$/.test(String(mobile || '').replace(/[\s\-+]/g, ''));
}

function generateRef(prefix) {
  const year = new Date().getFullYear();
  const rand = crypto.randomInt(1000, 9999);
  const suffix = Date.now().toString().slice(-3);
  return `${prefix}-${year}-${rand}${suffix}`;
}

module.exports = {
  sanitizeText,
  sanitizeObject,
  isValidEmail,
  isValidMobile,
  generateRef,
};
