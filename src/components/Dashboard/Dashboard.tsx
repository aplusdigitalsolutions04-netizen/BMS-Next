'use client'

import { useApp } from '../../store/AppContext';
import { useRouter } from 'next/navigation';
import { useState, useEffect, useRef, useMemo } from 'react';
import axios from 'axios';
import EmptyState from '../UI/EmptyState';
import TodayPanel from './TodayPanel';
import { useUiTheme } from '../../hooks/useUiTheme';
import {
  Building2, FileText, Upload, AlertTriangle, XCircle, Activity,
  ArrowRight, ChevronDown, Filter, Sparkles, Hash, Calendar, BarChart2, ShieldCheck, CheckCircle2, Hand
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  PieChart, Pie, Cell, ResponsiveContainer, AreaChart, Area
} from 'recharts';

//  Animated Counter Hook 
function useCountUp(target: number, duration = 1200, start = true) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!start || target === 0) {
      setCount(target);
      return;
    }
    let startTime: number | null = null;
    const from = 0;

    const step = (timestamp: number) => {
      if (!startTime) startTime = timestamp;
      const progress = Math.min((timestamp - startTime) / duration, 1);
      // Ease-out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      setCount(Math.floor(from + (target - from) * eased));
      if (progress < 1) requestAnimationFrame(step);
      else setCount(target);
    };

    requestAnimationFrame(step);
  }, [target, duration, start]);

  return count;
}

//  Individual Animated Stat Card 
function StatCard({
  label, value, icon, color, change, isString, animate, onClick, delay = 0
}: {
  label: string;
  value: number | string;
  icon: React.ReactNode;
  color: string;
  change: string;
  isString?: boolean;
  animate: boolean;
  onClick?: () => void;
  delay?: number;
}) {
  const { state } = useApp();
  const { darkMode } = state;
  const numericVal = typeof value === 'number' ? value : 0;
  const counted = useCountUp(numericVal, 1200, animate);

  const displayValue = isString ? value : counted;

  // Soft tinted icon circle per hue (the `color` prop still carries the hue name).
  const hue = (color.match(/from-(\w+)-/) || [])[1] || 'stone';
  const tints: Record<string, string> = {
    blue: 'bg-blue-50 text-blue-600', emerald: 'bg-emerald-50 text-emerald-600', violet: 'bg-violet-50 text-violet-600',
    amber: 'bg-amber-50 text-amber-600', red: 'bg-red-50 text-red-600', pink: 'bg-pink-50 text-pink-600',
  };
  const tintDark: Record<string, string> = {
    blue: 'bg-blue-500/10 text-blue-400', emerald: 'bg-emerald-500/10 text-emerald-400', violet: 'bg-violet-500/10 text-violet-400',
    amber: 'bg-amber-500/10 text-amber-400', red: 'bg-red-500/10 text-red-400', pink: 'bg-pink-500/10 text-pink-400',
  };
  const tint = (darkMode ? tintDark : tints)[hue] || (darkMode ? 'bg-gray-700 text-gray-300' : 'bg-stone-100 text-stone-600');

  return (
    <div
      onClick={onClick}
      style={{ animationDelay: `${delay}ms` }}
      className={`stat-card relative overflow-hidden animate-card-in ${darkMode ? 'bg-gray-900 border-gray-800' : 'bg-white border-stone-200'}
        rounded-2xl border p-4 sm:p-5 flex items-center gap-3 sm:gap-4 transition-all duration-200 group
        ${onClick ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-md' : ''}
      `}
    >
      <div className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full flex items-center justify-center flex-shrink-0 transition-transform duration-200 group-hover:scale-105 ${tint}`}>
        {icon}
      </div>
      <div className="min-w-0">
        <p className={`text-xl sm:text-2xl font-semibold tabular-nums leading-tight ${darkMode ? 'text-white' : 'text-stone-900'}`}>
          {displayValue}
        </p>
        <p className={`text-sm font-medium ${darkMode ? 'text-gray-400' : 'text-stone-600'}`}>{label}</p>
        <p className={`text-xs ${darkMode ? 'text-gray-500' : 'text-stone-400'}`}>{change}</p>
      </div>
    </div>
  );
}

// Documents are often saved without a status code, which left every status count at 0. When a
// document has none, fall back to what its own fields say (archived / past expiry / otherwise active).
function effectiveStatus(d: { statusId?: string; isArchived?: boolean; expiryDate?: string }): string {
  if (d.statusId) return d.statusId;
  if (d.isArchived) return 'ARCHIVED';
  if (d.expiryDate && new Date(d.expiryDate).getTime() < Date.now()) return 'EXPIRED';
  return 'ACTIVE';
}

interface SavedBid {
  id: string;
  gemOrderId: string | null;
  title: string;
  fileName: string;
  uploadedBy: string | null;
  bidStatus?: string | null;
  createdOn: string;
}

//  Main Dashboard 
export default function Dashboard() {
  const { state } = useApp();
  const { darkMode, firms, documents, expiryAlerts, auditLogs } = state;
  const router = useRouter();
  const navigate = (view: string) => router.push(`/${view}`);
  const emerald = useUiTheme() === 'glass';          // emerald glass look, light or dark
  const glass = emerald && !darkMode;

  const [selectedFirmId, setSelectedFirmId] = useState<string>('all');
  const [firmDropdownOpen, setFirmDropdownOpen] = useState(false);
  const [animateCounters, setAnimateCounters] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  //  Bids state 
  const [savedBids, setSavedBids] = useState<SavedBid[]>([]);

  useEffect(() => {
    axios.get('/api/bids')
      .then(res => setSavedBids(res.data))
      .catch(() => {});
  }, []);

  // Trigger counter animation on mount
  useEffect(() => {
    const timer = setTimeout(() => setAnimateCounters(true), 100);
    return () => clearTimeout(timer);
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setFirmDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  //  Filtered data based on selected firm
  const activeFirms = useMemo(() => firms.filter(f => !f.isDeleted), [firms]);

  const filteredDocs = useMemo(() => documents.filter(d => {
    if (d.isDeleted) return false;
    if (selectedFirmId !== 'all') return d.firmId === selectedFirmId;
    return true;
  }), [documents, selectedFirmId]);

  const selectedFirmName = useMemo(() =>
    selectedFirmId === 'all'
      ? 'All Firms'
      : activeFirms.find(f => f.id === selectedFirmId)?.name || 'All Firms',
    [selectedFirmId, activeFirms]
  );

  //  Stats
  const totalFirms = activeFirms.length;
  const totalDocs = filteredDocs.length;

  const today = new Date().toISOString().split('T')[0];
  const docsToday = filteredDocs.filter(d => d.uploadDate?.startsWith(today)).length;

  const expired = useMemo(() => filteredDocs.filter(d => effectiveStatus(d) === 'EXPIRED').length, [filteredDocs]);
  const expiring = useMemo(() => filteredDocs.filter(d => {
    if (!d.expiryDate || effectiveStatus(d) !== 'ACTIVE') return false;
    const days = (new Date(d.expiryDate).getTime() - new Date().getTime()) / (1000 * 3600 * 24);
    return days > 0 && days <= 60;
  }).length, [filteredDocs]);

  //  Real Monthly Upload Trend
  const monthlyUploads = useMemo(() => {
    const now = new Date();
    const months: { month: string; uploads: number; label: string }[] = [];

    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const year = d.getFullYear();
      const month = d.getMonth();
      const label = d.toLocaleString('default', { month: 'short' });
      const key = `${year}-${String(month + 1).padStart(2, '0')}`;

      const count = filteredDocs.filter(doc => {
        if (!doc.uploadDate && !doc.createdOn) return false;
        const dateStr = doc.uploadDate || doc.createdOn || '';
        return dateStr.startsWith(key);
      }).length;

      months.push({ month: label, uploads: count, label: key });
    }
    return months;
  }, [filteredDocs]);

  //  Chart data
  const firmDocCounts = useMemo(() =>
    activeFirms.map(f => ({
      name: f.name.split(' ').slice(0, 2).join(' '),
      documents: documents.filter(d => d.firmId === f.id && !d.isDeleted).length,
    })).filter(f => f.documents > 0),
    [activeFirms, documents]
  );

  const statusDistribution = useMemo(() => [
    { name: 'Active', value: filteredDocs.filter(d => effectiveStatus(d) === 'ACTIVE').length, color: '#10b981' },
    { name: 'Expired', value: filteredDocs.filter(d => effectiveStatus(d) === 'EXPIRED').length, color: '#ef4444' },
    { name: 'Archived', value: filteredDocs.filter(d => effectiveStatus(d) === 'ARCHIVED').length, color: '#6b7280' },
    { name: 'Under Review', value: filteredDocs.filter(d => effectiveStatus(d) === 'PENDING_REVIEW').length, color: '#f59e0b' },
  ].filter(s => s.value > 0), [filteredDocs]);

  const filteredExpiryAlerts = useMemo(() => expiryAlerts.filter(a => {
    if (a.isAcknowledged) return false;
    if (selectedFirmId !== 'all') {
      const doc = documents.find(d => d.id === a.documentId);
      return doc?.firmId === selectedFirmId;
    }
    return true;
  }), [expiryAlerts, selectedFirmId, documents]);

  const filteredAuditLogs = useMemo(() =>
    selectedFirmId === 'all'
      ? auditLogs
      : auditLogs.filter(log => log.details?.toLowerCase().includes(selectedFirmName.toLowerCase())),
    [selectedFirmId, auditLogs, selectedFirmName]
  );

  //  Styles 
  const cardBg = darkMode ? 'bg-gray-900 border-gray-800' : 'bg-white border-stone-200';
  const textPrimary = darkMode ? 'text-white' : 'text-stone-900';
  const textSecondary = darkMode ? 'text-gray-400' : 'text-gray-500';

  const stats: Array<{
    label: string; value: number; icon: React.ReactElement; color: string;
    change: string; isString?: boolean; onClick?: () => void;
  }> = [
    {
      label: selectedFirmId === 'all' ? 'Total Firms' : 'Selected Firm',
      value: selectedFirmId === 'all' ? totalFirms : 1,
      icon: <Building2 size={24} />,
      color: 'from-blue-500 to-blue-600',
      change: 'Active firms',
      onClick: () => navigate('firms')
    },
    {
      label: 'Total Documents',
      value: totalDocs,
      icon: <FileText size={24} />,
      color: 'from-emerald-500 to-emerald-600',
      change: selectedFirmId === 'all' ? 'All documents' : `in ${selectedFirmName}`,
      onClick: () => navigate('documents')
    },
    {
      label: 'Uploaded Today',
      value: docsToday,
      icon: <Upload size={24} />,
      color: 'from-violet-500 to-violet-600',
      change: 'Today',
    },
    {
      label: 'Expiring Soon',
      value: expiring,
      icon: <AlertTriangle size={24} />,
      color: 'from-amber-500 to-amber-600',
      change: 'Within 60 days',
      onClick: () => navigate('expiry')
    },
    {
      label: 'Expired',
      value: expired,
      icon: <XCircle size={24} />,
      color: 'from-red-500 to-red-600',
      change: 'Action needed',
      onClick: () => navigate('expiry')
    },
    {
      label: 'Saved Bids',
      value: savedBids.length,
      icon: <Sparkles size={24} />,
      color: 'from-violet-500 to-purple-600',
      change: 'AI analysed tenders',
      onClick: () => navigate('saved-bids'),
    },
    {
      label: 'Audit Events',
      value: auditLogs.length,
      icon: <BarChart2 size={24} />,
      color: 'from-pink-500 to-rose-600',
      change: 'Total system activities',
      onClick: () => navigate('audit'),
    },
  ];

  const pendingApprovals = documents.filter(d => !d.isDeleted && d.approvalStatus === 'PENDING' && d.bidDocumentId).length;

  return (
    <div className="space-y-6">

      {/*  Welcome + Firm Filter  */}
      <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 ${emerald ? 'emerald-hero' : ''}`}>
        {/* Left: welcome text */}
        <div>
          <h1 className={`text-xl sm:text-2xl font-semibold ${textPrimary}`}>
            Welcome back, {state.currentUser.fullName}!{emerald && <Hand size={22} className="animate-wave ml-2 -mt-1 text-emerald-300" />}
          </h1>
          <p className={`text-sm mt-1 ${textSecondary}`}>
            {new Date().toLocaleDateString('en-IN', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
          </p>
        </div>

        {/* Right: firm filter dropdown */}
        <div className="flex items-center gap-3 sm:flex-shrink-0">
          {/* Active filter badge */}
          {selectedFirmId !== 'all' && (
            <div className={`hidden sm:flex items-center gap-2 px-3 py-2 rounded-xl border text-sm font-medium
              ${darkMode ? 'bg-blue-900/30 border-blue-700/50 text-blue-300' : 'bg-blue-50 border-blue-200 text-blue-700'}`}>
              <div className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
              <span className="truncate max-w-[120px]">{selectedFirmName}</span>
              <button
                onClick={() => {
                  setSelectedFirmId('all');
                  setAnimateCounters(false);
                  setTimeout(() => setAnimateCounters(true), 50);
                }}
                className="ml-1 hover:text-red-400 transition text-lg leading-none"
                title="Clear filter"
              >&times;</button>
            </div>
          )}

          {/* Dropdown */}
          <div className="relative w-full sm:w-auto" ref={dropdownRef}>
            <button
              onClick={() => setFirmDropdownOpen(!firmDropdownOpen)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition border w-full sm:w-auto sm:min-w-[200px] justify-between
                ${darkMode
                  ? 'bg-gray-800 border-gray-700 text-white hover:bg-gray-700'
                  : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50 shadow-sm'
                }`}
            >
              <span className="flex items-center gap-2">
                <Filter size={15} className="text-blue-500 flex-shrink-0" />
                <span className="truncate max-w-[140px]">{selectedFirmName}</span>
              </span>
              <ChevronDown size={15} className={`ml-2 flex-shrink-0 transition-transform duration-200 ${
                firmDropdownOpen ? 'rotate-180 text-blue-500' : 'text-gray-400'
              }`} />
            </button>

            {firmDropdownOpen && (
              <div className={`absolute right-0 top-full mt-2 w-full sm:w-72 rounded-2xl border shadow-2xl z-[100]
                ${darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'}`}>
                <div className="p-2 max-h-72 overflow-y-auto">
                  <button
                    onClick={() => {
                      setSelectedFirmId('all');
                      setFirmDropdownOpen(false);
                      setAnimateCounters(false);
                      setTimeout(() => setAnimateCounters(true), 50);
                    }}
                    className={`w-full text-left px-3 py-2.5 rounded-xl text-sm transition flex items-center gap-2
                      ${selectedFirmId === 'all'
                        ? 'bg-blue-500 text-white font-medium'
                        : darkMode ? 'text-gray-300 hover:bg-gray-700' : 'text-gray-700 hover:bg-gray-100'
                      }`}
                  >
                    <Building2 size={14} className="flex-shrink-0" />
                    <span>All Firms</span>
                    <span className={`ml-auto text-xs px-2 py-0.5 rounded-full
                      ${selectedFirmId === 'all' ? 'bg-white/25 text-white' : darkMode ? 'bg-gray-700 text-gray-400' : 'bg-gray-100 text-gray-500'}`}>
                      {activeFirms.length}
                    </span>
                  </button>

                  <div className={`my-1.5 border-t ${darkMode ? 'border-gray-700' : 'border-gray-100'}`} />

                  {activeFirms.map(firm => {
                    const firmDocCount = documents.filter(d => d.firmId === firm.id && !d.isDeleted).length;
                    return (
                      <button
                        key={firm.id}
                        onClick={() => {
                          setSelectedFirmId(firm.id);
                          setFirmDropdownOpen(false);
                          setAnimateCounters(false);
                          setTimeout(() => setAnimateCounters(true), 50);
                        }}
                        className={`w-full text-left px-3 py-2.5 rounded-xl text-sm transition flex items-center gap-2 mt-0.5
                          ${selectedFirmId === firm.id
                            ? 'bg-blue-500 text-white font-medium'
                            : darkMode ? 'text-gray-300 hover:bg-gray-700' : 'text-gray-700 hover:bg-gray-100'
                          }`}
                      >
                        <Building2 size={14} className="flex-shrink-0" />
                        <span className="truncate flex-1">{firm.name}</span>
                        <span className={`text-xs px-2 py-0.5 rounded-full flex-shrink-0
                          ${selectedFirmId === firm.id ? 'bg-white/25 text-white' : darkMode ? 'bg-gray-700 text-gray-400' : 'bg-gray-100 text-gray-500'}`}>
                          {firmDocCount}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>


      {/*  Needs attention  */}
      {(() => {
        // Counted from the same expiry alerts the "Expiry Alerts" card below lists, so the two agree.
        const expiredAlerts = filteredExpiryAlerts.filter(a => a.daysRemaining < 0).length;
        const soonAlerts = filteredExpiryAlerts.filter(a => a.daysRemaining >= 0).length;
        const chips = [
          { n: expiredAlerts, label: expiredAlerts === 1 ? 'expired document' : 'expired documents', icon: <XCircle size={16} />, to: 'expiry',
            cls: darkMode ? 'bg-red-500/10 text-red-300 border-red-500/20' : 'bg-red-50 text-red-700 border-red-100' },
          { n: soonAlerts, label: 'expiring soon', icon: <AlertTriangle size={16} />, to: 'expiry',
            cls: darkMode ? 'bg-amber-500/10 text-amber-300 border-amber-500/20' : 'bg-amber-50 text-amber-800 border-amber-100' },
          { n: pendingApprovals, label: pendingApprovals === 1 ? 'approval pending' : 'approvals pending', icon: <ShieldCheck size={16} />, to: 'approvals',
            cls: darkMode ? 'bg-gray-800 text-gray-200 border-gray-700' : 'bg-stone-100 text-stone-700 border-stone-200' },
        ].filter(c => c.n > 0);
        if (state.isDataLoading) return null;
        if (chips.length === 0) {
          return (
            <div className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-sm font-medium ${
              darkMode ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20' : 'bg-emerald-50 text-emerald-700 border-emerald-100'
            }`}>
              <CheckCircle2 size={16} /> All clear. Nothing needs your attention.
            </div>
          );
        }
        return (
          <div className="flex flex-wrap gap-2 sm:gap-3">
            {chips.map(c => (
              <button
                key={c.label}
                onClick={() => navigate(c.to)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-sm font-medium transition hover:-translate-y-0.5 hover:shadow-sm ${c.cls}`}
              >
                {c.icon}
                <span><b className="font-semibold">{c.n}</b> {c.label}</span>
                <ArrowRight size={14} className="opacity-60" />
              </button>
            ))}
          </div>
        );
      })()}


      <TodayPanel darkMode={darkMode} />

      {/*  Stats Grid  */}
      <div className="grid grid-cols-2 xl:grid-cols-4 2xl:grid-cols-7 gap-3 sm:gap-4 [&>*:last-child]:col-span-2 2xl:[&>*:last-child]:col-span-1">
        {stats.map((s, i) => (
          <StatCard
            key={`${selectedFirmId}-${i}`}
            label={s.label}
            value={s.value}
            icon={s.icon}
            color={s.color}
            change={s.change}
            isString={s.isString}
            animate={animateCounters}
            onClick={s.onClick}
            delay={i * 70}
          />
        ))}
      </div>

      {/*  Bids by status  */}
      {savedBids.length > 0 && (() => {
        const labels: Record<string, string> = {
          EVAL_SINGLE_PACKET: 'Single packet evaluation', FIN_EVAL_TWO_PACKET: 'Financial evaluation',
          TECH_EVALUATED: 'Technical evaluated', BID_RA_AWARDED: 'Awarded', NOT_SET: 'Status not set',
        };
        const palette = emerald ? ['#087b59', '#14976d', '#61a98e', '#83d6ad', '#0b302a', '#c3e9d6'] : ['#44403c', '#d97706', '#0f766e', '#64748b', '#9a3412', '#a8a29e'];
        const counts = new Map<string, number>();
        savedBids.forEach(b => { const k = b.bidStatus || 'NOT_SET'; counts.set(k, (counts.get(k) || 0) + 1); });
        const rows = [...counts.entries()].map(([k, n], i) => ({ key: k, label: labels[k] || k, n, color: palette[i % palette.length] }));
        return (
          <div className={`${cardBg} scroll-reveal rounded-2xl border p-4 sm:p-6`}>
            <div className="flex items-center justify-between mb-4">
              <h3 className={`text-lg font-semibold ${textPrimary}`}>Bids by status</h3>
              <button onClick={() => navigate('saved-bids')} className="text-sm text-amber-700 hover:text-amber-800 flex items-center gap-1">
                View all <ArrowRight size={14} />
              </button>
            </div>
            <div className={`flex h-3 rounded-full overflow-hidden ${darkMode ? 'bg-gray-800' : 'bg-stone-100'}`}>
              {rows.map(r => (
                <div key={r.key} title={`${r.label}: ${r.n}`} style={{ width: `${(r.n / savedBids.length) * 100}%`, backgroundColor: r.color }} className="transition-all duration-500" />
              ))}
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-2 mt-3">
              {rows.map(r => (
                <div key={r.key} className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: r.color }} />
                  <span className={`text-xs ${textSecondary}`}>{r.label} <b className={`font-semibold ${textPrimary}`}>{r.n}</b></span>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/*  Charts Row  */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        {/* Documents per Firm */}
        <div className={`${cardBg} scroll-reveal rounded-2xl border p-4 sm:p-6`}>
          <h3 className={`text-lg font-semibold ${textPrimary} mb-4`}>Documents per Firm</h3>
          {firmDocCounts.length === 0 ? (
            <div className={`h-64 flex items-center justify-center ${textSecondary} text-sm`}>No data available</div>
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={firmDocCounts}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke={darkMode ? '#374151' : '#f5f5f4'} />
                <XAxis dataKey="name" tick={{ fill: darkMode ? '#9ca3af' : '#78716c', fontSize: 12 }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                <YAxis width={32} tick={{ fill: darkMode ? '#9ca3af' : '#78716c', fontSize: 12 }} allowDecimals={false} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: darkMode ? '#1f2937' : '#fff',
                    border: `1px solid ${darkMode ? '#374151' : '#e7e5e4'}`,
                    borderRadius: '12px',
                    boxShadow: '0 4px 14px rgba(0,0,0,0.06)',
                  }}
                  labelStyle={{ color: darkMode ? '#fff' : '#1c1917' }}
                  cursor={{ fill: darkMode ? 'rgba(255,255,255,0.04)' : 'rgba(120,113,108,0.08)' }}
                />
                <Bar dataKey="documents" radius={[8, 8, 0, 0]} maxBarSize={48} animationDuration={1100} animationEasing="ease-out">
                  {firmDocCounts.map((_, i) => (
                    <Cell key={i} fill={emerald && firmDocCounts[i].documents === Math.max(...firmDocCounts.map(f => f.documents)) ? '#087b59' : (darkMode && !emerald ? ['#d6d3d1', '#fbbf24', '#5eead4', '#94a3b8', '#fb923c'] : emerald ? ['#61a98e', '#83d6ad', '#a6dfc8', '#3fae8b', '#c3e9d6'] : ['#44403c', '#d97706', '#0f766e', '#64748b', '#9a3412'])[i % 5]} />
                  ))}
                </Bar>
                <defs>
                  <linearGradient id="blueGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3b82f6" />
                    <stop offset="100%" stopColor="#6366f1" />
                  </linearGradient>
                </defs>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Real Monthly Uploads */}
        <div className={`${cardBg} scroll-reveal rounded-2xl border p-4 sm:p-6`}>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className={`text-lg font-semibold ${textPrimary}`}>Upload Trend</h3>
              <p className={`text-xs mt-0.5 ${textSecondary}`}>Last 6 months - Real data</p>
            </div>
            <span className={`text-xs px-2 py-1 rounded-lg font-medium
              ${darkMode ? 'bg-amber-900/40 text-amber-300' : 'bg-amber-50 text-amber-700'}`}>
              {filteredDocs.length} total docs
            </span>
          </div>
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={monthlyUploads}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" stroke={darkMode ? '#374151' : '#f5f5f4'} />
              <XAxis dataKey="month" tick={{ fill: darkMode ? '#9ca3af' : '#78716c', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis width={32} tick={{ fill: darkMode ? '#9ca3af' : '#78716c', fontSize: 12 }} allowDecimals={false} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: darkMode ? '#1f2937' : '#fff',
                  border: `1px solid ${darkMode ? '#374151' : '#e7e5e4'}`,
                  borderRadius: '12px',
                  boxShadow: '0 4px 14px rgba(0,0,0,0.06)',
                }}
                formatter={(val) => [`${val ?? 0} documents`, 'Uploaded']}
              />
              <defs>
                <linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={emerald ? '#14976d' : '#f59e0b'} stopOpacity={0.30} />
                  <stop offset="100%" stopColor={emerald ? '#14976d' : '#f59e0b'} stopOpacity={0} />
                </linearGradient>
              </defs>
              <Area type="monotone" dataKey="uploads" animationDuration={1500} animationEasing="ease-out" stroke={emerald ? '#087b59' : '#d97706'} fill="url(#areaGradient)" strokeWidth={2.5} dot={{ fill: emerald ? '#087b59' : '#d97706', r: 4, strokeWidth: 2, stroke: '#fff' }} activeDot={{ r: 6 }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/*  Bottom Row  */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-6">
        {/* Status Distribution */}
        <div className={`${cardBg} scroll-reveal rounded-2xl border p-4 sm:p-6`}>
          <h3 className={`text-lg font-semibold ${textPrimary} mb-4`}>Document Status</h3>
          {statusDistribution.length === 0 ? (
            <EmptyState icon={<FileText size={22} />} title="No documents yet" hint="Upload a document to see its status here." actionLabel="Go to Documents" onAction={() => navigate('documents')} />
          ) : (
            <>
              <div className="relative">
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={statusDistribution} cx="50%" cy="50%" innerRadius={58} outerRadius={80} paddingAngle={3} dataKey="value" stroke="none" animationDuration={1300} animationEasing="ease-out">
                    {statusDistribution.map((entry, index) => (
                      <Cell key={index} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: darkMode ? '#1f2937' : '#fff',
                      border: `1px solid ${darkMode ? '#374151' : '#e7e5e4'}`,
                      borderRadius: '12px',
                      boxShadow: '0 4px 14px rgba(0,0,0,0.06)',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className={`text-2xl font-semibold tabular-nums ${textPrimary}`}>{filteredDocs.length}</span>
                <span className={`text-[11px] ${textSecondary}`}>documents</span>
              </div>
              </div>
              <div className="flex flex-wrap gap-3 mt-2 justify-center">
                {statusDistribution.map((s, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: s.color }} />
                    <span className={`text-xs ${textSecondary}`}>{s.name} ({s.value})</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Expiry Alerts */}
        <div className={`${cardBg} scroll-reveal rounded-2xl border p-4 sm:p-6`}>
          <div className="flex items-center justify-between mb-4">
            <h3 className={`text-lg font-semibold ${textPrimary}`}>Expiry Alerts</h3>
            <button
              onClick={() => navigate('expiry')}
              className="text-sm text-amber-700 hover:text-amber-800 flex items-center gap-1"
            >
              View all <ArrowRight size={14} />
            </button>
          </div>
          <div className="space-y-3">
            {filteredExpiryAlerts.slice(0, 5).length === 0 ? (
              <EmptyState icon={<CheckCircle2 size={22} />} title="No expiry alerts" hint={`Nothing is expiring for ${selectedFirmName}.`} />
            ) : (
              filteredExpiryAlerts.slice(0, 5).map(alert => (
                <div key={alert.id} className={`flex items-start gap-3 p-3 rounded-xl ${darkMode ? 'bg-gray-800/60' : 'bg-stone-50'}`}>
                  <div className={`w-2 h-2 rounded-full mt-2 flex-shrink-0 ${
                    alert.alertLevel === 'expired' ? 'bg-red-500'
                    : alert.alertLevel === '7days' ? 'bg-orange-500'
                    : alert.alertLevel === '15days' ? 'bg-yellow-500'
                    : 'bg-blue-500'
                  }`} />
                  <div className="min-w-0">
                    <p className={`text-sm font-medium truncate ${textPrimary}`}>{alert.documentTitle}</p>
                    <p className={`text-xs ${textSecondary}`}>{alert.firmName}</p>
                    <p className={`text-xs mt-0.5 ${
                      alert.daysRemaining < 0 ? 'text-red-500'
                      : alert.daysRemaining <= 7 ? 'text-orange-500'
                      : 'text-yellow-500'
                    }`}>
                      {alert.daysRemaining < 0
                        ? `Expired ${Math.abs(alert.daysRemaining)} days ago`
                        : `Expires in ${alert.daysRemaining} days`
                      }
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Activity */}
        <div className={`${cardBg} scroll-reveal rounded-2xl border p-4 sm:p-6`}>
          <div className="flex items-center justify-between mb-4">
            <h3 className={`text-lg font-semibold ${textPrimary}`}>Recent Activity</h3>
            <button
              onClick={() => navigate('audit')}
              className="text-sm text-amber-700 hover:text-amber-800 flex items-center gap-1"
            >
              View all <ArrowRight size={14} />
            </button>
          </div>
          {filteredAuditLogs.length === 0 && (
            <EmptyState icon={<Activity size={22} />} title="No activity yet" hint="Actions on firms, documents and bids will show up here." />
          )}
          <div className="space-y-3">
            {filteredAuditLogs.slice(0, 5).map(log => (
              <div key={log.id} className="flex items-start gap-3">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
                  log.action === 'Login' ? 'bg-green-100 text-green-600'
                  : log.action === 'Create' ? 'bg-blue-100 text-blue-600'
                  : log.action === 'Upload' ? 'bg-violet-100 text-violet-600'
                  : log.action === 'Update' ? 'bg-amber-100 text-amber-600'
                  : log.action === 'Download' ? 'bg-cyan-100 text-cyan-600'
                  : log.action === 'Archive' ? 'bg-gray-100 text-gray-600'
                  : 'bg-gray-100 text-gray-600'
                }`}>
                  <Activity size={14} />
                </div>
                <div className="min-w-0">
                  <p className={`text-sm ${textPrimary}`}>
                    <span className="font-medium">{log.userName}</span> &middot; {log.action}
                  </p>
                  <p className={`text-xs ${textSecondary} truncate`}>{log.details}</p>
                  <p className={`text-xs ${darkMode ? 'text-gray-500' : 'text-gray-400'}`}>
                    {new Date(log.dateTime).toLocaleString()}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Bids */}
        <div className={`${cardBg} scroll-reveal rounded-2xl border p-4 sm:p-6`}>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${darkMode ? 'bg-violet-900/40 text-violet-400' : 'bg-violet-50 text-violet-600'}`}>
                <Sparkles size={15} />
              </div>
              <h3 className={`text-lg font-semibold ${textPrimary}`}>Recent Bids</h3>
            </div>
            <button
              onClick={() => navigate('saved-bids')}
              className="text-sm text-amber-700 hover:text-amber-800 flex items-center gap-1"
            >
              View all <ArrowRight size={14} />
            </button>
          </div>

          {savedBids.length === 0 ? (
            <div className={`flex flex-col items-center justify-center py-8 text-center`}>
              <Sparkles size={32} className={`mb-2 ${darkMode ? 'text-gray-600' : 'text-gray-300'}`} />
              <p className={`text-sm ${textSecondary}`}>No bids saved yet</p>
              <button
                onClick={() => navigate('bids')}
                className="mt-3 text-xs text-violet-500 hover:text-violet-600 font-medium"
              >
                Analyse a tender PDF
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {savedBids.slice(0, 5).map(bid => (
                <div
                  key={bid.id}
                  onClick={() => navigate('saved-bids')}
                  className={`flex items-start gap-3 p-3 rounded-xl cursor-pointer transition ${
                    darkMode ? 'bg-gray-800/60 hover:bg-gray-800' : 'bg-stone-50 hover:bg-stone-100'
                  }`}
                >
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
                    darkMode ? 'bg-violet-900/40 text-violet-400' : 'bg-violet-100 text-violet-600'
                  }`}>
                    <FileText size={14} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm font-medium truncate ${textPrimary}`}>{bid.title}</p>
                    {bid.gemOrderId && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 px-1.5 py-0.5 rounded mt-0.5">
                        <Hash size={9} />{bid.gemOrderId}
                      </span>
                    )}
                    <p className={`text-xs flex items-center gap-1 mt-0.5 ${textSecondary}`}>
                      <Calendar size={10} />
                      {new Date(bid.createdOn).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

    </div>
  );
}


