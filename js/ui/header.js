import { getClosedTrades, getCurrentEquity } from '../math.js';
import { appState } from '../state.js';
import { fmtMoney, todayISO } from '../utils.js';

export function renderHeader() {
  const cur = appState.settings.currency;
  const init = Number(appState.settings.initialBalance) || 0;
  const equity = getCurrentEquity(appState.trades, init);

  document.getElementById('header-account-label').textContent = appState.settings.accountName || 'Akun Trading';
  const eqEl = document.getElementById('header-equity');
  eqEl.textContent = fmtMoney(equity, cur);
  eqEl.style.color = equity >= init ? 'var(--success)' : 'var(--error)';

  document.getElementById('nav-trade-count').textContent = appState.trades.length;
  document.getElementById('demo-banner').classList.toggle('hidden', !appState.isDemo);

  const badge = document.getElementById('daily-loss-badge');
  const maxLoss = Number(appState.settings.maxDailyLoss) || 0;
  const today = todayISO();
  const todayPnL = getClosedTrades(appState.trades)
    .filter(t => t.date === today)
    .reduce((s, t) => s + (Number(t.pnl) || 0), 0);

  badge.classList.remove('tint-success', 'tint-warning', 'tint-error');
  if (maxLoss > 0 && todayPnL < 0) {
    const usedPct = Math.min(100, (Math.abs(todayPnL) / maxLoss) * 100);
    badge.classList.remove('hidden');
    badge.classList.add(usedPct >= 100 ? 'tint-error' : (usedPct >= 65 ? 'tint-warning' : 'tint-success'));
    badge.textContent = usedPct >= 100
      ? `Limit Harian Terkena (${fmtMoney(todayPnL, cur)})`
      : `Rugi Hari Ini: ${Math.round(usedPct)}%`;
  } else if (todayPnL > 0) {
    badge.classList.remove('hidden');
    badge.classList.add('tint-success');
    badge.textContent = `Hari Ini: ${fmtMoney(todayPnL, cur, true)}`;
  } else {
    badge.classList.add('hidden');
  }
}

export function updateThemeButton(theme) {
  const sun = document.getElementById('theme-icon-sun');
  const moon = document.getElementById('theme-icon-moon');
  const btn = document.getElementById('btn-toggle-theme');
  if (!sun || !moon || !btn) return;
  // Show sun icon when in dark mode (click -> light), moon when in light mode
  sun.classList.toggle('hidden', theme === 'light');
  moon.classList.toggle('hidden', theme === 'dark');
  btn.setAttribute('aria-label', theme === 'dark' ? 'Ganti ke tema terang' : 'Ganti ke tema gelap');
  btn.setAttribute('title', theme === 'dark' ? 'Mode Terang' : 'Mode Gelap');
}
