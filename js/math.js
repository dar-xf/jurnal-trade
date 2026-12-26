import { DAY_NAMES_ID } from './constants.js';
import { daysAgoISO } from './utils.js';

export function tradeResultType(t) {
  if (t.status === 'Open') return 'open';
  const pnl = Number(t.pnl) || 0;
  if (pnl > 0.0001) return 'win';
  if (pnl < -0.0001) return 'loss';
  return 'be';
}

export function calcTradeRR(t) {
  if (t.status !== 'Closed') {
    if (t.sl && t.tp && t.entry && t.sl !== t.entry) {
      return Math.abs(t.tp - t.entry) / Math.abs(t.entry - t.sl);
    }
    return null;
  }
  if (!t.sl || !t.entry || t.exit === null || t.exit === undefined || t.sl === t.entry) return null;
  const risk = Math.abs(t.entry - t.sl);
  const diff = t.direction === 'Long' ? (t.exit - t.entry) : (t.entry - t.exit);
  return diff / risk;
}

export function getContractMultiplier(market, symbol, currency = 'USD') {
  const s = (symbol || '').toUpperCase();
  if (market === 'Forex') {
    if (s.includes('XAU')) return 100;
    if (s.includes('XAG')) return 5000;
    return 100000;
  }
  if (market === 'Komoditas') {
    if (s.includes('XAU')) return 100;
    if (s.includes('XAG')) return 5000;
    return 100;
  }
  if (market === 'Saham') {
    if (/^[A-Z]{4}$/.test(s) && currency === 'IDR') return 100;
    return 1;
  }
  return 1;
}

export function computeAutoPnL({ direction, market, symbol, entry, exit, size, fees, currency = 'USD' }) {
  const e = Number(entry);
  const x = Number(exit);
  const sz = Number(size) || 0;
  const f = Number(fees) || 0;
  if (!Number.isFinite(e) || !Number.isFinite(x) || !sz) return 0;

  const mult = getContractMultiplier(market, symbol, currency);
  const diff = direction === 'Long' ? (x - e) : (e - x);
  let gross = diff * sz * mult;

  const s = (symbol || '').toUpperCase();
  if (market === 'Forex' && s.endsWith('JPY') && x > 0) {
    gross = gross / x;
  }
  return Math.round((gross - f) * 100) / 100;
}

export function getClosedTrades(trades) {
  return trades.filter(t => t.status === 'Closed');
}

export function sortTradesChrono(trades) {
  return [...trades].sort((a, b) => {
    const da = (a.date || '') + ' ' + (a.time || '00:00');
    const db = (b.date || '') + ' ' + (b.time || '00:00');
    return da.localeCompare(db);
  });
}

export function filterByPeriod(trades, period) {
  if (period === 'all') return trades;
  const now = new Date();
  if (period === 'month') {
    const prefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return trades.filter(t => (t.date || '').startsWith(prefix));
  }
  const days = period === '7d' ? 7 : 30;
  const cutoff = daysAgoISO(days - 1);
  return trades.filter(t => (t.date || '') >= cutoff);
}

export function calcStats(closedTrades, initialBalance = 0) {
  const n = closedTrades.length;
  if (n === 0) {
    return {
      total: 0, wins: 0, losses: 0, be: 0, netPnL: 0,
      winRate: 0, profitFactor: 0, grossWin: 0, grossLoss: 0,
      avgWin: 0, avgLoss: 0, expectancy: 0, avgRR: null,
      maxDrawdown: 0, maxDrawdownPct: 0, bestTrade: null, worstTrade: null
    };
  }

  let wins = 0;
  let losses = 0;
  let be = 0;
  let grossWin = 0;
  let grossLoss = 0;
  let netPnL = 0;
  let rrSum = 0;
  let rrCount = 0;
  let bestTrade = closedTrades[0];
  let worstTrade = closedTrades[0];

  closedTrades.forEach(t => {
    const p = Number(t.pnl) || 0;
    netPnL += p;
    if (p > 0.0001) { wins++; grossWin += p; }
    else if (p < -0.0001) { losses++; grossLoss += Math.abs(p); }
    else { be++; }

    if (p > (Number(bestTrade.pnl) || 0)) bestTrade = t;
    if (p < (Number(worstTrade.pnl) || 0)) worstTrade = t;

    const rr = calcTradeRR(t);
    if (rr !== null && Number.isFinite(rr)) {
      rrSum += rr;
      rrCount++;
    }
  });

  const winRate = (wins / (wins + losses || 1)) * 100;
  const profitFactor = grossLoss > 0 ? grossWin / grossLoss : (grossWin > 0 ? Infinity : 0);
  const avgWin = wins > 0 ? grossWin / wins : 0;
  const avgLoss = losses > 0 ? grossLoss / losses : 0;
  const expectancy = netPnL / n;
  const avgRR = rrCount > 0 ? rrSum / rrCount : null;

  let equity = Number(initialBalance) || 0;
  let peak = equity;
  let maxDD = 0;
  let maxDDPct = 0;
  sortTradesChrono(closedTrades).forEach(t => {
    equity += Number(t.pnl) || 0;
    if (equity > peak) peak = equity;
    const dd = peak - equity;
    if (dd > maxDD) {
      maxDD = dd;
      maxDDPct = peak > 0 ? (dd / peak) * 100 : 0;
    }
  });

  return {
    total: n, wins, losses, be, netPnL, winRate, profitFactor,
    grossWin, grossLoss, avgWin, avgLoss, expectancy, avgRR,
    maxDrawdown: maxDD, maxDrawdownPct: maxDDPct, bestTrade, worstTrade
  };
}

export function groupStats(trades, keyFn) {
  const map = new Map();
  trades.forEach(t => {
    const k = keyFn(t);
    if (!map.has(k)) map.set(k, { label: k, count: 0, wins: 0, pnl: 0 });
    const row = map.get(k);
    row.count++;
    if ((Number(t.pnl) || 0) > 0.0001) row.wins++;
    row.pnl += Number(t.pnl) || 0;
  });
  return [...map.values()].sort((a, b) => b.pnl - a.pnl);
}

export function groupStatsDay(trades) {
  const map = new Map();
  trades.forEach(t => {
    if (!t.date) return;
    const [y, m, d] = t.date.split('-').map(Number);
    const dayIdx = new Date(y, m - 1, d).getDay();
    if (!map.has(dayIdx)) {
      map.set(dayIdx, {
        label: DAY_NAMES_ID[dayIdx],
        order: dayIdx === 0 ? 7 : dayIdx,
        count: 0,
        wins: 0,
        pnl: 0
      });
    }
    const row = map.get(dayIdx);
    row.count++;
    if ((Number(t.pnl) || 0) > 0.0001) row.wins++;
    row.pnl += Number(t.pnl) || 0;
  });
  return [...map.values()].sort((a, b) => a.order - b.order);
}

export function getCurrentEquity(trades, initialBalance) {
  const init = Number(initialBalance) || 0;
  const pnl = getClosedTrades(trades).reduce((sum, t) => sum + (Number(t.pnl) || 0), 0);
  return init + pnl;
}
