'use client'

import { useSyncExternalStore } from 'react';

// "glass" = light glassmorphism (purple and white), "flat" = the plain stone look.
// Stored per browser; the header button flips it. It only changes styling.
export type UiTheme = 'glass' | 'flat';
const KEY = 'uiTheme';
const EVT = 'ui-theme-change';

function read(): UiTheme {
  try { return localStorage.getItem(KEY) === 'flat' ? 'flat' : 'glass'; } catch { return 'glass'; }
}
function subscribe(cb: () => void) {
  window.addEventListener(EVT, cb);
  window.addEventListener('storage', cb);
  return () => { window.removeEventListener(EVT, cb); window.removeEventListener('storage', cb); };
}

export function useUiTheme(): UiTheme {
  return useSyncExternalStore(subscribe, read, () => 'glass' as UiTheme);
}

export function setUiTheme(t: UiTheme) {
  try { localStorage.setItem(KEY, t); } catch { /* private mode: still apply for this tab */ }
  window.dispatchEvent(new Event(EVT));
}
