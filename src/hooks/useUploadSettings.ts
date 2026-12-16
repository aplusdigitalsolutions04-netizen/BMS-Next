'use client'
import { useEffect, useState } from 'react'
import axios from 'axios'

export interface UploadSettings { maxFileMb: number; maxFilesPerUpload: number }
const FALLBACK: UploadSettings = { maxFileMb: 200, maxFilesPerUpload: 20 }
let cache: UploadSettings | null = null
const listeners = new Set<(s: UploadSettings) => void>()

export function setUploadSettingsCache(s: UploadSettings) { cache = s; listeners.forEach(l => l(s)) }

// Upload limits an Admin sets under Settings > General. Cached for the session; updates push to open screens.
export function useUploadSettings(): UploadSettings {
  const [s, setS] = useState<UploadSettings>(cache || FALLBACK)
  useEffect(() => {
    listeners.add(setS)
    if (!cache) axios.get('/api/app-settings').then(r => setUploadSettingsCache(r.data)).catch(() => {})
    return () => { listeners.delete(setS) }
  }, [])
  return s
}
