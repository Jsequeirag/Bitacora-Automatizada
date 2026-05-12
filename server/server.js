import express from 'express'
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import cors from 'cors'
import nodemailer from 'nodemailer'

const __dirname = dirname(fileURLToPath(import.meta.url))
const DATA_DIR  = join(__dirname, 'data')
const EMAILS_FILE = join(DATA_DIR, 'emails.json')
const MAIL_CONFIG_FILE = join(DATA_DIR, 'mail-config.json')
const REPORT_HISTORY_FILE = join(DATA_DIR, 'report-history.json')
const PORT      = 3000

if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true })

const app = express()
app.use(cors())
app.use(express.json())

const filePath  = (month) => join(DATA_DIR, `${month}.json`)
const readMonth = (month) => {
  const fp = filePath(month)
  if (!existsSync(fp)) return { month, days: {} }
  return JSON.parse(readFileSync(fp, 'utf8'))
}
const saveMonth = (month, data) => writeFileSync(filePath(month), JSON.stringify(data, null, 2))

const readEmails = () => {
  if (!existsSync(EMAILS_FILE)) {
    const seed = { emails: [] }
    writeFileSync(EMAILS_FILE, JSON.stringify(seed, null, 2))
    return seed
  }
  try {
    const data = JSON.parse(readFileSync(EMAILS_FILE, 'utf8'))
    const list = Array.isArray(data.emails) ? data.emails : []
    const normalized = list
      .map((row, idx) => {
        if (typeof row === 'string') {
          const email = row.trim().toLowerCase()
          const key = email.replace(/[^a-z0-9]/g, '').slice(0, 16) || String(idx)
          return {
            id: `legacy-${idx}-${key}`,
            email,
            createdAt: new Date().toISOString()
          }
        }
        if (row && typeof row.email === 'string') {
          const email = row.email.trim().toLowerCase()
          const key = email.replace(/[^a-z0-9]/g, '').slice(0, 16) || String(idx)
          return {
            id: row.id || `mail-${idx}-${key}`,
            email,
            createdAt: row.createdAt || new Date().toISOString()
          }
        }
        return null
      })
      .filter(Boolean)
      .filter(r => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email))
    return { emails: normalized }
  } catch {
    const seed = { emails: [] }
    writeFileSync(EMAILS_FILE, JSON.stringify(seed, null, 2))
    return seed
  }
}
const saveEmails = (data) => writeFileSync(EMAILS_FILE, JSON.stringify(data, null, 2))

const defaultMailConfig = () => ({
  smtpHost: '',
  smtpPort: 587,
  smtpSecure: false,
  smtpUser: '',
  smtpPass: '',
  smtpFrom: ''
})

const readMailConfig = () => {
  if (!existsSync(MAIL_CONFIG_FILE)) {
    const seed = defaultMailConfig()
    writeFileSync(MAIL_CONFIG_FILE, JSON.stringify(seed, null, 2))
    return seed
  }
  try {
    const data = JSON.parse(readFileSync(MAIL_CONFIG_FILE, 'utf8'))
    return {
      smtpHost: String(data.smtpHost || '').trim(),
      smtpPort: Number(data.smtpPort) || 587,
      smtpSecure: Boolean(data.smtpSecure),
      smtpUser: String(data.smtpUser || '').trim(),
      smtpPass: String(data.smtpPass || ''),
      smtpFrom: String(data.smtpFrom || '').trim()
    }
  } catch {
    const seed = defaultMailConfig()
    writeFileSync(MAIL_CONFIG_FILE, JSON.stringify(seed, null, 2))
    return seed
  }
}

const saveMailConfig = (cfg) => writeFileSync(MAIL_CONFIG_FILE, JSON.stringify(cfg, null, 2))

const readReportHistory = () => {
  if (!existsSync(REPORT_HISTORY_FILE)) {
    writeFileSync(REPORT_HISTORY_FILE, JSON.stringify({ items: [] }, null, 2))
    return { items: [] }
  }
  try {
    const data = JSON.parse(readFileSync(REPORT_HISTORY_FILE, 'utf8'))
    return { items: Array.isArray(data.items) ? data.items : [] }
  } catch {
    writeFileSync(REPORT_HISTORY_FILE, JSON.stringify({ items: [] }, null, 2))
    return { items: [] }
  }
}

const saveReportHistory = (data) => writeFileSync(REPORT_HISTORY_FILE, JSON.stringify(data, null, 2))

const appendReportHistory = (entry) => {
  const data = readReportHistory()
  data.items.unshift({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
    ...entry
  })
  data.items = data.items.slice(0, 300)
  saveReportHistory(data)
}

const monthLabelEs = (month) => {
  const [y, m] = month.split('-').map(Number)
  if (!y || !m) return month
  const d = new Date(y, m - 1, 1)
  return d.toLocaleDateString('es-CR', { month: 'long', year: 'numeric' })
}

const msToHMS = (ms) => {
  const s = Math.floor(ms / 1000)
  return {
    hours: Math.floor(s / 3600),
    minutes: Math.floor((s % 3600) / 60),
    seconds: s % 60,
    totalHours: (ms / 3600000).toFixed(2)
  }
}

const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
const buildMonthCsv = (monthData) => {
  const sep = ';'
  const rows = Object.values(monthData.days || {})
    .filter(d => d.finalized)
    .sort((a, b) => a.date.localeCompare(b.date))
  const header = ['Fecha', 'Tarea', 'Subtareas', 'Tiempo', 'Total Horas', 'Monto (CRC)', 'Tarifa/h (CRC)'].join(sep)
  const body = rows.map(r => {
    const hms = msToHMS(r.accMs || 0)
    const amt = (((r.accMs || 0) / 3600000) * (r.hourlyRate || 0)).toFixed(2)
    return [
      csvCell(r.date),
      csvCell(r.task || ''),
      csvCell((r.subtasks || []).join(' - ') || 'Sin subtareas'),
      csvCell(`${String(hms.hours).padStart(2, '0')}:${String(hms.minutes).padStart(2, '0')}:${String(hms.seconds).padStart(2, '0')}`),
      csvCell(hms.totalHours),
      csvCell(amt),
      csvCell(r.hourlyRate || 0)
    ].join(sep)
  })
  const totalMs = rows.reduce((a, r) => a + (r.accMs || 0), 0)
  const totalAmt = rows.reduce((a, r) => a + ((r.accMs || 0) / 3600000) * (r.hourlyRate || 0), 0)
  const totHMS = msToHMS(totalMs)
  const totalLine = [
    csvCell(`TOTAL (${rows.length} dias)`),
    csvCell(''),
    csvCell(''),
    csvCell(`${String(totHMS.hours).padStart(2, '0')}:${String(totHMS.minutes).padStart(2, '0')}:${String(totHMS.seconds).padStart(2, '0')}`),
    csvCell(totHMS.totalHours),
    csvCell(totalAmt.toFixed(2)),
    csvCell('')
  ].join(sep)
  return `\uFEFF${[header, ...body, totalLine].join('\n')}`
}

const getMailer = (cfg) => {
  const { smtpHost, smtpPort, smtpUser, smtpPass, smtpSecure } = cfg
  if (!smtpHost || !smtpPort || !smtpUser || !smtpPass) return null
  return nodemailer.createTransport({
    host: smtpHost,
    port: Number(smtpPort),
    secure: Boolean(smtpSecure),
    auth: { user: smtpUser, pass: smtpPass }
  })
}

// ── Health ─────────────────────────────────────────────────────────
app.get('/api/health', (_req, res) => res.json({ ok: true }))

// ── Months list ────────────────────────────────────────────────────
app.get('/api/months', (_req, res) => {
  const months = existsSync(DATA_DIR)
    ? readdirSync(DATA_DIR)
      .filter(f => /^\d{4}-\d{2}\.json$/.test(f))
      .map(f => f.replace('.json', ''))
    : []
  res.json(months)
})

// Emails CRUD (plural and singular aliases)
const getEmailsHandler = (_req, res) => {
  res.json(readEmails().emails)
}

const addEmailHandler = (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Correo invalido' })

  const data = readEmails()
  if (data.emails.some(e => e.email === email)) return res.status(409).json({ error: 'El correo ya existe' })

  const row = { id: Date.now().toString(36), email, createdAt: new Date().toISOString() }
  data.emails.push(row)
  saveEmails(data)
  res.status(201).json(row)
}

const updateEmailHandler = (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Correo invalido' })

  const data = readEmails()
  const idx = data.emails.findIndex(e => e.id === req.params.id)
  if (idx < 0) return res.status(404).json({ error: 'Correo no encontrado' })
  if (data.emails.some(e => e.email === email && e.id !== req.params.id)) return res.status(409).json({ error: 'El correo ya existe' })

  data.emails[idx] = { ...data.emails[idx], email }
  saveEmails(data)
  res.json(data.emails[idx])
}

const deleteEmailHandler = (req, res) => {
  const data = readEmails()
  const idx = data.emails.findIndex(e => e.id === req.params.id)
  if (idx < 0) return res.status(404).json({ error: 'Correo no encontrado' })
  const removed = data.emails[idx]
  data.emails.splice(idx, 1)
  saveEmails(data)
  res.json(removed)
}

app.get('/api/emails', getEmailsHandler)
app.get('/api/email', getEmailsHandler)
app.post('/api/emails', addEmailHandler)
app.post('/api/email', addEmailHandler)
app.put('/api/emails/:id', updateEmailHandler)
app.put('/api/email/:id', updateEmailHandler)
app.delete('/api/emails/:id', deleteEmailHandler)
app.delete('/api/email/:id', deleteEmailHandler)

app.get('/api/mail-config', (_req, res) => {
  res.json(readMailConfig())
})

app.put('/api/mail-config', (req, res) => {
  const body = req.body || {}
  const cfg = {
    smtpHost: String(body.smtpHost || '').trim(),
    smtpPort: Number(body.smtpPort) || 587,
    smtpSecure: Boolean(body.smtpSecure),
    smtpUser: String(body.smtpUser || '').trim(),
    smtpPass: String(body.smtpPass || ''),
    smtpFrom: String(body.smtpFrom || '').trim()
  }
  saveMailConfig(cfg)
  res.json(cfg)
})

app.get('/api/report-history', (req, res) => {
  const limit = Math.max(1, Math.min(parseInt(req.query.limit) || 50, 300))
  const data = readReportHistory()
  res.json(data.items.slice(0, limit))
})

// ── Get or create month ────────────────────────────────────────────
app.get('/api/month/:month', (req, res) => {
  const { month } = req.params
  const data = readMonth(month)
  saveMonth(month, data)
  res.json(data)
})

// ── Get or create day ──────────────────────────────────────────────
app.get('/api/month/:month/day/:date', (req, res) => {
  const { month, date } = req.params
  const hourlyRate = parseInt(req.query.hourlyRate) || 3000
  const data = readMonth(month)

  if (!data.days[date]) {
    data.days[date] = {
      date, task: '', subtasks: [], accMs: 0,
      hourlyRate, isRunning: false, finalized: false
    }
    saveMonth(month, data)
  }

  res.json(data.days[date])
})

// ── Update day ─────────────────────────────────────────────────────
app.put('/api/month/:month/day/:date', (req, res) => {
  const { month, date } = req.params
  const data = readMonth(month)
  data.days[date] = { ...data.days[date], ...req.body, date }
  saveMonth(month, data)
  res.json(data.days[date])
})

// ── Finalize day ───────────────────────────────────────────────────
app.post('/api/month/:month/day/:date/finalize', (req, res) => {
  const { month, date } = req.params
  const data = readMonth(month)
  data.days[date] = { ...data.days[date], ...req.body, date, finalized: true, isRunning: false }
  saveMonth(month, data)
  res.json(data.days[date])
})

// Send monthly report
app.post('/api/reports/:month/send', async (req, res) => {
  try {
    const { month } = req.params
    let recipients = []
    let totalHours = '0.00'
    let totalAmount = '0.00'

    if (!/^\d{4}-\d{2}$/.test(month)) {
      appendReportHistory({ month, recipients, totalHours, totalAmount, status: 'error', message: 'Formato de mes invalido. Use YYYY-MM' })
      return res.status(400).json({ error: 'Formato de mes invalido. Use YYYY-MM' })
    }

    const monthData = readMonth(month)
    const finalized = Object.values(monthData.days || {}).filter(d => d.finalized)
    if (!finalized.length) {
      appendReportHistory({ month, recipients, totalHours, totalAmount, status: 'error', message: 'No hay jornadas finalizadas para este mes' })
      return res.status(400).json({ error: 'No hay jornadas finalizadas para este mes' })
    }

    const emails = readEmails().emails.map(e => e.email)
    recipients = emails
    if (!emails.length) {
      appendReportHistory({ month, recipients, totalHours, totalAmount, status: 'error', message: 'No hay correos registrados' })
      return res.status(400).json({ error: 'No hay correos registrados' })
    }

    const mailCfg = readMailConfig()
    const mailer = getMailer(mailCfg)
    if (!mailer) {
      appendReportHistory({ month, recipients, totalHours, totalAmount, status: 'error', message: 'Falta configurar SMTP en el modulo Correo' })
      return res.status(500).json({ error: 'Falta configurar SMTP en el modulo Correo' })
    }

    const from = mailCfg.smtpFrom || mailCfg.smtpUser
    if (!from) {
      appendReportHistory({ month, recipients, totalHours, totalAmount, status: 'error', message: 'No se encontro direccion de envio (smtpFrom o smtpUser)' })
      return res.status(500).json({ error: 'No se encontro direccion de envio (smtpFrom o smtpUser)' })
    }

    const totalMs = finalized.reduce((a, r) => a + (r.accMs || 0), 0)
    const totalAmountNumber = finalized.reduce((a, r) => a + ((r.accMs || 0) / 3600000) * (r.hourlyRate || 0), 0)
    const hms = msToHMS(totalMs)
    totalHours = hms.totalHours
    totalAmount = totalAmountNumber.toFixed(2)
    const monthLabel = monthLabelEs(month)
    const csv = buildMonthCsv(monthData)

    const subject = `Bitacora Jose L. Sequeira G - ${monthLabel}`

    const escape = s => String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')

    const html = `
<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escape(subject)}</title>
</head>
<body style="margin:0; padding:0; background:#f4f6f9;
             font-family:'Helvetica Neue', Arial, sans-serif;">

  <table width="100%" cellpadding="0" cellspacing="0"
         style="background:#f4f6f9; padding:32px 16px;">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0"
             style="background:#ffffff; border-radius:12px;
                    overflow:hidden; border:1px solid #e2e6ea;
                    max-width:560px; width:100%;">

        <tr>
          <td style="background:#0057FF; padding:28px 32px 24px;">
            <p style="margin:0 0 6px; font-size:11px;
                      color:rgba(255,255,255,0.6);
                      letter-spacing:0.1em; text-transform:uppercase;">
              Bitacora Mensual
            </p>
            <h1 style="margin:0; font-size:22px; font-weight:600;
                       color:#ffffff; letter-spacing:-0.3px;">
              ${escape(monthLabel)}
            </h1>
          </td>
        </tr>

        <tr>
          <td style="padding:28px 32px;">
            <p style="margin:0 0 24px; font-size:14px;
                      color:#555555; line-height:1.6;">
              Se adjunta el resumen de jornadas finalizadas
              para el periodo indicado.
            </p>

            <table width="100%" cellpadding="0" cellspacing="0"
                   style="margin-bottom:24px;">
              <tr>
                <td width="48%" style="background:#f0f5ff;
                    border:1px solid #c7d9ff; border-radius:10px;
                    padding:16px 18px;">
                  <p style="margin:0 0 4px; font-size:11px;
                             color:#6685cc; letter-spacing:0.07em;
                             text-transform:uppercase;">
                    Total horas
                  </p>
                  <p style="margin:0; font-size:26px; font-weight:700;
                             color:#0057FF; letter-spacing:-0.5px;">
                    ${escape(hms.totalHours)} h
                  </p>
                </td>
                <td width="4%"></td>
                <td width="48%" style="background:#f0f5ff;
                    border:1px solid #c7d9ff; border-radius:10px;
                    padding:16px 18px;">
                  <p style="margin:0 0 4px; font-size:11px;
                             color:#6685cc; letter-spacing:0.07em;
                             text-transform:uppercase;">
                    Monto total
                  </p>
                  <p style="margin:0; font-size:26px; font-weight:700;
                             color:#0057FF; letter-spacing:-0.5px;">
                    CRC ${escape(totalAmountNumber.toFixed(2))}
                  </p>
                </td>
              </tr>
            </table>

            <hr style="border:none; border-top:1px solid #e8ecf2;
                       margin:0 0 20px;" />

            <table width="100%" cellpadding="0" cellspacing="0"
                   style="background:#fafbfd; border:1px solid #e2e6ea;
                          border-radius:8px; margin-bottom:24px;">
              <tr>
                <td style="padding:14px 16px;">
                  <table cellpadding="0" cellspacing="0">
                    <tr>
                      <td style="width:34px; height:34px;
                          background:#e8f0ff; border-radius:8px;
                          text-align:center; vertical-align:middle;
                          padding:0 9px;">
                        <span style="font-size:18px; color:#0057FF;">&#128196;</span>
                      </td>
                      <td style="padding-left:12px;">
                        <p style="margin:0; font-size:13px;
                                   font-weight:600; color:#1a1a2e;">
                          Bitacora_${escape(month)}.csv
                        </p>
                        <p style="margin:0; font-size:12px; color:#888888;">
                          Detalle de jornadas finalizadas &middot; CSV
                        </p>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>

            <p style="margin:0; font-size:13px;
                      color:#aaaaaa; line-height:1.5;">
              Este mensaje fue generado automaticamente.<br/>
              <span style="color:#0057FF; font-weight:500;">
                Jose L. Sequeira G.
              </span>
            </p>

          </td>
        </tr>

        <tr>
          <td style="background:#f7f9fc;
                     border-top:1px solid #e8ecf2;
                     padding:14px 32px;">
            <table width="100%" cellpadding="0" cellspacing="0">
              <tr>
                <td style="font-size:11px; color:#bbbbbb;
                           letter-spacing:0.05em;">
                  Bitacora &middot; Sistema interno
                </td>
                <td align="right" style="font-size:11px; color:#bbbbbb;">
                  ${new Date().getFullYear()}
                </td>
              </tr>
            </table>
          </td>
        </tr>

      </table>
    </td></tr>
  </table>

</body>
</html>`

    await mailer.sendMail({
      from,
      bcc: emails.join(','),
      subject,
      html,
      attachments: [
        {
          filename: `Bitacora_${month}.csv`,
          content: csv,
          contentType: 'text/csv; charset=utf-8'
        }
      ]
    })

    appendReportHistory({
      month,
      recipients,
      totalHours,
      totalAmount,
      status: 'ok',
      message: `Reporte enviado a ${emails.length} correo(s)`
    })

    res.json({ ok: true, recipients: emails.length, month })

  } catch (err) {
    console.error('[report/send]', err)
    appendReportHistory({
      month: req.params.month,
      recipients: [],
      totalHours: '0.00',
      totalAmount: '0.00',
      status: 'error',
      message: err?.message || 'No se pudo enviar el reporte.'
    })
    res.status(500).json({ error: 'No se pudo enviar el reporte.' })
  }
})

app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`)
  console.log(`Datos guardados en: ${DATA_DIR}`)
})


