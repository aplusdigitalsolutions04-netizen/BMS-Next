'use client'

import { AppProvider, useApp } from '@/src/store/AppContext'
import Sidebar from '@/src/components/Layout/Sidebar'
import Header from '@/src/components/Layout/Header'
import Dashboard from '@/src/components/Dashboard/Dashboard'
import FirmManagement from '@/src/components/Firms/FirmManagement'
import DocumentManagement from '@/src/components/Documents/DocumentManagement'
import MasterManager from '@/src/components/Masters/MasterManager'
import ExpiryManagement from '@/src/components/Expiry/ExpiryManagement'
import AdvancedSearch from '@/src/components/Search/AdvancedSearch'
import AuditTrail from '@/src/components/Audit/AuditTrail'
import Reports from '@/src/components/Reports/Reports'
import UserManagement from '@/src/components/Users/UserManagement'
import RoleManagement from '@/src/components/Roles/RoleManagement'
import Settings from '@/src/components/Settings/Settings'
import Profile from '@/src/components/Users/Profile'
import BidManagement from '@/src/components/Bids/BidManagement'
import TemplateManagement from '@/src/components/Templates/TemplateManagement'
import ApprovalsManagement from '@/src/components/Approvals/ApprovalsManagement'
import SpreadsheetDashboard from '@/src/components/Sheets/SpreadsheetDashboard'
import DirectLinkManagement from '@/src/components/DirectLink/DirectLinkManagement'
import { useState, useEffect } from 'react'
import { usePathname } from 'next/navigation'
import axios from 'axios'
import { logAudit } from '@/src/utils/auditLogger'
import { FileText, Shield, Check, Bot, Bell, Loader2 } from 'lucide-react'
import branding from '@/src/config/branding'
import toast from 'react-hot-toast'

function LoginScreen() {
  const { state, dispatch } = useApp()
  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('password123')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleLogin = async () => {
    try {
      setLoading(true)
      setError('')
      const res = await axios.post('/api/users/login', { username, password })
      const data = res.data
      // Set Authorization header immediately -- before any protected API call
      if (data.token) {
        axios.defaults.headers.common['Authorization'] = `Bearer ${data.token}`
      }
      const user = { ...data, roleId: data.roleCode }
      dispatch({ type: 'LOGIN', payload: user })
      window.history.pushState(null, '', '/dashboard')
      await logAudit(
        {
          userId: user.id,
          userName: user.fullName,
          action: 'Login',
          module: 'Authentication',
          details: 'User logged in to the system',
        },
        dispatch
      )
    } catch {
      setError('Invalid username or password')
    } finally {
      setLoading(false)
    }
  }

  const appName = String(state.systemSettings?.appName || branding.appName)
  const year = new Date().getFullYear()
  const chipIcons = [<Bot size={14} />, <Shield size={14} />, <Bell size={14} />, <FileText size={14} />]

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#f4f7f6] via-[#e2e8f0] to-[#cbd5e1] flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8 font-sans relative overflow-hidden">

      {/* Animated background blobs */}
      <div className="animate-pulse-blob absolute top-[-10%] left-[-10%] w-96 h-96 rounded-full mix-blend-multiply filter blur-3xl opacity-20 pointer-events-none"
        style={{ backgroundColor: branding.accentColor }} />
      <div className="animate-pulse-blob-delay absolute bottom-[-10%] right-[-10%] w-96 h-96 rounded-full mix-blend-multiply filter blur-3xl opacity-20 pointer-events-none"
        style={{ backgroundColor: branding.accentDark }} />

      <div className="max-w-6xl w-full flex flex-col lg:flex-row items-center gap-12 relative z-10">

        {/* ── LEFT: Marketing panel ── */}
        <div className="animate-fade-in-left lg:w-1/2 text-left space-y-6">

          <div className="flex items-center gap-2 mb-2">
            <span className="h-px w-8 inline-block" style={{ backgroundColor: branding.accentColor }} />
            <h5 className="text-xs font-black tracking-[0.3em] uppercase text-slate-500">
              {branding.loginBadge}
            </h5>
          </div>

          <h1 className="text-4xl lg:text-6xl font-black text-slate-800 leading-tight tracking-tight">
            {branding.loginHeadlinePre}{' '}
            <span style={{ color: branding.accentColor }}>{branding.loginHeadlineAccent}</span>{' '}
            {branding.loginHeadlinePost}
          </h1>

          <div className="text-slate-600 text-base lg:text-lg max-w-md leading-relaxed font-medium space-y-2">
            {branding.loginFeatures.map((f, i) => (
              <div key={i} className="flex items-center gap-2">
                <Check size={14} style={{ color: branding.accentColor }} className="shrink-0" strokeWidth={3} />
                <span>{f}</span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            {branding.loginChips.map((label, i) => (
              <div key={i} className="flex items-center gap-2 bg-white/50 backdrop-blur-sm px-4 py-2 rounded-full border border-white shadow-sm">
                <span style={{ color: branding.accentColor }}>{chipIcons[i % chipIcons.length]}</span>
                <span className="text-[10px] font-bold text-slate-700 uppercase tracking-wider">{label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* ── RIGHT: Login card ── */}
        <div className="lg:w-1/2 w-full max-w-md">
          <div className="animate-zoom-in bg-white/90 backdrop-blur-md p-10 rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.1)] border border-white/50">

            {/* Card header */}
            <div className="flex justify-between items-center mb-10 w-full">
              <div className="flex items-center gap-3 animate-heart-beat">
                {branding.logoPath ? (
                  <img src={branding.logoPath} alt={appName} className="h-8 w-auto max-w-[140px] object-contain" />
                ) : (
                  <>
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center shadow-md"
                      style={{ background: `linear-gradient(135deg, ${branding.accentColor}, ${branding.accentDark})` }}>
                      <FileText size={20} color="#fff" />
                    </div>
                    <span className="text-sm font-black text-slate-800 uppercase tracking-wide">{appName}</span>
                  </>
                )}
              </div>
              <h4 className="animate-back-in-right text-2xl font-black text-slate-800 tracking-tight whitespace-nowrap">
                LOG IN
              </h4>
            </div>

            {/* Form */}
            <div className="animate-back-in-up space-y-5">
              <div className="space-y-4">
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1 mb-1 block">
                    Username or Email
                  </label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
                    placeholder="Enter your username"
                    autoFocus
                    className="appearance-none block w-full px-4 py-3 border border-slate-200 placeholder-slate-400 text-slate-900 rounded-xl focus:outline-none focus:ring-2 transition-all text-sm bg-slate-50/50"
                    style={{ '--tw-ring-color': branding.accentColor } as React.CSSProperties}
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider ml-1 mb-1 block">
                    Password
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
                    placeholder="••••••••"
                    className="appearance-none block w-full px-4 py-3 border border-slate-200 placeholder-slate-400 text-slate-900 rounded-xl focus:outline-none focus:ring-2 transition-all text-sm bg-slate-50/50"
                    style={{ '--tw-ring-color': branding.accentColor } as React.CSSProperties}
                  />
                </div>
              </div>

              {error && <p className="text-red-500 text-sm font-medium">{error}</p>}

              <div className="flex flex-col space-y-3 pt-1">
                <button
                  onClick={handleLogin}
                  disabled={loading}
                  style={{ backgroundColor: branding.accentColor }}
                  onMouseEnter={e => !loading && ((e.currentTarget as HTMLElement).style.backgroundColor = branding.accentDark)}
                  onMouseLeave={e => ((e.currentTarget as HTMLElement).style.backgroundColor = branding.accentColor)}
                  className="w-full flex justify-center py-3 px-4 border border-transparent text-sm font-bold rounded-xl text-white focus:outline-none transition-all shadow-lg active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed uppercase tracking-widest"
                >
                  {loading ? <Loader2 className="animate-spin" size={20} /> : 'LOG IN'}
                </button>

                <div className="flex flex-col items-center space-y-1 text-xs">
                  <button
                    type="button"
                    className="text-slate-400 font-medium transition-colors"
                    onMouseEnter={e => ((e.currentTarget as HTMLElement).style.color = branding.accentColor)}
                    onMouseLeave={e => ((e.currentTarget as HTMLElement).style.color = '')}
                  >
                    Forgot Password?
                  </button>
                  <p className="text-[11px] text-slate-400 pt-1">
                    <a href="/privacy-policy" className="hover:text-slate-600 underline">Privacy Policy</a>
                    <span className="mx-2">·</span>
                    <a href="/terms-of-service" className="hover:text-slate-600 underline">Terms of Service</a>
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="animate-fade-in-delay mt-6 text-center">
            <p className="text-[10px] text-slate-400 font-bold tracking-[0.2em] uppercase">
              © {year} {appName}
            </p>
          </div>
        </div>

      </div>
    </div>
  )
}

const VALID_VIEWS = [
  'dashboard', 'firms', 'documents', 'bids', 'saved-bids', 'bid-docs', 'templates', 'sheets', 'direct-link',
  'search', 'expiry', 'categories', 'departments', 'tags', 'statuses', 'firm-types', 'bid-categories', 'item-categories', 'clients',
  'users', 'roles', 'approvals', 'audit', 'reports', 'notifications', 'settings', 'profile', 'google-drive',
]

function AppContent() {
  const { state, dispatch } = useApp()
  const { currentView, darkMode, isAuthenticated, isHydrated, isDataLoading } = state
  const pathname = usePathname()

  // Sync view from URL — handles direct URL access (/firms), refresh, browser back/forward
  useEffect(() => {
    if (!isHydrated || !isAuthenticated) return
    const view = pathname.replace(/^\//, '').split('/')[0]
    if (view && VALID_VIEWS.includes(view) && view !== currentView) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      dispatch({ type: 'SET_VIEW', payload: view as any })
    }
  }, [pathname, isAuthenticated, isHydrated])

  if (!isHydrated) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-blue-400 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (!isAuthenticated) return <LoginScreen />

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async function handleMasterUpdate(
    action: 'add' | 'update' | 'delete',
    groupCode: string,
    itemOrId: any
  ) {
    try {
      if (action === 'add') {
        const item = itemOrId as Record<string, unknown>
        const payload = {
          code: item.id,
          value: item.name,
          metadata: JSON.stringify({ description: item.description, color: item.color }),
        }
        await axios.post(`/api/master/${groupCode}`, payload)
      } else if (action === 'update') {
        const item = itemOrId as Record<string, unknown>
        const payload = {
          value: item.name,
          metadata: JSON.stringify({ description: item.description, color: item.color }),
        }
        await axios.put(`/api/master/${groupCode}/${item.id}`, payload)
      } else if (action === 'delete') {
        await axios.delete(`/api/master/${groupCode}/${itemOrId}`)
      }

      const masterRes = await axios.get('/api/master')
      dispatch({ type: 'SET_MASTER_GROUPS', payload: masterRes.data })

      const parseMasterData = (code: string) => {
        const group = masterRes.data.find((g: { code: string }) => g.code === code)
        return group
          ? group.masterData.map((r: { code: string; value: string; metadata?: string; isActive: boolean }) => {
              let meta: Record<string, string> = {}
              try {
                if (r.metadata) meta = JSON.parse(r.metadata)
              } catch {}
              return {
                id: r.code,
                name: r.value,
                description: meta.description || '',
                color: meta.color || undefined,
                isActive: r.isActive,
                isDeleted: false,
                createdOn: '',
              }
            })
          : []
      }

      dispatch({ type: 'SET_CATEGORIES', payload: parseMasterData('DOC_CATEGORY') })
      dispatch({ type: 'SET_DEPARTMENTS', payload: parseMasterData('DOC_DEPARTMENT') })
      dispatch({ type: 'SET_STATUSES', payload: parseMasterData('DOC_STATUS') })
      dispatch({ type: 'SET_TAGS', payload: parseMasterData('DOC_TAG') })
      dispatch({ type: 'SET_FIRM_TYPES', payload: parseMasterData('FIRM_TYPE') })
      dispatch({ type: 'SET_BID_CATEGORIES', payload: parseMasterData('BID_CATEGORY') })
      dispatch({ type: 'SET_ITEM_CATEGORIES', payload: parseMasterData('ITEM_CATEGORY') })
      dispatch({ type: 'SET_CLIENTS', payload: parseMasterData('CLIENT') })

      toast.success('Successfully saved')
    } catch {
      toast.error('Failed to save')
    }
  }

  function hasTabAccess(tabId: string): boolean {
    const user = state.currentUser;
    if (!user) return false;
    if (user.roleId === 'ADMIN') return true;
    if (user.customPermissions) {
      try { return JSON.parse(user.customPermissions).includes(`tab:${tabId}`); } catch {}
    }
    const role = state.roles.find(r => r.id === user.roleId);
    return role?.permissions.includes(`tab:${tabId}`) ?? false;
  }

  function renderView() {
    // If user doesn't have access to current view, show dashboard
    if (currentView !== 'dashboard' && currentView !== 'profile' && state.currentUser?.roleId !== 'ADMIN') {
      if (!hasTabAccess(currentView)) return <Dashboard />;
    }
    switch (currentView) {
      case 'dashboard':
        return <Dashboard />
      case 'firms':
        return <FirmManagement />
      case 'documents':
        return <DocumentManagement />
      case 'categories':
        return (
          <MasterManager
            title="Document Categories"
            description="Manage document categories like GST, PAN, Agreements, etc."
            items={state.categories}
            onAdd={(item) => handleMasterUpdate('add', 'DOC_CATEGORY', item)}
            onUpdate={(item) => handleMasterUpdate('update', 'DOC_CATEGORY', item)}
            onDelete={(id) => handleMasterUpdate('delete', 'DOC_CATEGORY', id)}
            showDescription
          />
        )
      case 'departments':
        return (
          <MasterManager
            title="Departments"
            description="Manage organizational departments"
            items={state.departments}
            onAdd={(item) => handleMasterUpdate('add', 'DOC_DEPARTMENT', item)}
            onUpdate={(item) => handleMasterUpdate('update', 'DOC_DEPARTMENT', item)}
            onDelete={(id) => handleMasterUpdate('delete', 'DOC_DEPARTMENT', id)}
            showDescription
          />
        )
      case 'tags':
        return (
          <MasterManager
            title="Tag Master"
            description="Manage reusable document tags"
            items={state.tags}
            onAdd={(item) => handleMasterUpdate('add', 'DOC_TAG', item)}
            onUpdate={(item) => handleMasterUpdate('update', 'DOC_TAG', item)}
            onDelete={(id) => handleMasterUpdate('delete', 'DOC_TAG', id)}
            showColor
            showDescription={false}
          />
        )
      case 'statuses':
        return (
          <MasterManager
            title="Document Statuses"
            description="Manage document status types"
            items={state.statuses}
            onAdd={(item) => handleMasterUpdate('add', 'DOC_STATUS', item)}
            onUpdate={(item) => handleMasterUpdate('update', 'DOC_STATUS', item)}
            onDelete={(id) => handleMasterUpdate('delete', 'DOC_STATUS', id)}
            showColor
            showDescription={false}
          />
        )
      case 'firm-types':
        return (
          <MasterManager
            title="Firm Type Master"
            description="Manage firm types — Proprietorship, LLP, Pvt Ltd, etc."
            items={state.firmTypes}
            onAdd={(item) => handleMasterUpdate('add', 'FIRM_TYPE', item)}
            onUpdate={(item) => handleMasterUpdate('update', 'FIRM_TYPE', item)}
            onDelete={(id) => handleMasterUpdate('delete', 'FIRM_TYPE', id)}
            showDescription={false}
          />
        )
      case 'bid-categories':
        return (
          <MasterManager
            title="Bid Category Master"
            description="Manage bid categories — IT Equipment, Services, Medical, etc."
            items={state.bidCategories}
            onAdd={(item) => handleMasterUpdate('add', 'BID_CATEGORY', item)}
            onUpdate={(item) => handleMasterUpdate('update', 'BID_CATEGORY', item)}
            onDelete={(id) => handleMasterUpdate('delete', 'BID_CATEGORY', id)}
            showDescription={false}
          />
        )
      case 'item-categories':
        return (
          <MasterManager
            title="Item Category Master"
            description="Manage item categories used in Direct Link entries"
            items={state.itemCategories}
            onAdd={(item) => handleMasterUpdate('add', 'ITEM_CATEGORY', item)}
            onUpdate={(item) => handleMasterUpdate('update', 'ITEM_CATEGORY', item)}
            onDelete={(id) => handleMasterUpdate('delete', 'ITEM_CATEGORY', id)}
            showDescription={false}
          />
        )
      case 'clients':
        return (
          <MasterManager
            title="Client Master"
            description="Manage clients used in Direct Link entries"
            items={state.clients}
            onAdd={(item) => handleMasterUpdate('add', 'CLIENT', item)}
            onUpdate={(item) => handleMasterUpdate('update', 'CLIENT', item)}
            onDelete={(id) => handleMasterUpdate('delete', 'CLIENT', id)}
            showDescription={false}
          />
        )
      case 'expiry':
        return <ExpiryManagement />
      case 'search':
        return <AdvancedSearch />
      case 'audit':
        return <AuditTrail />
      case 'reports':
        return <Reports />
      case 'users':
        return <UserManagement />
      case 'roles':
        return <RoleManagement />
      case 'approvals':
        return <ApprovalsManagement />
      case 'notifications':
      case 'settings':
      case 'google-drive':
        return <Settings />
      case 'profile':
        return <Profile />
      case 'bids':
      case 'saved-bids':
      case 'bid-docs':
        return <BidManagement />
      case 'templates':
        return <TemplateManagement />
      case 'sheets':
        return <SpreadsheetDashboard />
      case 'direct-link':
        return <DirectLinkManagement />
      default:
        return <Dashboard />
    }
  }

  return (
    <div
      className={`flex min-h-screen ${darkMode ? 'bg-gray-950 text-gray-100' : 'bg-gray-50 text-gray-900'}`}
    >
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Header />
        <main className="flex-1 p-6 overflow-y-auto relative">
          {isDataLoading && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/60 dark:bg-gray-900/60 backdrop-blur-sm">
              <div className="flex flex-col items-center gap-3">
                <div className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
                <span className="text-sm font-medium text-gray-500">Loading data...</span>
              </div>
            </div>
          )}
          <div
            key={currentView}
            className="animate-page-in"
            onAnimationEnd={(e) => { e.currentTarget.style.animation = 'none' }}
          >
            {renderView()}
          </div>
        </main>
      </div>
    </div>
  )
}

export default function Page() {
  return <AppContent />
}
