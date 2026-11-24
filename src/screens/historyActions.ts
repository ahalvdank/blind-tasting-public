import type { AppStore } from '../app/store';

export function downloadHistory(store: AppStore) {
  const blob = new Blob([store.exportHistory()], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'blind-tasting-history.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function confirmResetHistory(store: AppStore) {
  if (window.confirm('Reset all tasting history on this device?')) store.resetHistory();
}
