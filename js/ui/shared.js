import { calcTradeRR, tradeResultType } from '../math.js';
import { appState } from '../state.js';
import { esc, fmtDateID, fmtMoney } from '../utils.js';

export function renderCompactTradeRow(t) {
  const cur = appState.settings.currency;
  const res = tradeResultType(t);
  const dirCls = t.direction === 'Long' ? 'tint-success' : 'tint-error';
  const pnlText = res === 'open' ? 'OPEN' : fmtMoney(t.pnl, cur, true);
  const pnlColor = res === 'win' ? 'var(--success)' : (res === 'loss' ? 'var(--error)' : 'var(--muted)');
  const rr = calcTradeRR(t);

  return `
    <button type="button" data-action="open-detail" data-id="${esc(t.id)}" class="compact-trade-row row-hover">
      <div class="flex items-center gap-2-5 min-w-0">
        <span class="badge shrink-0 ${dirCls}">${t.direction === 'Long' ? 'LONG' : 'SHORT'}</span>
        <div class="min-w-0">
          <div class="text-xs font-semibold truncate">${esc(t.symbol)} <span class="text-muted font-medium">· ${esc(t.strategy || t.market)}</span></div>
          <div class="text-xs text-muted tabular">${esc(fmtDateID(t.date))} · ${esc(t.emotion || '—')}</div>
        </div>
      </div>
      <div class="text-right shrink-0">
        <div class="text-xs font-semibold tabular" style="color:${pnlColor}">${esc(pnlText)}</div>
        <div class="text-xs text-muted tabular">${rr !== null ? rr.toFixed(2) + 'R' : esc(t.market)}</div>
      </div>
    </button>
  `;
}

export function populateStrategySelects() {
  const strategies = appState.settings.strategies;

  const filterEl = document.getElementById('filter-strategy');
  if (filterEl) {
    const prev = filterEl.value;
    filterEl.innerHTML = `<option value="">Semua Strategi</option>` +
      strategies.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join('');
    if (strategies.includes(prev)) filterEl.value = prev;
  }

  const formEl = document.getElementById('f-strategy');
  if (formEl) {
    const prev = formEl.value;
    formEl.innerHTML = strategies.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join('') +
      `<option value="Lainnya">Lainnya</option>`;
    if ([...strategies, 'Lainnya'].includes(prev)) formEl.value = prev;
  }
}
