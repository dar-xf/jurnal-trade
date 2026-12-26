import { loadPersistedState, savePersistedState } from './storage.js';
import { toast } from './ui/toast.js';

export const appState = loadPersistedState();

export const uiState = {
  activeTab: 'overview',
  overviewPeriod: 'all',
  calYear: new Date().getFullYear(),
  calMonth: new Date().getMonth(),
  selectedCalDate: null,
  formDirection: 'Long',
  formStatus: 'Closed',
  formImageData: '',
  lastCalc: null,
  equityPointsCache: [],
  pendingConfirmAction: null,
  currentExportFormat: 'csv'
};

export function persist(silent = false) {
  const ok = savePersistedState(appState);
  if (!ok && !silent) {
    toast('Penyimpanan lokal tidak tersedia atau penuh. Data tetap aktif selama tab terbuka.', 'warning');
  }
  return ok;
}
