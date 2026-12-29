import { isCloudLoggedIn, pushSettings } from '../cloud.js';
import { appState, persist } from '../state.js';
import { esc } from '../utils.js';
import { populateStrategySelects } from './shared.js';
import { toast } from './toast.js';

export function renderSettings() {
  document.getElementById('set-name').value = appState.settings.accountName || '';
  document.getElementById('set-currency').value = appState.settings.currency || 'USD';
  document.getElementById('set-initial').value = appState.settings.initialBalance ?? 5000;
  document.getElementById('set-daily-loss').value = appState.settings.maxDailyLoss ?? 0;
  document.getElementById('set-max-risk').value = appState.settings.maxRiskPct ?? 2;

  document.getElementById('strategies-list').innerHTML = appState.settings.strategies.map((s, idx) => `
    <span class="strategy-chip">
      <span>${esc(s)}</span>
      <button type="button" data-action="remove-strategy" data-idx="${idx}" aria-label="Hapus ${esc(s)}">×</button>
    </span>
  `).join('');
}

export function removeStrategyByIndex(idx) {
  if (appState.settings.strategies.length <= 1) {
    toast('Sisakan minimal 1 strategi.', 'warning');
    return;
  }
  const removed = appState.settings.strategies[idx];
  if (removed === undefined) return;
  appState.settings.strategies.splice(idx, 1);
  persist();
  renderSettings();
  populateStrategySelects();
  toast(`Strategi "${removed}" dihapus.`);
  if (isCloudLoggedIn()) {
    pushSettings();
  }
}
