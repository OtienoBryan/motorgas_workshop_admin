import React, { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { adminApiService, Shift, Station } from '../services/api'
import { PostAttendanceModal, CheckOutModal, localDateKey } from '../components/AttendanceModals'
import { ArrowLeft, Search, X, Plus, MapPin, Loader2, Download } from 'lucide-react'

/* ── helpers ── */

function timeSpent(checkInTime: string | null, checkoutTime: string | null): string {
  if (!checkInTime) return '—'
  const end = checkoutTime ? new Date(checkoutTime) : new Date()
  const ms = end.getTime() - new Date(checkInTime).getTime()
  if (!Number.isFinite(ms) || ms <= 0) return '—'
  return `${Math.floor(ms / 3_600_000)}h ${Math.floor((ms % 3_600_000) / 60_000)}m`
}

const fmtTime = (iso: string | null) => {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}
const fmtDay = (iso: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
}

type ShiftStatus = 'checked_out' | 'checked_in' | 'pending'

function shiftStatus(shift: Shift): ShiftStatus {
  if (shift.checkoutTime) return 'checked_out'
  if (shift.checkInTime) return 'checked_in'
  return 'pending'
}

const STATUS_STYLES: Record<ShiftStatus, string> = {
  checked_out: 'bg-gray-100 text-gray-600',
  checked_in: 'bg-emerald-50 text-emerald-700',
  pending: 'bg-amber-50 text-amber-700',
}
const STATUS_LABELS: Record<ShiftStatus, string> = {
  checked_out: 'Checked out',
  checked_in: 'On shift',
  pending: 'Not checked in',
}

type Preset = 'today' | 'yesterday' | 'this_week' | 'this_month' | 'custom'
const PRESETS: { key: Preset; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'this_week', label: 'This week' },
  { key: 'this_month', label: 'This month' },
  { key: 'custom', label: 'Custom' },
]

const isManual = (s: Shift) => (s.notes || '').startsWith('Manual entry')

/* ── page ── */

const Attendance: React.FC = () => {
  const navigate = useNavigate()

  const [shifts, setShifts] = useState<Shift[]>([])
  const [stations, setStations] = useState<Station[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [stationFilter, setStationFilter] = useState<number | 'all'>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | ShiftStatus>('all')
  const [showPost, setShowPost] = useState(false)
  const [checkingOut, setCheckingOut] = useState<Shift | null>(null)
  const [notice, setNotice] = useState('')

  const [datePreset, setDatePreset] = useState<Preset>('today')
  const [customStart, setCustomStart] = useState('')
  const [customEnd, setCustomEnd] = useState('')

  const dateRange = useMemo(() => {
    const now = new Date()
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    let start = today
    let end = today
    if (datePreset === 'yesterday') {
      start = end = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)
    } else if (datePreset === 'this_week') {
      start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7))
    } else if (datePreset === 'this_month') {
      start = new Date(today.getFullYear(), today.getMonth(), 1)
    } else if (datePreset === 'custom') {
      start = customStart ? new Date(`${customStart}T00:00:00`) : today
      end = customEnd ? new Date(`${customEnd}T00:00:00`) : today
    }
    return { start, end }
  }, [datePreset, customStart, customEnd])

  const fetchData = () => {
    setLoading(true)
    // Local dates: toISOString() would shift to UTC and pull in the previous day in UTC+3.
    // All stations are loaded so the station buttons can show counts; filtering happens below.
    Promise.all([
      adminApiService.getShifts(undefined, localDateKey(dateRange.start), localDateKey(dateRange.end)),
      adminApiService.getStations(),
    ])
      .then(([sh, st]) => {
        setShifts(Array.isArray(sh) ? sh : [])
        setStations(Array.isArray(st) ? st : [])
      })
      .finally(() => setLoading(false))
  }

  useEffect(() => { fetchData() }, [dateRange])

  // Search applies first, so station counts reflect it.
  const searched = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    if (!q) return shifts
    return shifts.filter((s) =>
      s.userName.toLowerCase().includes(q) ||
      s.station_name.toLowerCase().includes(q) ||
      (s.outlet_address || '').toLowerCase().includes(q))
  }, [shifts, searchTerm])

  const stationCounts = useMemo(() => {
    const m = new Map<number, number>()
    for (const s of searched) m.set(s.station_id, (m.get(s.station_id) ?? 0) + 1)
    return m
  }, [searched])

  // Stations with shifts first (busiest first), then the rest alphabetically.
  const stationButtons = useMemo(() => {
    const known = new Map(stations.map((st) => [st.id, st.name.trim()]))
    for (const s of shifts) if (!known.has(s.station_id)) known.set(s.station_id, s.station_name.trim())
    return Array.from(known.entries())
      .map(([id, name]) => ({ id, name, count: stationCounts.get(id) ?? 0 }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
  }, [stations, shifts, stationCounts])

  const inStation = useMemo(
    () => (stationFilter === 'all' ? searched : searched.filter((s) => s.station_id === stationFilter)),
    [searched, stationFilter],
  )

  const rows = useMemo(
    () => (statusFilter === 'all' ? inStation : inStation.filter((s) => shiftStatus(s) === statusFilter))
      .slice()
      .sort((a, b) => String(b.checkInTime ?? b.date).localeCompare(String(a.checkInTime ?? a.date))),
    [inStation, statusFilter],
  )

  const onShift = inStation.filter((s) => shiftStatus(s) === 'checked_in').length
  const checkedOut = inStation.filter((s) => shiftStatus(s) === 'checked_out').length
  const people = new Set(inStation.map((s) => s.userId ?? s.userName)).size
  const multiDay = localDateKey(dateRange.start) !== localDateKey(dateRange.end)

  const periodLabel = multiDay
    ? `${dateRange.start.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} – ${dateRange.end.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`
    : dateRange.start.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

  const exportCsv = () => {
    const header = ['Staff', 'Station', 'Date', 'Check-in', 'Check-out', 'Hours', 'Status', 'Pump', 'Entry']
    const lines = rows.map((s) => [
      s.userName.trim(), s.station_name.trim(), fmtDay(s.checkInTime ?? s.date), fmtTime(s.checkInTime), fmtTime(s.checkoutTime),
      s.checkoutTime ? timeSpent(s.checkInTime, s.checkoutTime) : '', STATUS_LABELS[shiftStatus(s)], String(s.pump_number ?? ''),
      isManual(s) ? 'Manual' : 'App',
    ])
    const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
    const csv = [header, ...lines].map((l) => l.map(esc).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `attendance-${localDateKey(dateRange.start)}_to_${localDateKey(dateRange.end)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const pill = (active: boolean) =>
    `whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition ${
      active ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
    }`

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      {/* Header */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button onClick={() => navigate(-1)} className="p-1 text-gray-600 hover:text-gray-900" title="Back">
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="text-base font-bold text-gray-900">Attendance</h1>
            <p className="text-xs text-gray-500">{periodLabel}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={exportCsv}
            disabled={rows.length === 0}
            className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
          <button
            onClick={() => setShowPost(true)}
            className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-800"
          >
            <Plus className="h-3.5 w-3.5" /> Post Attendance
          </button>
        </div>
      </div>

      {notice && (
        <div className="mb-3 flex items-center justify-between rounded-md bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          {notice}
          <button onClick={() => setNotice('')} aria-label="Dismiss"><X className="h-3.5 w-3.5" /></button>
        </div>
      )}

      {/* Period + search */}
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <div className="inline-flex overflow-hidden rounded-md border border-gray-300 bg-white">
          {PRESETS.map((p, i) => (
            <button
              key={p.key}
              onClick={() => setDatePreset(p.key)}
              className={`px-3 py-1.5 text-xs font-medium ${i > 0 ? 'border-l border-gray-300' : ''} ${
                datePreset === p.key ? 'bg-gray-900 text-white' : 'text-gray-700 hover:bg-gray-50'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
        {datePreset === 'custom' && (
          <div className="flex items-center gap-1.5">
            <input type="date" value={customStart} onChange={(e) => setCustomStart(e.target.value)}
              className="rounded-md border border-gray-300 px-2 py-1 text-xs focus:border-blue-500 focus:ring-1 focus:ring-blue-500" />
            <span className="text-xs text-gray-400">to</span>
            <input type="date" value={customEnd} onChange={(e) => setCustomEnd(e.target.value)}
              className="rounded-md border border-gray-300 px-2 py-1 text-xs focus:border-blue-500 focus:ring-1 focus:ring-blue-500" />
          </div>
        )}
        <div className="relative ml-auto w-full sm:w-60">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search staff or address…"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full rounded-md border border-gray-300 py-1.5 pl-7 pr-7 text-xs focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
          />
          {searchTerm && (
            <button onClick={() => setSearchTerm('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600" aria-label="Clear search">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Station filter */}
      <div className="mb-3 flex items-center gap-1.5 overflow-x-auto pb-1">
        <MapPin className="h-3.5 w-3.5 shrink-0 text-gray-400" />
        <button onClick={() => setStationFilter('all')} className={pill(stationFilter === 'all')}>
          All stations <span className="opacity-60">({searched.length})</span>
        </button>
        {stationButtons.map((st) => (
          <button key={st.id} onClick={() => setStationFilter(st.id)} className={pill(stationFilter === st.id)}>
            {st.name} <span className="opacity-60">({st.count})</span>
          </button>
        ))}
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
        {/* Summary + status filter */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-gray-100 px-3 py-2 text-xs text-gray-500">
          {(['all', 'checked_in', 'checked_out'] as const).map((k) => {
            const label = k === 'all' ? `${inStation.length} shifts` : k === 'checked_in' ? `${onShift} on shift` : `${checkedOut} checked out`
            return (
              <button
                key={k}
                onClick={() => setStatusFilter(k)}
                className={statusFilter === k ? 'font-semibold text-gray-900 underline underline-offset-4' : 'hover:text-gray-800'}
              >
                {label}
              </button>
            )
          })}
          <span className="ml-auto">{people} staff</span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-blue-500" /></div>
        ) : rows.length === 0 ? (
          <p className="py-10 text-center text-sm text-gray-500">
            {shifts.length === 0 ? 'No attendance recorded for this period.' : 'No shifts match these filters.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-gray-200 bg-gray-50 text-left text-xs font-semibold text-gray-600">
                <tr>
                  <th className="px-3 py-2">Staff</th>
                  {stationFilter === 'all' && <th className="px-3 py-2">Station</th>}
                  {multiDay && <th className="px-3 py-2">Date</th>}
                  <th className="px-3 py-2">Check-in</th>
                  <th className="px-3 py-2">Check-out</th>
                  <th className="px-3 py-2">Hours</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2 text-right">Pump</th>
                  <th className="px-3 py-2">Photos</th>
                  <th className="px-3 py-2">Location</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((s) => {
                  const status = shiftStatus(s)
                  const mapUrl = s.latitude != null && s.longitude != null ? `https://www.google.com/maps?q=${s.latitude},${s.longitude}` : null
                  const outMapUrl = s.checkoutLatitude != null && s.checkoutLongitude != null ? `https://www.google.com/maps?q=${s.checkoutLatitude},${s.checkoutLongitude}` : null
                  const photos = [
                    { label: 'In', url: s.imageUrl },
                    { label: 'Out', url: s.checkoutImageUrl ?? null },
                  ].filter((p): p is { label: string; url: string } => !!p.url)
                  const outNextDay = s.checkInTime && s.checkoutTime && fmtDay(s.checkInTime) !== fmtDay(s.checkoutTime)
                  return (
                    <tr key={s.id} className="hover:bg-gray-50">
                      <td className="px-3 py-2 font-medium text-gray-900">
                        {s.userName.trim()}
                        {isManual(s) && (
                          <span className="ml-1.5 rounded bg-gray-100 px-1 py-0.5 text-[10px] font-normal text-gray-500" title={s.notes ?? ''}>manual</span>
                        )}
                      </td>
                      {stationFilter === 'all' && <td className="px-3 py-2 text-gray-600">{s.station_name.trim()}</td>}
                      {multiDay && <td className="whitespace-nowrap px-3 py-2 text-gray-600">{fmtDay(s.checkInTime ?? s.date)}</td>}
                      <td className="px-3 py-2 tabular-nums text-gray-700">{fmtTime(s.checkInTime)}</td>
                      <td className="px-3 py-2 tabular-nums text-gray-700">
                        {status === 'checked_in' ? (
                          <button
                            onClick={() => setCheckingOut(s)}
                            className="rounded-md border border-gray-300 px-2 py-0.5 text-xs font-medium text-gray-700 hover:bg-gray-100"
                          >
                            Post check-out
                          </button>
                        ) : (
                          <>
                            {fmtTime(s.checkoutTime)}
                            {outNextDay && <span className="ml-1 text-[10px] text-gray-400">+1 day</span>}
                          </>
                        )}
                      </td>
                      <td className="px-3 py-2 tabular-nums text-gray-700">
                        {status === 'checked_in' ? <span className="text-gray-400">{timeSpent(s.checkInTime, null)} so far</span> : timeSpent(s.checkInTime, s.checkoutTime)}
                      </td>
                      <td className="px-3 py-2">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[status]}`}>{STATUS_LABELS[status]}</span>
                      </td>
                      <td className="px-3 py-2 text-right text-gray-600">{s.pump_number || '—'}</td>
                      <td className="px-3 py-2">
                        {photos.length ? (
                          <span className="inline-flex gap-1.5">
                            {photos.map((p) => (
                              <a key={p.label} href={p.url} target="_blank" rel="noopener noreferrer" title={`${p.label === 'In' ? 'Check-in' : 'Check-out'} photo`} className="relative block">
                                <img src={p.url} alt={`${p.label} photo`} loading="lazy" className="h-8 w-8 rounded object-cover ring-1 ring-gray-200 hover:ring-blue-400" />
                                <span className="absolute -bottom-1 -right-1 rounded bg-gray-800 px-0.5 text-[8px] font-semibold leading-tight text-white">{p.label}</span>
                              </a>
                            ))}
                          </span>
                        ) : (
                          <span className="text-gray-300">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {mapUrl || outMapUrl ? (
                          <span className="inline-flex gap-2">
                            {mapUrl && (
                              <a href={mapUrl} target="_blank" rel="noopener noreferrer" title={s.outlet_address || 'Check-in location'}
                                className="inline-flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700">
                                <MapPin className="h-3 w-3" /> {outMapUrl ? 'In' : 'Map'}
                              </a>
                            )}
                            {outMapUrl && (
                              <a href={outMapUrl} target="_blank" rel="noopener noreferrer" title="Check-out location"
                                className="inline-flex items-center gap-1 text-xs text-blue-600 hover:text-blue-700">
                                <MapPin className="h-3 w-3" /> Out
                              </a>
                            )}
                          </span>
                        ) : (
                          <span className="text-gray-300">—</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showPost && (
        <PostAttendanceModal
          stations={stations}
          onClose={() => setShowPost(false)}
          onSaved={(s) => {
            setShowPost(false)
            setNotice(`Check-in posted for ${s.userName.trim()}. Post the check-out later from this list.`)
            fetchData()
          }}
        />
      )}
      {checkingOut && (
        <CheckOutModal
          shift={checkingOut}
          onClose={() => setCheckingOut(null)}
          onSaved={(s) => {
            setCheckingOut(null)
            setShifts((prev) => prev.map((x) => (x.id === s.id ? { ...x, ...s } : x)))
            setNotice(`Check-out posted for ${s.userName.trim()}.`)
          }}
        />
      )}
    </div>
  )
}

export default Attendance
