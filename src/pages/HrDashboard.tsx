import React, { useEffect, useMemo, useState } from 'react'
import { EMPTY_CALENDAR, loadWorkCalendar, WorkCalendar } from '../utils/workCalendar'
import { Link } from 'react-router-dom'
import { adminApiService, Appointment, EmployeeDocument, LeaveType, Shift, Staff, StaffContract, StaffLeave } from '../services/api'
import {
  Users,
  UserCheck,
  Percent,
  Palmtree,
  FileText,
  AlertTriangle,
  Megaphone,
  CalendarDays,
  CalendarCheck,
  Clock,
  ArrowUpRight,
  X,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from 'lucide-react'

/* ── helpers ── */

const pad = (n: number) => String(n).padStart(2, '0')
/** Local YYYY-MM-DD (toISOString would shift the day in UTC+3). */
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

const greeting = () => {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

const timeOf = (iso: string | null) => {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

const hoursBetween = (start: string | null, end: string | null) => {
  if (!start) return '—'
  const ms = (end ? new Date(end) : new Date()).getTime() - new Date(start).getTime()
  if (!Number.isFinite(ms) || ms <= 0) return '—'
  return `${Math.floor(ms / 3_600_000)}h ${Math.floor((ms % 3_600_000) / 60_000)}m`
}

/* ── stat card ── */

const StatCard: React.FC<{
  label: string
  value: string
  sub: string
  to: string
  icon: React.ComponentType<{ className?: string }>
  gradient: string
  /** When set, clicking anywhere on the card calls this instead of following the link. */
  onClick?: () => void
}> = ({ label, value, sub, to, icon: Icon, gradient, onClick }) => (
  <div
    className={`relative overflow-hidden rounded-xl px-4 py-2.5 text-white shadow-sm ${gradient} ${onClick ? 'cursor-pointer transition hover:brightness-105 hover:shadow-md' : ''}`}
    onClick={onClick}
    role={onClick ? 'button' : undefined}
    tabIndex={onClick ? 0 : undefined}
    onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick() } } : undefined}
  >
    <div className="absolute -right-10 -bottom-20 h-36 w-36 rounded-full bg-white/10" />
    <div className="absolute -right-4 -top-12 h-24 w-24 rounded-full bg-white/10" />
    <div className="relative flex items-start justify-between gap-2">
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-white/85">{label}</p>
        <p className="text-xl font-bold leading-tight">{value}</p>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[11px]">
          <span className="text-white/80">{sub}</span>
          {onClick ? (
            <span className="inline-flex items-center gap-0.5 font-medium text-white/90">
              View details <ArrowUpRight className="h-3 w-3" />
            </span>
          ) : (
            <Link to={to} className="inline-flex items-center gap-0.5 font-medium text-white/90 hover:text-white">
              View details <ArrowUpRight className="h-3 w-3" />
            </Link>
          )}
        </div>
      </div>
      <div className="rounded-lg bg-white/20 p-1.5">
        <Icon className="h-4 w-4" />
      </div>
    </div>
  </div>
)

/* ── on-leave list ── */

const OnLeaveModal: React.FC<{
  leaves: StaffLeave[]
  staffById: Map<number, Staff>
  typeById: Map<number, LeaveType>
  onClose: () => void
}> = ({ leaves, staffById, typeById, onClose }) => {
  const toDate = (v: string) => new Date(`${String(v).slice(0, 10)}T00:00:00`)
  const fmt = (v: string) => toDate(v).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
  const backOn = (v: string) => {
    const d = toDate(v)
    d.setDate(d.getDate() + 1)
    return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
  }
  const days = (l: StaffLeave) =>
    l.is_half_day ? 0.5 : Math.round((toDate(l.end_date).getTime() - toDate(l.start_date).getTime()) / 86_400_000) + 1
  const sorted = [...leaves].sort((a, b) => String(a.end_date).localeCompare(String(b.end_date)))

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-lg rounded-xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-3">
          <div>
            <h2 className="text-base font-semibold text-gray-900">On leave today</h2>
            <p className="text-xs text-gray-500">{sorted.length} staff member{sorted.length === 1 ? '' : 's'} on approved leave</p>
          </div>
          <button onClick={onClose} className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        {sorted.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-gray-500">Nobody is on approved leave today.</p>
        ) : (
          <ul className="max-h-[60vh] divide-y divide-gray-100 overflow-y-auto">
            {sorted.map((l) => {
              const person = staffById.get(l.staff_id)
              const role = person?.role ? (person.role.toLowerCase() === 'hr' ? 'HR' : person.role) : ''
              return (
                <li key={l.id} className="flex items-start justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-gray-900">{person?.name.trim() ?? `Staff #${l.staff_id}`}</p>
                    <p className="text-xs capitalize text-gray-500">{[role, person?.department].filter(Boolean).join(' · ') || '—'}</p>
                    {l.reason && <p className="mt-0.5 truncate text-xs text-gray-400" title={l.reason}>{l.reason}</p>}
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
                      {typeById.get(l.leave_type_id)?.name ?? 'Leave'}
                    </span>
                    <p className="mt-1 text-xs text-gray-600">{fmt(l.start_date)} – {fmt(l.end_date)} · {days(l)} day{days(l) === 1 ? '' : 's'}</p>
                    <p className="text-[11px] text-gray-400">Back {backOn(l.end_date)}</p>
                  </div>
                </li>
              )
            })}
          </ul>
        )}

        <div className="flex justify-end border-t border-gray-200 px-5 py-3">
          <Link to="/leaves" className="inline-flex items-center gap-1 text-xs font-medium text-gray-700 hover:text-gray-900">
            Open Leaves page <ArrowUpRight className="h-3 w-3" />
          </Link>
        </div>
      </div>
    </div>
  )
}

/* ── quick links ── */

interface Tile {
  name: string
  icon: React.ComponentType<{ className?: string }>
  tone: string // icon chip colours
  to?: string // undefined → not built yet
}

const QUICK_LINKS: Tile[] = [
  { name: 'Staff List', icon: Users, tone: 'bg-red-50 text-red-500', to: '/staff' },
  { name: 'Attendance History', icon: Clock, tone: 'bg-emerald-50 text-emerald-600', to: '/attendance' },
  { name: 'Working Days', icon: CalendarDays, tone: 'bg-amber-50 text-amber-600', to: '/working-days' },
  { name: 'Employees', icon: UserCheck, tone: 'bg-sky-50 text-sky-600', to: '/employees' },
  { name: 'Appointments', icon: CalendarCheck, tone: 'bg-purple-50 text-purple-600', to: '/calendar' },
  { name: 'Employee Leaves', icon: Palmtree, tone: 'bg-purple-50 text-purple-600', to: '/leaves' },
  { name: 'Leave Report', icon: CalendarDays, tone: 'bg-cyan-50 text-cyan-600', to: '/leaves/report' },
  { name: 'Public Holidays', icon: CalendarDays, tone: 'bg-orange-50 text-orange-500', to: '/work-calendar' },
  { name: 'Weekly Days Off', icon: CalendarDays, tone: 'bg-orange-50 text-orange-500', to: '/work-calendar#days-off' },
  { name: 'Documents', icon: FileText, tone: 'bg-emerald-50 text-emerald-600', to: '/employee-documents' },
  { name: 'Contracts & Probation', icon: FileText, tone: 'bg-amber-50 text-amber-600', to: '/contracts' },
  { name: 'Expiring Contracts', icon: AlertTriangle, tone: 'bg-amber-50 text-amber-600', to: '/contracts?view=ending' },
  { name: 'Staff Notice Board', icon: Megaphone, tone: 'bg-rose-50 text-rose-600', to: '/staff-notices' },
]

const SoonBadge = () => (
  <span className="ml-auto rounded-full bg-gray-100 px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wide text-gray-400">Soon</span>
)

/** Something on a card that needs action in the next 30 days; the card then opens the filtered list. */
interface TileAlert {
  text: string
  to: string
}

const QuickLink: React.FC<{ tile: Tile; alert?: TileAlert }> = ({ tile, alert }) => {
  const Icon = tile.icon
  const body = (
    <>
      <span className={`rounded-lg p-2 ${tile.tone}`}><Icon className="h-4 w-4" /></span>
      <span className="min-w-0">
        <span className="block text-sm font-medium text-gray-800">{tile.name}</span>
        {alert && (
          <span className="mt-0.5 flex items-center gap-1 text-[11px] font-medium text-red-600">
            <AlertTriangle className="h-3 w-3 shrink-0" />
            {alert.text}
          </span>
        )}
      </span>
      {!tile.to && <SoonBadge />}
    </>
  )
  const cls = `flex items-center gap-3 rounded-xl border bg-white px-4 py-3.5 ${alert ? 'border-amber-300' : 'border-gray-200'}`
  return tile.to
    ? (
      <Link to={alert?.to ?? tile.to} title={alert ? `${alert.text} in the next 30 days` : undefined}
        className={`${cls} transition hover:border-gray-300 hover:shadow-sm`}>
        {body}
      </Link>
    )
    : <div className={`${cls} cursor-not-allowed opacity-60`} title="Not available yet">{body}</div>
}

/* ── calendar ── */

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

const CalendarPanel: React.FC<{ appointments: Appointment[] }> = ({ appointments }) => {
  const today = new Date()
  const [month, setMonth] = useState(new Date(today.getFullYear(), today.getMonth(), 1))
  const [selected, setSelected] = useState(dayKey(today))

  const byDay = useMemo(() => {
    const m = new Map<string, Appointment[]>()
    for (const a of appointments) {
      if (a.status === 'cancelled') continue
      const k = dayKey(new Date(a.appointment_date))
      m.set(k, [...(m.get(k) || []), a])
    }
    return m
  }, [appointments])

  // 6-week grid starting on the Monday on/before the 1st
  const cells = useMemo(() => {
    const first = new Date(month)
    const offset = (first.getDay() + 6) % 7
    const start = new Date(first.getFullYear(), first.getMonth(), 1 - offset)
    return Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i))
  }, [month])

  const selectedDate = new Date(`${selected}T00:00:00`)
  const items = (byDay.get(selected) || []).sort((a, b) => a.appointment_date.localeCompare(b.appointment_date))
  const todayKey = dayKey(today)

  return (
    <div className="rounded-2xl border border-gray-200 bg-white">
      <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
        <h2 className="text-base font-semibold text-gray-900">Calendar & appointments</h2>
        <Link to="/calendar" className="rounded-lg border border-gray-200 p-1.5 text-gray-500 hover:bg-gray-50" title="Open calendar">
          <ArrowUpRight className="h-4 w-4" />
        </Link>
      </div>

      <div className="px-5 py-4">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-sm font-semibold text-gray-800">
            {month.toLocaleString(undefined, { month: 'long', year: 'numeric' })}
          </span>
          <div className="flex gap-1">
            <button onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
              className="rounded p-1 text-gray-500 hover:bg-gray-100" aria-label="Previous month">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
              className="rounded p-1 text-gray-500 hover:bg-gray-100" aria-label="Next month">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-y-1 text-center">
          {WEEKDAYS.map((d, i) => (
            <div key={i} className="pb-2 text-[11px] font-medium text-gray-400">{d}</div>
          ))}
          {cells.map((d) => {
            const k = dayKey(d)
            const inMonth = d.getMonth() === month.getMonth()
            const isSelected = k === selected
            const isToday = k === todayKey
            const has = byDay.has(k)
            return (
              <button
                key={k}
                onClick={() => setSelected(k)}
                className={`relative mx-auto flex h-9 w-full max-w-[3.25rem] items-center justify-center rounded-lg text-sm transition ${
                  isSelected
                    ? 'bg-red-600 font-semibold text-white'
                    : isToday
                      ? 'font-semibold text-red-600 ring-1 ring-red-200'
                      : inMonth ? 'text-gray-800 hover:bg-gray-100' : 'text-gray-300 hover:bg-gray-50'
                }`}
              >
                {d.getDate()}
                {has && <span className={`absolute bottom-1 h-1 w-1 rounded-full ${isSelected ? 'bg-white' : 'bg-red-500'}`} />}
              </button>
            )
          })}
        </div>
      </div>

      <div className="border-t border-gray-100 px-5 py-4">
        <p className="text-sm font-semibold text-gray-800">
          {selectedDate.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
          <span className="ml-2 text-xs font-normal text-gray-400">{items.length} appointment{items.length === 1 ? '' : 's'}</span>
        </p>
        {items.length === 0 ? (
          <p className="mt-2 text-xs text-gray-400">Nothing scheduled.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {items.map((a) => (
              <li key={a.id} className="flex items-start gap-3 rounded-lg border border-gray-100 px-3 py-2">
                <span className="mt-0.5 text-xs font-semibold text-red-600">{timeOf(a.appointment_date)}</span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-gray-800">{a.title}</p>
                  {a.location && <p className="truncate text-[11px] text-gray-500">{a.location}</p>}
                </div>
                {a.status === 'completed' && (
                  <span className="ml-auto rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">Done</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

/* ── page ── */

const HrDashboard: React.FC = () => {
  const [staff, setStaff] = useState<Staff[]>([])
  const [shifts, setShifts] = useState<Shift[]>([])
  const [leaves, setLeaves] = useState<StaffLeave[]>([])
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([])
  const [showOnLeave, setShowOnLeave] = useState(false)
  const [calendar, setCalendar] = useState<WorkCalendar>(EMPTY_CALENDAR)
  // Things HR should act on soon (empty if the tables aren't set up or the user can't see them).
  const [alerts, setAlerts] = useState({ contracts: 0, probation: 0, documents: 0 })
  const [loading, setLoading] = useState(true)

  const today = useMemo(() => new Date(), [])
  const todayKey = dayKey(today)

  useEffect(() => {
    Promise.all([
      adminApiService.getStaff().catch(() => [] as Staff[]),
      adminApiService.getShifts(undefined, todayKey, todayKey).catch(() => [] as Shift[]),
      adminApiService.getStaffLeaves(undefined, todayKey, todayKey).catch(() => [] as StaffLeave[]),
      adminApiService.getAppointments().catch(() => [] as Appointment[]),
    ])
      .then(([st, sh, lv, ap]) => {
        setStaff(Array.isArray(st) ? st : [])
        setShifts(Array.isArray(sh) ? sh : [])
        setLeaves(Array.isArray(lv) ? lv : [])
        setAppointments(Array.isArray(ap) ? ap : [])
      })
      .finally(() => setLoading(false))
    loadWorkCalendar(todayKey, todayKey).then(setCalendar)
    Promise.all([
      adminApiService.getContractAlerts(30).catch(() => ({ expiring: [] as StaffContract[], probation: [] as StaffContract[] })),
      adminApiService.getExpiringDocuments(30).catch((): EmployeeDocument[] => []),
    ]).then(([c, d]) => setAlerts({
      contracts: c.expiring.length,
      probation: c.probation.length,
      documents: Array.isArray(d) ? d.length : 0,
    }))
    adminApiService.getLeaveTypes().then((t) => setLeaveTypes(Array.isArray(t) ? t : [])).catch(() => setLeaveTypes([]))
  }, [todayKey])

  const typeById = useMemo(() => new Map(leaveTypes.map((t) => [t.id, t])), [leaveTypes])

  const activeStaff = useMemo(() => staff.filter((s) => Number(s.is_active) === 1), [staff])
  const staffById = useMemo(() => new Map(staff.map((s) => [s.id, s])), [staff])

  // Today's shifts that have actually checked in (the endpoint filters by shift date).
  const todaysShifts = useMemo(
    () => shifts.filter((s) => s.checkInTime).sort((a, b) => (a.checkInTime! < b.checkInTime! ? -1 : 1)),
    [shifts],
  )
  const presentIds = useMemo(() => new Set(todaysShifts.map((s) => s.userId).filter((id): id is number => id != null)), [todaysShifts])
  const presentCount = activeStaff.filter((s) => presentIds.has(s.id)).length

  const onLeaveToday = useMemo(
    () => leaves.filter((l) => l.status === 'approved' && l.start_date.slice(0, 10) <= todayKey && l.end_date.slice(0, 10) >= todayKey),
    [leaves, todayKey],
  )
  const pendingLeaves = leaves.filter((l) => l.status === 'pending').length

  const total = activeStaff.length
  const holidayToday = calendar.holidays.get(todayKey) ?? null
  const onLeaveIds = useMemo(() => new Set(onLeaveToday.map((l) => l.staff_id)), [onLeaveToday])
  // Expected in today: active staff who are not on a holiday / weekly day off or on leave
  // (anyone who checked in anyway still counts).
  const offTodayCount = activeStaff.filter(
    (s) => !presentIds.has(s.id) && !onLeaveIds.has(s.id) && calendar.offReason(s.id, today, todayKey) !== null,
  ).length
  const expected = activeStaff.filter(
    (s) => presentIds.has(s.id) || (!onLeaveIds.has(s.id) && calendar.offReason(s.id, today, todayKey) === null),
  ).length
  const rate = expected > 0 ? Math.min(Math.round((presentCount / expected) * 100), 100) : 0
  const notYetIn = Math.max(expected - presentCount, 0)

  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
  const tileAlerts: Record<string, TileAlert | undefined> = {
    Documents: alerts.documents > 0
      ? { text: `${plural(alerts.documents, 'document')} expiring`, to: '/employee-documents?expiring=1' } : undefined,
    'Expiring Contracts': alerts.contracts > 0
      ? { text: `${plural(alerts.contracts, 'contract')} ending`, to: '/contracts?view=ending' } : undefined,
    'Contracts & Probation': alerts.probation > 0
      ? { text: `${plural(alerts.probation, 'probation')} ending`, to: '/contracts?view=probation' } : undefined,
  }

  return (
    <div className="space-y-6 px-4 pb-4 pt-0 sm:px-6 sm:pb-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-red-600">{greeting()}</p>
          <h1 className="text-2xl font-bold text-gray-900">HR Dashboard</h1>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700">
          <CalendarDays className="h-4 w-4 text-gray-400" />
          {today.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
        </div>
      </div>

      {holidayToday && (
        <div className="flex items-center gap-2 rounded-xl border border-orange-200 bg-orange-50 px-4 py-2.5 text-sm text-orange-800">
          <CalendarDays className="h-4 w-4" />
          Today is a public holiday: <span className="font-semibold">{holidayToday}</span>
        </div>
      )}

      {/* Stat cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total employees" value={loading ? '…' : String(total)} sub="Active staff records"
          to="/staff" icon={Users} gradient="bg-gradient-to-br from-red-500 to-red-700" />
        <StatCard label="Present today" value={loading ? '…' : `${presentCount} / ${total}`} sub="Checked in so far"
          to="/attendance" icon={UserCheck} gradient="bg-gradient-to-br from-emerald-500 to-emerald-700" />
        <StatCard label="Attendance rate" value={loading ? '…' : `${rate}%`} sub={offTodayCount > 0 ? `Of ${expected} expected · ${offTodayCount} off today` : 'Of staff expected in today'}
          to="/working-days" icon={Percent} gradient="bg-gradient-to-br from-purple-500 to-purple-700" />
        <StatCard label="On leave today" value={loading ? '…' : String(onLeaveToday.length)}
          sub={pendingLeaves > 0 ? `${pendingLeaves} leave request${pendingLeaves === 1 ? '' : 's'} pending` : 'No pending requests'}
          to="/leaves" icon={Palmtree} gradient="bg-gradient-to-br from-amber-500 to-orange-600"
          onClick={loading ? undefined : () => setShowOnLeave(true)} />
      </div>

      {showOnLeave && (
        <OnLeaveModal
          leaves={onLeaveToday}
          staffById={staffById}
          typeById={typeById}
          onClose={() => setShowOnLeave(false)}
        />
      )}

      {/* Quick links */}
      <section className="-mt-2">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-6">
          {QUICK_LINKS.map((t) => <QuickLink key={t.name} tile={t} alert={tileAlerts[t.name]} />)}
        </div>
      </section>

      {/* Attendance + calendar */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="rounded-2xl border border-gray-200 bg-white xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 py-4">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Today's attendance</h2>
              <p className="text-sm text-gray-500">
                {presentCount} checked in · {notYetIn} not yet in
                {offTodayCount > 0 && ` · ${offTodayCount} off today`}
                {onLeaveToday.length > 0 && ` · ${onLeaveToday.length} on leave`}
              </p>
            </div>
            <div className="flex gap-2">
              <Link to="/attendance" className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700">History</Link>
              <Link to="/working-days" className="flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50">
                <CalendarDays className="h-4 w-4" /> Working days
              </Link>
            </div>
          </div>

          <div className="max-h-[520px] overflow-auto">
            {loading ? (
              <div className="flex items-center justify-center py-16 text-gray-400"><Loader2 className="h-5 w-5 animate-spin" /></div>
            ) : todaysShifts.length === 0 ? (
              <p className="py-16 text-center text-sm text-gray-400">No one has checked in yet today.</p>
            ) : (
              <table className="w-full min-w-[640px] text-sm">
                <thead className="sticky top-0 bg-gray-50 text-left text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-5 py-3">Name</th>
                    <th className="px-3 py-3">Department</th>
                    <th className="px-3 py-3">Check-in</th>
                    <th className="px-3 py-3">Check-out</th>
                    <th className="px-3 py-3">Hours</th>
                    <th className="px-3 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {todaysShifts.map((s) => {
                    const person = s.userId != null ? staffById.get(s.userId) : undefined
                    const dept = person?.department || s.station_name || '—'
                    const out = Boolean(s.checkoutTime)
                    return (
                      <tr key={s.id} className="hover:bg-gray-50">
                        <td className="px-5 py-3 font-medium text-gray-900">{person?.name || s.userName}</td>
                        <td className="px-3 py-3 text-gray-500">{dept}</td>
                        <td className="px-3 py-3 text-gray-700">{timeOf(s.checkInTime)}</td>
                        <td className="px-3 py-3 text-gray-700">{timeOf(s.checkoutTime)}</td>
                        <td className="px-3 py-3 text-gray-700">{hoursBetween(s.checkInTime, s.checkoutTime)}</td>
                        <td className="px-3 py-3">
                          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            out ? 'bg-gray-100 text-gray-600' : 'bg-emerald-50 text-emerald-700'
                          }`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${out ? 'bg-gray-400' : 'bg-emerald-500'}`} />
                            {out ? 'Checked out' : 'On shift'}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <CalendarPanel appointments={appointments} />
      </div>
    </div>
  )
}

export default HrDashboard
