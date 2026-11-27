import { profile } from './store.js';
import { native } from './bridge.js';

export function applyTheme() {
  let t = profile().theme || 'dark';
  if (t === 'auto') t = window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  document.documentElement.dataset.theme = t;
  const bg = t === 'light' ? '#F5F1E8' : '#07130F';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', bg);
  native.setBars(bg, t !== 'light');
}
