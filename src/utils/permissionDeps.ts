// Which permission needs another one to be useful. Built from how the screens actually link to each other:
// a "needs" entry means: without it the first permission is partly or fully wasted for that user.
export interface PermDep {
  perm: string          // the permission that has the dependency
  needsAny: string[]    // at least one of these must also be on
  reason: string        // shown to the admin
}

export const PERM_DEPS: PermDep[] = [
  { perm: 'tab:bids', needsAny: ['tab:saved-bids'],
    reason: 'After an analysed bid is saved the app opens Saved Bids. Without Saved Bids the user cannot see or open the bid they just saved.' },
  { perm: 'tab:bid-docs', needsAny: ['tab:saved-bids'],
    reason: 'Bid Submission Files belong to saved bids, and new files are made from Saved Bids (Generate document).' },
  { perm: 'tab:firms', needsAny: ['tab:documents'],
    reason: 'The "View documents" button on a firm opens Documents.' },
  { perm: 'bid:edit-parameters', needsAny: ['tab:bids', 'tab:saved-bids'],
    reason: 'Bid parameters are edited inside AI Analyser or Saved Bids.' },
  { perm: 'bid:edit-after-lock', needsAny: ['tab:bid-docs'],
    reason: 'Locked bid documents are opened from Bid Submission Files.' },
  { perm: 'reports:generate-weekly', needsAny: ['tab:reports'],
    reason: 'The "Generate now" button is on the Reports page.' },
  { perm: 'show:assign-column', needsAny: ['tab:saved-bids'],
    reason: 'The "Assigned To" column is on the Saved Bids list.' },
]

export interface MissingDep { perm: string; needsAny: string[]; reason: string }

// Dependencies that are switched on but whose requirement is not.
export function missingDeps(perms: string[]): MissingDep[] {
  const set = new Set(perms)
  return PERM_DEPS.filter(d => set.has(d.perm) && !d.needsAny.some(n => set.has(n)))
}
