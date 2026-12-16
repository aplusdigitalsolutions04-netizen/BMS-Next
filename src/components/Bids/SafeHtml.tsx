import React, { useMemo } from 'react'
import { sanitizeHtml } from './utils'

// Renders already-generated bid HTML (summary, overview, offered product ...).
// Why this exists: React 19 re-assigns innerHTML on EVERY re-render when it is given a fresh
// `{ __html }` object, even if the string inside is identical. The app re-renders every 5 seconds
// (background auto-refresh of firms/documents/bids), so an open summary was torn down and rebuilt
// each time -- it flickered and lost scroll/text selection. Keeping the object stable (and the
// sanitising work done once) means the DOM is only touched when the HTML really changes.
function SafeHtmlImpl({ html, className }: { html: string; className?: string }) {
  const inner = useMemo(() => ({ __html: sanitizeHtml(html) }), [html])
  return <div className={className} dangerouslySetInnerHTML={inner} />
}

export default React.memo(SafeHtmlImpl)
