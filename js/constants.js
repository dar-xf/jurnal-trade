export const STORAGE_KEY = 'jurnaltrade_v1_state';
export const THEME_KEY = 'jurnaltrade_theme';
export const IDB_NAME = 'jurnaltrade_media_v1';
export const IDB_STORE = 'screenshots';

export const DEFAULT_STRATEGIES = [
  'Breakout',
  'Pullback Trend',
  'Support & Resistance',
  'Supply & Demand',
  'ICT / SMC',
  'Scalping Momentum',
  'Swing Reversal'
];

export const EMOTIONS = [
  'Tenang',
  'Percaya Diri',
  'FOMO',
  'Takut',
  'Serakah',
  'Balas Dendam'
];

export const NEGATIVE_EMOTIONS = ['FOMO', 'Balas Dendam', 'Serakah', 'Takut'];

export const DAY_NAMES_ID = [
  'Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'
];

export const MONTH_NAMES_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

export function getDefaultSettings() {
  return {
    accountName: 'Akun Trading Utama',
    currency: 'USD',
    initialBalance: 5000,
    maxDailyLoss: 200,
    maxRiskPct: 2,
    strategies: [...DEFAULT_STRATEGIES]
  };
}
