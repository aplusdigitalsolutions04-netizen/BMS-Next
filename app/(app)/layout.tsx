'use client'

import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useApp } from '@/src/store/AppContext'
import Sidebar from '@/src/components/Layout/Sidebar'
import Header from '@/src/components/Layout/Header'
import RouteProgress from '@/src/components/Layout/RouteProgress'
import Shortcuts from '@/src/components/Layout/Shortcuts'
import PageSkeleton from '@/src/components/UI/PageSkeleton'
import { useUiTheme } from '@/src/hooks/useUiTheme'
import { hasTabAccess } from '@/src/utils/permissions'

// Every real page route under here (dashboard, firms, documents, ...) shares this one
// shell -- same pattern as IMS-next's app/(app)/layout.tsx. Because each view is now a
// real Next.js route instead of a client-only pushState URL, a hard reload/bookmark on
// any of them just re-renders this layout + that page directly -- no 404, no middleware
// rewrite needed.
const VALID_VIEWS = [
  'dashboard', 'firms', 'documents', 'bids', 'saved-bids', 'bid-docs', 'templates', 'sheets', 'direct-link',
  'search', 'expiry', 'categories', 'departments', 'tags', 'statuses', 'firm-types', 'bid-categories', 'item-categories', 'clients',
  'users', 'roles', 'approvals', 'audit', 'reports', 'notifications', 'settings', 'profile', 'google-drive', 'courier', 'courier-settings',
]

export default function AppShellLayout({ children }: { children: React.ReactNode }) {
  const { state, dispatch } = useApp()
  const { darkMode, isAuthenticated, isHydrated, isDataLoading, currentUser } = state
  const pathname = usePathname()
  const router = useRouter()
  // Light glass look is only for light mode; dark mode keeps its own dark palette.
  const uiTheme = useUiTheme()
  const glass = uiTheme === 'glass' && !darkMode
  useEffect(() => {
    document.documentElement.classList.toggle('theme-glass', glass)
    return () => document.documentElement.classList.remove('theme-glass')
  }, [glass])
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
    if (!isAuthenticated) { router.replace('/'); return }
    // A user without access to this view's tab gets bounced to the dashboard, same as
    // the old renderView() fallback.
    if (view !== 'dashboard' && view !== 'profile' && currentUser?.roleId !== 'ADMIN' && !hasTabAccess(state, view)) {
      router.replace('/dashboard')
    }
  }, [isHydrated, isAuthenticated, view, currentUser])

  if (!isHydrated || !isAuthenticated) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-blue-400 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className={`app-canvas relative isolate flex min-h-screen ${darkMode ? 'bg-gray-950 text-gray-100' : 'bg-[#f6f5f3] text-stone-900'}`}>
      {glass && (
        <>
          <div className="glass-orb glass-orb-1" aria-hidden />
          <div className="glass-orb glass-orb-2" aria-hidden />
          <div className="glass-orb glass-orb-3" aria-hidden />
        </>
      )}
      <RouteProgress />
      <Shortcuts />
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
