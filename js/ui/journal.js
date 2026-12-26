import { calcTradeRR, tradeResultType } from '../math.js';
import { appState } from '../state.js';
import { esc, fmtDateID, fmtMoney, fmtPrice } from '../utils.js';

export function getFilteredJournalTrades() {
  const q = document.getElementById('filter-search').value.trim().toLowerCase();
  const market = document.getElementById('filter-market').value;
  const dir = document.getElementById('filter-direction').value;
  const result = document.getElementById('filter-result').value;
  const strat = document.getElementById('filter-strategy').value;
  const sort = document.getElementById('filter-sort').value;

  const list = appState.trades.filter(t => {
    if (market && t.market !== market) return false;
    if (dir && t.direction !== dir) return false;
    if (result && tradeResultType(t) !== result) return false;
    if (strat && t.strategy !== strat) return false;
    if (q) {
      const hay = [t.symbol, t.market, t.strategy, t.emotion, t.notes].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  list.sort((a, b) => {
    if (sort === 'date-asc') return ((a.date || '') + (a.time || '')).localeCompare((b.date || '') + (b.time || ''));
    if (sort === 'pnl-desc') return (Number(b.pnl) || 0) - (Number(a.pnl) || 0);
    if (sort === 'pnl-asc') return (Number(a.pnl) || 0) - (Number(b.pnl) || 0);
    if (sort === 'rr-desc') return (calcTradeRR(b) ?? -999) - (calcTradeRR(a) ?? -999);
    return ((b.date || '') + (b.time || '')).localeCompare((a.date || '') + (a.time || ''));
  });
  return list;
}

export function renderJournal() {
  const cur = appState.settings.currency;
  const list = getFilteredJournalTrades();
  const tbody = document.getElementById('journal-table-body');
  const cards = document.getElementById('journal-cards-list');
  const empty = document.getElementById('journal-empty');

  const hasFilters = !!(
    document.getElementById('filter-search').value.trim() ||
    document.getElementById('filter-market').value ||
    document.getElementById('filter-direction').value ||
    document.getElementById('filter-result').value ||
    document.getElementById('filter-strategy').value
  );
  document.getElementById('btn-reset-filters').classList.toggle('hidden', !hasFilters);

  const closedSum = list
    .filter(t => t.status === 'Closed')
    .reduce((s, t) => s + (Number(t.pnl) || 0), 0);

  document.getElementById('journal-count-label').textContent = `${list.length} trade ditampilkan`;
  const sumEl = document.getElementById('journal-sum-pnl');
  sumEl.textContent = `Total: ${fmtMoney(closedSum, cur, true)}`;
  sumEl.style.color = closedSum > 0 ? 'var(--success)' : (closedSum < 0 ? 'var(--error)' : 'var(--muted)');

  if (list.length === 0) {
    tbody.innerHTML = '';
    cards.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');

  tbody.innerHTML = list.map(t => {
    const res = tradeResultType(t);
    const dirCls = t.direction === 'Long' ? 'tint-success' : 'tint-error';
    const pnlColor = res === 'win' ? 'var(--success)' : (res === 'loss' ? 'var(--error)' : 'var(--muted)');
    const pnlLabel = res === 'open'
      ? `<span class="badge tint-primary">OPEN</span>`
      : esc(fmtMoney(t.pnl, cur, true));
    const rr = calcTradeRR(t);
    const planOk = t.checklist && t.checklist.plan;

    return `
      <tr class="row-hover" style="cursor:pointer" data-action="open-detail" data-id="${esc(t.id)}">
        <td class="whitespace-nowrap tabular">
          <div class="font-medium">${esc(fmtDateID(t.date))}</div>
          <div class="text-xs text-muted">${esc(t.time || '—')}</div>
        </td>
        <td class="whitespace-nowrap">
          <div class="font-semibold">${esc(t.symbol)}</div>
          <div class="text-xs text-muted">${esc(t.market)}</div>
        </td>
        <td class="whitespace-nowrap">
          <span class="badge ${dirCls}">${t.direction === 'Long' ? '▲ Long' : '▼ Short'}</span>
        </td>
        <td class="text-right whitespace-nowrap tabular">
          ${esc(fmtPrice(t.entry))} → ${t.status === 'Open' ? '…' : esc(fmtPrice(t.exit))}
        </td>
        <td class="text-right whitespace-nowrap tabular">${esc(t.size)}</td>
        <td>
          <div class="flex items-center gap-1-5 flex-wrap">
            <span class="font-medium">${esc(t.strategy || '—')}</span>
            <span class="badge ${planOk ? 'tint-success' : 'tint-warning'}">${planOk ? 'Plan' : 'Off-plan'}</span>
          </div>
          <div class="text-xs text-muted mt-0-5">${esc(t.emotion || '—')}</div>
        </td>
        <td class="text-right whitespace-nowrap tabular">${rr !== null ? rr.toFixed(2) + 'R' : '—'}</td>
        <td class="text-right whitespace-nowrap font-semibold tabular" style="color:${pnlColor}">${pnlLabel}</td>
        <td class="text-right whitespace-nowrap">
          <button type="button" data-action="edit-trade" data-id="${esc(t.id)}" class="btn btn-secondary btn-sm">Edit</button>
          <button type="button" data-action="delete-trade" data-id="${esc(t.id)}" class="btn btn-danger btn-sm">Hapus</button>
        </td>
      </tr>
    `;
  }).join('');

  cards.innerHTML = list.map(t => {
    const res = tradeResultType(t);
    const dirCls = t.direction === 'Long' ? 'tint-success' : 'tint-error';
    const pnlColor = res === 'win' ? 'var(--success)' : (res === 'loss' ? 'var(--error)' : 'var(--muted)');
    const pnlLabel = res === 'open' ? 'OPEN' : fmtMoney(t.pnl, cur, true);
    const rr = calcTradeRR(t);

    return `
      <div class="trade-card" data-action="open-detail" data-id="${esc(t.id)}">
        <div class="flex items-start justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <span class="badge shrink-0 ${dirCls}">${t.direction === 'Long' ? 'LONG' : 'SHORT'}</span>
            <div class="min-w-0">
              <div class="text-sm font-semibold leading-tight truncate">${esc(t.symbol)}</div>
              <div class="text-xs text-muted tabular">${esc(fmtDateID(t.date))} · ${esc(t.market)}</div>
            </div>
          </div>
          <div class="text-right shrink-0">
            <div class="text-sm font-semibold tabular" style="color:${pnlColor}">${esc(pnlLabel)}</div>
            <div class="text-xs text-muted tabular">${rr !== null ? rr.toFixed(2) + 'R' : '—'}</div>
          </div>
        </div>
        <div class="trade-card-meta">
          <span class="truncate">${esc(t.strategy || '—')} · ${esc(t.emotion || '—')}</span>
          <span class="tabular">${esc(fmtPrice(t.entry))} → ${t.status === 'Open' ? '…' : esc(fmtPrice(t.exit))}</span>
        </div>
        <div class="flex items-center justify-end gap-2">
          <button type="button" data-action="edit-trade" data-id="${esc(t.id)}" class="btn btn-secondary btn-sm">Edit</button>
          <button type="button" data-action="delete-trade" data-id="${esc(t.id)}" class="btn btn-danger btn-sm">Hapus</button>
        </div>
      </div>
    `;
  }).join('');
}
