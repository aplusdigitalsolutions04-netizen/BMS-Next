import { HardDrive } from 'lucide-react'

// Shown only when a file is known to be missing from Google Drive (onDrive === false).
export default function DriveBadge({ onDrive, className = '' }: { onDrive: boolean | null | undefined; className?: string }) {
  if (onDrive !== false) return null
  return (
    <span title="This file is saved only on the server, not in Google Drive. Connect Google Drive in Settings, then press Migrate Existing Files."
      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-amber-100 text-amber-700 border border-amber-200 ${className}`}>
      <HardDrive size={10} /> Not on Drive
    </span>
  )
}
