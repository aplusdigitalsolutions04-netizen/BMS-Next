'use client'

import { useSyncExternalStore } from 'react';

// Personal display preferences, stored per browser (localStorage). They only change how the app
// looks and feels; nothing here touches data. "Sidebar pinned" and dark mode live in the app state.
export type Density = 'comfortable' | 'compact';
export type TextSize = 'small' | 'default' | 'large';
export interface Preferences { motion: boolean; density: Density; textSize: TextSize; }

export const DEFAULT_PREFERENCES: Preferences = { motion: true, density: 'comfortable', textSize: 'default' };
const KEY = 'uiPreferences';
const EVT = 'ui-preferences-change';

let cache: Preferences = DEFAULT_PREFERENCES;
let cacheRaw: string | null = null;

function read(): Preferences {
  let raw: string | null = null;
  try { raw = localStorage.getItem(KEY); } catch { /* private mode */ }
  if (raw === cacheRaw) return cache;           // keep the same object so useSyncExternalStore stays stable
  cacheRaw = raw;
  try { cache = { ...DEFAULT_PREFERENCES, ...(raw ? JSON.parse(raw) : {}) }; } catch { cache = DEFAULT_PREFERENCES; }
  return cache;
}
function subscribe(cb: () => void) {
  window.addEventListener(EVT, cb);
  window.addEventListener('storage', cb);
  return () => { window.removeEventListener(EVT, cb); window.removeEventListener('storage', cb); };
}

export function usePreferences(): Preferences {
  return useSyncExternalStore(subscribe, read, () => DEFAULT_PREFERENCES);
}

export function setPreferences(patch: Partial<Preferences>) {
  const next = { ...read(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* still applies for this tab */ }
  window.dispatchEvent(new Event(EVT));
}

export function resetPreferences() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  window.dispatchEvent(new Event(EVT));
}

// Mirrors the preferences onto <html> so plain CSS can react to them.
export function applyPreferences(p: Preferences) {
  const c = document.documentElement.classList;
  c.toggle('motion-off', !p.motion);
  c.toggle('ui-compact', p.density === 'compact');
  c.toggle('ui-text-small', p.textSize === 'small');
  c.toggle('ui-text-large', p.textSize === 'large');
}
