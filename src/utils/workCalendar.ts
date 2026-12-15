import { adminApiService, PublicHoliday, RestDaysConfig } from '../services/api'

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** A weekly schedule: full days off and half working days (weekday numbers, 0 = Sun). */
export interface Week {
  days: number[]
  half: number[]
}

/** Short summary such as "Sun off · Sat ½". */
export const describeWeek = (w: Week) => {
  const parts = [
    ...w.days.map((d) => `${WEEKDAYS_SHORT[d]} off`),
    ...w.half.map((d) => `${WEEKDAYS_SHORT[d]} ½`),
  ]
  return parts.length ? parts.join(' · ') : 'Works every day'
}

export interface WorkCalendar {
  /** YYYY-MM-DD → holiday name */
  holidays: Map<string, string>
  /** Weekly schedule for a staff member: their own setting, else the company default. */
  weekFor: (staffId: number) => Week
  /** null when the day is a working day for that person; otherwise why it is off. */
  offReason: (staffId: number, date: Date, key: string) => string | null
  /** How much of a working day the date is for that person: 0 (holiday / day off), 0.5 (half day) or 1. */
  dayFraction: (staffId: number, date: Date, key: string) => number
}

export const buildWorkCalendar = (holidays: PublicHoliday[], rest: RestDaysConfig | null): WorkCalendar => {
  const hol = new Map(holidays.map((h) => [String(h.holiday_date).slice(0, 10), h.name]))
  const def: Week = { days: rest?.default ?? [], half: rest?.default_half ?? [] }
  const own = new Map((rest?.staff ?? []).map((s): [number, Week] => [s.staff_id, { days: s.days, half: s.half_days ?? [] }]))
  const weekFor = (id: number) => own.get(id) ?? def
  const offReason = (id: number, date: Date, key: string) =>
    hol.has(key) ? hol.get(key)! : weekFor(id).days.includes(date.getDay()) ? 'Day off' : null
  return {
    holidays: hol,
    weekFor,
    offReason,
    dayFraction: (id, date, key) =>
      offReason(id, date, key) ? 0 : weekFor(id).half.includes(date.getDay()) ? 0.5 : 1,
  }
}

/**
 * Loads holidays in [from, to] and the weekly days off. If the work-calendar tables don't exist
 * yet (or the request fails), it falls back to "every day is a working day" so pages still work.
 */
export async function loadWorkCalendar(from: string, to: string): Promise<WorkCalendar> {
  const [holidays, rest] = await Promise.all([
    adminApiService.getHolidays(from, to).catch(() => [] as PublicHoliday[]),
    adminApiService.getRestDays().catch((): RestDaysConfig | null => null),
  ])
  return buildWorkCalendar(Array.isArray(holidays) ? holidays : [], rest)
}

export const EMPTY_CALENDAR = buildWorkCalendar([], null)
