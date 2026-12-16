'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useApp } from '@/src/store/AppContext'
import Sidebar from '@/src/components/Layout/Sidebar'
import Header from '@/src/components/Layout/Header'
import RouteProgress from '@/src/components/Layout/RouteProgress'
import Shortcuts from '@/src/components/Layout/Shortcuts'
import AccessWatcher from '@/src/components/Layout/AccessWatcher'
import PageSkeleton from '@/src/components/UI/PageSkeleton'
import { useUiTheme } from '@/src/hooks/useUiTheme'
import { usePreferences, applyPreferences } from '@/src/hooks/usePreferences'
import { hasTabAccess } from '@/src/utils/permissions'

// Every real page route under here (dashboard, firms, documents, ...) shares this one
// shell -- same pattern as IMS-next's app/(app)/layout.tsx. Because each view is now a
// real Next.js route instead of a client-only pushState URL, a hard reload/bookmark on
// any of them just re-renders this layout + that page directly -- no 404, no middleware
// rewrite needed.
const VALID_VIEWS = [
  'dashboard', 'firms', 'documents', 'bids', 'saved-bids', 'bid-docs', 'templates', 'sheets', 'direct-link',
  'search', 'expiry', 'categories', 'departments', 'tags', 'statuses', 'firm-types', 'bid-categories', 'item-categories', 'clients',
  'users', 'roles', 'approvals', 'audit', 'reports', 'notifications', 'settings', 'profile', 'google-drive', 'courier', 'courier-settings', 'preferences', 'pricing-sheet', 'landing-sheet', 'bid-status', 'bid-discussion', 'reason-master', 'letter-settings',
]

export default function AppShellLayout({ children }: { children: React.ReactNode }) {
  const { state, dispatch } = useApp()
  const { darkMode, isAuthenticated, isHydrated, isDataLoading, currentUser } = state
  const pathname = usePathname()
  const router = useRouter()
  // Light glass look is only for light mode; dark mode keeps its own dark palette.
  const uiTheme = useUiTheme()
  const glass = uiTheme === 'glass' && !darkMode
  // The emerald glass look has a light and a dark variant (html.theme-glass / html.theme-glass-dark).
  const emerald = uiTheme === 'glass'
  useEffect(() => {
    document.documentElement.classList.toggle('theme-glass', glass)
    document.documentElement.classList.toggle('theme-glass-dark', emerald && darkMode)
    return () => document.documentElement.classList.remove('theme-glass', 'theme-glass-dark')
  }, [glass, emerald, darkMode])
  // Personal preferences (animations, density, text size) are mirrored onto <html> for the CSS.
  const prefs = usePreferences()
  useEffect(() => { applyPreferences(prefs) }, [prefs])
  // "Sidebar: always open / auto-hide" is remembered between visits.
  const sidebarRestored = useRef(false)
  useEffect(() => {
    if (!isHydrated || !isAuthenticated) return
    try {
      if (!sidebarRestored.current) {
        sidebarRestored.current = true
        if (localStorage.getItem('sidebarPinned') === '1' && !state.sidebarOpen) { dispatch({ type: 'TOGGLE_SIDEBAR' }); return }
      }
      localStorage.setItem('sidebarPinned', state.sidebarOpen ? '1' : '0')
    } catch { /* storage blocked: the setting just won't persist */ }
  }, [state.sidebarOpen, isHydrated, isAuthenticated])
  const view = pathname.replace(/^\//, '').split('/')[0]
  // Phones show the sidebar as a slide-in drawer; it closes itself after every navigation.
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  useEffect(() => { setMobileNavOpen(false) }, [pathname])

  // Keep state.currentView in sync with the real route -- everything that already reads
  // it (Sidebar highlighting, badges, the Bids/Settings in-page tab sync) keeps working
  // unchanged; only the *navigation* itself (see Sidebar.navigateTo etc.) now uses real
  // router.push instead of the old pushState hack.
  useEffect(() => {
    if (!isHydrated || !isAuthenticated) return
    if (VALID_VIEWS.includes(view) && view !== state.currentView) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      dispatch({ type: 'SET_VIEW', payload: view as any })
    }
  }, [pathname, isAuthenticated, isHydrated])

  useEffect(() => {
    if (!isHydrated) return
    if (!isAuthenticated) {
      // Remember the page (e.g. a notification link with ?bid=...) so it opens after sign-in / session restore.
      try { sessionStorage.setItem('postLoginPath', window.location.pathname + window.location.search) } catch { /* ignore */ }
      router.replace('/'); return
    }
    // A user without access to this view's tab gets bounced to the dashboard, same as
    // the old renderView() fallback.
    // Wait until the user list and roles have loaded: right after a page load the cached user can still carry an old
    // role, and bouncing then would throw away a deep link (e.g. a notification opening /bid-docs?bid=...).
    if (state.users.length === 0 || state.roles.length === 0) return
    if (view !== 'dashboard' && view !== 'profile' && view !== 'preferences' && currentUser?.roleId !== 'ADMIN' && !hasTabAccess(state, view)) {
      router.replace('/dashboard')
    }
  }, [isHydrated, isAuthenticated, view, currentUser, state.users, state.roles])

  if (!isHydrated || !isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: 'radial-gradient(ellipse at 38% 50%, #2f7d65 0, #14513f 38%, #0b2f27 75%, #081f1a 100%)' }}>
        <div className="w-9 h-9 border-4 border-emerald-200 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className={`app-canvas relative isolate flex min-h-screen ${darkMode ? 'bg-gray-950 text-gray-100' : 'bg-[#f6f5f3] text-stone-900'}`}>
      {emerald && (
        <>
          <div className="glass-orb glass-orb-1" aria-hidden />
          <div className="glass-orb glass-orb-2" aria-hidden />
          <div className="glass-orb glass-orb-3" aria-hidden />
        </>
      )}
      <RouteProgress />
      <Shortcuts />
      <AccessWatcher />
      {mobileNavOpen && (
        <div className="lg:hidden fixed inset-0 z-40 bg-black/40 animate-fade-in" style={{ animationDuration: '0.2s' }} onClick={() => setMobileNavOpen(false)} />
      )}
      <Sidebar mobileOpen={mobileNavOpen} onMobileClose={() => setMobileNavOpen(false)} />
      <div className="flex-1 flex flex-col min-w-0">
        <Header onMenuClick={() => setMobileNavOpen(true)} />
        <main className="flex-1 p-4 sm:p-6 overflow-y-auto relative">
          {isDataLoading && (
            <div className={`absolute inset-0 z-10 p-4 sm:p-6 overflow-hidden ${darkMode ? 'bg-gray-950' : 'bg-[#f6f5f3]'}`}>
              <PageSkeleton darkMode={darkMode} />
            </div>
          )}
          <div key={pathname} className="animate-page-in" onAnimationEnd={(e) => { e.currentTarget.style.animation = 'none' }}>
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
