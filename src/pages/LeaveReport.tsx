import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { adminApiService, LeaveType, Staff, StaffLeave } from '../services/api'
import { ArrowLeft, Download, Loader2, Search } from 'lucide-react'

type View = 'remaining' | 'taken' | 'pending'

const VIEWS: { key: View; label: string; hint: string }[] = [
  { key: 'remaining', label: 'Remaining', hint: 'Days left = entitlement − approved days taken this year' },
  { key: 'taken', label: 'Taken', hint: 'Approved leave days taken this year' },
  { key: 'pending', label: 'Pending requests', hint: 'Days in leave requests still awaiting approval' },
]

const pad = (n: number) => String(n).padStart(2, '0')
const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const toDate = (v: string) => new Date(`${String(v).slice(0, 10)}T00:00:00`)

/** Days of a leave that fall inside [from, to] (inclusive), half-day leave counts 0.5. */
function daysWithin(l: StaffLeave, from: Date, to: Date): number {
  const s = Math.max(toDate(l.start_date).getTime(), from.getTime())
  const e = Math.min(toDate(l.end_date).getTime(), to.getTime())
  if (e < s) return 0
  const days = Math.round((e - s) / 86_400_000) + 1
  return l.is_half_day ? Math.min(days, 1) * 0.5 : days
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))

interface Cell { taken: number; pending: number }

const LeaveReport: React.FC = () => {
  const navigate = useNavigate()
  const thisYear = new Date().getFullYear()
  const [year, setYear] = useState(thisYear)
  const [view, setView] = useState<View>('remaining')
  const [search, setSearch] = useState('')
  const [staff, setStaff] = useState<Staff[]>([])
  const [types, setTypes] = useState<LeaveType[]>([])
  const [leaves, setLeaves] = useState<StaffLeave[]>([])
  const [todaysLeaves, setTodaysLeaves] = useState<StaffLeave[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const yearStart = useMemo(() => new Date(year, 0, 1), [year])
  const yearEnd = useMemo(() => new Date(year, 11, 31), [year])

  useEffect(() => {
    setLoading(true)
    setError('')
    Promise.all([
      adminApiService.getStaff(),
      adminApiService.getLeaveTypes(),
      adminApiService.getStaffLeaves(undefined, keyOf(yearStart), keyOf(yearEnd)),
    ])
      .then(([st, ty, lv]) => {
        setStaff((Array.isArray(st) ? st : []).filter((s) => Number(s.is_active) === 1))
        setTypes(Array.isArray(ty) ? ty : [])
        setLeaves(Array.isArray(lv) ? lv : [])
      })
      .catch((e) => setError((e as Error).message || 'Failed to load the report'))
      .finally(() => setLoading(false))
  }, [yearStart, yearEnd])

  // Who is on approved leave today — loaded on its own so it's right whatever year is selected.
  useEffect(() => {
    const today = keyOf(new Date())
    adminApiService.getStaffLeaves(undefined, today, today)
      .then((lv) => setTodaysLeaves(Array.isArray(lv) ? lv : []))
      .catch(() => setTodaysLeaves([]))
  }, [])

  const onLeaveNow = useMemo(() => {
    const today = keyOf(new Date())
    const m = new Map<number, StaffLeave>()
    for (const l of todaysLeaves) {
      if (l.status !== 'approved') continue
      if (String(l.start_date).slice(0, 10) > today || String(l.end_date).slice(0, 10) < today) continue
      const prev = m.get(l.staff_id)
      if (!prev || String(l.end_date) > String(prev.end_date)) m.set(l.staff_id, l)
    }
    return m
  }, [todaysLeaves])

  const typeName = (id: number) => types.find((t) => t.id === id)?.name ?? 'Leave'
  const fmtDay = (v: string) => toDate(v).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
  const backOn = (v: string) => {
    const d = toDate(v)
    d.setDate(d.getDate() + 1)
    return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
  }

  // staffId -> typeId -> { taken, pending }
  const grid = useMemo(() => {
    const g = new Map<number, Map<number, Cell>>()
    for (const l of leaves) {
      if (l.status !== 'approved' && l.status !== 'pending') continue
      const days = daysWithin(l, yearStart, yearEnd)
      if (days <= 0) continue
      const row = g.get(l.staff_id) ?? new Map<number, Cell>()
      const cell = row.get(l.leave_type_id) ?? { taken: 0, pending: 0 }
      if (l.status === 'approved') cell.taken += days
      else cell.pending += days
      row.set(l.leave_type_id, cell)
      g.set(l.staff_id, row)
    }
    return g
  }, [leaves, yearStart, yearEnd])

  const valueFor = (staffId: number, t: LeaveType): number | null => {
    const cell = grid.get(staffId)?.get(t.id) ?? { taken: 0, pending: 0 }
    if (view === 'taken') return cell.taken
    if (view === 'pending') return cell.pending
    return t.default_days == null ? null : t.default_days - cell.taken
  }

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return staff
      .filter((s) => !q || s.name.toLowerCase().includes(q) || (s.role || '').toLowerCase().includes(q))
      .sort((a, b) => a.name.trim().localeCompare(b.name.trim()))
  }, [staff, search])

  const cellClass = (v: number | null, t: LeaveType) => {
    if (v == null) return 'text-gray-300'
    if (view === 'remaining') {
      if (v < 0) return 'font-semibold text-red-600'
      if (t.default_days && v < t.default_days) return 'font-medium text-gray-900'
      return 'text-gray-500'
    }
    return v > 0 ? (view === 'pending' ? 'font-semibold text-amber-700' : 'font-semibold text-gray-900') : 'text-gray-300'
  }

  const exportCsv = () => {
    const header = ['Staff Member', 'Role', ...types.map((t) => `${t.name} (${t.default_days ?? '-'} days)`)]
    const lines = rows.map((s) => [s.name.trim(), s.role || '', ...types.map((t) => {
      const v = valueFor(s.id, t)
      return v == null ? '' : fmt(v)
    })])
    const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
    const csv = [header, ...lines].map((l) => l.map(esc).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `leave-report-${view}-${year}.csv`
    a.click()
    URL.revokeObjectURL(url)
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
            <h1 className="text-base font-bold text-gray-900">Leave Report</h1>
            <p className="text-xs text-gray-500">{VIEWS.find((v) => v.key === view)?.hint} · {year}</p>
          </div>
        </div>
        <button
          onClick={exportCsv}
          disabled={rows.length === 0 || types.length === 0}
          className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          <Download className="h-3.5 w-3.5" /> Export CSV
        </button>
      </div>

      {/* Filters */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="inline-flex overflow-hidden rounded-md border border-gray-300 bg-white">
          {VIEWS.map((v, i) => (
            <button
              key={v.key}
              onClick={() => setView(v.key)}
              className={`px-3 py-1.5 text-xs font-medium ${i > 0 ? 'border-l border-gray-300' : ''} ${
                view === v.key ? 'bg-gray-900 text-white' : 'text-gray-700 hover:bg-gray-50'
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>
        <select
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
          className="rounded-md border border-gray-300 bg-white px-2 py-1.5 text-xs focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
        >
          {[thisYear + 1, thisYear, thisYear - 1, thisYear - 2].map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
        <div className="relative ml-auto w-full sm:w-60">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search name or role…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-md border border-gray-300 py-1.5 pl-7 pr-2 text-xs focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Currently on leave */}
      {!loading && (
        <div className="mb-3 rounded-lg border border-gray-200 bg-white px-3 py-2.5">
          <p className="mb-1.5 text-xs font-semibold text-gray-700">
            On leave today <span className="font-normal text-gray-400">({onLeaveNow.size})</span>
          </p>
          {onLeaveNow.size === 0 ? (
            <p className="text-xs text-gray-400">Nobody is on approved leave today.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {Array.from(onLeaveNow.values()).map((l) => {
                const person = staff.find((s) => s.id === l.staff_id)
                return (
                  <div key={l.id} className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs">
                    <span className="font-semibold text-gray-900">{person?.name.trim() ?? `Staff #${l.staff_id}`}</span>
                    <span className="text-amber-800"> · {typeName(l.leave_type_id)}</span>
                    <div className="text-[11px] text-gray-500">
                      {fmtDay(l.start_date)} – {fmtDay(l.end_date)} · back {backOn(l.end_date)}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Table */}
      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
        {loading ? (
          <div className="flex items-center justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-blue-500" /></div>
        ) : error ? (
          <p className="py-10 text-center text-sm text-red-600">{error}</p>
        ) : rows.length === 0 ? (
          <p className="py-10 text-center text-sm text-gray-500">{search ? `No staff match "${search}".` : 'No staff found.'}</p>
        ) : (
          <div className="max-h-[75vh] overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 border-b border-gray-200 bg-gray-50">
                <tr>
                  <th className="sticky left-0 z-20 bg-gray-50 px-3 py-2 text-left text-xs font-semibold text-gray-600">Staff Member</th>
                  <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600">Role</th>
                  {types.map((t) => (
                    <th key={t.id} className="min-w-[96px] px-3 py-2 text-center">
                      <div className="text-xs font-semibold text-gray-700">{t.name}</div>
                      <div className="text-[10px] font-normal text-gray-400">
                        {t.default_days != null ? `${t.default_days} days / yr` : 'no limit set'}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((s) => (
                  <tr key={s.id} className="hover:bg-gray-50">
                    <td className="sticky left-0 bg-white px-3 py-2 font-medium text-gray-900">
                      {s.name.trim()}
                      {onLeaveNow.has(s.id) && (
                        <span
                          className="ml-2 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800"
                          title={`${typeName(onLeaveNow.get(s.id)!.leave_type_id)} until ${fmtDay(onLeaveNow.get(s.id)!.end_date)}`}
                        >
                          On leave
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 capitalize text-gray-500">{(s.role || '').toLowerCase() === 'hr' ? 'HR' : s.role || '—'}</td>
                    {types.map((t) => {
                      const v = valueFor(s.id, t)
                      return (
                        <td key={t.id} className={`px-3 py-2 text-center tabular-nums ${cellClass(v, t)}`}>
                          {v == null ? '—' : fmt(v)}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {!loading && !error && view === 'remaining' && (
        <p className="mt-2 text-[11px] text-gray-400">Red = more days taken than the entitlement allows.</p>
      )}
    </div>
  )
}

export default LeaveReport
