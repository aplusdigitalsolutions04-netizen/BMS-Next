import toast from 'react-hot-toast'

// The server answers an upload with `driveWarning` when the file could not go to Google Drive and was kept on the
// server's own disk instead. Tell the user (one message, even during a bulk upload).
export function notifyDriveWarning(data: unknown) {
  const w = (data as { driveWarning?: string | null } | null)?.driveWarning
  if (!w) return
  toast(`Saved on the server only - NOT in Google Drive. ${w} Connect Google Drive in Settings > Google Drive, then use "Migrate Existing Files".`, {
    id: 'drive-warning', icon: '⚠️', duration: 9000,
  })
}
