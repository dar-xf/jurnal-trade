import { NEGATIVE_EMOTIONS } from '../constants.js';
import { calcStats, filterByPeriod, getClosedTrades, groupStats, groupStatsDay } from '../math.js';
import { appState, uiState } from '../state.js';
import { esc, fmtMoney, fmtMoneyCompact } from '../utils.js';
import { drawEquityCurve } from './equityChart.js';
import { renderCompactTradeRow } from './shared.js';

export function renderOverview() {
  const cur = appState.settings.currency;
  const init = Number(appState.settings.initialBalance) || 0;
  const closed = filterByPeriod(getClosedTrades(appState.trades), uiState.overviewPeriod);
  const stats = calcStats(closed, init);
  const retPct = init > 0 ? (stats.netPnL / init) * 100 : 0;

  document.querySelectorAll('#overview-period-bar .period-btn').forEach(btn => {
    btn.classList.toggle('tint-primary', btn.dataset.period === uiState.overviewPeriod);
  });

  const pfText = stats.profitFactor === Infinity ? '∞' : stats.profitFactor.toFixed(2);
  const pnlColor = stats.netPnL > 0 ? 'var(--success)' : (stats.netPnL < 0 ? 'var(--error)' : 'var(--fg)');

  const kpis = [
    {
      label: 'Total P&L Bersih',
      value: fmtMoney(stats.netPnL, cur, true),
      sub: `${retPct >= 0 ? '+' : ''}${retPct.toFixed(2)}% dari modal awal`,
      color: pnlColor
    },
    {
      label: 'Win Rate',
      value: `${stats.winRate.toFixed(1)}%`,
      sub: `${stats.wins} Win · ${stats.losses} Loss · ${stats.be} BE`,
      color: stats.winRate >= 50 ? 'var(--success)' : (stats.total ? 'var(--warning)' : 'var(--fg)')
    },
    {
      label: 'Profit Factor',
      value: pfText,
      sub: `Avg W ${fmtMoneyCompact(stats.avgWin, cur)} / L -${fmtMoneyCompact(stats.avgLoss, cur).replace(/^[+-]/, '')}`,
      color: stats.profitFactor >= 1.5 ? 'var(--success)' : (stats.profitFactor >= 1 ? 'var(--fg)' : 'var(--error)')
    },
    {
      label: 'Max Drawdown',
      value: stats.maxDrawdown > 0 ? `-${fmtMoney(stats.maxDrawdown, cur)}` : fmtMoney(0, cur),
      sub: stats.avgRR !== null
        ? `Avg R:R ${stats.avgRR.toFixed(2)}R · Exp ${fmtMoneyCompact(stats.expectancy, cur)}`
        : `Expectancy ${fmtMoneyCompact(stats.expectancy, cur)}/trade`,
      color: stats.maxDrawdown > 0 ? 'var(--error)' : 'var(--fg)'
    }
  ];

  document.getElementById('kpi-grid').innerHTML = kpis.map(k => `
    <div class="kpi-card">
      <div class="text-xs text-muted">${esc(k.label)}</div>
      <div class="kpi-value tabular" style="color:${k.color}">${esc(k.value)}</div>
      <div class="text-xs text-muted tabular mt-1 truncate">${esc(k.sub)}</div>
    </div>
  `).join('');

  renderInsights(closed, stats, cur);
  renderBreakdown('breakdown-strategy', groupStats(closed, t => t.strategy || 'Tanpa Strategi'), cur);
  renderBreakdown('breakdown-emotion', groupStats(closed, t => t.emotion || 'Tidak Dicatat'), cur);
  renderBreakdown('breakdown-day', groupStatsDay(closed), cur);
  renderRecentTrades();

  if (uiState.activeTab === 'overview') {
    requestAnimationFrame(() => drawEquityCurve());
  }
}

function renderBreakdown(containerId, rows, cur) {
  const el = document.getElementById(containerId);
  if (rows.length === 0) {
    el.innerHTML = `<p class="text-xs text-muted">Belum ada data pada periode ini.</p>`;
    return;
  }
  const maxAbs = Math.max(...rows.map(r => Math.abs(r.pnl)), 1);
  el.innerHTML = rows.slice(0, 7).map(r => {
    const pct = Math.max(4, (Math.abs(r.pnl) / maxAbs) * 100);
    const wr = r.count ? Math.round((r.wins / r.count) * 100) : 0;
    const color = r.pnl >= 0 ? 'var(--success)' : 'var(--error)';
    return `
      <div class="flex flex-col gap-1">
        <div class="flex items-center justify-between gap-2 text-xs">
          <span class="truncate font-medium">${esc(r.label)} <span class="text-muted font-medium">(${r.count} · ${wr}%)</span></span>
          <span class="tabular font-semibold shrink-0" style="color:${color}">${esc(fmtMoneyCompact(r.pnl, cur))}</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${pct}%; background-color:${color}"></div>
        </div>
      </div>
    `;
  }).join('');
}

function renderInsights(closed, stats, cur) {
  const el = document.getElementById('insights-list');
  if (closed.length === 0) {
    el.innerHTML = `<p class="text-xs text-muted">Catat beberapa trade yang sudah ditutup untuk melihat insight otomatis tentang strategi dan psikologimu.</p>`;
    return;
  }

  const items = [];
  const checked = closed.filter(t => t.checklist);
  if (checked.length > 0) {
    let total = 0;
    let passed = 0;
    checked.forEach(t => {
      ['plan', 'sl', 'risk', 'nofomo'].forEach(k => {
        total++;
        if (t.checklist[k]) passed++;
      });
    });
    const score = Math.round((passed / total) * 100);
    const badgeCls = score >= 80 ? 'tint-success' : (score >= 60 ? 'tint-warning' : 'tint-error');
    items.push(`
      <div class="insight-card ${badgeCls}">
        <div class="flex items-center justify-between font-semibold">
          <span>Skor Disiplin</span>
          <span class="tabular">${score}%</span>
        </div>
        <div class="mt-0-5">${score >= 80 ? 'Konsisten mengikuti aturan trading plan.' : 'Perketat disiplin pada SL & kontrol emosi.'}</div>
      </div>
    `);
  }

  const byStrat = groupStats(closed, t => t.strategy || 'Tanpa Strategi');
  if (byStrat.length > 0) {
    const best = byStrat[0];
    items.push(`
      <div class="insight-card">
        <div class="text-muted">Strategi Terbaik</div>
        <div class="font-semibold mt-0-5">${esc(best.label)} <span class="tabular" style="color:${best.pnl >= 0 ? 'var(--success)' : 'var(--error)'}">(${esc(fmtMoney(best.pnl, cur, true))})</span></div>
      </div>
    `);
  }

  const emotional = closed.filter(t => NEGATIVE_EMOTIONS.includes(t.emotion));
  if (emotional.length > 0) {
    const emoPnL = emotional.reduce((s, t) => s + (Number(t.pnl) || 0), 0);
    items.push(`
      <div class="insight-card ${emoPnL < 0 ? 'tint-error' : 'tint-warning'}">
        <div class="font-semibold">Dampak Trading Emosional</div>
        <div class="mt-0-5">${emotional.length} trade (FOMO/Balas Dendam/dll) menghasilkan <strong class="tabular">${esc(fmtMoney(emoPnL, cur, true))}</strong>.</div>
      </div>
    `);
  }

  const openCount = appState.trades.filter(t => t.status === 'Open').length;
  if (openCount > 0) {
    items.push(`
      <div class="insight-card tint-primary">
        <div class="font-semibold">${openCount} Posisi Masih Open</div>
        <div class="mt-0-5">Update harga exit saat posisi ditutup agar statistik tetap akurat.</div>
      </div>
    `);
  }

  if (stats.bestTrade) {
    items.push(`
      <div class="insight-card">
        <div class="text-muted">Terbaik / Terburuk</div>
        <div class="mt-0-5 tabular">
          <span class="font-semibold text-success">${esc(stats.bestTrade.symbol)} ${esc(fmtMoneyCompact(stats.bestTrade.pnl, cur))}</span>
          ·
          <span class="font-semibold text-error">${esc(stats.worstTrade.symbol)} ${esc(fmtMoneyCompact(stats.worstTrade.pnl, cur))}</span>
        </div>
      </div>
    `);
  }

  el.innerHTML = items.join('');
}

function renderRecentTrades() {
  const el = document.getElementById('recent-trades-list');
  const sorted = [...appState.trades]
    .sort((a, b) => ((b.date || '') + (b.time || '')).localeCompare((a.date || '') + (a.time || '')))
    .slice(0, 6);

  if (sorted.length === 0) {
    el.innerHTML = `<div class="empty-state text-xs text-muted">Belum ada trade tercatat. Klik <strong>+ Catat Trade</strong> untuk mulai.</div>`;
    return;
  }
  el.innerHTML = sorted.map(renderCompactTradeRow).join('');
}
