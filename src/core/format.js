/**
 * Site- and theme-agnostic HTML escaping and numeric text formatting utilities.
 */

export function escapeHtml(value) {
  return String(value == null ? '' : value).replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch],
  );
}

export function stripText(value) {
  return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
}

export function hashStr(value) {
  let h = 0;
  const str = String(value || '');
  for (let i = 0; i < str.length; i += 1) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

export function parseCountValue(raw) {
  if (!raw) return 0;
  const s = String(raw).trim();
  if (!s) return 0;
  if (s.endsWith('万')) {
    const v = parseFloat(s.slice(0, -1));
    return Number.isNaN(v) ? 0 : Math.round(v * 1e4);
  }
  if (/k$/i.test(s)) {
    const v = parseFloat(s.slice(0, -1));
    return Number.isNaN(v) ? 0 : Math.round(v * 1e3);
  }
  if (/m$/i.test(s)) {
    const v = parseFloat(s.slice(0, -1));
    return Number.isNaN(v) ? 0 : Math.round(v * 1e6);
  }
  const clean = s.replace(/,/g, '');
  const n = parseInt(clean, 10);
  return Number.isNaN(n) ? 0 : n;
}

export function formatCount(num) {
  if (num === null || num === undefined || num === '') return '';
  const n = typeof num === 'number' ? num : parseInt(String(num).replace(/,/g, ''), 10);
  if (Number.isNaN(n) || n <= 0) return '';
  if (n >= 1e4) return `${(n / 1e4).toFixed(1).replace(/\.0$/, '')}万`;
  if (n >= 1e3) return n.toLocaleString('en-US');
  return String(n);
}
