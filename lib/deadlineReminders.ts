import { query } from './db'
import { dispatchNotification } from './email'
import { getAutomation, offsetHours } from './automationSettings'

// "Bid closes in ..." reminders using whatever offsets the Admin configured (Settings > Automation): one or many, in
// days or hours. For each bid the most urgent offset that applies right now fires once (the notification link carries
// the offset, so it is never repeated). Called from both cron routes; the dedupe makes that harmless.
export async function runDeadlineReminders(dry = false): Promise<{ enabled: boolean; sent: number; wouldSend: string[] }> {
  const s = (await getAutomation()).deadline
  if (!s.enabled || !s.offsets.length) return { enabled: false, sent: 0, wouldSend: [] }
  const hours = s.offsets.map(offsetHours).sort((a, b) => a - b)     // smallest first
  const widest = hours[hours.length - 1]

  const bids = await query<Record<string, unknown>>(
    `SELECT id, title, gemOrderId, uploadedBy, bidEndDate FROM biddocument
     WHERE isDeleted = 0 AND isCompleted = 0 AND bidEndDate IS NOT NULL AND bidEndDate >= NOW()
       AND bidEndDate < DATE_ADD(NOW(), INTERVAL ? HOUR) AND (bidStatus IS NULL OR bidStatus <> 'BID_RA_AWARDED')`, [widest])
  let sent = 0
  const wouldSend: string[] = []
  for (const bid of bids) {
    const end = new Date(bid.bidEndDate as string | Date)
    const left = (end.getTime() - Date.now()) / 3_600_000
    const bucket = hours.find(h => left <= h)
    if (!bucket) continue
    const link = `/bid-docs?bid=${bid.id}&reminder=${bucket}h`
    if ((await query(`SELECT id FROM notification WHERE link = ? LIMIT 1`, [link])).length) continue
    const label = (bid.gemOrderId as string) || (bid.title as string)
    const nice = bucket % 24 === 0 ? `${bucket / 24} day${bucket / 24 > 1 ? 's' : ''}` : `${bucket} hour${bucket > 1 ? 's' : ''}`
    const when = end.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    const message = `Bid "${label}" closes within ${nice} (${when}).`
    wouldSend.push(message)
    if (!dry) {
      await query(`INSERT INTO notification (id, title, message, type, isRead, createdOn, link) VALUES (?, 'Bid Deadline Approaching', ?, ?, 0, NOW(), ?)`,
        [crypto.randomUUID(), message, bucket <= 24 ? 'error' : 'warning', link])
      await dispatchNotification(`[BID DEADLINE] ${label} - closes within ${nice}`, message, bid.uploadedBy as string | undefined)
    }
    sent++
  }
  return { enabled: true, sent, wouldSend }
}
