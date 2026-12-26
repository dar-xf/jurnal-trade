import { filterByPeriod, getClosedTrades, getCurrentEquity, sortTradesChrono } from '../math.js';
import { appState, uiState } from '../state.js';
import { esc, fmtDateID, fmtMoney, fmtMoneyCompact, getCssVar } from '../utils.js';

export function drawEquityCurve(hoverIndex = -1) {
  const canvas = document.getElementById('equity-canvas');
  if (!canvas) return;
  const parent = canvas.parentElement;
  const rect = parent.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;

  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, rect.width, rect.height);

  const cur = appState.settings.currency;
  const closed = sortTradesChrono(filterByPeriod(getClosedTrades(appState.trades), uiState.overviewPeriod));
  const emptyEl = document.getElementById('equity-empty');
  const readout = document.getElementById('equity-hover-readout');

  if (closed.length === 0) {
    emptyEl.classList.remove('hidden');
    uiState.equityPointsCache = [];
    readout.textContent = '';
    return;
  }
  emptyEl.classList.add('hidden');

  const init = Number(appState.settings.initialBalance) || 0;
  const currentEq = getCurrentEquity(appState.trades, init);
  const startEq = uiState.overviewPeriod === 'all'
    ? init
    : (currentEq - closed.reduce((s, t) => s + (Number(t.pnl) || 0), 0));

  const pts = [{ label: 'Awal', equity: startEq, pnl: 0, symbol: 'Saldo Awal', date: '' }];
  let running = startEq;
  closed.forEach((t, i) => {
    running += Number(t.pnl) || 0;
    pts.push({ label: `#${i + 1}`, equity: running, pnl: Number(t.pnl) || 0, symbol: t.symbol, date: t.date });
  });

  const fg = getCssVar('--fg', '#f1f5f9');
  const muted = getCssVar('--muted', '#94a3b8');
  const border = getCssVar('--border', '#243047');
  const lineColor = running >= startEq ? getCssVar('--success', '#22c55e') : getCssVar('--error', '#ef4444');

  const pad = { top: 18, right: 16, bottom: 26, left: cur === 'IDR' ? 68 : 60 };
  const W = rect.width - pad.left - pad.right;
  const H = rect.height - pad.top - pad.bottom;

  const vals = pts.map(p => p.equity);
  let minV = Math.min(...vals);
  let maxV = Math.max(...vals);
  if (minV === maxV) {
    minV -= 100;
    maxV += 100;
  }
  const rangePad = (maxV - minV) * 0.12;
  minV -= rangePad;
  maxV += rangePad;

  const xFor = i => pad.left + (pts.length === 1 ? W / 2 : (i / (pts.length - 1)) * W);
  const yFor = v => pad.top + H - ((v - minV) / (maxV - minV)) * H;

  // Grid lines
  ctx.font = '11.5px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 1;
  const gridCount = 4;
  for (let g = 0; g <= gridCount; g++) {
    const v = minV + ((maxV - minV) * g) / gridCount;
    const y = yFor(v);
    ctx.strokeStyle = border;
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.moveTo(pad.left, y);
    ctx.lineTo(rect.width - pad.right, y);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = muted;
    ctx.fillText(fmtMoneyCompact(v, cur).replace(/^\+/, ''), pad.left - 8, y);
  }

  // Baseline dashed line
  const baseY = yFor(startEq);
  if (baseY >= pad.top && baseY <= pad.top + H) {
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = muted;
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    ctx.moveTo(pad.left, baseY);
    ctx.lineTo(rect.width - pad.right, baseY);
    ctx.stroke();
    ctx.restore();
  }

  // Area fill gradient
  const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + H);
  grad.addColorStop(0, lineColor);
  grad.addColorStop(1, 'transparent');
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(xFor(0), pad.top + H);
  pts.forEach((p, i) => ctx.lineTo(xFor(i), yFor(p.equity)));
  ctx.lineTo(xFor(pts.length - 1), pad.top + H);
  ctx.closePath();
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  // Curve stroke
  ctx.strokeStyle = lineColor;
  ctx.lineWidth = 2.25;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  pts.forEach((p, i) => {
    const x = xFor(i);
    const y = yFor(p.equity);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  // X labels
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = muted;
  const step = Math.max(1, Math.ceil(pts.length / 6));
  for (let i = 0; i < pts.length; i += step) {
    ctx.fillText(pts[i].date ? fmtDateID(pts[i].date).slice(0, 6) : pts[i].label, xFor(i), pad.top + H + 8);
  }

  uiState.equityPointsCache = pts.map((p, i) => ({ ...p, x: xFor(i), y: yFor(p.equity) }));

  // Data markers
  pts.forEach((p, i) => {
    if (i === 0 && hoverIndex !== 0) return;
    const isHover = i === hoverIndex;
    if (pts.length <= 35 || isHover || i === pts.length - 1) {
      ctx.beginPath();
      ctx.arc(xFor(i), yFor(p.equity), isHover ? 5.5 : 3, 0, Math.PI * 2);
      ctx.fillStyle = isHover ? fg : lineColor;
      ctx.fill();
      if (isHover) {
        ctx.strokeStyle = lineColor;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  });

  if (hoverIndex >= 0 && hoverIndex < uiState.equityPointsCache.length) {
    const hp = uiState.equityPointsCache[hoverIndex];
    ctx.save();
    ctx.strokeStyle = muted;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(hp.x, pad.top);
    ctx.lineTo(hp.x, pad.top + H);
    ctx.stroke();
    ctx.restore();
    readout.innerHTML = hp.date
      ? `<strong>${esc(hp.symbol)}</strong> (${esc(fmtDateID(hp.date))}) · ${esc(fmtMoney(hp.pnl, cur, true))} → <strong style="color:var(--fg)">${esc(fmtMoney(hp.equity, cur))}</strong>`
      : `Saldo Awal: <strong style="color:var(--fg)">${esc(fmtMoney(hp.equity, cur))}</strong>`;
  } else {
    const diff = running - startEq;
    readout.innerHTML = `Akhir: <strong style="color:${lineColor}">${esc(fmtMoney(running, cur))}</strong> (${esc(fmtMoney(diff, cur, true))})`;
  }
}
