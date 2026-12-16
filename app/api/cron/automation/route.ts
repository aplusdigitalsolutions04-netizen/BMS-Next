import { NextRequest, NextResponse } from 'next/server'
import { query } from '@/lib/db'
import { dispatchNotification, sendEmailToUsers } from '@/lib/email'
import { missingRequiredDocs } from '@/lib/bidChecklist'
import { assigneeIds } from '@/lib/bidPeople'
import { migrateLocalFilesToDrive } from '@/lib/uploads'
import { testDriveConnection } from '@/lib/googleDrive'
import { getAutomation } from '@/lib/automationSettings'
import { runDeadlineReminders } from '@/lib/deadlineReminders'
import { buildWeeklyReport, saveWeeklyReport, reportAsText } from '@/lib/weeklyReport'

// Automatic jobs. Every one is switched on/off and tuned in Settings > Automation; this route only runs what is on.
//   GET /api/cron/automation   with   Authorization: Bearer <CRON_SECRET>
//   ?task=reminders | missing-docs | drive-sync | weekly    run just one job
//   ?dry=1     report what would happen and send / change nothing
//   ?force=1   (weekly) build the report even if today is not the chosen day
// Schedule it as often as your smallest reminder needs (hourly if you use hour-based reminders, otherwise once a day).
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret || req.headers.get('Authorization') !== `Bearer ${secret}`) return new NextResponse('Unauthorized', { status: 401 })

  const url = new URL(req.url)
  const only = url.searchParams.get('task')
  const dry = url.searchParams.get('dry') === '1'
  const force = url.searchParams.get('force') === '1'
  const want = (t: string) => !only || only === t
  const cfg = await getAutomation()
  const out: Record<string, unknown> = { dry }

  // 1. Deadline reminders (offsets from settings)
  if (want('reminders')) {
    const r = await runDeadlineReminders(dry)
    out.reminders = r.enabled ? { sent: r.sent, ...(dry ? { wouldSend: r.wouldSend } : {}) } : 'off in settings'
  }

  // 2. Missing compulsory documents on bids that close soon: tell the assignees once a day per bid
  if (want('missing-docs')) {
    if (!cfg.missingAlert.enabled) out.missingDocs = 'off in settings'
    else {
      const bids = await query<Record<string, unknown>>(
        `SELECT id, title, gemOrderId, uploadedBy, bidEndDate FROM biddocument
         WHERE isDeleted = 0 AND isCompleted = 0 AND bidEndDate IS NOT NULL
           AND bidEndDate >= NOW() AND bidEndDate < DATE_ADD(NOW(), INTERVAL ? DAY)
           AND (bidStatus IS NULL OR bidStatus <> 'BID_RA_AWARDED')`, [cfg.missingAlert.daysBefore])
      const found: { bid: string; missing: string[] }[] = []
      for (const b of bids) {
        const { missing } = await missingRequiredDocs(b.id as string)
        if (!missing.length) continue
        const label = (b.gemOrderId as string) || (b.title as string)
        found.push({ bid: label, missing })
        const ids = await assigneeIds(b.uploadedBy as string | null)
        const link = `/bid-docs?bid=${b.id}&missing=${new Date().toISOString().slice(0, 10)}`
        if ((await query(`SELECT id FROM notification WHERE link = ? LIMIT 1`, [link])).length) continue
        const closes = new Date(b.bidEndDate as string).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
        const msg = `Bid "${label}" closes on ${closes} and ${missing.length} compulsory document(s) are not uploaded: ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? '...' : ''}`
        if (!dry) {
          for (const uid of ids) {
            await query(`INSERT INTO notification (id, title, message, type, isRead, createdOn, userId, link) VALUES (?, 'Documents missing', ?, 'warning', 0, NOW(), ?, ?)`, [crypto.randomUUID(), msg, uid, link])
          }
          void sendEmailToUsers(ids, `[Documents missing] ${label}`, msg)
        }
      }
      out.missingDocs = found
    }
  }

  // 3. Google Drive: copy files that exist only on this server
  if (want('drive-sync')) {
    if (!cfg.driveAutoSync) out.driveSync = 'off in settings'
    else {
      try {
        await testDriveConnection()
        out.driveSync = dry ? 'connected (dry run: nothing copied)' : await migrateLocalFilesToDrive()
      } catch (e) { out.driveSync = `skipped: ${(e as Error).message}` }
    }
  }

  // 4. Weekly report: always saved in the portal when switched on; emailed only if "email" is also on
  if (want('weekly')) {
    if (!cfg.weekly.enabled) out.weekly = 'off in settings'
    else if (!force && new Date().getDay() !== cfg.weekly.day) out.weekly = 'not the chosen day'
    else {
      const already = (await query(`SELECT id FROM weekly_report WHERE DATE(createdOn) = CURDATE() LIMIT 1`)).length > 0
      if (already && !force) out.weekly = 'already built today'
      else {
        const data = await buildWeeklyReport()
        if (dry) out.weekly = { wouldBuild: true, email: cfg.weekly.email, kpis: data.kpis }
        else {
          await saveWeeklyReport(data, 'system', cfg.weekly.email)
          await query(`INSERT INTO notification (id, title, message, type, isRead, createdOn, link) VALUES (?, 'Weekly report ready', ?, 'info', 0, NOW(), '/reports')`,
            [crypto.randomUUID(), `The weekly report for ${data.period.from} to ${data.period.to} is ready in Reports.`])
          if (cfg.weekly.email) await dispatchNotification(`Weekly report ${data.period.from} to ${data.period.to}`, reportAsText(data), null)
          out.weekly = { built: true, emailed: cfg.weekly.email }
        }
      }
    }
  }

  return NextResponse.json({ success: true, ...out })
}
