import { useState, useEffect, useRef, useCallback } from 'react'
import {
  Play,
  Pause,
  RotateCcw,
  LogOut,
  Edit2,
  Trash2,
  Save,
  X,
  Plus,
  CloudOff,
  ChevronDown,
  ChevronUp
} from 'lucide-react'
import AppHeader from './src/components/AppHeader.jsx'
import SettingsPanel from './src/components/SettingsPanel.jsx'
import TabsBar from './src/components/TabsBar.jsx'
import MailConfigPanel from './src/components/MailConfigPanel.jsx'
import ResetTimerModal from './src/components/ResetTimerModal.jsx'
import SendReportPreviewModal from './src/components/SendReportPreviewModal.jsx'

const API = import.meta.env.VITE_API_URL || 'http://localhost:3000/api'
const SYNC_INTERVAL_MS = 1000
const DEFAULT_RATE = 3000

const fmtTime = (h, m, s) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
const fmtMoney = (n) => `₡${Number(n || 0).toFixed(2)}`
const todayStr = () => {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
const monthStr = (date) => date.slice(0, 7)
const businessDaysInMonth = (month) => {
  const [y, m] = String(month || '').split('-').map(Number)
  if (!y || !m) return 22
  const total = new Date(y, m, 0).getDate()
  let workDays = 0
  for (let day = 1; day <= total; day++) {
    const weekDay = new Date(y, m - 1, day).getDay()
    if (weekDay !== 0 && weekDay !== 6) workDays++
  }
  return workDays
}

const msToHMS = (ms) => {
  const s = Math.floor((Number(ms) || 0) / 1000)
  return {
    hours: Math.floor(s / 3600),
    minutes: Math.floor((s % 3600) / 60),
    seconds: s % 60,
    totalHours: ((Number(ms) || 0) / 3600000).toFixed(2)
  }
}

const dayMsFromData = (dayData) => {
  const acc = Number(dayData?.accMs)
  if (Number.isFinite(acc) && acc > 0) return acc

  const h = Number(dayData?.hours) || 0
  const m = Number(dayData?.minutes) || 0
  const s = Number(dayData?.seconds) || 0
  return ((h * 3600) + (m * 60) + s) * 1000
}

const exportCSV = (days, month) => {
  const rows = Object.values(days)
    .filter(d => d.finalized)
    .sort((a, b) => a.date.localeCompare(b.date))
  if (!rows.length) return alert('No hay jornadas finalizadas en este mes')

  const BOM = '\uFEFF'
  const sep = ';'
  const escapeCell = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"'
  const header = ['Fecha', 'Tarea', 'Subtareas', 'Tiempo', 'Total Horas', 'Monto (CRC)', 'Tarifa/h (CRC)'].join(sep)

  const lines = rows.map(r => {
    const recMs = dayMsFromData(r)
    const hms = msToHMS(recMs)
    const amt = ((recMs / 3600000) * (r.hourlyRate || 0)).toFixed(2)
    return [
      escapeCell(r.date),
      escapeCell(r.task || ''),
      escapeCell((r.subtasks || []).join(' - ') || 'Sin subtareas'),
      escapeCell(fmtTime(hms.hours, hms.minutes, hms.seconds)),
      escapeCell(hms.totalHours),
      escapeCell(amt),
      escapeCell(r.hourlyRate || 0)
    ].join(sep)
  })

  const totalMs = rows.reduce((a, r) => a + dayMsFromData(r), 0)
  const totalAmt = rows.reduce((a, r) => a + (dayMsFromData(r) / 3600000) * (r.hourlyRate || 0), 0)
  const totHMS = msToHMS(totalMs)
  const totLine = [
    escapeCell(`TOTAL (${rows.length} dias)`),
    escapeCell(''),
    escapeCell(''),
    escapeCell(fmtTime(totHMS.hours, totHMS.minutes, totHMS.seconds)),
    escapeCell(totHMS.totalHours),
    escapeCell(totalAmt.toFixed(2)),
    escapeCell('')
  ].join(sep)

  const blob = new Blob([BOM + [header, ...lines, totLine].join('\n')], { type: 'text/csv;charset=utf-8;' })
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(blob),
    download: `Bitacora_${month}.csv`
  })
  a.click()
  URL.revokeObjectURL(a.href)
}

const api = {
  async parseResponse(r) {
    const raw = await r.text()
    let data = {}
    try {
      data = raw ? JSON.parse(raw) : {}
    } catch {
      data = { error: raw || `HTTP ${r.status}` }
    }
    if (!r.ok) return { error: data?.error || `HTTP ${r.status}` }
    return data
  },
  async health() {
    try {
      const r = await fetch(`${API}/health`, { signal: AbortSignal.timeout(2000) })
      return r.ok
    } catch {
      return false
    }
  },
  async getOrCreateMonth(month) {
    const r = await fetch(`${API}/month/${month}`)
    return this.parseResponse(r)
  },
  async getOrCreateDay(month, date, hourlyRate) {
    const r = await fetch(`${API}/month/${month}/day/${date}?hourlyRate=${hourlyRate}`)
    return this.parseResponse(r)
  },
  async updateDay(month, date, payload) {
    const r = await fetch(`${API}/month/${month}/day/${date}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
    return this.parseResponse(r)
  },
  async finalizeDay(month, date, payload) {
    const r = await fetch(`${API}/month/${month}/day/${date}/finalize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
    return this.parseResponse(r)
  },
  async getMonths() {
    const r = await fetch(`${API}/months`)
    return this.parseResponse(r)
  },
  async getEmails() {
    const r = await fetch(`${API}/emails`)
    return this.parseResponse(r)
  },
  async addEmail(email) {
    const r = await fetch(`${API}/emails`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email })
    })
    return this.parseResponse(r)
  },
  async updateEmail(id, email) {
    const r = await fetch(`${API}/emails/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email })
    })
    return this.parseResponse(r)
  },
  async deleteEmail(id) {
    const r = await fetch(`${API}/emails/${id}`, { method: 'DELETE' })
    return this.parseResponse(r)
  },
  async sendMonthReport(month) {
    const r = await fetch(`${API}/reports/${month}/send`, { method: 'POST' })
    return this.parseResponse(r)
  },
  async getMailConfig() {
    const r = await fetch(`${API}/mail-config`)
    return this.parseResponse(r)
  },
  async updateMailConfig(payload) {
    const r = await fetch(`${API}/mail-config`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
    return this.parseResponse(r)
  },
  async getReportHistory(limit = 50) {
    const r = await fetch(`${API}/report-history?limit=${limit}`)
    return this.parseResponse(r)
  }
}

export default function App() {
  const today = todayStr()
  const month = monthStr(today)

  const [view, setView] = useState('timer')
  const [serverOnline, setServerOnline] = useState(false)
  const [isRunning, setIsRunning] = useState(false)
  const [elapsedMs, setElapsedMs] = useState(0)
  const [accMs, setAccMs] = useState(0)
  const [task, setTask] = useState('')
  const [subtasks, setSubtasks] = useState([])
  const [newSubtask, setNewSubtask] = useState('')
  const [rate, setRate] = useState(DEFAULT_RATE)
  const [editIdx, setEditIdx] = useState(null)
  const [editVal, setEditVal] = useState('')
  const [filterMonth, setFilterMonth] = useState(month)
  const [monthData, setMonthData] = useState(null)
  const [expanded, setExpanded] = useState(null)
  const [expandedSubtasks, setExpandedSubtasks] = useState(null)
  const [showSettings, setShowSettings] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [todayFinalized, setTodayFinalized] = useState(false)
  const [showResetModal, setShowResetModal] = useState(false)
  const [showEmailMenu, setShowEmailMenu] = useState(false)
  const [emails, setEmails] = useState([])
  const [emailInput, setEmailInput] = useState('')
  const [emailEditId, setEmailEditId] = useState(null)
  const [emailEditVal, setEmailEditVal] = useState('')
  const [sendingEmail, setSendingEmail] = useState(false)
  const [showSendPreview, setShowSendPreview] = useState(false)
  const [savingMailCfg, setSavingMailCfg] = useState(false)
  const [reportHistory, setReportHistory] = useState([])
  const [mailConfig, setMailConfig] = useState({
    smtpHost: '',
    smtpPort: 587,
    smtpSecure: false,
    smtpUser: '',
    smtpPass: '',
    smtpFrom: ''
  })

  const startRef = useRef(null)
  const timerRef = useRef(null)
  const syncRef = useRef(null)
  const isRunRef = useRef(false)
  const initializedRef = useRef(false)

  isRunRef.current = isRunning

  const totalMs = accMs + elapsedMs
  const hms = msToHMS(totalMs)
  const totalMoney = (totalMs / 3600000) * rate

  const days = monthData?.days ?? {}
  const sortedDates = Object.keys(days).sort((a, b) => b.localeCompare(a))
  const finalizedRows = Object.values(days).filter(d => d.finalized)
  const previewDays = finalizedRows.length
  const previewHours = (finalizedRows.reduce((a, d) => a + dayMsFromData(d), 0) / 3600000).toFixed(2)
  const previewAmount = finalizedRows
    .reduce((a, d) => a + (dayMsFromData(d) / 3600000) * (d.hourlyRate || 0), 0)
    .toFixed(2)
  const recipientList = emails.map(e => e.email)

  useEffect(() => {
    const check = async () => setServerOnline(await api.health())
    check()
    const id = setInterval(check, 10000)
    return () => clearInterval(id)
  }, [])

  const applyDayData = (dayData) => {
    if (!dayData) return
    setTask(dayData.task || '')
    setSubtasks(dayData.subtasks || [])
    setAccMs(dayMsFromData(dayData))
    setRate(dayData.hourlyRate || DEFAULT_RATE)
    setTodayFinalized(!!dayData.finalized)
    setIsRunning(false)
    setElapsedMs(0)
  }

  const reloadMonthData = async (m) => {
    const data = await api.getOrCreateMonth(m)
    if (!data?.error) setMonthData(data)
  }

  const initSession = async () => {
    await api.getOrCreateMonth(month)
    const dayData = await api.getOrCreateDay(month, today, rate)
    if (!dayData?.error) applyDayData(dayData)
    initializedRef.current = true
    await reloadMonthData(month)
  }

  const reloadEmails = async () => {
    const data = await api.getEmails()
    setEmails(Array.isArray(data) ? data : [])
  }

  const reloadMailConfig = async () => {
    const cfg = await api.getMailConfig()
    if (cfg?.error) return
    setMailConfig({
      smtpHost: cfg.smtpHost || '',
      smtpPort: cfg.smtpPort || 587,
      smtpSecure: !!cfg.smtpSecure,
      smtpUser: cfg.smtpUser || '',
      smtpPass: cfg.smtpPass || '',
      smtpFrom: cfg.smtpFrom || ''
    })
  }

  const reloadReportHistory = async () => {
    const rows = await api.getReportHistory(50)
    setReportHistory(Array.isArray(rows) ? rows : [])
  }

  useEffect(() => {
    if (!serverOnline) return
    initSession()
  }, [serverOnline])

  useEffect(() => {
    if (!serverOnline) return
    reloadEmails()
    reloadMailConfig()
    reloadReportHistory()
  }, [serverOnline])

  useEffect(() => {
    if (!serverOnline) return
    reloadMonthData(filterMonth)
  }, [filterMonth, serverOnline])

  useEffect(() => {
    if (isRunning) {
      startRef.current = Date.now() - elapsedMs
      timerRef.current = setInterval(() => setElapsedMs(Date.now() - startRef.current), 1000)
    } else {
      clearInterval(timerRef.current)
    }
    return () => clearInterval(timerRef.current)
  }, [isRunning])

  const buildPayload = useCallback(() => ({
    task,
    subtasks,
    hourlyRate: rate,
    accMs: accMs + (isRunRef.current ? elapsedMs : 0),
    isRunning: isRunRef.current,
    finalized: isRunRef.current ? false : todayFinalized
  }), [task, subtasks, rate, accMs, elapsedMs, todayFinalized])

  useEffect(() => {
    if (!serverOnline) return
    if (isRunning) {
      syncRef.current = setInterval(async () => {
        setSyncing(true)
        await api.updateDay(month, today, buildPayload())
        setSyncing(false)
      }, SYNC_INTERVAL_MS)
    } else {
      clearInterval(syncRef.current)
      if (initializedRef.current) api.updateDay(month, today, buildPayload())
    }
    return () => clearInterval(syncRef.current)
  }, [isRunning, serverOnline, month, today, buildPayload])

  useEffect(() => {
    if (!serverOnline || isRunning) return
    const t = setTimeout(() => {
      api.updateDay(month, today, buildPayload())
    }, 800)
    return () => clearTimeout(t)
  }, [task, subtasks, rate, serverOnline, isRunning, month, today, buildPayload])

  useEffect(() => {
    const rec = monthData?.days?.[today]
    setTodayFinalized(!!rec?.finalized)
  }, [monthData, today])

  const toggleTimer = () => {
    if (isRunning) {
      setAccMs(prev => prev + elapsedMs)
      setElapsedMs(0)
    }
    setIsRunning(r => !r)
  }

  const resetTimer = () => setShowResetModal(true)

  const confirmResetTimer = async () => {
    if (!serverOnline) return

    clearInterval(timerRef.current)
    clearInterval(syncRef.current)

    const resetPayload = {
      task: '',
      subtasks: [],
      hourlyRate: DEFAULT_RATE,
      accMs: 0,
      isRunning: false,
      finalized: false,
      hours: 0,
      minutes: 0,
      seconds: 0,
      totalHours: '0.00',
      amount: '0.00'
    }

    setIsRunning(false)
    setElapsedMs(0)
    setAccMs(0)
    setTask('')
    setSubtasks([])
    setRate(DEFAULT_RATE)
    setTodayFinalized(false)
    setShowResetModal(false)

    setSyncing(true)
    try {
      await api.updateDay(month, today, resetPayload)
      await reloadMonthData(month)
    } finally {
      setSyncing(false)
    }
  }

  const addSubtask = () => {
    if (!newSubtask.trim()) return
    setSubtasks(p => [...p, newSubtask.trim()])
    setNewSubtask('')
  }

  const saveEdit = (idx) => {
    const clean = editVal.trim()
    if (!clean) return
    setSubtasks(p => p.map((s, i) => i === idx ? clean : s))
    setEditIdx(null)
    setEditVal('')
  }

  const removeSubtask = (idx) => {
    setSubtasks(p => p.filter((_, i) => i !== idx))
  }

  const finishShift = async () => {
    if (!task.trim()) return alert('Por favor, ingresa una tarea principal')
    if (!serverOnline) return alert('El servidor debe estar online para finalizar la jornada')

    clearInterval(timerRef.current)
    clearInterval(syncRef.current)

    const finalMs = accMs + elapsedMs
    const finalHMS = msToHMS(finalMs)
    const amount = ((finalMs / 3600000) * rate).toFixed(2)

    const payload = {
      task: task.trim(),
      subtasks,
      hourlyRate: rate,
      accMs: finalMs,
      hours: finalHMS.hours,
      minutes: finalHMS.minutes,
      seconds: finalHMS.seconds,
      totalHours: finalHMS.totalHours,
      amount
    }

    const result = await api.finalizeDay(month, today, payload)
    if (result?.error) return alert(result.error)

    setIsRunning(false)
    setElapsedMs(0)
    setAccMs(finalMs)
    setTodayFinalized(true)
    await reloadMonthData(month)

    alert(`✅ Jornada guardada\n⏱ ${fmtTime(finalHMS.hours, finalHMS.minutes, finalHMS.seconds)}\n💰 ${fmtMoney(amount)}\n\nPuedes retomarla si lo necesitas.`)
  }

  const goToTimer = async () => {
    setView('timer')
    if (!serverOnline) return
    const dayData = await api.getOrCreateDay(month, today, rate)
    if (!dayData?.error) applyDayData(dayData)
  }

  const editRecord = async (date, field, value) => {
    const m = monthStr(date)
    await api.updateDay(m, date, { [field]: value })
    if (date === today && m === month) {
      if (field === 'task') setTask(value || '')
      if (field === 'subtasks') setSubtasks(Array.isArray(value) ? value : [])
    }
    if (m === filterMonth) await reloadMonthData(m)
  }

  const addEmail = async () => {
    const email = emailInput.trim().toLowerCase()
    if (!email) return
    const r = await api.addEmail(email)
    if (r?.error) return alert(r.error)
    setEmailInput('')
    await reloadEmails()
  }

  const saveEmailEdit = async () => {
    const email = emailEditVal.trim().toLowerCase()
    if (!emailEditId || !email) return
    const r = await api.updateEmail(emailEditId, email)
    if (r?.error) return alert(r.error)
    setEmailEditId(null)
    setEmailEditVal('')
    await reloadEmails()
  }

  const removeEmail = async (id) => {
    const r = await api.deleteEmail(id)
    if (r?.error) return alert(r.error)
    await reloadEmails()
  }

  const sendMonthReportByEmail = async () => {
    if (!serverOnline) return alert('Servidor offline')
    if (!previewDays) return alert('No hay jornadas finalizadas para este mes')
    setShowSendPreview(true)
  }

  const confirmSendMonthReportByEmail = async () => {
    setSendingEmail(true)
    const r = await api.sendMonthReport(filterMonth)
    setSendingEmail(false)
    if (r?.error) return alert(r.error)
    setShowSendPreview(false)
    await reloadReportHistory()
    alert(`Reporte enviado (${r.recipients} destinatario(s))`)
  }

  const saveMailConfig = async () => {
    setSavingMailCfg(true)
    const r = await api.updateMailConfig(mailConfig)
    setSavingMailCfg(false)
    if (r?.error) return alert(r.error)
    await reloadMailConfig()
    alert('Configuracion guardada')
  }

  return (
    <div className="min-h-screen bg-neutral-100 font-sans text-neutral-900">
      <AppHeader
        serverOnline={serverOnline}
        syncing={syncing}
        onToggleSettings={() => setShowSettings(s => !s)}
      />

      <SettingsPanel
        show={showSettings}
        rate={rate}
        onRateChange={e => setRate(parseInt(e.target.value) || DEFAULT_RATE)}
      />

      <TabsBar
        view={view}
        onSelect={(v) => v === 'timer' ? goToTimer() : setView(v)}
      />

      <main className="max-w-5xl mx-auto px-4 py-8 space-y-6">
        {!serverOnline && (
          <div className="bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 flex items-center gap-2">
            <CloudOff size={16}/> Servidor offline &mdash; inicia el servidor con <code className="bg-red-100 px-1 rounded">node server/server.js</code>
          </div>
        )}

        {view === 'timer' && (
          <>
            <div className="bg-white border border-neutral-200 p-8 grid grid-cols-1 sm:grid-cols-3 gap-8 text-center">
              {[
                { label: 'GANANCIA', value: fmtMoney(totalMoney), big: true, money: true },
                { label: 'TIEMPO', value: fmtTime(hms.hours, hms.minutes, hms.seconds), big: true, money: false },
                { label: 'TARIFA / HORA', value: `₡${rate.toLocaleString()}`, big: false, money: true }
              ].map(({ label, value, big, money }) => (
                <div key={label}>
                  <p className="text-xs font-medium text-neutral-500 tracking-wider mb-3">{label}</p>
                  <p className={`font-light font-mono ${money ? 'text-emerald-600' : 'text-neutral-900'} ${big ? 'text-4xl md:text-5xl' : 'text-2xl md:text-3xl'}`}>{value}</p>
                </div>
              ))}
            </div>

            <div className="bg-white border border-neutral-200 p-8 space-y-6">
              <div>
                <label className="text-xs font-medium text-neutral-700 tracking-wider block mb-2">TAREA PRINCIPAL</label>
                <input
                  type="text"
                  value={task}
                  onChange={e => setTask(e.target.value)}
                  placeholder="¿En qué estás trabajando?"
                  className="w-full bg-neutral-50 border border-neutral-200 px-4 py-3 text-sm focus:border-blue-600 outline-none transition"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-neutral-700 tracking-wider block mb-2">TARIFA POR HORA</label>
                <div className="flex items-center gap-2">
                  <span className="text-emerald-600">&#8353;</span>
                  <input
                    type="number"
                    value={rate}
                    onChange={e => setRate(parseInt(e.target.value) || DEFAULT_RATE)}
                    className="flex-1 bg-neutral-50 border border-neutral-200 px-4 py-3 text-sm focus:border-blue-600 outline-none transition"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-neutral-700 tracking-wider block mb-2">SUBTAREAS</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newSubtask}
                    onChange={e => setNewSubtask(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && addSubtask()}
                    placeholder="Agregar subtarea"
                    className="flex-1 bg-neutral-50 border border-neutral-200 px-4 py-3 text-sm focus:border-blue-600 outline-none transition"
                  />
                  <button onClick={addSubtask} className="px-4 bg-blue-600 text-white text-sm hover:bg-blue-700 transition">
                    <Plus size={16}/>
                  </button>
                </div>

                <div className="mt-3 space-y-2">
                  {subtasks.length === 0 ? (
                    <p className="text-sm text-neutral-400">Sin subtareas</p>
                  ) : subtasks.map((s, idx) => (
                    <div key={`${idx}-${s}`} className="flex items-center gap-2 bg-neutral-50 border border-neutral-200 px-3 py-2">
                      <span className="text-xs text-blue-600 w-6 text-center">{idx + 1}.</span>
                      {editIdx === idx ? (
                        <>
                          <input
                            autoFocus
                            type="text"
                            value={editVal}
                            onChange={e => setEditVal(e.target.value)}
                            onKeyDown={e => e.key === 'Enter' && saveEdit(idx)}
                            className="flex-1 bg-white border border-neutral-300 px-2 py-1 text-sm focus:border-blue-600 outline-none"
                          />
                          <button onClick={() => saveEdit(idx)} className="text-green-700 hover:text-green-800"><Save size={16}/></button>
                          <button onClick={() => { setEditIdx(null); setEditVal('') }} className="text-neutral-500 hover:text-neutral-700"><X size={16}/></button>
                        </>
                      ) : (
                        <>
                          <span className="flex-1 text-sm text-neutral-700">{s}</span>
                          <button onClick={() => { setEditIdx(idx); setEditVal(s) }} className="text-blue-600 hover:text-blue-700"><Edit2 size={16}/></button>
                          <button onClick={() => removeSubtask(idx)} className="text-red-500 hover:text-red-600"><Trash2 size={16}/></button>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 sm:justify-end pt-3 border-t border-neutral-200">
                <button
                  onClick={toggleTimer}
                  disabled={todayFinalized}
                  className={`px-5 py-2 text-sm font-medium transition ${
                    todayFinalized
                      ? 'bg-neutral-200 text-neutral-400 cursor-not-allowed'
                      : 'bg-blue-600 text-white hover:bg-blue-700'
                  }`}
                >
                  {isRunning ? <span className="inline-flex items-center gap-2"><Pause size={16}/> Pausar</span> : <span className="inline-flex items-center gap-2"><Play size={16}/> Iniciar</span>}
                </button>

                <button
                  onClick={resetTimer}
                  className="px-5 py-2 text-sm font-medium bg-neutral-100 text-neutral-800 hover:bg-neutral-200 transition inline-flex items-center justify-center gap-2"
                >
                  <RotateCcw size={16}/> Reiniciar
                </button>

                <button
                  onClick={finishShift}
                  disabled={todayFinalized}
                  className={`px-5 py-2 text-sm font-medium transition ${
                    todayFinalized
                      ? 'bg-neutral-200 text-neutral-400 cursor-not-allowed'
                      : 'bg-emerald-600 text-white hover:bg-emerald-700'
                  }`}
                >
                  <span className="inline-flex items-center gap-2"><LogOut size={16}/> Finalizar</span>
                </button>
              </div>
            </div>
          </>
        )}

        {view === 'dashboard' && (
          <>
            <div className="bg-white border border-neutral-200 p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                <div>
                  <label className="text-xs text-neutral-500 block mb-1">Mes</label>
                  <input
                    type="month"
                    value={filterMonth}
                    onChange={e => setFilterMonth(e.target.value)}
                    className="bg-neutral-50 border border-neutral-300 px-3 py-2 text-sm focus:border-blue-600 outline-none"
                  />
                </div>
                <div className="flex-1" />
                <button
                  onClick={() => exportCSV(days, filterMonth)}
                  className="px-4 py-2 text-sm bg-neutral-900 text-white hover:bg-neutral-800 transition"
                >
                  Exportar mes
                </button>
                <button
                  onClick={sendMonthReportByEmail}
                  className="px-4 py-2 text-sm bg-blue-600 text-white hover:bg-blue-700 transition"
                >
                  Enviar reporte por correo
                </button>
              </div>

              <div>
                <button
                  onClick={() => setShowEmailMenu(v => !v)}
                  className="w-full sm:w-auto px-3 py-2 text-sm border border-neutral-300 bg-white hover:bg-neutral-50 flex items-center gap-2"
                >
                  {showEmailMenu ? <ChevronUp size={16}/> : <ChevronDown size={16}/>}
                  Correos de envio ({emails.length})
                </button>

                {showEmailMenu && (
                  <div className="mt-3 border border-neutral-200 bg-neutral-50 p-3 space-y-2">
                    <div className="flex gap-2">
                      <input
                        type="email"
                        value={emailInput}
                        onChange={e => setEmailInput(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && addEmail()}
                        placeholder="correo@dominio.com"
                        className="flex-1 bg-white border border-neutral-300 px-3 py-2 text-sm focus:border-blue-600 outline-none"
                      />
                      <button onClick={addEmail} className="px-3 bg-blue-600 text-white text-sm hover:bg-blue-700 transition">Agregar</button>
                    </div>

                    {emails.length === 0 && <p className="text-xs text-neutral-500">Sin correos registrados.</p>}
                    {emails.map(row => (
                      <div key={row.id} className="flex items-center gap-2 bg-white border border-neutral-200 px-3 py-2">
                        {emailEditId === row.id ? (
                          <>
                            <input
                              autoFocus
                              type="email"
                              value={emailEditVal}
                              onChange={e => setEmailEditVal(e.target.value)}
                              onKeyDown={e => e.key === 'Enter' && saveEmailEdit()}
                              className="flex-1 bg-neutral-50 border border-neutral-300 px-2 py-1 text-sm focus:border-blue-600 outline-none"
                            />
                            <button onClick={saveEmailEdit} className="text-xs bg-green-600 text-white px-2 py-1">Guardar</button>
                            <button onClick={() => { setEmailEditId(null); setEmailEditVal('') }} className="text-xs bg-neutral-200 text-neutral-700 px-2 py-1">Cancelar</button>
                          </>
                        ) : (
                          <>
                            <span className="text-sm text-neutral-700 flex-1">{row.email}</span>
                            <button onClick={() => { setEmailEditId(row.id); setEmailEditVal(row.email) }} className="text-xs bg-blue-600 text-white px-2 py-1">Editar</button>
                            <button onClick={() => removeEmail(row.id)} className="text-xs bg-red-600 text-white px-2 py-1">Eliminar</button>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {sortedDates.length > 0 && (() => {
                const finalized = Object.values(days).filter(d => d.finalized)
                const totalH = finalized.reduce((a, d) => a + dayMsFromData(d), 0)
                const totalA = finalized.reduce((a, d) => a + (dayMsFromData(d) / 3600000) * (d.hourlyRate || 0), 0)
                const workDays = businessDaysInMonth(filterMonth)
                const monthlyGoal = rate * 8 * workDays
                const goalProgressRaw = monthlyGoal > 0 ? (totalA / monthlyGoal) * 100 : 0
                const goalProgress = Math.min(goalProgressRaw, 100)
                const remainingGoal = Math.max(monthlyGoal - totalA, 0)
                const dailyReferenceDate = filterMonth === monthStr(today) ? today : sortedDates[0]
                const dailyRec = dailyReferenceDate ? days[dailyReferenceDate] : null
                const dailyAmount = dailyRec ? (dayMsFromData(dailyRec) / 3600000) * (dailyRec.hourlyRate || rate) : 0
                const dailyGoal = rate * 8
                const dailyProgressRaw = dailyGoal > 0 ? (dailyAmount / dailyGoal) * 100 : 0
                const dailyProgress = Math.min(dailyProgressRaw, 100)
                const dailyRemaining = Math.max(dailyGoal - dailyAmount, 0)

                return finalized.length > 0 ? (
                  <div className="pt-4 border-t border-neutral-200 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {[
                        { label: 'DIAS', value: finalized.length, hint: 'jornadas cerradas', money: false },
                        { label: 'HORAS', value: `${(totalH / 3600000).toFixed(1)}h`, hint: 'avance mensual', money: false },
                        { label: 'TOTAL', value: fmtMoney(totalA), hint: 'valor generado', money: true }
                      ].map(({ label, value, hint, money }) => (
                        <div key={label} className={`relative overflow-hidden border px-4 py-3 ${
                          money
                            ? 'border-emerald-200 bg-gradient-to-br from-white via-emerald-50 to-emerald-100'
                            : 'border-blue-200 bg-gradient-to-br from-white via-blue-50 to-blue-100'
                        }`}>
                          <div className={`absolute -right-6 -top-6 w-14 h-14 rounded-full ${money ? 'bg-emerald-200/50' : 'bg-blue-200/50'}`} />
                          <p className={`text-[11px] font-semibold tracking-[0.12em] mb-1 ${money ? 'text-emerald-700' : 'text-blue-700'}`}>{label}</p>
                          <p className={`text-2xl font-semibold leading-tight ${money ? 'text-emerald-700' : 'text-blue-700'}`}>{value}</p>
                          <p className={`text-[11px] mt-1 ${money ? 'text-emerald-600/80' : 'text-blue-600/80'}`}>{hint}</p>
                        </div>
                      ))}
                    </div>
                    <p className="text-xs text-blue-700 font-medium tracking-wide">Ritmo activo: cada jornada cuenta.</p>

                    <div className={`bg-white border border-blue-200 p-4 ${goalProgressRaw > 100 ? 'goal-shake' : ''}`}>
                      <div className="flex items-center justify-between gap-3 mb-2">
                        <p className="text-xs font-semibold text-blue-700 tracking-[0.1em]">PROGRESO META MENSUAL</p>
                        <p className="text-xs text-blue-700">{goalProgressRaw.toFixed(1)}%</p>
                      </div>
                      <div className="h-3 bg-blue-100 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-blue-500 via-blue-600 to-blue-700 transition-all duration-500"
                          style={{ width: `${goalProgress}%` }}
                        />
                      </div>
                      <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                        <p className="text-neutral-600">Meta: <span className="font-semibold text-emerald-700">{fmtMoney(monthlyGoal)}</span></p>
                        <p className="text-neutral-600">Ganado: <span className="font-semibold text-emerald-700">{fmtMoney(totalA)}</span></p>
                        <p className="text-neutral-600">Faltante: <span className="font-semibold text-emerald-700">{fmtMoney(remainingGoal)}</span></p>
                      </div>
                      <p className="mt-1 text-[11px] text-neutral-500">Calculado con tarifa actual (<span className="text-emerald-700 font-medium">{fmtMoney(rate)}/h</span>) x 8 horas x {workDays} dias habiles.</p>
                    </div>

                    <div className={`bg-white border border-emerald-200 p-4 ${dailyProgressRaw > 100 ? 'goal-shake' : ''}`}>
                      <div className="flex items-center justify-between gap-3 mb-2">
                        <p className="text-xs font-semibold text-emerald-700 tracking-[0.1em]">PROGRESO META DIARIA</p>
                        <p className="text-xs text-emerald-700">{dailyProgressRaw.toFixed(1)}%</p>
                      </div>
                      <div className="h-3 bg-emerald-100 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-emerald-500 via-emerald-600 to-emerald-700 transition-all duration-500"
                          style={{ width: `${dailyProgress}%` }}
                        />
                      </div>
                      <div className="mt-2 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                        <p className="text-neutral-600">Meta: <span className="font-semibold text-emerald-700">{fmtMoney(dailyGoal)}</span></p>
                        <p className="text-neutral-600">Ganado: <span className="font-semibold text-emerald-700">{fmtMoney(dailyAmount)}</span></p>
                        <p className="text-neutral-600">Faltante: <span className="font-semibold text-emerald-700">{fmtMoney(dailyRemaining)}</span></p>
                      </div>
                      <p className="mt-1 text-[11px] text-neutral-500">Referencia diaria: {dailyReferenceDate || 'sin registro'} x 8 horas.</p>
                    </div>
                  </div>
                ) : null
              })()}
            </div>

            {sortedDates.length === 0 ? (
              <div className="bg-white border border-neutral-200 p-12 text-center text-neutral-400 text-sm">
                Sin registros en este periodo
              </div>
            ) : (
              <div className="relative">
                <div className="absolute left-8 top-0 bottom-0 w-0.5 bg-gradient-to-b from-blue-600 via-blue-300 to-blue-100" />
                <div className="space-y-6">
                  {sortedDates.map(date => {
                    const rec = days[date]
                    const isToday = date === today
                    const dateObj = new Date(date + 'T00:00')
                    const dayNum = dateObj.getDate()
                    const mon = dateObj.toLocaleDateString('es-CR', { month: 'short' }).toUpperCase()
                    const dayName = dateObj.toLocaleDateString('es-CR', { weekday: 'long' })
                    const isOpen = expanded === date
                    const recHMS = msToHMS(dayMsFromData(rec))
                    const amount = (dayMsFromData(rec) / 3600000) * (rec.hourlyRate || 0)
                    const recSubtasks = rec.subtasks || []
                    const subtasksOpen = expandedSubtasks === date
                    const visibleSubtasks = subtasksOpen ? recSubtasks : recSubtasks.slice(0, 3)

                    return (
                      <div key={date} className="relative pl-20">
                        <div className={`absolute left-0 top-4 w-16 h-16 rounded-full border-4 flex flex-col items-center justify-center transition-transform ${
                          isToday
                            ? 'bg-blue-600 border-blue-200 shadow-[0_0_0_6px_rgba(59,130,246,0.22),0_14px_30px_rgba(37,99,235,0.4)] scale-110 animate-pulse'
                            : 'bg-white border-blue-500'
                        }`}>
                          {isToday && <span className="absolute inset-[-6px] rounded-full border-2 border-blue-300/70 animate-ping" />}
                          <span className={`text-xs font-medium tracking-wider leading-none ${isToday ? 'text-blue-200' : 'text-blue-500'}`}>{mon}</span>
                          <span className={`text-xl font-light leading-tight ${isToday ? 'text-white' : 'text-blue-600'}`}>{dayNum}</span>
                        </div>

                        <div className={`w-full border-2 transition ${isOpen ? 'border-blue-600 bg-blue-50' : 'bg-white border-neutral-200 hover:border-blue-400'}`}>
                          <button
                            onClick={() => setExpanded(isOpen ? null : date)}
                            className="w-full text-left px-6 py-4 flex items-center justify-between gap-4"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 mb-0.5">
                                <p className="text-sm font-medium text-neutral-900">{rec.task || '—'}</p>
                                {!rec.finalized && <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded">en progreso</span>}
                              </div>
                              <p className="text-xs text-neutral-500 capitalize">{dayName}</p>
                            </div>
                            <div className="text-right shrink-0 ml-4 flex items-center gap-3">
                              <div>
                                <p className="text-lg font-medium text-emerald-600">{fmtMoney(amount)}</p>
                                <p className="text-xs text-neutral-500 font-mono">{fmtTime(recHMS.hours, recHMS.minutes, recHMS.seconds)}</p>
                              </div>
                              {isOpen ? <ChevronUp size={18} className="text-blue-600"/> : <ChevronDown size={18} className="text-neutral-400"/>}
                            </div>
                          </button>

                          {isOpen && (
                            <div className="border-t-2 border-blue-600 px-6 py-5 bg-white space-y-5">
                              <div>
                                <p className="text-xs font-medium text-blue-600 tracking-wider mb-1">TAREA</p>
                                <p className="text-sm font-medium text-neutral-900 mb-2">{rec.task || '—'}</p>
                                <button
                                  onClick={() => {
                                    const v = prompt('Editar tarea:', rec.task || '')
                                    if (v?.trim()) editRecord(date, 'task', v.trim())
                                  }}
                                  className="text-xs bg-blue-600 text-white hover:bg-blue-700 px-3 py-1.5 transition"
                                >&#9998; Editar</button>
                              </div>

                              <div>
                                <div className="flex items-center justify-between gap-3 mb-2">
                                  <p className="text-xs font-medium text-blue-600 tracking-wider">SUBTAREAS</p>
                                  {recSubtasks.length > 3 && (
                                    <button
                                      onClick={() => setExpandedSubtasks(subtasksOpen ? null : date)}
                                      className="text-xs text-blue-600 hover:text-blue-700 flex items-center gap-1"
                                    >
                                      {subtasksOpen ? <ChevronUp size={14}/> : <ChevronDown size={14}/>}
                                      {subtasksOpen ? 'Ver menos' : `Ver ${recSubtasks.length - 3} mas`}
                                    </button>
                                  )}
                                </div>
                                {recSubtasks.length ? (
                                  <ol className="space-y-2 mb-3">
                                    {visibleSubtasks.map((sub, idx) => (
                                      <li key={`${date}-${idx}`} className="flex items-start gap-3 bg-neutral-50 border border-neutral-200 p-3">
                                        <span className="w-6 h-6 shrink-0 bg-white border border-blue-100 text-blue-600 text-xs font-medium flex items-center justify-center">{idx + 1}</span>
                                        <span className="text-sm text-neutral-700 leading-relaxed">{sub}</span>
                                      </li>
                                    ))}
                                  </ol>
                                ) : (
                                  <p className="text-sm text-neutral-400 bg-neutral-50 border border-neutral-200 p-3 mb-3">Sin subtareas</p>
                                )}
                                <button
                                  onClick={() => {
                                    const current = rec.subtasks?.join(' - ') || ''
                                    const v = prompt('Editar subtareas (separadas por " - "):', current)
                                    if (v !== null) editRecord(date, 'subtasks', v ? v.split(' - ').map(s => s.trim()).filter(Boolean) : [])
                                  }}
                                  className="text-xs bg-blue-600 text-white hover:bg-blue-700 px-3 py-1.5 transition"
                                >&#9998; Editar</button>
                              </div>

                              <div className="grid grid-cols-3 gap-4 bg-blue-50 border border-blue-200 p-4">
                                {[
                                  { label: 'HORAS', value: `${String(recHMS.hours).padStart(2, '0')}h`, money: false },
                                  { label: 'MINUTOS', value: `${String(recHMS.minutes).padStart(2, '0')}m`, money: false },
                                  { label: 'GANANCIA', value: fmtMoney(amount), money: true }
                                ].map(({ label, value, money }) => (
                                  <div key={label}>
                                    <p className="text-xs text-blue-600 font-medium mb-1">{label}</p>
                                    <p className={`text-lg font-medium font-mono ${money ? 'text-emerald-600' : 'text-neutral-900'}`}>{value}</p>
                                  </div>
                                ))}
                              </div>

                              <div className="flex gap-2 pt-2 border-t border-neutral-200">
                                {isToday && (
                                  <button
                                    onClick={() => {
                                      setTask(rec.task || '')
                                      setSubtasks(rec.subtasks || [])
                                      setAccMs(dayMsFromData(rec))
                                      setRate(rec.hourlyRate || DEFAULT_RATE)
                                      goToTimer()
                                    }}
                                    className="flex-1 text-sm bg-blue-600 text-white hover:bg-blue-700 px-4 py-2 font-medium transition"
                                  >&#9654; Retomar</button>
                                )}
                                <button
                                  onClick={() => exportCSV({ [date]: rec }, date)}
                                  className="flex-1 text-sm bg-neutral-100 text-neutral-800 hover:bg-neutral-200 px-4 py-2 font-medium transition"
                                >&#128229; Exportar dia</button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </>
        )}

        {view === 'mail' && (
          <MailConfigPanel
            mailConfig={mailConfig}
            setMailConfig={setMailConfig}
            saveMailConfig={saveMailConfig}
            serverOnline={serverOnline}
            savingMailCfg={savingMailCfg}
            reportHistory={reportHistory}
          />
        )}
      </main>

      <SendReportPreviewModal
        open={showSendPreview}
        onClose={() => setShowSendPreview(false)}
        onConfirm={confirmSendMonthReportByEmail}
        sendingEmail={sendingEmail}
        serverOnline={serverOnline}
        month={filterMonth}
        recipients={recipientList}
        totalDays={previewDays}
        totalHours={previewHours}
        totalAmount={previewAmount}
      />

      <ResetTimerModal
        open={showResetModal}
        serverOnline={serverOnline}
        syncing={syncing}
        onClose={() => setShowResetModal(false)}
        onConfirm={confirmResetTimer}
      />
    </div>
  )
}
