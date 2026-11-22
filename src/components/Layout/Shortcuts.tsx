'use client'

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { useApp } from '../../store/AppContext';
import { hasTabAccess } from '../../utils/permissions';
import { NAV_START_EVENT } from './RouteProgress';

// "g" then a letter jumps to a page; "?" lists them. Typing in a field never triggers these,
// and a page is only opened if the user already has access to that tab.
const JUMPS: { key: string; view: string; label: string }[] = [
  { key: 'd', view: 'dashboard', label: 'Dashboard' },
  { key: 'f', view: 'firms', label: 'Firm Management' },
  { key: 'c', view: 'documents', label: 'Documents' },
  { key: 'b', view: 'bids', label: 'AI Analyser' },
  { key: 's', view: 'saved-bids', label: 'Saved Bids' },
  { key: 't', view: 'templates', label: 'Bid Templates' },
  { key: 'e', view: 'expiry', label: 'Expiry Alerts' },
  { key: 'i', view: 'courier', label: 'India Post courier' },
  { key: 'a', view: 'approvals', label: 'Document Approvals' },
  { key: 'u', view: 'users', label: 'Users' },
  { key: 'r', view: 'reports', label: 'Reports' },
  { key: 'g', view: 'settings', label: 'Settings' },
];

export default function Shortcuts() {
  const { state } = useApp();
  const router = useRouter();
  const [helpOpen, setHelpOpen] = useState(false);
  const pending = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;

      if (e.key === 'Escape') { setHelpOpen(false); return; }
      if (e.key === '?') { e.preventDefault(); setHelpOpen(o => !o); return; }

      if (pending.current) {
        pending.current = false;
        if (timer.current) clearTimeout(timer.current);
        const hit = JUMPS.find(j => j.key === e.key.toLowerCase());
        if (hit && (hit.view === 'dashboard' || hasTabAccess(stateRef.current, hit.view))) {
          e.preventDefault();
          if (window.location.pathname !== `/${hit.view}`) window.dispatchEvent(new Event(NAV_START_EVENT));
          router.push(`/${hit.view}`);
        }
        return;
      }
      if (e.key.toLowerCase() === 'g') {
        pending.current = true;
        timer.current = setTimeout(() => { pending.current = false; }, 1200);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); if (timer.current) clearTimeout(timer.current); };
  }, [router]);

  if (!helpOpen || typeof document === 'undefined') return null;
  const dark = state.darkMode;
  const kbd = `inline-flex items-center justify-center min-w-[1.5rem] px-1.5 h-6 rounded-md border text-xs font-medium ${
    dark ? 'border-gray-600 bg-gray-800 text-gray-200' : 'border-stone-300 bg-stone-50 text-stone-700'
  }`;
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center px-4">
      <div className="absolute inset-0 bg-black/40 animate-fade-in" style={{ animationDuration: '0.15s' }} onClick={() => setHelpOpen(false)} />
      <div className={`relative w-full max-w-md rounded-2xl border shadow-2xl p-5 animate-pop-in ${
        dark ? 'bg-gray-900 border-gray-700 text-gray-100' : 'bg-white border-stone-200 text-stone-900'
      }`}>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-semibold">Keyboard shortcuts</h2>
          <button onClick={() => setHelpOpen(false)} className="text-xs opacity-60 hover:opacity-100">Esc</button>
        </div>
        <div className="flex items-center justify-between py-2 text-sm">
          <span>Quick jump to any page</span>
          <span className="flex gap-1"><kbd className={kbd}>Ctrl</kbd><kbd className={kbd}>K</kbd></span>
        </div>
        <div className={`border-t my-1 ${dark ? 'border-gray-800' : 'border-stone-100'}`} />
        <p className="text-xs uppercase tracking-wider opacity-50 pt-2 pb-1">Press G, then</p>
        <div className="grid grid-cols-2 gap-x-6">
          {JUMPS.map(j => (
            <div key={j.key} className="flex items-center justify-between py-1.5 text-sm">
              <span className="truncate">{j.label}</span>
              <kbd className={kbd}>{j.key.toUpperCase()}</kbd>
            </div>
          ))}
        </div>
      </div>
    </div>,
    document.body
  );
}
