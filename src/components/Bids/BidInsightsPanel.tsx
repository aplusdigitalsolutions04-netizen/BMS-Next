'use client'

import { useEffect, useState } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { Loader2, Pencil, Save, X, ShieldCheck, FileDown, CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';
import { useApp } from '../../store/AppContext';
import { exportBidReportPdf } from '../../utils/bidReport';
import { formatMoney, formatDateTime, daysUntil, toDateTimeLocal, getBidTheme } from './utils';
import type { SavedBid, EligibilityResult } from './types';
import WarrantyBadge from './WarrantyBadge';
import { parseWarranty, requiredWarrantyOf } from './warranty';
import { hasPerm } from '../../utils/permissions';

interface Props {
  bid: SavedBid;
  statusLabel: string | null;
  onUpdated: (patch: Partial<SavedBid>) => void;
}

export function deadlineBadge(bidEndDate: string | null | undefined): { text: string; tone: 'red' | 'amber' | 'green' | 'gray' } | null {
  const d = daysUntil(bidEndDate);
  if (d === null) return null;
  if (d < 0) return { text: 'Closed', tone: 'gray' };
  if (d === 0) return { text: 'Closes today', tone: 'red' };
  if (d <= 3) return { text: `${d}d left`, tone: 'red' };
  if (d <= 7) return { text: `${d}d left`, tone: 'amber' };
  return { text: `${d}d left`, tone: 'green' };
}

const STATUS_STYLE = {
  AVAILABLE: { icon: CheckCircle2, cls: 'text-emerald-600', label: 'Available' },
  EXPIRED: { icon: AlertTriangle, cls: 'text-amber-600', label: 'Expired' },
  MISSING: { icon: XCircle, cls: 'text-red-600', label: 'Missing' },
} as const;

export default function BidInsightsPanel({ bid, statusLabel, onUpdated }: Props) {
  const { state } = useApp();
  const { darkMode } = state;
  const { cardBg, textPrimary, textSecondary, divider, inputClass } = getBidTheme(darkMode);
  const firms = state.firms.filter(f => f.isActive !== false);
  const firmName = (id?: string | null) => state.firms.find(f => f.id === id)?.name || null;

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ firmId: '', department: '', bidEndDate: '', bidValue: '', emdAmount: '', epbgAmount: '' });

  const [checkFirmId, setCheckFirmId] = useState(bid.firmId || '');
  const [checking, setChecking] = useState(false);
  const [eligibility, setEligibility] = useState<EligibilityResult | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => { setCheckFirmId(bid.firmId || ''); setEligibility(null); }, [bid.id, bid.firmId]);

  function startEdit() {
    setForm({
      firmId: bid.firmId || '',
      department: bid.department || '',
      bidEndDate: toDateTimeLocal(bid.bidEndDate),
      bidValue: bid.bidValue != null ? String(bid.bidValue) : '',
      emdAmount: bid.emdAmount != null ? String(bid.emdAmount) : '',
      epbgAmount: bid.epbgAmount != null ? String(bid.epbgAmount) : '',
    });
    setEditing(true);
  }

  async function save() {
    setSaving(true);
    try {
      const payload = {
        firmId: form.firmId || null,
        department: form.department.trim() || null,
        bidEndDate: form.bidEndDate ? new Date(form.bidEndDate).toISOString() : null,
        bidValue: form.bidValue === '' ? null : Number(form.bidValue),
        emdAmount: form.emdAmount === '' ? null : Number(form.emdAmount),
        epbgAmount: form.epbgAmount === '' ? null : Number(form.epbgAmount),
      };
      const res = await axios.patch(`/api/bids/${bid.id}`, payload);
      onUpdated({
        firmId: res.data.firmId, department: res.data.department, bidEndDate: res.data.bidEndDate,
        bidValue: res.data.bidValue, emdAmount: res.data.emdAmount, epbgAmount: res.data.epbgAmount,
      });
      toast.success('Bid details updated');
      setEditing(false);
    } catch (e) {
      toast.error(axios.isAxiosError(e) && e.response?.data?.error ? e.response.data.error : 'Failed to update');
    } finally {
      setSaving(false);
    }
  }

  async function runCheck() {
    if (!checkFirmId) { toast.error('Select a firm first'); return; }
    setChecking(true);
    try {
      const res = await axios.get(`/api/bids/${bid.id}/eligibility`, { params: { firmId: checkFirmId } });
      setEligibility(res.data);
    } catch (e) {
      toast.error(axios.isAxiosError(e) && e.response?.data?.error ? e.response.data.error : 'Eligibility check failed');
    } finally {
      setChecking(false);
    }
  }

  async function downloadPdf() {
    setExporting(true);
    try {
      await exportBidReportPdf(bid, { firmName: firmName(bid.firmId), statusLabel, eligibility });
    } catch {
      toast.error('Failed to generate PDF');
    } finally {
      setExporting(false);
    }
  }

  const badge = deadlineBadge(bid.bidEndDate);
  const badgeCls = badge && {
    red: 'bg-red-100 text-red-700', amber: 'bg-amber-100 text-amber-700',
    green: 'bg-emerald-100 text-emerald-700', gray: 'bg-gray-200 text-gray-600',
  }[badge.tone];
  const label = `block text-[11px] font-semibold mb-1 ${textSecondary}`;
  const Fact = ({ name, value }: { name: string; value: React.ReactNode }) => (
    <div><p className={`text-[11px] font-semibold uppercase tracking-wide ${textSecondary}`}>{name}</p><p className={`text-sm font-semibold mt-0.5 ${textPrimary}`}>{value}</p></div>
  );

  return (
    <div className={`px-6 py-5 border-b ${divider} ${darkMode ? 'bg-gray-800/50' : 'bg-white'} space-y-5`}>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className={`text-sm font-bold ${textPrimary}`}>Bid Details</p>
        <div className="flex items-center gap-2">
          {hasPerm(state, 'download') && <button onClick={downloadPdf} disabled={exporting}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 text-rose-600 hover:bg-rose-100 transition disabled:opacity-50">
            {exporting ? <Loader2 size={13} className="animate-spin" /> : <FileDown size={13} />} PDF Report
          </button>}
          {!hasPerm(state, 'edit') ? null : !editing ? (
            <button onClick={startEdit} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${darkMode ? 'bg-gray-700 text-gray-200 hover:bg-gray-600' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}>
              <Pencil size={13} /> Edit
            </button>
          ) : (
            <>
              <button onClick={save} disabled={saving} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 transition disabled:opacity-50">
                {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />} Save
              </button>
              <button onClick={() => setEditing(false)} disabled={saving} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${darkMode ? 'bg-gray-700 text-gray-200' : 'bg-gray-100 text-gray-700'}`}>
                <X size={13} /> Cancel
              </button>
            </>
          )}
        </div>
      </div>

      {!editing ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          <Fact name="Firm" value={firmName(bid.firmId) || <span className={textSecondary}>Not linked</span>} />
          <Fact name="Department" value={bid.department || '--'} />
          <Fact name="Bid End Date" value={<span className="flex items-center gap-2 flex-wrap">{formatDateTime(bid.bidEndDate)}{badge && <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${badgeCls}`}>{badge.text}</span>}</span>} />
          <Fact name="Est. Bid Value" value={formatMoney(bid.bidValue)} />
          <Fact name="EMD" value={formatMoney(bid.emdAmount)} />
          <Fact name="EPBG" value={formatMoney(bid.epbgAmount)} />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div><label className={label}>Firm</label>
            <select value={form.firmId} onChange={e => setForm(f => ({ ...f, firmId: e.target.value }))} className={inputClass}>
              <option value="">Not linked</option>{firms.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select></div>
          <div><label className={label}>Department</label>
            <input value={form.department} onChange={e => setForm(f => ({ ...f, department: e.target.value }))} className={inputClass} /></div>
          <div><label className={label}>Bid End Date</label>
            <input type="datetime-local" value={form.bidEndDate} onChange={e => setForm(f => ({ ...f, bidEndDate: e.target.value }))} className={inputClass} /></div>
          <div><label className={label}>Est. Bid Value (₹)</label>
            <input type="number" min="0" value={form.bidValue} onChange={e => setForm(f => ({ ...f, bidValue: e.target.value }))} className={inputClass} /></div>
          <div><label className={label}>EMD Amount (₹)</label>
            <input type="number" min="0" value={form.emdAmount} onChange={e => setForm(f => ({ ...f, emdAmount: e.target.value }))} className={inputClass} /></div>
          <div><label className={label}>EPBG Amount (₹)</label>
            <input type="number" min="0" value={form.epbgAmount} onChange={e => setForm(f => ({ ...f, epbgAmount: e.target.value }))} className={inputClass} /></div>
        </div>
      )}

      <WarrantyBadge required={requiredWarrantyOf(bid.parameters, bid.buyerTerms)} offered={parseWarranty(bid.offeredProduct)} />

      <div className={`${cardBg} border rounded-xl p-4`}>
        <div className="flex items-center gap-2 flex-wrap">
          <ShieldCheck size={16} className="text-indigo-500" />
          <p className={`text-sm font-bold ${textPrimary}`}>Eligibility Check</p>
          <span className={`text-xs ${textSecondary}`}>Bid ke required documents vs firm ke documents</span>
          <div className="ml-auto flex items-center gap-2">
            <select value={checkFirmId} onChange={e => { setCheckFirmId(e.target.value); setEligibility(null); }} className={`${inputClass} !w-56 !py-1.5`}>
              <option value="">Select firm...</option>{firms.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
            <button onClick={runCheck} disabled={checking || !checkFirmId}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition disabled:opacity-50">
              {checking ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={13} />} Check
            </button>
          </div>
        </div>

        {eligibility && (
          eligibility.noRequirementsFound ? (
            <p className={`text-sm mt-3 ${textSecondary}`}>Is bid mein &quot;Document Details&quot; nahi mila, isliye check karne ke liye koi required document list nahi hai.</p>
          ) : (
            <div className="mt-3">
              <div className="flex gap-2 flex-wrap text-xs font-semibold mb-2">
                <span className="px-2 py-1 rounded-full bg-emerald-100 text-emerald-700">{eligibility.summary.available} Available</span>
                <span className="px-2 py-1 rounded-full bg-amber-100 text-amber-700">{eligibility.summary.expired} Expired</span>
                <span className="px-2 py-1 rounded-full bg-red-100 text-red-700">{eligibility.summary.missing} Missing</span>
                <span className={`px-2 py-1 ${textSecondary}`}>of {eligibility.summary.total} required - {eligibility.firm.name}</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead><tr className={`text-left ${textSecondary}`}><th className="py-1.5 pr-3">Required</th><th className="py-1.5 pr-3">Status</th><th className="py-1.5">Matched document</th></tr></thead>
                  <tbody>
                    {eligibility.rows.map((r, i) => {
                      const st = STATUS_STYLE[r.status];
                      const Icon = st.icon;
                      return (
                        <tr key={i} className={`border-t ${divider}`}>
                          <td className={`py-1.5 pr-3 ${textPrimary}`}>{r.required}</td>
                          <td className={`py-1.5 pr-3 font-semibold whitespace-nowrap ${st.cls}`}><Icon size={13} className="inline mr-1 -mt-0.5" />{st.label}</td>
                          <td className={`py-1.5 ${textSecondary}`}>{r.matchedTitle ? `${r.matchedTitle}${r.expiryDate ? ` (expiry ${new Date(r.expiryDate).toLocaleDateString('en-IN')})` : ''}` : '--'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className={`text-[11px] mt-2 ${textSecondary}`}>Matching document ke naam/category/keywords se hoti hai, isliye important documents ek baar khud verify kar lein.</p>
            </div>
          )
        )}
      </div>
    </div>
  );
}
