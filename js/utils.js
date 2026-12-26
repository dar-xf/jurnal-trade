import { MONTH_NAMES_ID } from './constants.js';

export function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

export function sanitizeUrl(raw) {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return '';
  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed);
  if (hasScheme && !/^https?:\/\//i.test(trimmed)) return '';
  const candidate = hasScheme ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return '';
  } catch {
    return '';
  }
}

export function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function daysAgoISO(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function uid() {
  return 't_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
}

export function fmtMoney(val, currency = 'USD', showSign = false) {
  const n = Number(val) || 0;
  const cur = currency === 'IDR' ? 'IDR' : 'USD';
  const abs = Math.abs(n);
  const formatted = new Intl.NumberFormat(cur === 'IDR' ? 'id-ID' : 'en-US', {
    style: 'currency',
    currency: cur,
    minimumFractionDigits: cur === 'IDR' ? 0 : 2,
    maximumFractionDigits: cur === 'IDR' ? 0 : 2
  }).format(abs);
  if (n < 0) return '-' + formatted;
  if (showSign && n > 0) return '+' + formatted;
  return formatted;
}

export function fmtMoneyCompact(val, currency = 'USD') {
  const n = Number(val) || 0;
  const sign = n < 0 ? '-' : (n > 0 ? '+' : '');
  const abs = Math.abs(n);
  const sym = currency === 'IDR' ? 'Rp' : '$';
  if (abs >= 1e9) return `${sign}${sym}${(abs / 1e9).toFixed(1)}M`;
  if (abs >= 1e6) return `${sign}${sym}${(abs / 1e6).toFixed(1)}jt`;
  if (abs >= 1e4) return `${sign}${sym}${(abs / 1e3).toFixed(1)}k`;
  if (currency === 'IDR') return `${sign}${sym}${Math.round(abs)}`;
  return `${sign}${sym}${abs.toFixed(abs >= 100 ? 0 : 1)}`;
}

export function fmtPrice(val) {
  if (val === null || val === undefined || val === '' || Number.isNaN(Number(val))) return '—';
  const n = Number(val);
  if (Math.abs(n) >= 1000) return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (Math.abs(n) >= 10) return n.toLocaleString('en-US', { maximumFractionDigits: 3 });
  return n.toLocaleString('en-US', { maximumFractionDigits: 5 });
}

export function fmtDateID(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d || m < 1 || m > 12) return iso;
  return `${d} ${MONTH_NAMES_ID[m - 1].slice(0, 3)} ${y}`;
}

export function getCssVar(name, fallback) {
  const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return val || fallback;
}
