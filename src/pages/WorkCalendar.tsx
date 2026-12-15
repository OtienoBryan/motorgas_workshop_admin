import React, { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { adminApiService, PublicHoliday, RestDaysConfig, Staff } from '../services/api'
import { ArrowLeft, CalendarDays, ChevronLeft, ChevronRight, Loader2, Plus, Search, Sparkles, Trash2, X } from 'lucide-react'
import { WEEKDAYS, WEEKDAYS_SHORT, Week } from '../utils/workCalendar'

type Notice = { kind: 'ok' | 'err'; text: string } | null

const fmtDate = (k: string) =>
  new Date(`${k}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

const sameDays = (a: number[], b: number[]) => a.length === b.length && [...a].sort().every((v, i) => v === [...b].sort()[i])
const sameWeek = (a: Week, b: Week) => sameDays(a.days, b.days) && sameDays(a.half, b.half)
const sorted = (xs: number[]) => [...xs].sort((x, y) => x - y)

/** Clicking a day cycles it: working → half day → day off → working. */
const cycleDay = (w: Week, i: number): Week =>
  w.days.includes(i)
    ? { days: w.days.filter((d) => d !== i), half: w.half }
    : w.half.includes(i)
      ? { days: sorted([...w.days, i]), half: w.half.filter((d) => d !== i) }
      : { days: w.days, half: sorted([...w.half, i]) }

/** Row of seven day buttons: white = working, light = half day, orange = day off. */
const DayToggles: React.FC<{ value: Week; onChange?: (w: Week) => void; disabled?: boolean; muted?: boolean }> = ({
  value, onChange, disabled, muted,
}) => (
  <div className="inline-flex overflow-hidden rounded-md border border-gray-300">
    {WEEKDAYS_SHORT.map((d, i) => {
      const off = value.days.includes(i)
      const half = value.half.includes(i)
      const tone = off
        ? (muted ? 'bg-orange-200 text-orange-900' : 'bg-orange-500 text-white')
        : half
          ? (muted ? 'bg-amber-50 text-amber-800' : 'bg-amber-100 text-amber-900')
          : 'bg-white text-gray-600'
      return (
        <button
          key={d}
          type="button"
          disabled={disabled || !onChange}
          title={`${WEEKDAYS[i]}: ${off ? 'day off' : half ? 'half day' : 'working day'}${onChange ? ' (click to change)' : ''}`}
          onClick={() => onChange?.(cycleDay(value, i))}
          className={`w-11 py-1 text-xs font-medium ${i > 0 ? 'border-l border-gray-300' : ''} ${tone} ${
            !disabled && onChange ? 'hover:opacity-80' : 'cursor-default'
          }`}
        >
          {d}{half && '½'}
        </button>
      )
    })}
  </div>
)

type SatKind = 'full' | 'half' | 'off'
const SATURDAY = 6
const satKind = (w: Week): SatKind => (w.days.includes(SATURDAY) ? 'off' : w.half.includes(SATURDAY) ? 'half' : 'full')
const SAT_FILTERS: { key: 'all' | SatKind; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'half', label: 'Half day' },
  { key: 'full', label: 'Full day' },
  { key: 'off', label: 'Off' },
]

const Legend = () => (
  <span className="inline-flex items-center gap-3 text-[11px] text-gray-500">
    <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm border border-gray-300 bg-white" />Working</span>
    <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-amber-100" />Half day</span>
    <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-orange-500" />Day off</span>
  </span>
)

const WorkCalendarPage: React.FC = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const [year, setYear] = useState(new Date().getFullYear())
  const [holidays, setHolidays] = useState<PublicHoliday[]>([])
  const [rest, setRest] = useState<RestDaysConfig>({ default: [0], default_half: [6], staff: [] })
  const [staff, setStaff] = useState<Staff[]>([])
  const [canEdit, setCanEdit] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [notice, setNotice] = useState<Notice>(null)

  const [newDate, setNewDate] = useState('')
  const [newName, setNewName] = useState('')
  const [defaultDraft, setDefaultDraft] = useState<Week>({ days: [0], half: [6] })
  const [search, setSearch] = useState('')
  // Unsaved per-staff changes (staff id → schedule being edited)
  const [drafts, setDrafts] = useState<Record<number, Week>>({})
  const [satFilter, setSatFilter] = useState<'all' | SatKind>('all')

  const fail = (e: unknown, fallback: string) => {
    const msg = (e as Error)?.message || fallback
    setNotice({
      kind: 'err',
      text: /doesn't exist|ER_NO_SUCH_TABLE/i.test(msg)
        ? 'The work calendar tables are not set up yet. Run backend/database/work-calendar-tables.sql on the database.'
        : msg,
    })
  }

  const loadHolidays = (y: number) =>
    adminApiService.getHolidays(`${y}-01-01`, `${y}-12-31`).then((h) => setHolidays(Array.isArray(h) ? h : []))

  useEffect(() => {
    setLoading(true)
    Promise.all([
      adminApiService.getRestDays(),
      adminApiService.getStaff(),
      adminApiService.getWorkCalendarPermissions(),
    ])
      .then(([r, st, perm]) => {
        setRest({ ...r, default_half: r.default_half ?? [] })
        setDefaultDraft({ days: r.default, half: r.default_half ?? [] })
        setStaff((Array.isArray(st) ? st : []).filter((s) => Number(s.is_active) === 1))
        setCanEdit(Boolean(perm?.canEdit))
      })
      .catch((e) => fail(e, 'Failed to load the work calendar'))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    loadHolidays(year).catch((e) => fail(e, 'Failed to load holidays'))
  }, [year])

  // /work-calendar#days-off scrolls to the weekly days off section
  useEffect(() => {
    if (!loading && location.hash === '#days-off') document.getElementById('days-off')?.scrollIntoView({ behavior: 'smooth' })
  }, [loading, location.hash])

  const run = async (key: string, fn: () => Promise<void>, ok: string | (() => string)) => {
    setBusy(key)
    setNotice(null)
    try {
      await fn()
      setNotice({ kind: 'ok', text: typeof ok === 'function' ? ok() : ok })
    } catch (e) {
      fail(e, 'Something went wrong')
    } finally {
      setBusy(null)
    }
  }

  /* ── holidays ── */

  const addHoliday = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newDate || !newName.trim()) return
    run('add', async () => {
      await adminApiService.addHoliday(newDate, newName.trim())
      const y = Number(newDate.slice(0, 4))
      if (y !== year) setYear(y)
      else await loadHolidays(year)
      setNewDate('')
      setNewName('')
    }, `Added ${newName.trim()}`)
  }

  const addKenyan = () => {
    let msg = ''
    run('kenya', async () => {
      const res = await adminApiService.addKenyanHolidays(year)
      await loadHolidays(year)
      msg = res.added.length
        ? `Added ${res.added.length} Kenyan holiday${res.added.length === 1 ? '' : 's'} for ${year}${res.skipped ? ` (${res.skipped} already there)` : ''}. Add Idd-ul-Fitr manually once the date is announced.`
        : `All Kenyan holidays for ${year} are already in the list.`
    }, () => msg)
  }

  const removeHoliday = (h: PublicHoliday) => {
    if (!window.confirm(`Remove ${h.name} (${fmtDate(h.holiday_date)})?`)) return
    run(`del-${h.id}`, async () => {
      await adminApiService.removeHoliday(h.id)
      setHolidays((prev) => prev.filter((x) => x.id !== h.id))
    }, `Removed ${h.name}`)
  }

  /* ── weekly days off ── */

  const defaultWeek: Week = { days: rest.default, half: rest.default_half }

  const saveDefault = () => {
    if (defaultDraft.days.length >= 7) return setNotice({ kind: 'err', text: 'At least one working day is required' })
    run('default', async () => {
      const res = await adminApiService.setDefaultRestDays(defaultDraft.days, defaultDraft.half)
      setRest((r) => ({ ...r, default: res.days, default_half: res.half_days }))
      setDefaultDraft({ days: res.days, half: res.half_days })
    }, 'Company default saved')
  }

  const ownWeek = useMemo(
    () => new Map(rest.staff.map((s): [number, Week] => [s.staff_id, { days: s.days, half: s.half_days ?? [] }])),
    [rest],
  )

  const setStaffWeek = (s: Staff, week: Week | null) => {
    if (week && week.days.length >= 7) return setNotice({ kind: 'err', text: 'At least one working day is required' })
    run(`staff-${s.id}`, async () => {
      await adminApiService.setStaffRestDays(s.id, week ? week.days : null, week ? week.half : [])
      setDrafts(({ [s.id]: _done, ...rest }) => rest)
      setRest((r) => ({
        ...r,
        staff: week == null
          ? r.staff.filter((x) => x.staff_id !== s.id)
          : [...r.staff.filter((x) => x.staff_id !== s.id), { staff_id: s.id, days: week.days, half_days: week.half }],
      }))
    }, week == null ? `${s.name.trim()} now follows the company default` : `Saved schedule for ${s.name.trim()}`)
  }

  const savedWeek = (id: number) => ownWeek.get(id) ?? defaultWeek

  const satCounts = useMemo(() => {
    const c = { all: staff.length, full: 0, half: 0, off: 0 }
    for (const s of staff) c[satKind(ownWeek.get(s.id) ?? defaultWeek)] += 1
    return c
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staff, ownWeek, rest.default, rest.default_half])

  const visibleStaff = useMemo(() => {
    const q = search.trim().toLowerCase()
    return staff
      .filter((s) => !q || s.name.toLowerCase().includes(q) || String(s.role ?? '').toLowerCase().includes(q))
      .filter((s) => satFilter === 'all' || satKind(ownWeek.get(s.id) ?? defaultWeek) === satFilter)
      .sort((a, b) => a.name.localeCompare(b.name))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staff, search, satFilter, ownWeek, rest.default, rest.default_half])

  const todayKey = (() => {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  })()

  return (
    <div className="min-h-screen space-y-4 bg-gray-50 p-4">
      {/* Header */}
      <div className="flex items-center gap-2">
        <button onClick={() => navigate(-1)} className="p-1 text-gray-600 hover:text-gray-900" title="Back">
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div>
          <h1 className="text-base font-bold text-gray-900">Public Holidays, Days Off &amp; Half Days</h1>
          <p className="text-xs text-gray-500">
            These days are not counted as working days in Working Days and the HR dashboard.
            {!canEdit && !loading && ' View only: changes are made by HR.'}
          </p>
        </div>
      </div>

      {notice && (
        <div className={`flex items-start justify-between gap-2 rounded-md border px-3 py-2 text-xs ${
          notice.kind === 'ok' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-red-200 bg-red-50 text-red-700'
        }`}>
          <span>{notice.text}</span>
          <button onClick={() => setNotice(null)} aria-label="Dismiss"><X className="h-3.5 w-3.5" /></button>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-blue-500" /></div>
      ) : (
        <>
          {/* Public holidays */}
          <section className="rounded-lg border border-gray-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 px-4 py-3">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-orange-500" />
                <h2 className="text-sm font-semibold text-gray-900">Public holidays</h2>
                <div className="ml-2 inline-flex items-center rounded-md border border-gray-300 bg-white">
                  <button onClick={() => setYear((y) => y - 1)} className="px-1.5 py-1 text-gray-500 hover:text-gray-900" aria-label="Previous year">
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <span className="px-2 text-xs font-semibold text-gray-800">{year}</span>
                  <button onClick={() => setYear((y) => y + 1)} className="px-1.5 py-1 text-gray-500 hover:text-gray-900" aria-label="Next year">
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              {canEdit && (
                <button
                  onClick={addKenyan}
                  disabled={busy !== null}
                  className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  {busy === 'kenya' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5 text-orange-500" />}
                  Add Kenyan holidays for {year}
                </button>
              )}
            </div>

            {canEdit && (
              <form onSubmit={addHoliday} className="flex flex-wrap items-center gap-2 border-b border-gray-100 bg-gray-50 px-4 py-2.5">
                <input type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} required
                  className="rounded-md border border-gray-300 px-2 py-1 text-xs focus:border-blue-500 focus:ring-1 focus:ring-blue-500" />
                <input type="text" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Holiday name, e.g. Idd-ul-Fitr"
                  maxLength={100} required
                  className="w-64 rounded-md border border-gray-300 px-2 py-1 text-xs focus:border-blue-500 focus:ring-1 focus:ring-blue-500" />
                <button type="submit" disabled={busy !== null || !newDate || !newName.trim()}
                  className="inline-flex items-center gap-1 rounded-md bg-gray-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-800 disabled:opacity-50">
                  {busy === 'add' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />} Add holiday
                </button>
              </form>
            )}

            {holidays.length === 0 ? (
              <p className="py-8 text-center text-sm text-gray-500">
                No public holidays for {year}.{canEdit && ' Use "Add Kenyan holidays" or add one above.'}
              </p>
            ) : (
              <table className="w-full text-sm">
                <thead className="border-b border-gray-200 bg-gray-50">
                  <tr>
                    <th className="px-4 py-2 text-left text-xs font-semibold text-gray-600">Date</th>
                    <th className="px-4 py-2 text-left text-xs font-semibold text-gray-600">Holiday</th>
                    {canEdit && <th className="w-16 px-4 py-2" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {holidays.map((h) => {
                    const past = h.holiday_date < todayKey
                    return (
                      <tr key={h.id} className={past ? 'text-gray-400' : 'text-gray-800'}>
                        <td className="whitespace-nowrap px-4 py-2">
                          {fmtDate(h.holiday_date)}
                          {h.holiday_date === todayKey && (
                            <span className="ml-2 rounded-full bg-orange-100 px-1.5 py-0.5 text-[10px] font-semibold text-orange-700">Today</span>
                          )}
                        </td>
                        <td className="px-4 py-2 font-medium">{h.name}</td>
                        {canEdit && (
                          <td className="px-4 py-2 text-right">
                            <button onClick={() => removeHoliday(h)} disabled={busy !== null} title="Remove"
                              className="text-gray-400 hover:text-red-600 disabled:opacity-50">
                              {busy === `del-${h.id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                            </button>
                          </td>
                        )}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </section>

          {/* Weekly days off */}
          <section id="days-off" className="rounded-lg border border-gray-200 bg-white">
            <div className="border-b border-gray-100 px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-gray-900">Weekly days off &amp; half days</h2>
                <Legend />
              </div>
              <p className="text-xs text-gray-500">
                {canEdit ? 'Click a day to change it: working → half day → day off. ' : ''}
                A half day counts as ½ a working day. Staff follow the company default unless they have their own.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 border-b border-gray-100 bg-gray-50 px-4 py-3">
              <span className="text-xs font-semibold text-gray-700">Company default</span>
              <DayToggles value={defaultDraft} onChange={canEdit ? setDefaultDraft : undefined} />
              {canEdit && !sameWeek(defaultDraft, defaultWeek) && (
                <>
                  <button onClick={saveDefault} disabled={busy !== null}
                    className="inline-flex items-center gap-1 rounded-md bg-gray-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-800 disabled:opacity-50">
                    {busy === 'default' && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Save
                  </button>
                  <button onClick={() => setDefaultDraft(defaultWeek)} className="text-xs text-gray-500 hover:text-gray-800">Undo</button>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-gray-700">Saturday:</span>
                <div className="inline-flex overflow-hidden rounded-md border border-gray-300 bg-white">
                  {SAT_FILTERS.map((f, i) => (
                    <button key={f.key} onClick={() => setSatFilter(f.key)}
                      className={`px-2.5 py-1 text-xs font-medium ${i > 0 ? 'border-l border-gray-300' : ''} ${
                        satFilter === f.key ? 'bg-gray-900 text-white' : 'text-gray-700 hover:bg-gray-50'
                      }`}>
                      {f.label} <span className="opacity-60">{satCounts[f.key]}</span>
                    </button>
                  ))}
                </div>
                <span className="text-xs text-gray-400">{rest.staff.length} of {staff.length} have their own schedule</span>
              </div>
              <div className="relative w-full sm:w-56">
                <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search staff…"
                  className="w-full rounded-md border border-gray-300 py-1.5 pl-7 pr-2 text-xs focus:border-blue-500 focus:ring-1 focus:ring-blue-500" />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-y border-gray-200 bg-gray-50">
                  <tr>
                    <th className="px-4 py-2 text-left text-xs font-semibold text-gray-600">Staff member</th>
                    <th className="px-4 py-2 text-left text-xs font-semibold text-gray-600">Role</th>
                    <th className="px-4 py-2 text-left text-xs font-semibold text-gray-600">Week</th>
                    <th className="px-4 py-2 text-left text-xs font-semibold text-gray-600">Setting</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {visibleStaff.map((s) => {
                    const own = ownWeek.get(s.id)
                    const draft = drafts[s.id]
                    const week = draft ?? savedWeek(s.id)
                    const dirty = draft != null && !sameWeek(draft, savedWeek(s.id))
                    const saving = busy === `staff-${s.id}`
                    return (
                      <tr key={s.id}>
                        <td className="px-4 py-2 font-medium text-gray-900">{s.name.trim()}</td>
                        <td className="px-4 py-2 text-xs capitalize text-gray-500">{String(s.role ?? '').toLowerCase() === 'hr' ? 'HR' : s.role || '—'}</td>
                        <td className="px-4 py-2">
                          <DayToggles value={week} muted={!own && !dirty} disabled={busy !== null}
                            onChange={canEdit ? (w) => setDrafts((d) => ({ ...d, [s.id]: w })) : undefined} />
                        </td>
                        <td className="whitespace-nowrap px-4 py-2 text-xs">
                          {saving ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-gray-400" />
                          ) : dirty ? (
                            <span className="inline-flex items-center gap-2">
                              <button onClick={() => setStaffWeek(s, draft)} disabled={busy !== null}
                                className="rounded-md bg-gray-900 px-2.5 py-1 font-medium text-white hover:bg-gray-800 disabled:opacity-50">
                                Save
                              </button>
                              <button onClick={() => setDrafts(({ [s.id]: _undo, ...rest }) => rest)} className="text-gray-500 hover:text-gray-800">
                                Undo
                              </button>
                            </span>
                          ) : own ? (
                            <span className="inline-flex items-center gap-2">
                              <span className="rounded-full bg-orange-100 px-2 py-0.5 font-medium text-orange-700">Own</span>
                              {canEdit && (
                                <button onClick={() => setStaffWeek(s, null)} disabled={busy !== null} className="text-gray-500 underline hover:text-gray-800">
                                  Use default
                                </button>
                              )}
                            </span>
                          ) : (
                            <span className="text-gray-400">Company default</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  )
}

export default WorkCalendarPage
