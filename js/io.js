import { isCloudLoggedIn, replaceCloudState } from './cloud.js';
import { EMOTIONS, getDefaultSettings } from './constants.js';
import { sortTradesChrono } from './math.js';
import { appState, persist, uiState } from './state.js';
import { clearAllScreenshots, getScreenshot, setScreenshot } from './storage.js';
import { sanitizeUrl, todayISO, uid } from './utils.js';
import { toast } from './ui/toast.js';

export function csvEscape(val) {
  const s = String(val ?? '');
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function parseCSVLine(line) {
  const result = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQ) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQ = false;
      } else {
        cur += ch;
      }
    } else {
      if (ch === '"') inQ = true;
      else if (ch === ',') {
        result.push(cur);
        cur = '';
      } else {
        cur += ch;
      }
    }
  }
  result.push(cur);
  return result;
}

export function buildCSVString() {
  const headers = [
    'date', 'time', 'symbol', 'market', 'direction', 'status',
    'entry', 'exit', 'sl', 'tp', 'size', 'fees', 'pnl',
    'strategy', 'emotion', 'followedPlan', 'notes'
  ];
  const rows = [headers.join(',')];
  sortTradesChrono(appState.trades).forEach(t => {
    rows.push([
      t.date, t.time, t.symbol, t.market, t.direction, t.status,
      t.entry, t.exit ?? '', t.sl ?? '', t.tp ?? '', t.size, t.fees ?? 0, t.pnl ?? 0,
      t.strategy, t.emotion, t.checklist && t.checklist.plan === false ? 'false' : 'true',
      t.notes
    ].map(csvEscape).join(','));
  });
  return rows.join('\n');
}

export function buildJSONString(includeImages = true) {
  const payload = {
    version: 2,
    exportedAt: new Date().toISOString(),
    settings: appState.settings,
    isDemo: false,
    trades: appState.trades.map(t => {
      if (!includeImages) return t;
      const img = getScreenshot(t.id);
      return img ? { ...t, imageData: img } : t;
    })
  };
  return JSON.stringify(payload, null, 2);
}

export function downloadFile(filename, content, mime) {
  try {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 150);
    return true;
  } catch {
    return false;
  }
}

export function exportCSV(openExportFallback) {
  const ok = downloadFile(`jurnal-trading-${todayISO()}.csv`, buildCSVString(), 'text/csv;charset=utf-8');
  if (ok) {
    toast('File CSV berhasil diunduh.');
  } else {
    toast('Download diblokir — silakan salin data CSV.', 'warning');
    openExportFallback('csv');
  }
}

export function exportJSON(openExportFallback) {
  const ok = downloadFile(`jurnal-trading-backup-${todayISO()}.json`, buildJSONString(true), 'application/json');
  if (ok) {
    toast('Backup JSON berhasil diunduh.');
  } else {
    toast('Download diblokir — silakan salin data JSON.', 'warning');
    openExportFallback('json');
  }
}

export function openExportModal(format = 'csv') {
  uiState.currentExportFormat = format;
  document.getElementById('export-tab-csv').classList.toggle('tint-primary', format === 'csv');
  document.getElementById('export-tab-json').classList.toggle('tint-primary', format === 'json');
  document.getElementById('export-textarea').value = format === 'json'
    ? buildJSONString(false)
    : buildCSVString();
  document.getElementById('export-modal').classList.remove('hidden');
}

export function closeExportModal() {
  document.getElementById('export-modal').classList.add('hidden');
}

export function copyExportText() {
  const ta = document.getElementById('export-textarea');
  ta.select();
  ta.setSelectionRange(0, ta.value.length);
  const label = uiState.currentExportFormat.toUpperCase();

  const fallbackCopy = () => {
    try {
      document.execCommand('copy');
      toast(`Teks ${label} disalin ke clipboard!`);
    } catch {
      toast('Teks sudah dipilih — tekan Ctrl+C / Cmd+C untuk menyalin.', 'warning');
    }
  };

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(ta.value).then(
      () => toast(`Teks ${label} disalin ke clipboard!`),
      fallbackCopy
    );
  } else {
    fallbackCopy();
  }
}

export function handleImportFile(e, onDone) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();

  reader.onload = async () => {
    try {
      const text = String(reader.result || '');
      if (file.name.toLowerCase().endsWith('.json')) {
        const parsed = JSON.parse(text);
        if (!Array.isArray(parsed.trades)) throw new Error('Struktur JSON tidak valid');

        await clearAllScreenshots();
        appState.settings = { ...getDefaultSettings(), ...(parsed.settings || {}) };
        if (!Array.isArray(appState.settings.strategies) || appState.settings.strategies.length === 0) {
          appState.settings.strategies = getDefaultSettings().strategies;
        }

        const restored = [];
        for (const rawTrade of parsed.trades) {
          const id = rawTrade.id || uid();
          const { imageData, ...rest } = rawTrade;
          let hasImage = !!rest.hasImage;
          if (imageData && typeof imageData === 'string' && imageData.startsWith('data:image/')) {
            await setScreenshot(id, imageData);
            hasImage = true;
          }
          restored.push({
            ...rest,
            id,
            symbol: String(rest.symbol || '').toUpperCase(),
            chartUrl: sanitizeUrl(rest.chartUrl),
            hasImage
          });
        }
        appState.trades = restored.filter(t => t.symbol);
        appState.isDemo = false;
        persist();
        onDone();
        toast(`Berhasil restore ${appState.trades.length} trade dari JSON.`);
        if (isCloudLoggedIn()) {
          replaceCloudState({ pushCurrentTrades: true, pushCurrentSettings: true });
        }
      } else {
        const lines = text.split(/\r?\n/).filter(l => l.trim());
        if (lines.length < 2) throw new Error('CSV kosong');
        const headers = parseCSVLine(lines[0]).map(h => h.trim().toLowerCase());
        const idx = k => headers.indexOf(k.toLowerCase());
        let imported = 0;

        for (let i = 1; i < lines.length; i++) {
          const cols = parseCSVLine(lines[i]);
          const get = k => {
            const ix = idx(k);
            return ix >= 0 ? (cols[ix] || '').trim() : '';
          };
          const symbol = get('symbol').toUpperCase();
          if (!symbol) continue;

          const status = get('status').toLowerCase() === 'open' ? 'Open' : 'Closed';
          const entry = Number(get('entry')) || 0;
          const exitVal = get('exit');
          const planVal = get('followedPlan').toLowerCase();

          appState.trades.push({
            id: uid(),
            date: get('date') || todayISO(),
            time: get('time') || '',
            symbol,
            market: get('market') || 'Forex',
            direction: get('direction').toLowerCase().startsWith('s') ? 'Short' : 'Long',
            status,
            entry,
            exit: status === 'Open' ? null : (exitVal !== '' ? Number(exitVal) : entry),
            sl: get('sl') !== '' ? Number(get('sl')) : null,
            tp: get('tp') !== '' ? Number(get('tp')) : null,
            size: Number(get('size')) || 1,
            fees: Number(get('fees')) || 0,
            pnl: status === 'Open' ? 0 : (Number(get('pnl')) || 0),
            strategy: get('strategy') || 'Lainnya',
            emotion: EMOTIONS.includes(get('emotion')) ? get('emotion') : 'Tenang',
            checklist: { plan: planVal !== 'false', sl: true, risk: true, nofomo: true },
            notes: get('notes') || '',
            chartUrl: '',
            hasImage: false
          });
          imported++;
        }

        if (imported === 0) throw new Error('Tidak ada baris valid');
        appState.isDemo = false;
        persist();
        onDone();
        toast(`Berhasil import ${imported} trade dari CSV.`);
        if (isCloudLoggedIn()) {
          replaceCloudState({ pushCurrentTrades: true, pushCurrentSettings: true });
        }
      }
    } catch (err) {
      toast('Gagal import: ' + err.message, 'error');
    } finally {
      e.target.value = '';
    }
  };

  reader.readAsText(file);
}
