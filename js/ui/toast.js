import { esc } from '../utils.js';

export function toast(msg, type = 'success') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const el = document.createElement('div');
  const tint = type === 'error' ? 'tint-error' : (type === 'warning' ? 'tint-warning' : 'tint-success');
  el.className = `toast ${tint}`;
  el.innerHTML = `<span>${esc(msg)}</span>`;
  container.appendChild(el);

  setTimeout(() => {
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 220);
  }, 2800);
}
