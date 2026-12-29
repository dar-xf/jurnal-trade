import {
  DEFAULT_STRATEGIES,
  getDefaultSettings
} from './constants.js';
import {
  SCREENSHOT_BUCKET,
  SUPABASE_CDN_URLS,
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL
} from './config.js';
import { appState, persist } from './state.js';
import {
  clearAllScreenshots,
  getScreenshot,
  setScreenshot
} from './storage.js';
import { sanitizeUrl } from './utils.js';

let clientPromise = null;
let supabaseClient = null;
let currentUser = null;
let syncState = 'local'; // 'local' | 'syncing' | 'synced' | 'offline' | 'error'
let lastSyncedAt = null;
let lastSyncError = '';
let statusListener = null;

export function setSyncStatusListener(fn) {
  statusListener = typeof fn === 'function' ? fn : null;
}

function emitStatus() {
  if (statusListener) {
    statusListener({
      state: syncState,
      user: currentUser,
      lastSyncedAt,
      error: lastSyncError
    });
  }
}

function setStatus(next, errorMsg = '') {
  syncState = next;
  lastSyncError = errorMsg;
  if (next === 'synced') lastSyncedAt = new Date();
  emitStatus();
}

export function getSyncStatus() {
  return {
    state: syncState,
    user: currentUser,
    lastSyncedAt,
    error: lastSyncError
  };
}

export function isCloudLoggedIn() {
  return !!currentUser;
}

export async function getClient() {
  if (supabaseClient) return supabaseClient;
  if (clientPromise) return clientPromise;

  clientPromise = (async () => {
    let lastErr = null;
    for (const url of SUPABASE_CDN_URLS) {
      try {
        const mod = await import(url);
        if (typeof mod.createClient === 'function') {
          supabaseClient = mod.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
            auth: {
              persistSession: true,
              autoRefreshToken: true,
              detectSessionInUrl: true
            }
          });
          return supabaseClient;
        }
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('Gagal memuat SDK Supabase dari CDN.');
  })().catch(err => {
    clientPromise = null;
    throw err;
  });

  return clientPromise;
}

// ---- Mappers ----
function settingsToRow(userId, s) {
  return {
    user_id: userId,
    account_name: String(s.accountName || 'Akun Trading Utama'),
    currency: s.currency === 'IDR' ? 'IDR' : 'USD',
    initial_balance: Number(s.initialBalance) || 0,
    max_daily_loss: Number(s.maxDailyLoss) || 0,
    max_risk_pct: Number(s.maxRiskPct) || 0,
    strategies: Array.isArray(s.strategies) && s.strategies.length > 0
      ? s.strategies
      : [...DEFAULT_STRATEGIES]
  };
}

function rowToSettings(row) {
  const def = getDefaultSettings();
  return {
    ...def,
    accountName: row.account_name || def.accountName,
    currency: row.currency === 'IDR' ? 'IDR' : 'USD',
    initialBalance: Number(row.initial_balance) ?? 0,
    maxDailyLoss: Number(row.max_daily_loss) ?? 0,
    maxRiskPct: Number(row.max_risk_pct) ?? 0,
    strategies: Array.isArray(row.strategies) && row.strategies.length > 0
      ? row.strategies
      : [...DEFAULT_STRATEGIES]
  };
}

function tradeToRow(userId, t, imagePath = '') {
  const chk = t.checklist || {};
  return {
    user_id: userId,
    id: String(t.id),
    date: t.date || new Date().toISOString().slice(0, 10),
    time: String(t.time || ''),
    symbol: String(t.symbol || '').toUpperCase(),
    market: String(t.market || 'Forex'),
    direction: t.direction === 'Short' ? 'Short' : 'Long',
    status: t.status === 'Open' ? 'Open' : 'Closed',
    entry: Number(t.entry) || 0,
    exit: t.status === 'Open' || t.exit === null || t.exit === undefined || t.exit === ''
      ? null
      : Number(t.exit),
    sl: t.sl === null || t.sl === undefined || t.sl === '' ? null : Number(t.sl),
    tp: t.tp === null || t.tp === undefined || t.tp === '' ? null : Number(t.tp),
    size: Number(t.size) || 0,
    fees: Number(t.fees) || 0,
    pnl: t.status === 'Open' ? 0 : (Number(t.pnl) || 0),
    strategy: String(t.strategy || 'Lainnya'),
    emotion: String(t.emotion || 'Tenang'),
    checklist: {
      plan: chk.plan !== false,
      sl: chk.sl !== false,
      risk: chk.risk !== false,
      nofomo: chk.nofomo !== false
    },
    notes: String(t.notes || ''),
    chart_url: sanitizeUrl(t.chartUrl),
    image_path: imagePath || String(t.imagePath || '')
  };
}

function rowToTrade(row) {
  const chk = row.checklist || {};
  const imagePath = String(row.image_path || '');
  return {
    id: String(row.id),
    date: String(row.date || ''),
    time: String(row.time || ''),
    symbol: String(row.symbol || '').toUpperCase(),
    market: String(row.market || 'Forex'),
    direction: row.direction === 'Short' ? 'Short' : 'Long',
    status: row.status === 'Open' ? 'Open' : 'Closed',
    entry: Number(row.entry) || 0,
    exit: row.exit === null || row.exit === undefined ? null : Number(row.exit),
    sl: row.sl === null || row.sl === undefined ? null : Number(row.sl),
    tp: row.tp === null || row.tp === undefined ? null : Number(row.tp),
    size: Number(row.size) || 0,
    fees: Number(row.fees) || 0,
    pnl: Number(row.pnl) || 0,
    strategy: String(row.strategy || 'Lainnya'),
    emotion: String(row.emotion || 'Tenang'),
    checklist: {
      plan: chk.plan !== false,
      sl: chk.sl !== false,
      risk: chk.risk !== false,
      nofomo: chk.nofomo !== false
    },
    notes: String(row.notes || ''),
    chartUrl: sanitizeUrl(row.chart_url),
    imagePath,
    hasImage: !!imagePath
  };
}

// ---- Image conversion helpers ----
function dataUrlToBlob(dataUrl) {
  const parts = dataUrl.split(',');
  const mimeMatch = parts[0].match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(parts[1] || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Gagal membaca gambar'));
    reader.readAsDataURL(blob);
  });
}

async function uploadScreenshot(userId, tradeId, dataUrl) {
  const sb = await getClient();
  const blob = dataUrlToBlob(dataUrl);
  const ext = blob.type === 'image/png' ? 'png' : (blob.type === 'image/webp' ? 'webp' : 'jpg');
  const path = `${userId}/${tradeId}.${ext}`;
  const { error } = await sb.storage
    .from(SCREENSHOT_BUCKET)
    .upload(path, blob, { contentType: blob.type, upsert: true });
  if (error) throw error;
  return path;
}

async function removeStoragePaths(paths) {
  const valid = paths.filter(Boolean);
  if (!valid.length) return;
  const sb = await getClient();
  const { error } = await sb.storage.from(SCREENSHOT_BUCKET).remove(valid);
  if (error) throw error;
}

async function ensureScreenshotCached(tradeId, imagePath) {
  if (!imagePath) return;
  if (getScreenshot(tradeId)) return;
  const sb = await getClient();
  const { data, error } = await sb.storage.from(SCREENSHOT_BUCKET).download(imagePath);
  if (error || !data) return;
  const dataUrl = await blobToDataUrl(data);
  if (dataUrl) {
    await setScreenshot(tradeId, dataUrl);
  }
}

// ---- Auth & Session Init ----
export async function initCloudSession(onSessionChange) {
  if (!navigator.onLine) {
    setStatus('offline');
    return null;
  }

  try {
    const sb = await getClient();
    const { data, error } = await sb.auth.getSession();
    if (error) throw error;
    currentUser = data?.session?.user || null;
    setStatus(currentUser ? 'synced' : 'local');

    sb.auth.onAuthStateChange((event, session) => {
      const nextUser = session?.user || null;
      const changed = (nextUser?.id || null) !== (currentUser?.id || null);
      currentUser = nextUser;
      setStatus(currentUser ? syncState : 'local');
      if (event === 'SIGNED_OUT') {
        lastSyncedAt = null;
        setStatus('local');
      }
      if (changed && typeof onSessionChange === 'function') {
        onSessionChange(currentUser, event);
      }
    });

    return currentUser;
  } catch (err) {
    setStatus('offline', err?.message || 'Tidak bisa terhubung ke server');
    return null;
  }
}

export async function signInCloud(email, password) {
  const sb = await getClient();
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw error;
  currentUser = data.user;
  setStatus('syncing');
  return data.user;
}

export async function signUpCloud(email, password) {
  const sb = await getClient();
  const { data, error } = await sb.auth.signUp({ email, password });
  if (error) throw error;
  if (data.session?.user) {
    currentUser = data.session.user;
    setStatus('syncing');
  }
  return data;
}

export async function signOutCloud() {
  const sb = await getClient();
  const { error } = await sb.auth.signOut();
  if (error) throw error;
  currentUser = null;
  lastSyncedAt = null;
  setStatus('local');
}

// ---- Cloud Sync Operations ----
function handleCloudError(err) {
  const msg = err?.message || 'Gagal sinkronisasi';
  if (!navigator.onLine) setStatus('offline', msg);
  else setStatus('error', msg);
}

export async function pullFromCloud() {
  if (!currentUser) return { settingsFound: false, tradesCount: 0, skipped: true };
  if (!navigator.onLine) {
    setStatus('offline');
    return { settingsFound: false, tradesCount: 0, offline: true };
  }

  setStatus('syncing');
  try {
    const sb = await getClient();
    const [settingsRes, tradesRes] = await Promise.all([
      sb.from('user_settings').select('*').eq('user_id', currentUser.id).maybeSingle(),
      sb.from('trades').select('*').eq('user_id', currentUser.id).order('date', { ascending: false })
    ]);

    if (settingsRes.error) throw settingsRes.error;
    if (tradesRes.error) throw tradesRes.error;

    const settingsFound = !!settingsRes.data;
    const cloudTrades = (tradesRes.data || []).map(rowToTrade);

    if (!settingsFound && cloudTrades.length === 0) {
      setStatus('synced');
      return { settingsFound: false, tradesCount: 0 };
    }

    if (settingsFound) {
      appState.settings = rowToSettings(settingsRes.data);
    }
    appState.trades = cloudTrades;
    appState.isDemo = false;
    persist(true);

    // Download missing screenshots in parallel (best-effort)
    const imgTasks = cloudTrades
      .filter(t => t.imagePath && !getScreenshot(t.id))
      .map(t => ensureScreenshotCached(t.id, t.imagePath).catch(() => {}));
    if (imgTasks.length > 0) {
      await Promise.allSettled(imgTasks);
    }

    setStatus('synced');
    return { settingsFound, tradesCount: cloudTrades.length };
  } catch (err) {
    handleCloudError(err);
    throw err;
  }
}

export async function pushSettings() {
  if (!currentUser) return false;
  if (!navigator.onLine) {
    setStatus('offline');
    return false;
  }
  setStatus('syncing');
  try {
    const sb = await getClient();
    const { error } = await sb
      .from('user_settings')
      .upsert(settingsToRow(currentUser.id, appState.settings), { onConflict: 'user_id' });
    if (error) throw error;
    setStatus('synced');
    return true;
  } catch (err) {
    handleCloudError(err);
    return false;
  }
}

export async function pushTrade(trade, imageData = null, prevImagePath = '') {
  if (!currentUser || !trade) return false;
  if (!navigator.onLine) {
    setStatus('offline');
    return false;
  }
  setStatus('syncing');
  try {
    const sb = await getClient();
    let imagePath = prevImagePath || trade.imagePath || '';

    if (imageData && imageData.startsWith('data:image/')) {
      imagePath = await uploadScreenshot(currentUser.id, trade.id, imageData);
      if (prevImagePath && prevImagePath !== imagePath) {
        await removeStoragePaths([prevImagePath]).catch(() => {});
      }
      trade.imagePath = imagePath;
      trade.hasImage = true;
      persist(true);
    } else if (!trade.hasImage && imagePath) {
      await removeStoragePaths([imagePath]).catch(() => {});
      imagePath = '';
      trade.imagePath = '';
      persist(true);
    }

    const { error } = await sb
      .from('trades')
      .upsert(tradeToRow(currentUser.id, trade, imagePath), { onConflict: 'user_id,id' });
    if (error) throw error;

    setStatus('synced');
    return true;
  } catch (err) {
    handleCloudError(err);
    return false;
  }
}

export async function deleteCloudTrade(tradeId, imagePath = '') {
  if (!currentUser || !tradeId) return false;
  if (!navigator.onLine) {
    setStatus('offline');
    return false;
  }
  setStatus('syncing');
  try {
    const sb = await getClient();
    const { error } = await sb
      .from('trades')
      .delete()
      .eq('user_id', currentUser.id)
      .eq('id', tradeId);
    if (error) throw error;

    if (imagePath) {
      await removeStoragePaths([imagePath]).catch(() => {});
    }
    setStatus('synced');
    return true;
  } catch (err) {
    handleCloudError(err);
    return false;
  }
}

export async function pushAllLocalToCloud() {
  if (!currentUser) throw new Error('Belum login ke akun cloud.');
  if (!navigator.onLine) throw new Error('Tidak ada koneksi internet.');

  setStatus('syncing');
  try {
    const sb = await getClient();
    const { error: settingsErr } = await sb
      .from('user_settings')
      .upsert(settingsToRow(currentUser.id, appState.settings), { onConflict: 'user_id' });
    if (settingsErr) throw settingsErr;

    const rows = [];
    for (const t of appState.trades) {
      let imagePath = t.imagePath || '';
      const img = getScreenshot(t.id);
      if (img && img.startsWith('data:image/')) {
        imagePath = await uploadScreenshot(currentUser.id, t.id, img);
        t.imagePath = imagePath;
        t.hasImage = true;
      }
      rows.push(tradeToRow(currentUser.id, t, imagePath));
    }

    if (rows.length > 0) {
      const { error: tradesErr } = await sb
        .from('trades')
        .upsert(rows, { onConflict: 'user_id,id' });
      if (tradesErr) throw tradesErr;
    }

    persist(true);
    setStatus('synced');
    return rows.length;
  } catch (err) {
    handleCloudError(err);
    throw err;
  }
}

export async function replaceCloudState({ pushCurrentTrades = true, pushCurrentSettings = true } = {}) {
  if (!currentUser) return false;
  if (!navigator.onLine) {
    setStatus('offline');
    return false;
  }

  setStatus('syncing');
  try {
    const sb = await getClient();

    // Remove existing screenshots listed in cloud first
    const { data: existingRows, error: listErr } = await sb
      .from('trades')
      .select('id,image_path')
      .eq('user_id', currentUser.id);
    if (listErr) throw listErr;

    const oldPaths = (existingRows || []).map(r => r.image_path).filter(Boolean);
    const keepPaths = new Set();

    if (pushCurrentSettings) {
      const { error: settingsErr } = await sb
        .from('user_settings')
        .upsert(settingsToRow(currentUser.id, appState.settings), { onConflict: 'user_id' });
      if (settingsErr) throw settingsErr;
    }

    const { error: delErr } = await sb
      .from('trades')
      .delete()
      .eq('user_id', currentUser.id);
    if (delErr) throw delErr;

    if (pushCurrentTrades && appState.trades.length > 0) {
      const rows = [];
      for (const t of appState.trades) {
        let imagePath = '';
        const img = getScreenshot(t.id);
        if (img && img.startsWith('data:image/')) {
          imagePath = await uploadScreenshot(currentUser.id, t.id, img);
          t.imagePath = imagePath;
          t.hasImage = true;
          keepPaths.add(imagePath);
        }
        rows.push(tradeToRow(currentUser.id, t, imagePath));
      }
      const { error: insErr } = await sb
        .from('trades')
        .upsert(rows, { onConflict: 'user_id,id' });
      if (insErr) throw insErr;
      persist(true);
    }

    const unusedPaths = oldPaths.filter(p => !keepPaths.has(p));
    if (unusedPaths.length > 0) {
      await removeStoragePaths(unusedPaths).catch(() => {});
    }

    setStatus('synced');
    return true;
  } catch (err) {
    handleCloudError(err);
    return false;
  }
}

export async function clearLocalAfterReset() {
  await clearAllScreenshots();
}
