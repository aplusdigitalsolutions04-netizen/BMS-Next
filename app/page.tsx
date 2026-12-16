'use client'

import { useApp } from '@/src/store/AppContext'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import axios from 'axios'
import { logAudit } from '@/src/utils/auditLogger'
import { FileText, Shield, Check, Bot, Bell, Loader2, Eye, EyeOff } from 'lucide-react'
import branding from '@/src/config/branding'

function LoginScreen() {
  const { state, dispatch } = useApp()
  const router = useRouter()
  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('password123')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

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
      router.push('/dashboard')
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

  const inputCls = 'appearance-none block w-full px-3.5 py-2.5 border border-emerald-900/10 placeholder-slate-400 text-slate-900 rounded-xl focus:outline-none focus:ring-2 transition-all text-sm bg-white/70'

  return (
    <div className="login-screen min-h-screen lg:h-screen lg:overflow-hidden font-sans relative flex flex-col">

      {/* Brand, top-left */}
      <div className="relative z-10 px-6 pt-5 sm:px-10 sm:pt-7 flex items-center gap-3 animate-heart-beat">
        {branding.logoPath ? (
          <img src={branding.logoPath} alt={appName} className="h-9 w-auto max-w-[170px] object-contain bg-white/95 rounded-xl px-2.5 py-1" />
        ) : (
          <>
            <div className="w-10 h-10 rounded-xl flex items-center justify-center shadow-md bg-gradient-to-br from-emerald-200 to-emerald-500">
              <FileText size={20} color="#052e22" />
            </div>
            <span className="text-sm font-black uppercase tracking-wide text-white">{appName}</span>
          </>
        )}
      </div>

      <div className="relative z-10 flex-1 w-full max-w-7xl mx-auto px-6 sm:px-10 py-6 grid grid-cols-1 lg:grid-cols-[1.15fr_1fr] items-center gap-8 lg:gap-12">

        {/* ── LEFT: marketing ── */}
        <div className="animate-fade-in-left text-white space-y-4 lg:space-y-5 max-w-xl">
          <div className="flex items-center gap-2">
            <span className="h-px w-8 inline-block bg-emerald-200" />
            <h5 className="text-[11px] font-black tracking-[0.28em] uppercase text-emerald-200">{branding.loginBadge}</h5>
          </div>

          <h1 className="font-black leading-[1.05] tracking-tight text-[clamp(2rem,4.4vw,3.6rem)]">
            {branding.loginHeadlinePre}{' '}
            <span className="text-emerald-200">{branding.loginHeadlineAccent}</span>{' '}
            {branding.loginHeadlinePost}
          </h1>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5 text-emerald-50/90 text-[13px] font-medium">
            {branding.loginFeatures.map((f, i) => (
              <div key={i} className="animate-feature-in flex items-start gap-2" style={{ animationDelay: `${0.4 + i * 0.08}s` }}>
                <Check size={13} className="shrink-0 mt-0.5 text-emerald-200" strokeWidth={3} />
                <span>{f}</span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-3 pt-1">
            {branding.loginChips.map((label, i) => (
              <div key={i} className="login-chip backdrop-blur-sm px-3.5 py-2.5 rounded-xl border border-white/20" style={{ animation: `floatCard 5s ease-in-out ${-i * 1.6}s infinite` }}>
                <div className="flex items-center gap-2 text-emerald-200 mb-0.5">
                  <b className="text-base font-extrabold">{String(i + 1).padStart(2, '0')}</b>
                  {chipIcons[i % chipIcons.length]}
                </div>
                <span className="text-[10px] font-bold text-white uppercase tracking-wider">{label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* ── RIGHT: login card ── */}
        <div className="login-card-wrap w-full max-w-[400px] justify-self-center lg:justify-self-end lg:mr-[4vw]">
          <div className="animate-zoom-in login-form-card relative backdrop-blur-md px-7 py-7 sm:px-8 rounded-3xl border">
            <p className="text-[11px] font-bold tracking-[0.2em] uppercase text-emerald-700 mb-1">{appName}</p>
            <h4 className="animate-back-in-right text-3xl font-black text-emerald-950 tracking-tight mb-5">Log in</h4>

            <div className="animate-back-in-up space-y-4">
              <div>
                <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1 block">Username or Email</label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
                  placeholder="Enter your username"
                  autoFocus
                  className={inputCls}
                  style={{ '--tw-ring-color': branding.accentColor } as React.CSSProperties}
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-600 uppercase tracking-wider mb-1 block">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
                    placeholder="••••••••"
                    className={`${inputCls} pr-11`}
                    style={{ '--tw-ring-color': branding.accentColor } as React.CSSProperties}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(v => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    title={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute inset-y-0 right-0 px-3 text-slate-500 hover:text-emerald-700 transition-colors"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {error && <p key={error + String(loading)} className="animate-shake text-red-500 text-sm font-medium">{error}</p>}

              <button
                onClick={handleLogin}
                disabled={loading}
                style={{ backgroundColor: branding.accentColor }}
                onMouseEnter={e => !loading && ((e.currentTarget as HTMLElement).style.backgroundColor = branding.accentDark)}
                onMouseLeave={e => ((e.currentTarget as HTMLElement).style.backgroundColor = branding.accentColor)}
                className="btn-shine w-full flex justify-center py-3 px-4 border border-transparent text-sm font-bold rounded-xl text-white focus:outline-none transition-all shadow-lg active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed uppercase tracking-widest"
              >
                {loading ? <Loader2 className="animate-spin" size={20} /> : 'LOG IN'}
              </button>

              <div className="flex flex-col items-center gap-1 text-xs">
                <button
                  type="button"
                  className="text-slate-500 font-medium transition-colors"
                  onMouseEnter={e => ((e.currentTarget as HTMLElement).style.color = branding.accentColor)}
                  onMouseLeave={e => ((e.currentTarget as HTMLElement).style.color = '')}
                >
                  Forgot Password?
                </button>
                <p className="text-[11px] text-slate-500">
                  <a href="/privacy-policy" className="hover:text-slate-700 underline">Privacy Policy</a>
                  <span className="mx-2">·</span>
                  <a href="/terms-of-service" className="hover:text-slate-700 underline">Terms of Service</a>
                </p>
              </div>
            </div>
          </div>
          <p className="animate-fade-in-delay mt-4 text-center text-[10px] text-emerald-100/70 font-bold tracking-[0.2em] uppercase">© {year} {appName}</p>
        </div>

      </div>
    </div>
  )
}

// The root route: shows the login screen when signed out, otherwise immediately hands off
// to the real /dashboard route (every other view now has its own real page under app/(app)).
export default function Page() {
  const { state } = useApp()
  const { isAuthenticated, isHydrated } = state
  const router = useRouter()

  useEffect(() => {
    if (isHydrated && isAuthenticated) {
      let target = '/dashboard'
      try {
        const saved = sessionStorage.getItem('postLoginPath')
        sessionStorage.removeItem('postLoginPath')
        if (saved && saved.startsWith('/') && !saved.startsWith('//') && saved !== '/') target = saved
      } catch { /* ignore */ }
      router.replace(target)
    }
  }, [isHydrated, isAuthenticated])

  // Also shown right after login while the dashboard route loads, so it is never a blank white page.
  if (!isHydrated || isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: 'radial-gradient(ellipse at 38% 50%, #2f7d65 0, #14513f 38%, #0b2f27 75%, #081f1a 100%)' }}>
        <div className="w-9 h-9 border-4 border-emerald-200 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  return <LoginScreen />
}
