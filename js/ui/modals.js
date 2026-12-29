import { deleteCloudTrade, isCloudLoggedIn, pushTrade } from '../cloud.js';
import { calcTradeRR, computeAutoPnL, getContractMultiplier, tradeResultType } from '../math.js';
import { appState, persist, uiState } from '../state.js';
import { deleteScreenshot, getScreenshot, setScreenshot } from '../storage.js';
import { esc, fmtDateID, fmtMoney, fmtPrice, sanitizeUrl, todayISO, uid } from '../utils.js';
import { populateStrategySelects } from './shared.js';
import { toast } from './toast.js';

export function setFormDirection(dir) {
  uiState.formDirection = dir;
  const l = document.getElementById('dir-long-btn');
  const s = document.getElementById('dir-short-btn');
  l.className = `segmented-btn ${dir === 'Long' ? 'tint-success' : ''}`;
  s.className = `segmented-btn ${dir === 'Short' ? 'tint-error' : ''}`;
  updateAutoPnLPreview();
}

export function setFormStatus(st) {
  uiState.formStatus = st;
  const c = document.getElementById('st-closed-btn');
  const o = document.getElementById('st-open-btn');
  c.className = `segmented-btn ${st === 'Closed' ? 'tint-primary' : ''}`;
  o.className = `segmented-btn ${st === 'Open' ? 'tint-warning' : ''}`;

  const isOpen = st === 'Open';
  document.getElementById('f-exit').required = !isOpen;
  document.getElementById('f-exit-req').classList.toggle('hidden', isOpen);
  document.getElementById('f-pnl').disabled = isOpen;

  if (isOpen) {
    const hint = document.getElementById('f-pnl-hint');
    hint.textContent = 'Posisi Open tidak dihitung ke kurva ekuitas sampai ditutup.';
    hint.style.color = 'var(--muted)';
  } else {
    updateAutoPnLPreview();
  }
}

export function updateAutoPnLPreview() {
  if (uiState.formStatus === 'Open') return;
  const auto = document.getElementById('f-pnl-auto').checked;
  const hint = document.getElementById('f-pnl-hint');
  const entry = document.getElementById('f-entry').value;
  const exit = document.getElementById('f-exit').value;
  const size = document.getElementById('f-size').value;
  const fees = document.getElementById('f-fees').value;
  const market = document.getElementById('f-market').value;
  const symbol = document.getElementById('f-symbol').value;
  const sl = Number(document.getElementById('f-sl').value) || 0;

  if (auto && entry && exit) {
    document.getElementById('f-pnl').value = computeAutoPnL({
      direction: uiState.formDirection,
      market,
      symbol,
      entry,
      exit,
      size,
      fees,
      currency: appState.settings.currency
    });
  }

  const pnlVal = Number(document.getElementById('f-pnl').value) || 0;
  const init = Number(appState.settings.initialBalance) || 0;
  const pct = init > 0 ? ((pnlVal / init) * 100).toFixed(2) : '0.00';

  let rrStr = '';
  if (sl && Number(entry) && Number(exit) && sl !== Number(entry)) {
    const risk = Math.abs(Number(entry) - sl);
    const diff = uiState.formDirection === 'Long' ? Number(exit) - Number(entry) : Number(entry) - Number(exit);
    rrStr = ` · R:R ${(diff / risk).toFixed(2)}R`;
  }

  const mult = getContractMultiplier(market, symbol, appState.settings.currency);
  const multNote = mult > 1 ? ` · Multiplier ×${mult.toLocaleString('en-US')}` : '';
  const jpyNote = market === 'Forex' && symbol.toUpperCase().endsWith('JPY') ? ' (estimasi konversi JPY)' : '';

  hint.textContent = `${pnlVal >= 0 ? '+' : ''}${pct}% modal awal${rrStr}${multNote}${jpyNote}`;
  hint.style.color = pnlVal > 0 ? 'var(--success)' : (pnlVal < 0 ? 'var(--error)' : 'var(--muted)');
}

export function openTradeModal(editId = null, prefill = null) {
  populateStrategySelects();
  const form = document.getElementById('trade-form');
  form.reset();
  uiState.formImageData = '';
  document.getElementById('f-image-preview-wrap').classList.add('hidden');
  document.getElementById('f-id').value = '';

  if (editId) {
    const t = appState.trades.find(x => x.id === editId);
    if (!t) return;
    document.getElementById('modal-title').textContent = `Edit Trade — ${t.symbol}`;
    document.getElementById('f-id').value = t.id;
    document.getElementById('f-symbol').value = t.symbol || '';
    document.getElementById('f-market').value = t.market || 'Forex';
    document.getElementById('f-date').value = t.date || todayISO();
    document.getElementById('f-time').value = t.time || '';
    document.getElementById('f-entry').value = t.entry ?? '';
    document.getElementById('f-exit').value = t.exit ?? '';
    document.getElementById('f-sl').value = t.sl ?? '';
    document.getElementById('f-tp').value = t.tp ?? '';
    document.getElementById('f-size').value = t.size ?? 1;
    document.getElementById('f-fees').value = t.fees ?? 0;
    document.getElementById('f-pnl-auto').checked = false;
    document.getElementById('f-pnl').value = t.pnl ?? 0;
    document.getElementById('f-strategy').value = appState.settings.strategies.includes(t.strategy) ? t.strategy : 'Lainnya';
    document.getElementById('f-emotion').value = t.emotion || 'Tenang';
    document.getElementById('f-notes').value = t.notes || '';
    document.getElementById('f-chart-url').value = t.chartUrl || '';

    const chk = t.checklist || {};
    document.getElementById('f-chk-plan').checked = chk.plan !== false;
    document.getElementById('f-chk-sl').checked = chk.sl !== false;
    document.getElementById('f-chk-risk').checked = chk.risk !== false;
    document.getElementById('f-chk-nofomo').checked = chk.nofomo !== false;

    const img = getScreenshot(t.id);
    if (img) {
      uiState.formImageData = img;
      document.getElementById('f-image-preview').src = img;
      document.getElementById('f-image-preview-wrap').classList.remove('hidden');
    }
    setFormDirection(t.direction || 'Long');
    setFormStatus(t.status || 'Closed');
  } else {
    document.getElementById('modal-title').textContent = 'Catat Trade Baru';
    document.getElementById('f-date').value = (prefill && prefill.date) || todayISO();
    const now = new Date();
    document.getElementById('f-time').value = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    document.getElementById('f-pnl-auto').checked = true;
    document.getElementById('f-chk-plan').checked = true;
    document.getElementById('f-chk-sl').checked = true;
    document.getElementById('f-chk-risk').checked = true;
    document.getElementById('f-chk-nofomo').checked = true;

    if (prefill) {
      if (prefill.symbol) document.getElementById('f-symbol').value = prefill.symbol;
      if (prefill.market) document.getElementById('f-market').value = prefill.market;
      if (prefill.entry) document.getElementById('f-entry').value = prefill.entry;
      if (prefill.sl) document.getElementById('f-sl').value = prefill.sl;
      if (prefill.tp) document.getElementById('f-tp').value = prefill.tp;
      if (prefill.size) document.getElementById('f-size').value = prefill.size;
    }
    setFormDirection((prefill && prefill.direction) || 'Long');
    setFormStatus((prefill && prefill.status) || 'Closed');
  }

  document.getElementById('trade-modal').classList.remove('hidden');
  document.getElementById('f-symbol').focus();
}

export function closeTradeModal() {
  document.getElementById('trade-modal').classList.add('hidden');
}

export async function handleTradeSubmit(e, onSaved) {
  e.preventDefault();
  const id = document.getElementById('f-id').value;
  const symbolEl = document.getElementById('f-symbol');
  const symbol = symbolEl.value.trim().toUpperCase();
  if (!symbol) {
    toast('Isi Simbol / Pair terlebih dahulu.', 'warning');
    symbolEl.focus();
    return;
  }

  const entryEl = document.getElementById('f-entry');
  const entryRaw = entryEl.value.trim();
  const entry = Number(entryRaw);
  if (entryRaw === '' || !Number.isFinite(entry)) {
    toast('Isi harga Entry dengan angka yang valid.', 'warning');
    entryEl.focus();
    return;
  }

  const exitEl = document.getElementById('f-exit');
  const exitRaw = exitEl.value.trim();
  if (uiState.formStatus === 'Closed' && (exitRaw === '' || !Number.isFinite(Number(exitRaw)))) {
    toast('Isi harga Exit untuk trade yang sudah ditutup.', 'warning');
    exitEl.focus();
    return;
  }

  const exit = uiState.formStatus === 'Open' ? null : Number(exitRaw);
  const slRaw = document.getElementById('f-sl').value.trim();
  const tpRaw = document.getElementById('f-tp').value.trim();
  const size = Number(document.getElementById('f-size').value) || 0;
  const fees = Number(document.getElementById('f-fees').value) || 0;
  const market = document.getElementById('f-market').value;
  const autoPnL = document.getElementById('f-pnl-auto').checked;

  let pnl = 0;
  if (uiState.formStatus === 'Closed') {
    pnl = autoPnL
      ? computeAutoPnL({
          direction: uiState.formDirection,
          market,
          symbol,
          entry,
          exit,
          size,
          fees,
          currency: appState.settings.currency
        })
      : (Number(document.getElementById('f-pnl').value) || 0);
  }

  const tradeId = id || uid();
  const chartUrl = sanitizeUrl(document.getElementById('f-chart-url').value);
  const hasImage = !!uiState.formImageData;

  if (hasImage) {
    await setScreenshot(tradeId, uiState.formImageData);
  } else {
    await deleteScreenshot(tradeId);
  }

  const existing = id ? appState.trades.find(t => t.id === id) : null;
  const prevImagePath = existing?.imagePath || '';

  const record = {
    id: tradeId,
    symbol,
    market,
    direction: uiState.formDirection,
    status: uiState.formStatus,
    date: document.getElementById('f-date').value || todayISO(),
    time: document.getElementById('f-time').value || '',
    entry,
    exit,
    sl: slRaw !== '' ? Number(slRaw) : null,
    tp: tpRaw !== '' ? Number(tpRaw) : null,
    size,
    fees,
    pnl,
    strategy: document.getElementById('f-strategy').value || 'Lainnya',
    emotion: document.getElementById('f-emotion').value || 'Tenang',
    checklist: {
      plan: document.getElementById('f-chk-plan').checked,
      sl: document.getElementById('f-chk-sl').checked,
      risk: document.getElementById('f-chk-risk').checked,
      nofomo: document.getElementById('f-chk-nofomo').checked
    },
    notes: document.getElementById('f-notes').value.trim(),
    chartUrl,
    imagePath: hasImage ? prevImagePath : '',
    hasImage
  };

  if (id) {
    const idx = appState.trades.findIndex(t => t.id === id);
    if (idx >= 0) appState.trades[idx] = record;
    toast(`Trade ${symbol} berhasil diperbarui.`);
  } else {
    appState.trades.push(record);
    toast(`Trade ${symbol} berhasil dicatat.`);
  }

  persist();
  closeTradeModal();
  onSaved();

  if (isCloudLoggedIn()) {
    pushTrade(record, hasImage ? uiState.formImageData : null, prevImagePath);
  }
}

export function openDetailModal(id) {
  const t = appState.trades.find(x => x.id === id);
  if (!t) return;
  const cur = appState.settings.currency;
  const res = tradeResultType(t);
  const dirCls = t.direction === 'Long' ? 'tint-success' : 'tint-error';
  const pnlColor = res === 'win' ? 'var(--success)' : (res === 'loss' ? 'var(--error)' : 'var(--muted)');
  const rr = calcTradeRR(t);
  const img = getScreenshot(t.id);
  const safeChartUrl = sanitizeUrl(t.chartUrl);

  document.getElementById('detail-header').innerHTML = `
    <div class="flex items-center gap-2 flex-wrap">
      <span class="badge ${dirCls}">${t.direction === 'Long' ? '▲ LONG' : '▼ SHORT'}</span>
      <h2 class="text-base font-semibold" style="margin:0">${esc(t.symbol)}</h2>
      <span class="text-xs text-muted">${esc(t.market)} · ${esc(fmtDateID(t.date))} ${esc(t.time || '')}</span>
    </div>
  `;

  const chk = t.checklist || {};
  const chkItems = [
    ['Sesuai Trading Plan', chk.plan !== false],
    ['Pasang Stop Loss', chk.sl !== false],
    ['Risiko Sesuai Batas', chk.risk !== false],
    ['Tidak FOMO / Emosi', chk.nofomo !== false]
  ];

  document.getElementById('detail-body').innerHTML = `
    <div class="sub-panel flex items-center justify-between gap-3">
      <div>
        <div class="text-xs text-muted">P&amp;L Bersih (${esc(t.status)})</div>
        <div class="text-xl font-bold tabular mt-0-5" style="color:${pnlColor}">${res === 'open' ? 'MASIH OPEN' : esc(fmtMoney(t.pnl, cur, true))}</div>
      </div>
      <div class="text-right tabular">
        <div class="text-xs text-muted">R:R / Fee</div>
        <div class="font-semibold text-sm mt-0-5">${rr !== null ? rr.toFixed(2) + 'R' : '—'} <span class="text-muted font-medium text-xs">(${esc(fmtMoney(t.fees || 0, cur))})</span></div>
      </div>
    </div>

    <div class="form-grid-4 tabular text-xs mt-3">
      <div class="detail-kv"><div class="text-muted">Entry</div><div class="font-semibold mt-0-5">${esc(fmtPrice(t.entry))}</div></div>
      <div class="detail-kv"><div class="text-muted">Exit</div><div class="font-semibold mt-0-5">${t.status === 'Open' ? 'Aktif' : esc(fmtPrice(t.exit))}</div></div>
      <div class="detail-kv"><div class="text-muted">Stop Loss</div><div class="font-semibold mt-0-5">${esc(fmtPrice(t.sl))}</div></div>
      <div class="detail-kv"><div class="text-muted">Take Profit</div><div class="font-semibold mt-0-5">${esc(fmtPrice(t.tp))}</div></div>
    </div>

    <div class="grid grid-cols-3 gap-2 text-xs mt-2">
      <div class="detail-kv"><div class="text-muted">Size</div><div class="font-semibold mt-0-5 tabular">${esc(t.size)}</div></div>
      <div class="detail-kv"><div class="text-muted">Strategi</div><div class="font-semibold mt-0-5 truncate">${esc(t.strategy || '—')}</div></div>
      <div class="detail-kv"><div class="text-muted">Emosi</div><div class="font-semibold mt-0-5 truncate">${esc(t.emotion || '—')}</div></div>
    </div>

    <div class="mt-3">
      <div class="text-xs font-medium mb-1-5">Checklist Disiplin</div>
      <div class="flex flex-wrap gap-1-5">
        ${chkItems.map(([label, ok]) => `<span class="badge ${ok ? 'tint-success' : 'tint-error'}">${ok ? '✓' : '✗'} ${esc(label)}</span>`).join('')}
      </div>
    </div>

    ${t.notes ? `
      <div class="mt-3">
        <div class="text-xs font-medium mb-1">Catatan &amp; Evaluasi</div>
        <div class="sub-panel text-xs whitespace-pre-wrap leading-relaxed">${esc(t.notes)}</div>
      </div>
    ` : ''}

    ${safeChartUrl ? `
      <div class="mt-3 text-xs">
        <a href="${esc(safeChartUrl)}" target="_blank" rel="noopener noreferrer">Buka Link Chart Eksternal ↗</a>
      </div>
    ` : ''}

    ${img ? `
      <div class="image-preview-wrap detail-img mt-3">
        <img src="${img}" alt="Screenshot trade ${esc(t.symbol)}" />
      </div>
    ` : ''}
  `;

  document.getElementById('detail-footer').innerHTML = `
    <button type="button" data-action="delete-trade" data-id="${esc(t.id)}" class="btn btn-danger btn-sm">Hapus</button>
    <div class="flex items-center gap-2">
      <button type="button" data-action="duplicate-trade" data-id="${esc(t.id)}" class="btn btn-secondary btn-sm">Duplikat</button>
      <button type="button" data-action="edit-from-detail" data-id="${esc(t.id)}" class="btn btn-primary btn-sm">Edit Trade</button>
    </div>
  `;

  document.getElementById('detail-modal').classList.remove('hidden');
}

export function closeDetailModal() {
  document.getElementById('detail-modal').classList.add('hidden');
}

export function openConfirmModal({ title, message, okLabel = 'Ya, Lanjutkan', danger = true, onConfirm }) {
  document.getElementById('confirm-title').textContent = title || 'Konfirmasi';
  document.getElementById('confirm-message').textContent = message || '';
  const okBtn = document.getElementById('confirm-ok');
  okBtn.textContent = okLabel;
  okBtn.className = danger ? 'btn btn-danger btn-sm' : 'btn btn-primary btn-sm';
  uiState.pendingConfirmAction = typeof onConfirm === 'function' ? onConfirm : null;
  document.getElementById('confirm-modal').classList.remove('hidden');
}

export function closeConfirmModal() {
  uiState.pendingConfirmAction = null;
  document.getElementById('confirm-modal').classList.add('hidden');
}

export function deleteTradeWithConfirm(id, onDeleted) {
  const t = appState.trades.find(x => x.id === id);
  if (!t) return;
  openConfirmModal({
    title: 'Hapus Trade',
    message: `Yakin ingin menghapus catatan trade ${t.symbol} (${fmtDateID(t.date)})?`,
    okLabel: 'Ya, Hapus',
    danger: true,
    onConfirm: async () => {
      const removedPath = t.imagePath || '';
      appState.trades = appState.trades.filter(x => x.id !== id);
      await deleteScreenshot(id);
      persist();
      closeDetailModal();
      onDeleted();
      toast(`Trade ${t.symbol} dihapus.`, 'warning');
      if (isCloudLoggedIn()) {
        deleteCloudTrade(id, removedPath);
      }
    }
  });
}

export function duplicateTrade(id, onDone) {
  const t = appState.trades.find(x => x.id === id);
  if (!t) return;
  const copy = { ...t, id: uid(), date: todayISO(), imagePath: '', hasImage: false };
  appState.trades.push(copy);
  persist();
  closeDetailModal();
  onDone();
  toast(`Trade ${t.symbol} diduplikat ke hari ini.`);
  if (isCloudLoggedIn()) {
    pushTrade(copy, null, '');
  }
}
