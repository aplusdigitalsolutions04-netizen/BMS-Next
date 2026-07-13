import nodemailer from 'nodemailer'
import { query } from './db'
import { marked } from 'marked'

let transporter: nodemailer.Transporter | null = null

async function getTransporter(): Promise<nodemailer.Transporter | null> {
  if (transporter) return transporter

  if (process.env.SMTP_HOST) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587'),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    })
    return transporter
  }

  // Demo mode: create ethereal account — await so first email actually works
  try {
    const account = await nodemailer.createTestAccount()
    transporter = nodemailer.createTransport({
      host: account.smtp.host,
      port: account.smtp.port,
      secure: account.smtp.secure,
      auth: { user: account.user, pass: account.pass },
    })
    console.log('Ethereal Email initialized for demo mode')
    return transporter
  } catch (err) {
    console.error('Failed to create Ethereal test account:', err)
    return null
  }
}

export async function dispatchNotification(
  subject: string,
  message: string,
  uploaderId?: string | null
) {
  const t = await getTransporter()
  if (!t) return

  try {
    const admins = await query<{ email: string }>(
      `SELECT email FROM user WHERE roleCode IN ('ADMIN', 'MANAGER') AND isActive = 1`
    )

    const recipients = new Set(admins.map((a) => a.email))

    if (uploaderId && uploaderId !== 'system') {
      const uploaderRows = await query<{ email: string }>(
        `SELECT email FROM user WHERE fullName = ? OR username = ? LIMIT 1`,
        [uploaderId, uploaderId]
      )
      if (uploaderRows[0]?.email) recipients.add(uploaderRows[0].email)
    }

    const toEmails = Array.from(recipients).filter(Boolean)
    if (toEmails.length === 0) return

    let finalHtml: string | undefined
    try {
      const tmplRows = await query<{ metadata: string }>(
        `SELECT metadata FROM masterdata WHERE code = 'EMAIL_TEMPLATE' LIMIT 1`
      )
      if (tmplRows[0]?.metadata) {
        const rawText = tmplRows[0].metadata.replace(/{{message}}/g, message)
        const parsed = await marked.parse(rawText, { breaks: true })
        finalHtml = typeof parsed === 'string' ? parsed : String(parsed)
      }
    } catch {
      // ignore template fetch failure
    }

    const mailOptions: nodemailer.SendMailOptions = {
      from: `"Document Portal" <${process.env.SMTP_USER || 'no-reply@portal.local'}>`,
      to: toEmails.join(', '),
      subject,
      text: message,
      ...(finalHtml && { html: finalHtml }),
    }

    const info = await t.sendMail(mailOptions)
    console.log(
      `Email dispatched to [${toEmails.join(', ')}]: ${nodemailer.getTestMessageUrl(info) || info.messageId}`
    )
  } catch (err) {
    console.error('Error dispatching email notification:', err)
  }
}
