'use client'
import { ShieldCheck, TrendingUp, AlertTriangle } from 'lucide-react'
import { compareWarranty, type WarrantyInfo } from './warranty'

// Highlights the warranty the bid asks for and, when we have offered a product, how our warranty compares.
// Higher than required = green "better offer"; equal = blue; lower = red.
export default function WarrantyBadge({ required, offered }: { required: WarrantyInfo | null; offered: WarrantyInfo | null }) {
  if (!required && !offered) return null
  const v = compareWarranty(required, offered)
  const chip = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border'
  return (
    <div className="flex flex-wrap items-center gap-2">
      {required && <span className={`${chip} bg-amber-100 text-amber-800 border-amber-300`}><ShieldCheck size={13} /> Warranty required: {required.label}</span>}
      {offered && <span className={`${chip} ${v === 'higher' ? 'bg-emerald-100 text-emerald-800 border-emerald-400' : v === 'lower' ? 'bg-red-100 text-red-700 border-red-300' : 'bg-sky-100 text-sky-800 border-sky-300'}`}>
        {v === 'higher' ? <TrendingUp size={13} /> : v === 'lower' ? <AlertTriangle size={13} /> : <ShieldCheck size={13} />}
        We offer: {offered.label}{v === 'higher' ? ' - higher than required' : v === 'lower' ? ' - below requirement' : v === 'meets' ? ' - meets requirement' : ''}
      </span>}
      {required && !offered && <span className="text-[11px] text-gray-500">Offered product ki warranty abhi save nahi hai.</span>}
    </div>
  )
}
