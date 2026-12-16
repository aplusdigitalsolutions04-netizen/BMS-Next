'use client'
import { CheckCircle2, XCircle, UploadCloud } from 'lucide-react'
import { checkEligibility, splitRequiredDocuments } from '@/lib/eligibility'

export interface UploadedLite { id: string; title: string; fileName: string | null }

// Compulsory documents a bid asks for. Not uploaded yet = red; uploaded = green.
export default function RequiredDocsChecklist({ detailsText, uploaded, darkMode, onUpload }: {
  detailsText: string | null | undefined
  uploaded: UploadedLite[]
  darkMode: boolean
  onUpload?: (name: string) => void
}) {
  const required = splitRequiredDocuments(detailsText)
  if (required.length === 0) return null
  const rows = checkEligibility(required, uploaded.map(d => ({ id: d.id, title: d.title, keywords: d.fileName, category: null, expiryDate: null })))
  const done = rows.filter(r => r.status !== 'MISSING').length
  return (
    <div className={`rounded-2xl border p-4 ${darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'}`}>
      <div className="flex items-center gap-2 mb-3">
        <p className={`text-sm font-bold ${darkMode ? 'text-white' : 'text-gray-900'}`}>Compulsory documents</p>
        <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${done === rows.length ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>{done} / {rows.length} uploaded</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {rows.map((r, i) => {
          const ok = r.status !== 'MISSING'
          return (
            <span key={i} title={ok ? `Uploaded: ${r.matchedTitle}` : 'Not uploaded yet'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${ok ? 'bg-emerald-50 text-emerald-700 border-emerald-300' : 'bg-red-50 text-red-700 border-red-300'}`}>
              {ok ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
              {r.required}
              {!ok && onUpload && (
                <button onClick={() => onUpload(r.required)} className="ml-1 inline-flex items-center gap-1 text-[11px] underline underline-offset-2 hover:text-red-900"><UploadCloud size={11} />Upload</button>
              )}
            </span>
          )
        })}
      </div>
      <p className={`text-[11px] mt-2 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>Document ka title ya file name required naam se match hona chahiye, tab ye red se green hota hai.</p>
    </div>
  )
}
