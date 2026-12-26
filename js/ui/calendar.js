import { MONTH_NAMES_ID } from '../constants.js';
import { getClosedTrades } from '../math.js';
import { appState, uiState } from '../state.js';
import { esc, fmtDateID, fmtMoney, fmtMoneyCompact, todayISO } from '../utils.js';
import { renderCompactTradeRow } from './shared.js';

export function renderCalendar() {
  const cur = appState.settings.currency;
  const { calYear, calMonth } = uiState;

  document.getElementById('cal-month-label').textContent = `${MONTH_NAMES_ID[calMonth]} ${calYear}`;
  const prefix = `${calYear}-${String(calMonth + 1).padStart(2, '0')}`;
  const monthTrades = getClosedTrades(appState.trades).filter(t => (t.date || '').startsWith(prefix));

  const dayMap = new Map();
  monthTrades.forEach(t => {
    if (!dayMap.has(t.date)) dayMap.set(t.date, { pnl: 0, count: 0 });
    const d = dayMap.get(t.date);
    d.pnl += Number(t.pnl) || 0;
    d.count++;
  });

  const monthPnL = monthTrades.reduce((s, t) => s + (Number(t.pnl) || 0), 0);
  let greenDays = 0;
  let redDays = 0;
  dayMap.forEach(v => {
    if (v.pnl > 0.0001) greenDays++;
    else if (v.pnl < -0.0001) redDays++;
  });

  document.getElementById('cal-month-summary').innerHTML = `
    <span class="pill font-semibold tabular ${monthPnL >= 0 ? 'tint-success' : 'tint-error'}">${esc(fmtMoney(monthPnL, cur, true))}</span>
    <span class="text-xs text-muted"><strong class="text-success">${greenDays}</strong> hari hijau · <strong class="text-error">${redDays}</strong> hari merah</span>
  `;

  const firstDay = new Date(calYear, calMonth, 1).getDay();
  const offset = firstDay === 0 ? 6 : firstDay - 1; // Monday first
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const today = todayISO();

  const cells = [];
  for (let i = 0; i < offset; i++) {
    cells.push(`<div class="cal-cell cal-empty"></div>`);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const iso = `${prefix}-${String(d).padStart(2, '0')}`;
    const info = dayMap.get(iso);
    let cls = 'cal-cell';
    if (info) {
      cls += info.pnl > 0.0001 ? ' cal-win' : (info.pnl < -0.0001 ? ' cal-loss' : ' cal-be');
    }
    if (iso === today) cls += ' cal-today';
    if (iso === uiState.selectedCalDate) cls += ' cal-selected';
    const pnlColor = info
      ? (info.pnl > 0.0001 ? 'var(--success)' : (info.pnl < -0.0001 ? 'var(--error)' : 'var(--warning)'))
      : '';

    cells.push(`
      <button type="button" data-action="select-cal-day" data-date="${iso}" class="${cls}">
        <div class="flex items-center justify-between w-full">
          <span class="text-xs font-medium tabular ${iso === today ? 'text-primary font-bold' : ''}">${d}</span>
          ${info ? `<span class="inline-tablet text-xs text-muted tabular">${info.count}x</span>` : ''}
        </div>
        ${info ? `<div class="text-xs font-semibold tabular leading-tight truncate" style="color:${pnlColor}">${esc(fmtMoneyCompact(info.pnl, cur))}</div>` : ''}
      </button>
    `);
  }
  document.getElementById('cal-grid').innerHTML = cells.join('');

  if (uiState.selectedCalDate && uiState.selectedCalDate.startsWith(prefix)) {
    renderCalDayPanel(uiState.selectedCalDate);
  } else {
    document.getElementById('cal-day-panel').classList.add('hidden');
  }
}

export function selectCalDay(iso) {
  uiState.selectedCalDate = iso;
  renderCalendar();
}

function renderCalDayPanel(iso) {
  const cur = appState.settings.currency;
  const dayTrades = appState.trades.filter(t => t.date === iso);
  const panel = document.getElementById('cal-day-panel');
  panel.classList.remove('hidden');

  const dayPnL = dayTrades
    .filter(t => t.status === 'Closed')
    .reduce((s, t) => s + (Number(t.pnl) || 0), 0);

  document.getElementById('cal-day-title').textContent = fmtDateID(iso);
  document.getElementById('cal-day-subtitle').textContent = dayTrades.length
    ? `${dayTrades.length} trade · Total P&L ${fmtMoney(dayPnL, cur, true)}`
    : 'Tidak ada trade pada tanggal ini';

  document.getElementById('cal-day-trades').innerHTML = dayTrades.length
    ? dayTrades.map(renderCompactTradeRow).join('')
    : `<div class="card-pad text-xs text-muted">Klik tombol <strong>+ Tambah di Tanggal Ini</strong> untuk mencatat trade.</div>`;
}
