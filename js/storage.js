import {
  DEFAULT_STRATEGIES,
  IDB_NAME,
  IDB_STORE,
  STORAGE_KEY,
  THEME_KEY,
  getDefaultSettings
} from './constants.js';
import { buildSampleTrades } from './sampleData.js';

// In-memory cache of trade screenshots (synced to IndexedDB so localStorage stays tiny)
const mediaCache = new Map();
let dbPromise = null;

function openMediaDB() {
  if (dbPromise) return dbPromise;
  if (!('indexedDB' in window)) return Promise.resolve(null);

  dbPromise = new Promise(resolve => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

export async function hydrateMediaCache() {
  const db = await openMediaDB();
  if (!db) return;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          mediaCache.set(String(cursor.key), cursor.value);
          cursor.continue();
        } else {
          resolve();
        }
      };
      req.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function getScreenshot(tradeId) {
  return mediaCache.get(tradeId) || '';
}

export async function setScreenshot(tradeId, dataUrl) {
  if (!tradeId) return;
  if (!dataUrl) {
    return deleteScreenshot(tradeId);
  }
  mediaCache.set(tradeId, dataUrl);
  const db = await openMediaDB();
  if (!db) return;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(dataUrl, tradeId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function deleteScreenshot(tradeId) {
  if (!tradeId) return;
  mediaCache.delete(tradeId);
  const db = await openMediaDB();
  if (!db) return;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(tradeId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function clearAllScreenshots() {
  mediaCache.clear();
  const db = await openMediaDB();
  if (!db) return;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function loadPersistedState() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.trades) && parsed.settings) {
        parsed.settings = { ...getDefaultSettings(), ...parsed.settings };
        if (!Array.isArray(parsed.settings.strategies) || parsed.settings.strategies.length === 0) {
          parsed.settings.strategies = [...DEFAULT_STRATEGIES];
        }

        // Migrate any legacy inline imageData from localStorage into IndexedDB
        let migrated = false;
        parsed.trades = parsed.trades.map(t => {
          if (t && t.imageData) {
            migrated = true;
            setScreenshot(t.id, t.imageData);
            const { imageData, ...rest } = t;
            return { ...rest, hasImage: true };
          }
          return t;
        });

        if (migrated) {
          savePersistedState(parsed);
        }
        return parsed;
      }
    }
  } catch {
    /* ignore corrupt or blocked storage */
  }

  const fresh = {
    settings: getDefaultSettings(),
    trades: buildSampleTrades(),
    isDemo: true
  };
  savePersistedState(fresh);
  return fresh;
}

export function savePersistedState(state) {
  try {
    // Never write raw base64 imageData into localStorage
    const clean = {
      settings: state.settings,
      isDemo: !!state.isDemo,
      trades: state.trades.map(t => {
        const { imageData, ...rest } = t;
        return rest;
      })
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
    return true;
  } catch {
    return false;
  }
}

export function loadTheme() {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    /* ignore */
  }
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches
    ? 'light'
    : 'dark';
}

export function saveTheme(theme) {
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* ignore */
  }
}
