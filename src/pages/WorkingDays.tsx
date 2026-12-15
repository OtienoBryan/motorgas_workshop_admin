import React, { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { adminApiService, Staff, Shift, StaffLeave } from '../services/api'
import { ArrowLeft, Search, X, Loader2, Download, ChevronUp, ChevronDown, CalendarDays } from 'lucide-react'
import { describeWeek, EMPTY_CALENDAR, loadWorkCalendar, WorkCalendar } from '../utils/workCalendar'

/* ── date helpers (all local time — toISOString would shift days in UTC+3) ── */

const pad = (n: number) => String(n).padStart(2, '0')
const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
const fmtLong = (d: Date) => d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

function daysInclusive(start: Date, end: Date): number {
  const s = startOfDay(start).getTime()
  const e = startOfDay(end).getTime()
  return e < s ? 0 : Math.round((e - s) / 86_400_000) + 1
}

interface AttendanceRow {
  staffId: number
  name: string
  role: string
  presentDays: number
  leaveDays: number
  absentDays: number
  offDays: number // holidays + weekly days off (not worked)
  restDays: string
  totalWorkingDays: number
  attendancePct: number
}

type Preset = 'this_week' | 'this_month' | 'last_month' | 'custom'
type SortKey = 'name' | 'present' | 'absent' | 'leave' | 'off' | 'pct'

const PRESETS: { key: Preset; label: string }[] = [
  { key: 'this_week', label: 'This week' },
  { key: 'this_month', label: 'This month' },
  { key: 'last_month', label: 'Last month' },
  { key: 'custom', label: 'Custom' },
]

/** Day counts can be fractional (half days): show 21.5, not 21.500000001. */
const fmtN = (n: number) => String(Math.round(n * 100) / 100)

const pctColor = (pct: number) => (pct >= 90 ? 'text-emerald-600' : pct >= 75 ? 'text-amber-600' : 'text-red-600')

const WorkingDays: React.FC = () => {
  const navigate = useNavigate()

  const [staffList, setStaffList] = useState<Staff[]>([])
  const [shifts, setShifts] = useState<Shift[]>([])
  const [leaves, setLeaves] = useState<StaffLeave[]>([])
  const [calendar, setCalendar] = useState<WorkCalendar>(EMPTY_CALENDAR)
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({ key: 'pct', dir: 'desc' })

  const [datePreset, setDatePreset] = useState<Preset>('this_month')
  const [customStart, setCustomStart] = useState('')
  const [customEnd, setCustomEnd] = useState('')

  const dateRange = useMemo(() => {
    const now = new Date()
    let start: Date
    let end = startOfDay(now)

    if (datePreset === 'this_month') {
      start = new Date(now.getFullYear(), now.getMonth(), 1)
      end = new Date(now.getFullYear(), now.getMonth() + 1, 0)
    } else if (datePreset === 'last_month') {
      start = new Date(now.getFullYear(), now.getMonth() - 1, 1)
      end = new Date(now.getFullYear(), now.getMonth(), 0)
    } else if (datePreset === 'this_week') {
      const dayOfWeek = (now.getDay() + 6) % 7 // Monday-start week
      start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOfWeek)
      end = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dayOfWeek + 6)
    } else {
      start = customStart ? new Date(`${customStart}T00:00:00`) : new Date(now.getFullYear(), now.getMonth(), 1)
      end = customEnd ? new Date(`${customEnd}T00:00:00`) : end
    }
    return { start, end }
  }, [datePreset, customStart, customEnd])

  // Days that haven't happened yet are not counted as absent.
  const today = startOfDay(new Date())
  const effectiveEnd = dateRange.end.getTime() > today.getTime() ? today : dateRange.end
  const elapsedDays = Math.max(daysInclusive(dateRange.start, effectiveEnd), 0)

  useEffect(() => {
    setLoading(true)
    Promise.all([
      adminApiService.getStaff(),
      adminApiService.getShifts(undefined, keyOf(dateRange.start), keyOf(dateRange.end)),
      adminApiService.getStaffLeaves(undefined, keyOf(dateRange.start), keyOf(dateRange.end)),
      loadWorkCalendar(keyOf(dateRange.start), keyOf(dateRange.end)),
    ])
      .then(([st, sh, lv, cal]) => {
        setCalendar(cal)
        setStaffList((Array.isArray(st) ? st : []).filter((s) => Number(s.is_active) === 1))
        setShifts(Array.isArray(sh) ? sh : [])
        setLeaves(Array.isArray(lv) ? lv : [])
      })
      .finally(() => setLoading(false))
  }, [dateRange])

  const rows: AttendanceRow[] = useMemo(() => {
    const startKey = keyOf(dateRange.start)
    const endKey = keyOf(effectiveEnd)

    return staffList.map((att) => {
      // Days this staff member checked in, within the period
      const present = new Set<string>()
      for (const s of shifts) {
        if (s.userId !== att.id || !s.checkInTime) continue
        const k = keyOf(new Date(s.checkInTime))
        if (k >= startKey && k <= endKey) present.add(k)
      }

      // Approved leave by day (1 = full day, 0.5 = half day)
      const leaveByDay = new Map<string, number>()
      for (const lv of leaves) {
        if (lv.staff_id !== att.id || lv.status !== 'approved') continue
        const s = new Date(`${String(lv.start_date).slice(0, 10)}T00:00:00`)
        const e = new Date(`${String(lv.end_date).slice(0, 10)}T00:00:00`)
        for (let d = s; d.getTime() <= e.getTime(); d = addDays(d, 1)) {
          leaveByDay.set(keyOf(d), lv.is_half_day ? 0.5 : 1)
        }
      }

      // Each elapsed day counts once: present, else holiday / day off, else leave, else absent.
      // A half day (e.g. Saturday) is worth 0.5 of a working day.
      // Working on a holiday or day off still counts as a full day present (and a working day).
      let presentDays = 0
      let leaveDays = 0
      let absentDays = 0
      let offDays = 0
      let totalWorkingDays = 0
      for (let d = new Date(dateRange.start); d.getTime() <= effectiveEnd.getTime(); d = addDays(d, 1)) {
        const k = keyOf(d)
        const frac = calendar.dayFraction(att.id, d, k)
        const leave = leaveByDay.get(k) ?? 0
        if (present.has(k)) {
          const worth = frac > 0 ? frac : 1
          presentDays += worth
          totalWorkingDays += worth
        } else if (frac === 0) {
          offDays += 1
        } else {
          totalWorkingDays += frac
          leaveDays += leave * frac
          absentDays += (1 - leave) * frac
        }
      }
      const week = calendar.weekFor(att.id)

      return {
        staffId: att.id,
        name: att.name.trim(),
        role: (att.role || '').toLowerCase() === 'hr' ? 'HR' : (att.role || '—'),
        presentDays,
        leaveDays,
        absentDays,
        offDays,
        restDays: describeWeek(week),
        totalWorkingDays,
        attendancePct: totalWorkingDays > 0 ? Math.min((presentDays / totalWorkingDays) * 100, 100) : 0,
      }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staffList, shifts, leaves, calendar, dateRange, elapsedDays])

  const filteredRows = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    const val = (r: AttendanceRow) =>
      sort.key === 'name' ? r.name.toLowerCase()
        : sort.key === 'present' ? r.presentDays
          : sort.key === 'absent' ? r.absentDays
            : sort.key === 'leave' ? r.leaveDays
              : sort.key === 'off' ? r.offDays
              : r.attendancePct
    return rows
      .filter((r) => r.name.toLowerCase().includes(q) || r.role.toLowerCase().includes(q))
      .sort((a, b) => {
        const va = val(a), vb = val(b)
        const cmp = va < vb ? -1 : va > vb ? 1 : a.name.localeCompare(b.name)
        return sort.dir === 'asc' ? cmp : -cmp
      })
  }, [rows, searchTerm, sort])

  const holidaysInPeriod = useMemo(() => {
    const s = keyOf(dateRange.start), e = keyOf(dateRange.end)
    return [...calendar.holidays.entries()].filter(([k]) => k >= s && k <= e).sort(([a], [b]) => a.localeCompare(b))
  }, [calendar, dateRange])

  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'name' ? 'asc' : 'desc' }))

  const exportCsv = () => {
    const header = ['Staff Member', 'Role', 'Weekly Schedule', 'Days Present', 'Days Absent', 'Leave Days', 'Holidays / Days Off', 'Working Days', 'Attendance %']
    const lines = filteredRows.map((r) => [r.name, r.role, r.restDays, fmtN(r.presentDays), fmtN(r.absentDays), fmtN(r.leaveDays), r.offDays, fmtN(r.totalWorkingDays), r.attendancePct.toFixed(1)])
    const esc = (v: string | number) => {
      const s = String(v)
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
    }
    const csv = [header, ...lines].map((l) => l.map(esc).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `working-days-${keyOf(dateRange.start)}_to_${keyOf(dateRange.end)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const Th: React.FC<{ k: SortKey; label: string; left?: boolean }> = ({ k, label, left }) => {
    const active = sort.key === k
    return (
      <th className={`px-3 py-2 ${left ? 'text-left' : 'text-right'}`}>
        <button
          onClick={() => toggleSort(k)}
          className={`inline-flex items-center gap-0.5 text-xs font-semibold ${active ? 'text-gray-900' : 'text-gray-600 hover:text-gray-900'}`}
        >
          {label}
          {active && (sort.dir === 'asc' ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />)}
        </button>
      </th>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      {/* Header */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button onClick={() => navigate(-1)} className="p-1 text-gray-600 hover:text-gray-900" title="Back">
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="text-base font-bold text-gray-900">Working Days</h1>
            <p className="text-xs text-gray-500">
              {fmtLong(dateRange.start)} – {fmtLong(dateRange.end)} · {elapsedDays} day{elapsedDays === 1 ? '' : 's'} so far
              {' · '}working days exclude public holidays and each person's days off; half days count as ½
            </p>
            {holidaysInPeriod.length > 0 && (
              <p className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-orange-600">
                <CalendarDays className="h-3 w-3" />
                {holidaysInPeriod.map(([k, n]) => `${n} (${new Date(`${k}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })})`).join(' · ')}
              </p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
        <button
          onClick={() => navigate('/work-calendar')}
          className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
        >
          <CalendarDays className="h-3.5 w-3.5" /> Holidays &amp; days off
        </button>
        <button
          onClick={exportCsv}
          disabled={filteredRows.length === 0}
          className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5" /> Export CSV
        </button>
        </div>
      </div>

      {/* Filters */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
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
            placeholder="Search name or role…"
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

      {/* Table */}
      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-5 w-5 animate-spin text-blue-500" />
          </div>
        ) : filteredRows.length === 0 ? (
          <p className="py-10 text-center text-sm text-gray-500">
            {searchTerm ? `No staff match "${searchTerm}".` : 'No staff found.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-gray-200 bg-gray-50">
                <tr>
                  <th className="w-10 px-3 py-2 text-left text-xs font-semibold text-gray-600">#</th>
                  <Th k="name" label="Staff Member" left />
                  <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600">Role</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600">Weekly Schedule</th>
                  <Th k="present" label="Present" />
                  <Th k="absent" label="Absent" />
                  <Th k="leave" label="Leave" />
                  <Th k="off" label="Holidays / Off" />
                  <th className="px-3 py-2 text-right text-xs font-semibold text-gray-600">Working Days</th>
                  <Th k="pct" label="Attendance %" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredRows.map((row, i) => (
                  <tr key={row.staffId} className="hover:bg-gray-50">
                    <td className="px-3 py-2 text-gray-400">{i + 1}</td>
                    <td className="px-3 py-2 font-medium text-gray-900">{row.name}</td>
                    <td className="px-3 py-2 capitalize text-gray-500">{row.role}</td>
                    <td className="px-3 py-2 text-xs text-gray-500">{row.restDays}</td>
                    <td className="px-3 py-2 text-right text-gray-700">{fmtN(row.presentDays)}</td>
                    <td className="px-3 py-2 text-right text-gray-700">{fmtN(row.absentDays)}</td>
                    <td className="px-3 py-2 text-right text-gray-700">{fmtN(row.leaveDays)}</td>
                    <td className="px-3 py-2 text-right text-gray-400">{row.offDays}</td>
                    <td className="px-3 py-2 text-right text-gray-500">{fmtN(row.totalWorkingDays)}</td>
                    <td className={`px-3 py-2 text-right font-semibold ${pctColor(row.attendancePct)}`}>
                      {row.attendancePct.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

export default WorkingDays
