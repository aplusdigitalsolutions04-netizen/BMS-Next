'use client'

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { Search, CornerDownLeft, Bell, HardDrive, User as UserIcon } from 'lucide-react';
import { useApp } from '../../store/AppContext';
import { hasTabAccess } from '../../utils/permissions';
import { menuItems, HIDDEN_SECTIONS } from './Sidebar';
import { NAV_START_EVENT } from './RouteProgress';

interface Entry { id: string; label: string; group: string; icon: React.ReactNode }

const GROUPS: Record<string, string> = {
  Main: 'Overview', Firm: 'Firm', 'Bid Process': 'Bid Process', Bid: 'More Bid Tools', Tools: 'Sheets & Tools', Courier: 'Courier', Masters: 'Masters',
  Admin: 'Admin', Standalone: 'Review', System: 'Settings',
};

// Ctrl+K quick navigation. It only calls router.push, plus the same SET_GLOBAL_SEARCH + /search
// hop the header search box already uses, so no page logic is involved.
export default function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, dispatch } = useApp();
  const { darkMode } = state;
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const entries: Entry[] = useMemo(() => {
    const list: Entry[] = menuItems
      .filter(m => !HIDDEN_SECTIONS.includes(m.section))
      .filter(m => m.id === 'dashboard' || hasTabAccess(state, m.id))
      .map(m => ({ id: m.id, label: m.label.trim(), group: GROUPS[m.section] || m.section, icon: m.icon }));
    if (hasTabAccess(state, 'settings')) {
      list.push({ id: 'notifications', label: 'Notifications', group: 'Settings', icon: <Bell size={20} /> });
      list.push({ id: 'google-drive', label: 'Google Drive', group: 'Settings', icon: <HardDrive size={20} /> });
    }
    list.push({ id: 'profile', label: 'My Profile', group: 'Account', icon: <UserIcon size={20} /> });
    return list;
  }, [state]);

  const q = query.trim().toLowerCase();
  const results = q ? entries.filter(e => e.label.toLowerCase().includes(q) || e.group.toLowerCase().includes(q)) : entries;
  // The last row hands the typed text to the existing global search page.
  const rowCount = results.length + (q ? 1 : 0);

  useEffect(() => {
    if (open) { setQuery(''); setActive(0); setTimeout(() => inputRef.current?.focus(), 30); }
  }, [open]);
  useEffect(() => { setActive(0); }, [query]);

  function go(index: number) {
    if (index < results.length) {
      if (window.location.pathname !== `/${results[index].id}`) window.dispatchEvent(new Event(NAV_START_EVENT));
      router.push(`/${results[index].id}`);
    } else if (q) {
      dispatch({ type: 'SET_GLOBAL_SEARCH', payload: query.trim() });
      if (window.location.pathname !== '/search') window.dispatchEvent(new Event(NAV_START_EVENT));
      router.push('/search');
    }
    onClose();
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') onClose();
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(a + 1, rowCount - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter' && rowCount > 0) { e.preventDefault(); go(active); }
  }

  if (!open || typeof document === 'undefined') return null;

  const border = darkMode ? 'border-gray-700' : 'border-stone-200';
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[12vh] px-4" onKeyDown={onKeyDown}>
      <div className="absolute inset-0 bg-black/40 animate-fade-in" style={{ animationDuration: '0.15s' }} onClick={onClose} />
      <div className={`relative w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden animate-pop-in ${
        darkMode ? 'bg-gray-900 border-gray-700 text-gray-100' : 'bg-white border-stone-200 text-stone-900'
      }`}>
        <div className={`flex items-center gap-3 px-4 py-3 border-b ${border}`}>
          <Search size={18} className="opacity-50 flex-shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Jump to a page, or search everything"
            className="flex-1 bg-transparent outline-none text-sm placeholder-stone-400"
          />
          <kbd className={`text-[10px] px-1.5 py-0.5 rounded border ${border} opacity-70`}>Esc</kbd>
        </div>
        <div className="max-h-[50vh] overflow-y-auto p-2">
          {results.map((r, i) => {
            const showGroup = i === 0 || results[i - 1].group !== r.group;
            return (
              <div key={r.id}>
                {showGroup && <div className="px-3 pt-2 pb-1 text-[11px] font-semibold tracking-wider uppercase opacity-50">{r.group}</div>}
                <button
                  onClick={() => go(i)}
                  onMouseEnter={() => setActive(i)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm text-left transition-colors ${
                    active === i ? (darkMode ? 'bg-gray-800' : 'bg-stone-100') : ''
                  }`}
                >
                  <span className="opacity-60 flex-shrink-0">{r.icon}</span>
                  <span className="flex-1 truncate">{r.label}</span>
                  {active === i && <CornerDownLeft size={14} className="opacity-50" />}
                </button>
              </div>
            );
          })}
          {q && (
            <button
              onClick={() => go(results.length)}
              onMouseEnter={() => setActive(results.length)}
              className={`w-full flex items-center gap-3 px-3 py-2 mt-1 rounded-xl text-sm text-left border-t ${border} ${
                active === results.length ? (darkMode ? 'bg-gray-800' : 'bg-stone-100') : ''
              }`}
            >
              <Search size={18} className="opacity-60 flex-shrink-0" />
              <span className="flex-1 truncate">Search firms, documents and tags for &ldquo;{query.trim()}&rdquo;</span>
            </button>
          )}
          {results.length === 0 && !q && <p className="px-3 py-6 text-sm text-center opacity-60">Nothing to show</p>}
        </div>
      </div>
    </div>,
    document.body
  );
}
