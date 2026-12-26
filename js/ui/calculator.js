import { appState, uiState } from '../state.js';
import { esc, fmtMoney, fmtPrice } from '../utils.js';

export function runCalculator() {
  const cur = appState.settings.currency;
  const bal = Number(document.getElementById('calc-balance').value) || 0;
  const riskPct = Number(document.getElementById('calc-risk-pct').value) || 0;
  const market = document.getElementById('calc-market').value;
  const symbol = (document.getElementById('calc-symbol').value || 'PAIR').toUpperCase();
  const entry = Number(document.getElementById('calc-entry').value) || 0;
  const sl = Number(document.getElementById('calc-sl').value) || 0;
  const tp = Number(document.getElementById('calc-tp').value) || 0;

  document.getElementById('calc-curr-label').textContent = cur;

  const badge = document.getElementById('calc-dir-badge');
  const isLong = sl <= entry;
  badge.textContent = isLong ? '▲ Long' : '▼ Short';
  badge.className = `badge ${isLong ? 'tint-success' : 'tint-error'}`;

  const out = document.getElementById('calc-results');
  const slDist = Math.abs(entry - sl);
  if (bal <= 0 || riskPct <= 0 || entry <= 0 || sl <= 0 || slDist === 0) {
    out.innerHTML = `<p class="text-xs text-muted">Isi modal akun, risiko %, entry, dan stop loss yang berbeda untuk melihat ukuran posisi ideal.</p>`;
    uiState.lastCalc = null;
    return;
  }

  const maxRiskMoney = bal * (riskPct / 100);
  const slPct = (slDist / entry) * 100;
  let sizeDisplay = '';
  let rawSize = 0;
  let notional = 0;

  if (market === 'Kripto' || market === 'SahamUS') {
    rawSize = maxRiskMoney / slDist;
    notional = rawSize * entry;
    sizeDisplay = `${rawSize < 1 ? rawSize.toFixed(5) : rawSize.toFixed(3)} unit`;
  } else if (market === 'Saham') {
    const shares = maxRiskMoney / slDist;
    rawSize = Math.floor(shares / 100);
    notional = rawSize * 100 * entry;
    sizeDisplay = `${rawSize.toLocaleString('id-ID')} lot (${(rawSize * 100).toLocaleString('id-ID')} lbr)`;
  } else if (market === 'Forex') {
    const isJpy = symbol.endsWith('JPY');
    const pipValueFactor = isJpy ? (100000 / entry) : 100000;
    rawSize = maxRiskMoney / (slDist * pipValueFactor);
    notional = rawSize * 100000;
    sizeDisplay = `${rawSize.toFixed(2)} lot standar`;
  } else if (market === 'Komoditas') {
    rawSize = maxRiskMoney / (slDist * 100);
    notional = rawSize * 100 * entry;
    sizeDisplay = `${rawSize.toFixed(2)} lot (100 oz)`;
  }

  let tpHtml = '';
  if (tp > 0) {
    const tpDist = Math.abs(tp - entry);
    const rr = tpDist / slDist;
    const estProfit = maxRiskMoney * rr;
    const tpValid = (isLong && tp > entry) || (!isLong && tp < entry);
    tpHtml = tpValid
      ? `
        <div class="calc-row">
          <span class="text-muted">Potensi Profit (TP)</span>
          <span class="font-semibold tabular text-success">+${esc(fmtMoney(estProfit, cur))}</span>
        </div>
        <div class="calc-row">
          <span class="text-muted">Rasio Risk : Reward</span>
          <span class="badge tabular ${rr >= 2 ? 'tint-success' : (rr >= 1 ? 'tint-warning' : 'tint-error')}">1 : ${rr.toFixed(2)}</span>
        </div>
      `
      : `<div class="insight-card tint-error mt-2">Harga TP berlawanan dengan arah ${isLong ? 'Long' : 'Short'}.</div>`;
  }

  out.innerHTML = `
    <div class="calc-highlight">
      <div class="text-xs text-muted">Ukuran Posisi Disarankan</div>
      <div class="text-xl font-bold tabular mt-1 text-primary">${esc(sizeDisplay)}</div>
      <div class="text-xs text-muted tabular mt-1">Nilai Posisi: ${esc(fmtMoney(notional, cur))}</div>
    </div>
    <div class="mt-3">
      <div class="calc-row">
        <span class="text-muted">Risiko Maksimal (${riskPct}%)</span>
        <span class="font-semibold tabular text-error">-${esc(fmtMoney(maxRiskMoney, cur))}</span>
      </div>
      <div class="calc-row">
        <span class="text-muted">Jarak Stop Loss</span>
        <span class="font-semibold tabular">${esc(fmtPrice(slDist))} (${slPct.toFixed(2)}%)</span>
      </div>
      ${tpHtml}
    </div>
  `;

  uiState.lastCalc = {
    symbol,
    market: market === 'SahamUS' ? 'Saham' : market,
    direction: isLong ? 'Long' : 'Short',
    entry,
    sl,
    tp: tp || '',
    size: Number(rawSize.toFixed(4)) || 1,
    status: 'Open'
  };
}
