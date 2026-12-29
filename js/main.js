import {
  getSyncStatus,
  initCloudSession,
  isCloudLoggedIn,
  pullFromCloud,
  pushAllLocalToCloud,
  pushSettings,
  replaceCloudState,
  setSyncStatusListener,
  signInCloud,
  signOutCloud,
  signUpCloud
} from './cloud.js';
import { getDefaultSettings } from './constants.js';
import {
  closeExportModal,
  copyExportText,
  exportCSV,
  exportJSON,
  handleImportFile,
  openExportModal
} from './io.js';
import { getCurrentEquity } from './math.js';
import { buildSampleTrades } from './sampleData.js';
import { appState, persist, uiState } from './state.js';
import { clearAllScreenshots, hydrateMediaCache, loadTheme, saveTheme } from './storage.js';
import { runCalculator } from './ui/calculator.js';
import { renderCalendar, selectCalDay } from './ui/calendar.js';
import { drawEquityCurve } from './ui/equityChart.js';
import { renderHeader, renderSyncStatus, updateThemeButton } from './ui/header.js';
import { renderJournal } from './ui/journal.js';
import {
  closeConfirmModal,
  closeDetailModal,
  closeTradeModal,
  deleteTradeWithConfirm,
  duplicateTrade,
  handleTradeSubmit,
  openConfirmModal,
  openDetailModal,
  openTradeModal,
  setFormDirection,
  setFormStatus,
  updateAutoPnLPreview
} from './ui/modals.js';
import { renderOverview } from './ui/overview.js';
import { removeStrategyByIndex, renderSettings } from './ui/settings.js';
import { populateStrategySelects } from './ui/shared.js';
import { toast } from './ui/toast.js';

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  saveTheme(theme);
  updateThemeButton(theme);
  if (uiState.activeTab === 'overview') {
    requestAnimationFrame(() => drawEquityCurve());
  }
}

function switchTab(tab) {
  uiState.activeTab = tab;
  document.querySelectorAll('[data-tab-target]').forEach(btn => {
    const isActive = btn.dataset.tabTarget === tab;
    btn.classList.toggle('active', isActive);
    if (btn.getAttribute('role') === 'tab') {
      btn.setAttribute('aria-selected', String(isActive));
    }
  });
  ['overview', 'journal', 'calendar', 'calculator', 'settings'].forEach(id => {
    document.getElementById(`view-${id}`).classList.toggle('hidden', id !== tab);
  });

  window.scrollTo({ top: 0, behavior: 'auto' });

  if (tab === 'overview') {
    requestAnimationFrame(() => drawEquityCurve());
  } else if (tab === 'calendar') {
    renderCalendar();
  } else if (tab === 'calculator') {
    runCalculator();
  }
}

function renderAll() {
  populateStrategySelects();
  renderHeader();
  renderOverview();
  renderJournal();
  renderSettings();
  if (uiState.activeTab === 'calendar') renderCalendar();
  if (uiState.activeTab === 'calculator') runCalculator();
}

function setAuthNote(msg, isError = false) {
  const el = document.getElementById('cloud-auth-note');
  if (!el) return;
  if (!msg) {
    el.classList.add('hidden');
    el.textContent = '';
    return;
  }
  el.textContent = msg;
  el.style.color = isError ? 'var(--error)' : 'var(--muted)';
  el.classList.remove('hidden');
}

function setCloudButtonsBusy(busy) {
  ['btn-cloud-login', 'btn-cloud-signup', 'btn-cloud-sync-now', 'btn-cloud-push-local', 'btn-cloud-logout'].forEach(id => {
    const btn = document.getElementById(id);
    if (btn) btn.disabled = busy;
  });
}

async function handlePostLoginSync(promptIfEmpty = true) {
  try {
    const res = await pullFromCloud();
    if (res.offline) {
      toast('Sedang offline — memakai data lokal.', 'warning');
      return;
    }
    if (res.settingsFound || res.tradesCount > 0) {
      const eq = getCurrentEquity(appState.trades, appState.settings.initialBalance);
      document.getElementById('calc-balance').value = Math.round(eq);
      renderAll();
      toast(`Sinkron selesai (${res.tradesCount} trade dimuat dari cloud).`);
    } else if (promptIfEmpty && appState.trades.length > 0 && !appState.isDemo) {
      openConfirmModal({
        title: 'Upload Data Lokal ke Cloud',
        message: `Akun cloud masih kosong, sementara perangkat ini punya ${appState.trades.length} trade lokal. Upload sekarang agar bisa diakses dari HP & laptop?`,
        okLabel: 'Ya, Upload ke Cloud',
        danger: false,
        onConfirm: async () => {
          setCloudButtonsBusy(true);
          try {
            const count = await pushAllLocalToCloud();
            toast(`Berhasil upload ${count} trade & pengaturan ke cloud.`);
          } catch (err) {
            toast('Gagal upload ke cloud: ' + err.message, 'error');
          } finally {
            setCloudButtonsBusy(false);
          }
        }
      });
    }
  } catch (err) {
    toast('Gagal memuat data cloud: ' + err.message, 'error');
  }
}

function bindEvents() {
  // Header Cloud status button
  document.getElementById('btn-cloud-status').addEventListener('click', () => {
    switchTab('settings');
    document.getElementById('cloud-sync-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  // Cloud Auth & Sync actions
  document.getElementById('cloud-auth-form').addEventListener('submit', async e => {
    e.preventDefault();
    const email = document.getElementById('cloud-email').value.trim();
    const password = document.getElementById('cloud-password').value;
    if (!email || !password) {
      setAuthNote('Isi email dan password terlebih dahulu.', true);
      return;
    }
    setAuthNote('');
    setCloudButtonsBusy(true);
    try {
      await signInCloud(email, password);
      document.getElementById('cloud-password').value = '';
      toast('Berhasil masuk ke akun cloud.');
      await handlePostLoginSync(true);
    } catch (err) {
      setAuthNote('Gagal masuk: ' + err.message, true);
    } finally {
      setCloudButtonsBusy(false);
    }
  });

  document.getElementById('btn-cloud-signup').addEventListener('click', async () => {
    const email = document.getElementById('cloud-email').value.trim();
    const password = document.getElementById('cloud-password').value;
    if (!email || password.length < 6) {
      setAuthNote('Masukkan email valid dan password minimal 6 karakter.', true);
      return;
    }
    setAuthNote('');
    setCloudButtonsBusy(true);
    try {
      const res = await signUpCloud(email, password);
      document.getElementById('cloud-password').value = '';
      if (res.session) {
        toast('Akun berhasil dibuat & masuk.');
        await handlePostLoginSync(true);
      } else {
        setAuthNote('Pendaftaran berhasil! Cek inbox email kamu untuk konfirmasi lalu klik Masuk.', false);
        toast('Cek email untuk verifikasi akun.', 'warning');
      }
    } catch (err) {
      setAuthNote('Gagal daftar: ' + err.message, true);
    } finally {
      setCloudButtonsBusy(false);
    }
  });

  document.getElementById('btn-cloud-sync-now').addEventListener('click', async () => {
    setCloudButtonsBusy(true);
    try {
      const res = await pullFromCloud();
      if (res.offline) {
        toast('Sedang offline.', 'warning');
      } else {
        const eq = getCurrentEquity(appState.trades, appState.settings.initialBalance);
        document.getElementById('calc-balance').value = Math.round(eq);
        renderAll();
        toast(`Data terbaru ditarik dari cloud (${res.tradesCount} trade).`);
      }
    } catch (err) {
      toast('Gagal sync: ' + err.message, 'error');
    } finally {
      setCloudButtonsBusy(false);
    }
  });

  document.getElementById('btn-cloud-push-local').addEventListener('click', () => {
    openConfirmModal({
      title: 'Upload Data Lokal ke Cloud',
      message: `Upload pengaturan dan ${appState.trades.length} trade lokal saat ini ke cloud? Trade dengan ID yang sama akan diperbarui.`,
      okLabel: 'Ya, Upload',
      danger: false,
      onConfirm: async () => {
        setCloudButtonsBusy(true);
        try {
          const count = await pushAllLocalToCloud();
          toast(`Berhasil upload ${count} trade & pengaturan ke cloud.`);
        } catch (err) {
          toast('Gagal upload: ' + err.message, 'error');
        } finally {
          setCloudButtonsBusy(false);
        }
      }
    });
  });

  document.getElementById('btn-cloud-logout').addEventListener('click', async () => {
    setCloudButtonsBusy(true);
    try {
      await signOutCloud();
      toast('Keluar dari akun cloud. Mode lokal aktif.', 'warning');
    } catch (err) {
      toast('Gagal keluar: ' + err.message, 'error');
    } finally {
      setCloudButtonsBusy(false);
    }
  });

  // Theme toggle
  document.getElementById('btn-toggle-theme').addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });

  // Delegated data-action clicks
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const action = el.dataset.action;
    const id = el.dataset.id;

    switch (action) {
      case 'open-add':
        openTradeModal();
        break;
      case 'switch-tab':
        if (el.dataset.tab) switchTab(el.dataset.tab);
        break;
      case 'open-detail':
        if (id) openDetailModal(id);
        break;
      case 'edit-trade':
        e.stopPropagation();
        if (id) openTradeModal(id);
        break;
      case 'edit-from-detail':
        closeDetailModal();
        if (id) openTradeModal(id);
        break;
      case 'delete-trade':
        e.stopPropagation();
        if (id) deleteTradeWithConfirm(id, renderAll);
        break;
      case 'duplicate-trade':
        if (id) duplicateTrade(id, renderAll);
        break;
      case 'select-cal-day':
        if (el.dataset.date) selectCalDay(el.dataset.date);
        break;
      case 'remove-strategy': {
        const idx = Number(el.dataset.idx);
        if (Number.isInteger(idx)) removeStrategyByIndex(idx);
        break;
      }
    }
  });

  // Navigation tabs (top + mobile bottom nav)
  document.querySelectorAll('[data-tab-target]').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tabTarget));
  });

  // Trade modal
  document.getElementById('btn-open-add').addEventListener('click', () => openTradeModal());
  document.getElementById('modal-close').addEventListener('click', closeTradeModal);
  document.getElementById('modal-cancel').addEventListener('click', closeTradeModal);
  document.getElementById('trade-modal').addEventListener('click', e => {
    if (e.target.id === 'trade-modal') closeTradeModal();
  });

  // Detail modal
  document.getElementById('detail-close').addEventListener('click', closeDetailModal);
  document.getElementById('detail-modal').addEventListener('click', e => {
    if (e.target.id === 'detail-modal') closeDetailModal();
  });

  // Confirm modal
  document.getElementById('confirm-close').addEventListener('click', closeConfirmModal);
  document.getElementById('confirm-cancel').addEventListener('click', closeConfirmModal);
  document.getElementById('confirm-modal').addEventListener('click', e => {
    if (e.target.id === 'confirm-modal') closeConfirmModal();
  });
  document.getElementById('confirm-ok').addEventListener('click', () => {
    const fn = uiState.pendingConfirmAction;
    closeConfirmModal();
    if (fn) fn();
  });

  // Export modal
  document.getElementById('btn-copy-export').addEventListener('click', () => openExportModal('csv'));
  document.getElementById('export-close').addEventListener('click', closeExportModal);
  document.getElementById('export-close-btn').addEventListener('click', closeExportModal);
  document.getElementById('export-modal').addEventListener('click', e => {
    if (e.target.id === 'export-modal') closeExportModal();
  });
  document.getElementById('export-tab-csv').addEventListener('click', () => openExportModal('csv'));
  document.getElementById('export-tab-json').addEventListener('click', () => openExportModal('json'));
  document.getElementById('export-copy-btn').addEventListener('click', copyExportText);

  // Direction & Status segmented buttons
  document.getElementById('dir-long-btn').addEventListener('click', () => setFormDirection('Long'));
  document.getElementById('dir-short-btn').addEventListener('click', () => setFormDirection('Short'));
  document.getElementById('st-closed-btn').addEventListener('click', () => setFormStatus('Closed'));
  document.getElementById('st-open-btn').addEventListener('click', () => setFormStatus('Open'));

  // Auto PnL preview listeners
  ['f-symbol', 'f-market', 'f-entry', 'f-exit', 'f-sl', 'f-size', 'f-fees', 'f-pnl', 'f-pnl-auto'].forEach(id => {
    const el = document.getElementById(id);
    const handler = () => {
      if (id === 'f-pnl') document.getElementById('f-pnl-auto').checked = false;
      updateAutoPnLPreview();
    };
    el.addEventListener('input', handler);
    el.addEventListener('change', handler);
  });

  // Image upload with client-side compression
  document.getElementById('f-image-file').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast('Pilih file gambar yang valid (PNG/JPG/WebP).', 'warning');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 1200;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        uiState.formImageData = c.toDataURL('image/jpeg', 0.78);
        document.getElementById('f-image-preview').src = uiState.formImageData;
        document.getElementById('f-image-preview-wrap').classList.remove('hidden');
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
  document.getElementById('f-image-remove').addEventListener('click', () => {
    uiState.formImageData = '';
    document.getElementById('f-image-file').value = '';
    document.getElementById('f-image-preview-wrap').classList.add('hidden');
  });

  document.getElementById('trade-form').addEventListener('submit', e => handleTradeSubmit(e, renderAll));

  // Overview period filter
  document.querySelectorAll('#overview-period-bar .period-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      uiState.overviewPeriod = btn.dataset.period;
      renderOverview();
    });
  });

  // Equity curve hover
  const canvas = document.getElementById('equity-canvas');
  canvas.addEventListener('mousemove', e => {
    if (!uiState.equityPointsCache.length) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    let best = 0;
    let bestDist = Infinity;
    uiState.equityPointsCache.forEach((p, i) => {
      const d = Math.abs(p.x - mx);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    });
    drawEquityCurve(best);
  });
  canvas.addEventListener('mouseleave', () => drawEquityCurve(-1));

  // Journal filters
  document.getElementById('btn-toggle-filters').addEventListener('click', () => {
    document.getElementById('filters-panel').classList.toggle('open');
  });
  ['filter-search', 'filter-market', 'filter-direction', 'filter-result', 'filter-strategy', 'filter-sort'].forEach(id => {
    const el = document.getElementById(id);
    el.addEventListener('input', renderJournal);
    el.addEventListener('change', renderJournal);
  });
  document.getElementById('btn-reset-filters').addEventListener('click', () => {
    document.getElementById('filter-search').value = '';
    document.getElementById('filter-market').value = '';
    document.getElementById('filter-direction').value = '';
    document.getElementById('filter-result').value = '';
    document.getElementById('filter-strategy').value = '';
    document.getElementById('filter-sort').value = 'date-desc';
    renderJournal();
  });

  // Calendar
  document.getElementById('cal-prev').addEventListener('click', () => {
    uiState.calMonth--;
    if (uiState.calMonth < 0) {
      uiState.calMonth = 11;
      uiState.calYear--;
    }
    renderCalendar();
  });
  document.getElementById('cal-next').addEventListener('click', () => {
    uiState.calMonth++;
    if (uiState.calMonth > 11) {
      uiState.calMonth = 0;
      uiState.calYear++;
    }
    renderCalendar();
  });
  document.getElementById('cal-today').addEventListener('click', () => {
    const now = new Date();
    uiState.calYear = now.getFullYear();
    uiState.calMonth = now.getMonth();
    renderCalendar();
  });
  document.getElementById('cal-day-add').addEventListener('click', () => {
    openTradeModal(null, uiState.selectedCalDate ? { date: uiState.selectedCalDate } : null);
  });
  document.getElementById('cal-day-close').addEventListener('click', () => {
    uiState.selectedCalDate = null;
    renderCalendar();
  });

  // Risk calculator
  const initEq = getCurrentEquity(appState.trades, appState.settings.initialBalance);
  document.getElementById('calc-balance').value = Math.round(initEq);
  ['calc-balance', 'calc-risk-pct', 'calc-market', 'calc-symbol', 'calc-entry', 'calc-sl', 'calc-tp'].forEach(id => {
    const el = document.getElementById(id);
    el.addEventListener('input', runCalculator);
    el.addEventListener('change', runCalculator);
  });
  document.getElementById('calc-sync-equity').addEventListener('click', () => {
    const eq = getCurrentEquity(appState.trades, appState.settings.initialBalance);
    document.getElementById('calc-balance').value = Math.round(eq * 100) / 100;
    runCalculator();
  });
  document.querySelectorAll('#calc-preset-risk button').forEach(btn => {
    btn.addEventListener('click', () => {
      document.getElementById('calc-risk-pct').value = btn.dataset.risk;
      runCalculator();
    });
  });
  document.getElementById('calc-to-trade').addEventListener('click', () => {
    runCalculator();
    openTradeModal(null, uiState.lastCalc || null);
  });

  // Settings
  document.getElementById('btn-save-settings').addEventListener('click', () => {
    appState.settings.accountName = document.getElementById('set-name').value.trim() || 'Akun Trading';
    appState.settings.currency = document.getElementById('set-currency').value;
    appState.settings.initialBalance = Number(document.getElementById('set-initial').value) || 0;
    appState.settings.maxDailyLoss = Number(document.getElementById('set-daily-loss').value) || 0;
    const rawMaxRisk = document.getElementById('set-max-risk').value.trim();
    appState.settings.maxRiskPct = rawMaxRisk === '' ? 0 : Math.max(0, Number(rawMaxRisk) || 0);
    persist();
    renderAll();
    toast('Pengaturan disimpan.');
    if (isCloudLoggedIn()) pushSettings();
  });

  document.getElementById('btn-add-strategy').addEventListener('click', () => {
    const inp = document.getElementById('new-strategy-input');
    const val = inp.value.trim();
    if (!val) {
      toast('Masukkan nama strategi terlebih dahulu.', 'warning');
      inp.focus();
      return;
    }
    if (appState.settings.strategies.some(s => s.toLowerCase() === val.toLowerCase())) {
      toast('Strategi sudah ada.', 'warning');
      return;
    }
    appState.settings.strategies.push(val);
    inp.value = '';
    persist();
    renderSettings();
    populateStrategySelects();
    toast(`Strategi "${val}" ditambahkan.`);
    if (isCloudLoggedIn()) pushSettings();
  });
  document.getElementById('new-strategy-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      document.getElementById('btn-add-strategy').click();
    }
  });

  // Import / Export / Sample / Clear / Reset
  document.getElementById('btn-export-csv').addEventListener('click', () => exportCSV(openExportModal));
  document.getElementById('btn-export-csv-top').addEventListener('click', () => exportCSV(openExportModal));
  document.getElementById('btn-export-json').addEventListener('click', () => exportJSON(openExportModal));
  document.getElementById('input-import-file').addEventListener('change', e => handleImportFile(e, renderAll));

  document.getElementById('btn-load-sample').addEventListener('click', () => {
    openConfirmModal({
      title: 'Muat Data Contoh',
      message: 'Data trade saat ini akan diganti dengan data contoh simulasi. Lanjutkan?',
      okLabel: 'Ya, Muat Contoh',
      danger: false,
      onConfirm: async () => {
        await clearAllScreenshots();
        appState.trades = buildSampleTrades();
        appState.isDemo = true;
        persist();
        renderAll();
        toast('Data contoh dimuat.');
        if (isCloudLoggedIn()) {
          replaceCloudState({ pushCurrentTrades: true, pushCurrentSettings: false });
        }
      }
    });
  });

  document.getElementById('btn-clear-demo').addEventListener('click', () => {
    openConfirmModal({
      title: 'Mulai dari Kosong',
      message: 'Hapus semua data contoh simulasi dan mulai jurnal trading dari kosong?',
      okLabel: 'Ya, Kosongkan',
      danger: true,
      onConfirm: async () => {
        await clearAllScreenshots();
        appState.trades = [];
        appState.isDemo = false;
        persist();
        renderAll();
        toast('Jurnal siap diisi trade pertamamu!');
        if (isCloudLoggedIn()) {
          replaceCloudState({ pushCurrentTrades: false, pushCurrentSettings: false });
        }
      }
    });
  });

  document.getElementById('btn-reset-zero').addEventListener('click', () => {
    openConfirmModal({
      title: 'Reset Saldo & Semua Angka ke 0',
      message: 'Semua catatan trade, screenshot, modal awal, batas rugi harian, batas risiko, dan nilai kalkulator akan dikosongkan ke 0. Nama akun, mata uang, dan daftar strategi tetap disimpan. Lanjutkan?',
      okLabel: 'Ya, Reset ke 0',
      danger: true,
      onConfirm: async () => {
        await clearAllScreenshots();
        appState.trades = [];
        appState.isDemo = false;
        appState.settings.initialBalance = 0;
        appState.settings.maxDailyLoss = 0;
        appState.settings.maxRiskPct = 0;
        uiState.selectedCalDate = null;
        uiState.lastCalc = null;
        ['calc-balance', 'calc-risk-pct', 'calc-entry', 'calc-sl', 'calc-tp'].forEach(id => {
          document.getElementById(id).value = 0;
        });
        persist();
        renderAll();
        runCalculator();
        toast('Saldo & semua angka berhasil direset ke 0.', 'warning');
        if (isCloudLoggedIn()) {
          replaceCloudState({ pushCurrentTrades: false, pushCurrentSettings: true });
        }
      }
    });
  });

  document.getElementById('btn-reset-all').addEventListener('click', () => {
    openConfirmModal({
      title: 'Hapus Semua Data',
      message: 'Yakin hapus SEMUA trade dan reset pengaturan ke awal (default)? Tindakan ini tidak bisa dibatalkan.',
      okLabel: 'Ya, Reset Semua',
      danger: true,
      onConfirm: async () => {
        await clearAllScreenshots();
        appState.settings = getDefaultSettings();
        appState.trades = [];
        appState.isDemo = false;
        uiState.selectedCalDate = null;
        uiState.lastCalc = null;
        document.getElementById('calc-balance').value = Math.round(appState.settings.initialBalance);
        persist();
        renderAll();
        runCalculator();
        toast('Semua data direset ke pengaturan awal.', 'warning');
        if (isCloudLoggedIn()) {
          replaceCloudState({ pushCurrentTrades: false, pushCurrentSettings: true });
        }
      }
    });
  });

  // Keyboard Escape, Window Resize & Online/Offline
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      closeConfirmModal();
      closeExportModal();
      closeTradeModal();
      closeDetailModal();
    }
  });
  window.addEventListener('resize', () => {
    if (uiState.activeTab === 'overview') drawEquityCurve();
  });
  window.addEventListener('offline', () => {
    renderSyncStatus({ ...getSyncStatus(), state: 'offline' });
  });
  window.addEventListener('online', () => {
    if (isCloudLoggedIn()) handlePostLoginSync(false);
    else renderSyncStatus({ ...getSyncStatus(), state: 'local' });
  });
}

async function init() {
  const theme = loadTheme();
  document.documentElement.setAttribute('data-theme', theme);
  updateThemeButton(theme);
  setSyncStatusListener(renderSyncStatus);
  renderSyncStatus(getSyncStatus());
  bindEvents();
  renderAll();
  await hydrateMediaCache();

  const user = await initCloudSession(nextUser => {
    if (nextUser) handlePostLoginSync(false);
  });
  if (user) {
    await handlePostLoginSync(false);
  }
}

init();
