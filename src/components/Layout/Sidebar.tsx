'use client'

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '../../store/AppContext';
import type { ViewMode } from '../../types';
import branding from '../../config/branding';
import { NAV_START_EVENT } from './RouteProgress';
import {
  LayoutDashboard, Building2, FileText, FolderOpen, Users, Shield,
  ClipboardList, BarChart3, Search, Settings, Tag, Layers,
  Clock, Bell, HardDrive, X, Pin, PinOff, Truck, KeyRound, ChevronLeft, ChevronRight, FileCode2, ShieldCheck, Table2, ChevronDown, Link2, Bot, SlidersHorizontal, Calculator, Flag, MessageSquareWarning, MessagesSquare } from 'lucide-react';

// Sections kept out of the sidebar and Ctrl+K. Their pages, permissions and data stay in place; remove a name from this
// list to show the section again.
export const HIDDEN_SECTIONS: string[] = ['Courier']

export const menuItems: { id: ViewMode; label: string; icon: React.ReactNode; section: string }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={20} />, section: 'Main' },
  { id: 'firms', label: 'Firm Management', icon: <Building2 size={20} />, section: 'Firm' },
  { id: 'documents', label: 'Documents', icon: <FileText size={20} />, section: 'Firm' },
  { id: 'approvals', label: 'Document Approvals', icon: <ShieldCheck size={20} />, section: 'Firm' },
  { id: 'bids', label: 'AI Analyser', icon: <Bot size={20} />, section: 'Bid Process' },
  { id: 'saved-bids', label: 'Saved Bids', icon: <FolderOpen size={20} />, section: 'Bid Process' },
  { id: 'templates', label: 'Bid Templates', icon: <FileCode2 size={20} />, section: 'Bid' },
  { id: 'search', label: 'Advanced Search', icon: <Search size={20} />, section: 'Bid' },
  { id: 'expiry', label: 'Expiry Alerts', icon: <Clock size={20} />, section: 'Bid' },
  { id: 'bid-docs', label: 'Bid Submission Files', icon: <FileText size={20} />, section: 'Bid Process' },
  { id: 'bid-status', label: 'Bid Status', icon: <Flag size={20} />, section: 'Bid Process' },
  { id: 'pricing-sheet', label: 'Pricing Sheet', icon: <Calculator size={20} />, section: 'Tools' },
  { id: 'landing-sheet', label: 'Landing Sheet', icon: <Table2 size={20} />, section: 'Tools' },
  { id: 'sheets', label: 'Sheets', icon: <Table2 size={20} />, section: 'Tools' },
  { id: 'direct-link', label: 'Direct Link', icon: <Link2 size={20} />, section: 'Tools' },
  { id: 'courier', label: 'India Post', icon: <Truck size={20} />, section: 'Courier' },
  { id: 'courier-settings', label: 'Courier Settings', icon: <KeyRound size={20} />, section: 'Courier' },
  { id: 'categories', label: 'Document Categories', icon: <FolderOpen size={20} />, section: 'Masters' },
  { id: 'departments', label: 'Departments ', icon: <Layers size={20} />, section: 'Masters' },
  { id: 'tags', label: 'Tag Master', icon: <Tag size={20} />, section: 'Masters' },
  { id: 'statuses', label: 'Doc Statuses', icon: <ClipboardList size={20} />, section: 'Masters' },
  { id: 'firm-types', label: 'Firm Types', icon: <Building2 size={20} />, section: 'Masters' },
  { id: 'bid-categories', label: 'Bid Categories', icon: <Tag size={20} />, section: 'Masters' },
  { id: 'item-categories', label: 'Item Categories', icon: <Tag size={20} />, section: 'Masters' },
  { id: 'clients', label: 'Client Master', icon: <Users size={20} />, section: 'Masters' },
  { id: 'reason-master', label: 'Status & Reason Master', icon: <MessageSquareWarning size={20} />, section: 'Masters' },
  { id: 'letter-settings', label: 'Bid Letter', icon: <FileText size={20} />, section: 'Masters' },
  { id: 'users', label: 'Users', icon: <Users size={20} />, section: 'Admin' },
  { id: 'roles', label: 'Roles & Permissions', icon: <Shield size={20} />, section: 'Admin' },
  { id: 'audit', label: 'Audit Trail', icon: <ClipboardList size={20} />, section: 'Admin' },
  { id: 'reports', label: 'Reports', icon: <BarChart3 size={20} />, section: 'Admin' },
  // Notifications and Google Drive live as tabs inside the Settings page (see Settings.tsx)
  // rather than as their own sidebar entries.
  { id: 'settings', label: 'Settings', icon: <Settings size={20} />, section: 'System' },
];

export default function Sidebar({ mobileOpen = false, onMobileClose }: { mobileOpen?: boolean; onMobileClose?: () => void }) {
  const { state, dispatch } = useApp();
  const { currentView, darkMode, notifications } = state;
  // Desktop: the sidebar rests as a narrow icon rail and widens while the cursor is over it, unless
  // the user pins it open (state.sidebarOpen). Widening pushes the page over (it never covers it).
  // Phones use the slide-in drawer, always shown wide.
  const pinned = state.sidebarOpen;
  const [hovered, setHovered] = useState(false);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (hoverTimer.current) clearTimeout(hoverTimer.current); }, []);
  function hoverIn() {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => setHovered(true), 90);   // ignore a cursor just passing by
  }
  function hoverOut() {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => setHovered(false), 160);
  }
  const sidebarOpen = pinned || mobileOpen || hovered;
  const unreadCount = notifications.filter(n => !n.isRead).length;
  const router = useRouter();

  // Every entry (including "AI Analyser" / "Saved Bids" / "Bid Documents", which share the
  // BidManagement component across three real routes) is a real Next.js page now, so a plain
  // router.push is all navigation needs -- state.currentView stays in sync via the pathname
  // watcher in app/(app)/layout.tsx.
  function navigateTo(id: string) {
    if (currentView !== id) window.dispatchEvent(new Event(NAV_START_EVENT));
    router.push(`/${id}`);
  }

  const sections = ['Main', 'Firm', 'Bid Process', 'Bid', 'Tools', 'Courier', 'Masters', 'Admin', 'System'].filter(s => !HIDDEN_SECTIONS.includes(s));

  // The "System" folder is the Settings page and its in-page tabs. They are listed here (not in
  // menuItems) so the role/permission screens, which iterate menuItems, are unaffected.
  const settingsSubItems: { id: ViewMode; label: string; icon: React.ReactNode }[] = [
    { id: 'settings', label: 'General', icon: <Settings size={20} /> },
    { id: 'notifications', label: 'Notifications', icon: <Bell size={20} /> },
    { id: 'google-drive', label: 'Google Drive', icon: <HardDrive size={20} /> },
    { id: 'preferences', label: 'Preferences', icon: <SlidersHorizontal size={20} /> },
  ];

  const SECTION_CAPTIONS: Record<string, string> = {
    Firm: 'Firm', 'Bid Process': 'Bid Process', Bid: 'More Bid Tools', Tools: 'Sheets & Tools',
    Courier: 'Courier', Masters: 'Masters', Admin: 'Admin', Standalone: 'Review', System: 'Settings',
  };
  const FOLDING_SECTIONS = ['Firm', 'Bid Process', 'Bid', 'Tools', 'Courier', 'Masters', 'Admin', 'System'];

  const expiryCount = state.expiryAlerts.filter(a => !a.isAcknowledged).length;
  const pendingApprovals = state.documents.filter(d => !d.isDeleted && d.approvalStatus === 'PENDING' && d.bidDocumentId).length;

  // Firm and Bid start open (they hold the daily-use pages); the rest start collapsed. A user's
  // own expand/collapse choices are then persisted (see below) so they aren't reset every time.
  const DEFAULT_EXPANDED_SECTIONS: Record<string, boolean> = {
    Firm: true,
    'Bid Process': true,
    Bid: false,
    Courier: true,
    Sheets: false,
    Masters: false,
    Admin: false,
    System: false
  };

  // Persisted so a reload keeps whichever folders the user collapsed instead of re-opening
  // everything every time.
  // Accordion: only one folder is open at a time. Opening one closes the others automatically.
  const onlyOneOpen = (open: Record<string, boolean>): Record<string, boolean> => {
    const keep = FOLDING_SECTIONS.find(sec => open[sec] !== false);
    const next: Record<string, boolean> = {};
    FOLDING_SECTIONS.forEach(sec => { next[sec] = sec === keep; });
    return next;
  };
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>(() => {
    if (typeof window === 'undefined') return onlyOneOpen(DEFAULT_EXPANDED_SECTIONS);
    try {
      const saved = localStorage.getItem('sidebarExpandedSections');
      return onlyOneOpen(saved ? { ...DEFAULT_EXPANDED_SECTIONS, ...JSON.parse(saved) } : DEFAULT_EXPANDED_SECTIONS);
    } catch {
      return onlyOneOpen(DEFAULT_EXPANDED_SECTIONS);
    }
  });

  const saveSections = (next: Record<string, boolean>) => {
    try { localStorage.setItem('sidebarExpandedSections', JSON.stringify(next)); } catch { /* not saved */ }
  };
  const openOnly = (section: string) => {
    const next: Record<string, boolean> = {};
    FOLDING_SECTIONS.forEach(sec => { next[sec] = sec === section; });
    saveSections(next);
    return next;
  };

  const toggleSection = (section: string) => {
    if (!sidebarOpen) return;
    setExpandedSections(prev => {
      if (prev[section] !== false) {                       // open -> close it (all closed is allowed)
        const next = { ...prev, [section]: false };
        saveSections(next);
        return next;
      }
      return openOnly(section);                            // closed -> open it, close the rest
    });
  };

  // Going to a page (from anywhere) opens the folder that page lives in and closes the others.
  const SETTINGS_VIEWS = ['settings', 'notifications', 'google-drive', 'preferences'];
  useEffect(() => {
    const sec = SETTINGS_VIEWS.includes(currentView) ? 'System' : menuItems.find(m => m.id === currentView)?.section;
    if (!sec || !FOLDING_SECTIONS.includes(sec)) return;
    setExpandedSections(prev => (prev[sec] !== false ? prev : openOnly(sec)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentView]);

  return (
    <div className={`flex-shrink-0 w-0 lg:sticky lg:top-0 lg:h-screen lg:z-40 ${sidebarOpen ? 'lg:w-64' : 'lg:w-20'} transition-[width] duration-300 ease-out`}>
    <aside
      onMouseEnter={hoverIn}
      onMouseLeave={hoverOut}
      className={`fixed inset-y-0 left-0 z-50 w-64 ${mobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'} lg:translate-x-0 lg:absolute lg:z-40 ${sidebarOpen ? 'lg:w-64' : 'lg:w-20'} lg:shadow-none transition-all duration-300 ease-out flex flex-col border-r overflow-hidden ${
      darkMode ? 'bg-gray-900 border-gray-800' : 'bg-white border-stone-200'
    }`}>
      {mobileOpen && (
        <button
          onClick={onMobileClose}
          aria-label="Close menu"
          className={`lg:hidden absolute top-3 right-3 z-10 p-1.5 rounded-lg ${darkMode ? 'text-gray-400 hover:bg-gray-800' : 'text-stone-500 hover:bg-stone-100'}`}
        >
          <X size={18} />
        </button>
      )}
      {/* Logo + App Name */}
      {(() => {
        const logoSrc = state.systemSettings?.companyLogo || branding.logoPath;
        const appName = state.systemSettings?.appName || branding.appName;
        return (
          <div className={`border-b ${darkMode ? 'border-gray-800' : 'border-stone-200'}`}>
            {logoSrc ? (
              <div className={`px-4 py-4 flex flex-col items-center ${mobileOpen ? 'pr-10' : ''}`}>
                <img
                  src={logoSrc}
                  alt="Company Logo"
                  className="max-w-full object-contain"
                  style={{
                    // resting rail: crop the wide logo down to its green "A+" mark
                    ...(sidebarOpen ? {} : { width: '30px', height: '30px', objectFit: 'cover', objectPosition: 'left center' }),
                    maxHeight: sidebarOpen ? '44px' : '30px',
                    // The logo has dark lettering on a transparent background; in dark mode flip its
                    // lightness (and rotate the hue back) so the text turns white and the green stays green.
                    filter: darkMode ? 'invert(1) hue-rotate(180deg)' : undefined,
                    transition: 'max-height 0.3s, filter 0.3s',
                  }}
                />
                {sidebarOpen && appName && (
                  <div className={`mt-1 text-[11px] font-semibold tracking-[0.14em] uppercase sb-fade ${darkMode ? 'text-gray-400' : 'text-stone-500'}`}>
                    {appName}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-3 py-4 px-4">
                <div
                  className={`bg-stone-800 rounded-xl flex items-center justify-center text-white font-bold flex-shrink-0 ${sidebarOpen ? 'w-11 h-11 text-base' : 'w-10 h-10 text-sm'}`}
                  style={{ transition: 'width 0.3s, height 0.3s' }}
                >
                  {appName.split(' ').filter(Boolean).slice(0, 2).map((w: string) => w[0].toUpperCase()).join('')}
                </div>
                {sidebarOpen && (
                  <h1 className={`font-semibold text-sm leading-tight ${darkMode ? 'text-white' : 'text-stone-900'}`}>
                    {appName}
                  </h1>
                )}
              </div>
            )}
          </div>
        );
      })()}

      {/* Menu */}
      <nav className="flex-1 overflow-y-auto py-2 px-3">
        {sections.map(section => {
          let items = menuItems.filter(m => m.section === section);

          // Role-based access control
          if (state.currentUser?.roleId !== 'ADMIN') {
            let effectivePerms: string[] = [];
            if (state.currentUser?.customPermissions) {
              try { effectivePerms = JSON.parse(state.currentUser.customPermissions); } catch {}
            } else {
              const userRole = state.roles.find(r => r.id === state.currentUser?.roleId);
              effectivePerms = userRole?.permissions || [];
            }
            items = items.filter(m =>
              m.id === 'dashboard' || effectivePerms.includes(`tab:${m.id}`)
            );
          }

          if (items.length === 0) return null;

          // Whoever can open Settings gets its tabs as sub-items under a "Settings" group.
          if (section === 'System') {
            items = settingsSubItems.map(si => ({ ...si, section: 'System' }));
          }

          // Folding groups get a clickable caption; the rest get a plain caption, or flow on
          // under the previous group when they have none.
          const isFolding = FOLDING_SECTIONS.includes(section);
          const caption = SECTION_CAPTIONS[section];
          const enterStyle = { animationDelay: `${sections.indexOf(section) * 45}ms` };
          const isExpanded = !sidebarOpen || expandedSections[section] !== false;

          const renderItem = (item: { id: string; label: string; icon: React.ReactNode }) => {
            const isActive = currentView === item.id;
            const badge =
              item.id === 'expiry' ? { n: expiryCount, cls: 'bg-orange-100 text-orange-700' }
              : item.id === 'notifications' ? { n: unreadCount, cls: 'bg-red-100 text-red-600' }
              : item.id === 'approvals' ? { n: pendingApprovals, cls: 'bg-amber-100 text-amber-700' }
              : null;
            return (
              <button
                key={item.id}
                onClick={() => navigateTo(item.id)}
                className={`nav-item ${isActive ? 'nav-active' : ''} w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors duration-150 group ${
                  isActive
                    ? (darkMode ? 'bg-gray-800 text-white' : 'bg-stone-100 text-stone-900')
                    : darkMode
                      ? 'text-gray-400 hover:bg-gray-800/60 hover:text-white'
                      : 'text-stone-600 hover:bg-stone-50 hover:text-stone-900'
                } ${!sidebarOpen ? 'justify-center' : ''}`}
                title={!sidebarOpen ? item.label : undefined}
              >
                <span className={`flex-shrink-0 transition-colors ${
                  isActive ? '' : darkMode ? 'text-gray-500' : 'text-stone-400 group-hover:text-stone-600'
                }`}>{item.icon}</span>
                {sidebarOpen && <span className="truncate sb-fade">{item.label}</span>}
                {sidebarOpen && badge && badge.n > 0 && (
                  <span className={`ml-auto text-xs px-2 py-0.5 rounded-full ${badge.cls}`}>{badge.n}</span>
                )}
              </button>
            );
          };

          const captionClass = `text-[11px] font-semibold tracking-wider uppercase ${darkMode ? 'text-gray-500' : 'text-stone-400'}`;

          return (
            <div key={section} className="animate-slide-in-left" style={enterStyle}>
              {isFolding && sidebarOpen && (
                <button
                  onClick={() => toggleSection(section)}
                  className={`w-full flex items-center justify-between px-3 pt-4 pb-1.5 ${captionClass} ${darkMode ? 'hover:text-gray-300' : 'hover:text-stone-600'} transition-colors`}
                >
                  <span className="sb-fade">{caption}</span>
                  <ChevronDown size={14} className={`transition-transform duration-200 ${!isExpanded ? '-rotate-90' : ''}`} />
                </button>
              )}
              {!isFolding && sidebarOpen && caption && (
                <div className={`px-3 pt-4 pb-1.5 sb-fade ${captionClass}`}>{caption}</div>
              )}
              {!sidebarOpen && section !== 'Main' && (
                <div className={`my-2 border-t ${darkMode ? 'border-gray-800' : 'border-stone-100'}`} />
              )}
              <div className={`transition-all duration-300 overflow-hidden ${isExpanded ? 'max-h-[1000px] opacity-100' : 'max-h-0 opacity-0'}`}>
                <div className="space-y-0.5">{items.map(renderItem)}</div>
              </div>
            </div>
          );
        })}
      </nav>

      {/* Collapse Toggle */}
      <div className={`hidden lg:block p-3 border-t ${darkMode ? 'border-gray-800' : 'border-stone-200'}`}>
        <button
          onClick={() => dispatch({ type: 'TOGGLE_SIDEBAR' })}
          title={pinned ? 'Unpin sidebar (auto-hide)' : 'Pin sidebar open'}
          className={`w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-sm ${
            darkMode ? 'text-gray-400 hover:text-white hover:bg-gray-800' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-100'
          }`}
        >
          {pinned ? <PinOff size={18} /> : <Pin size={18} />}
          {sidebarOpen && <span className="sb-fade">{pinned ? 'Unpin sidebar' : 'Pin sidebar'}</span>}
        </button>
      </div>
    </aside>
    </div>
  );
}

