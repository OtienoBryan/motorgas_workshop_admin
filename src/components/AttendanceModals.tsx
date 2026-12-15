import React, { useEffect, useMemo, useState } from 'react'
import { adminApiService, Shift, Staff, Station } from '../services/api'
import { Loader2, X } from 'lucide-react'

const pad = (n: number) => String(n).padStart(2, '0')
export const localDateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const localTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`

const input = 'w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500'

const ModalShell: React.FC<{ title: string; onClose: () => void; onSubmit: (e: React.FormEvent) => void; saving: boolean; submitLabel: string; children: React.ReactNode }> = ({
  title, onClose, onSubmit, saving, submitLabel, children,
}) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
    <form onSubmit={onSubmit} onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-lg bg-white shadow-xl">
      <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
        <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
        <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600" aria-label="Close">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="space-y-3 px-4 py-4">{children}</div>
      <div className="flex justify-end gap-2 border-t border-gray-200 px-4 py-3">
        <button type="button" onClick={onClose} className="rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50">
          Cancel
        </button>
        <button type="submit" disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-60">
          {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {submitLabel}
        </button>
      </div>
    </form>
  </div>
)

/* ── Post check-in ── */

export const PostAttendanceModal: React.FC<{
  stations: Station[]
  onClose: () => void
  onSaved: (shift: Shift) => void
}> = ({ stations, onClose, onSaved }) => {
  const now = new Date()
  const [staff, setStaff] = useState<Staff[]>([])
  const [staffId, setStaffId] = useState('')
  const [stationId, setStationId] = useState('')
  const [date, setDate] = useState(localDateKey(now))
  const [time, setTime] = useState(localTime(now))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    adminApiService.getStaff()
      .then((st) => setStaff((Array.isArray(st) ? st : [])
        .filter((s) => Number(s.is_active) === 1)
        .sort((a, b) => a.name.trim().localeCompare(b.name.trim()))))
      .catch(() => setStaff([]))
  }, [])

  const selected = staff.find((s) => String(s.id) === staffId)
  const homeStation = selected?.station_id ? stations.find((st) => st.id === selected.station_id) : undefined
  const needsStation = Boolean(selected) && !selected?.station_id

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!staffId || !date || !time) return setError('Please choose the staff member, date and check-in time.')
    if (needsStation && !stationId) return setError(`${selected?.name.trim()} has no station on their profile — please choose one.`)
    if (date > localDateKey(new Date())) return setError('The date cannot be in the future.')
    setSaving(true)
    try {
      const shift = await adminApiService.postManualCheckIn({
        staff_id: Number(staffId),
        date,
        check_in_time: time,
        station_id: needsStation ? Number(stationId) : undefined,
      })
      onSaved(shift)
    } catch (err) {
      setError((err as Error).message || 'Failed to post attendance')
    } finally {
      setSaving(false)
    }
  }

  return (
    <ModalShell title="Post Attendance" onClose={onClose} onSubmit={submit} saving={saving} submitLabel="Post check-in">
      <div>
        <label className="mb-1 block text-xs font-medium text-gray-600">Staff member *</label>
        <select value={staffId} onChange={(e) => { setStaffId(e.target.value); setStationId('') }} className={input} required>
          <option value="">{staff.length ? 'Select staff…' : 'Loading staff…'}</option>
          {staff.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name.trim()}{s.role ? ` — ${s.role.toLowerCase() === 'hr' ? 'HR' : s.role}` : ''}
            </option>
          ))}
        </select>
        {homeStation && <p className="mt-1 text-[11px] text-gray-400">Station: {homeStation.name.trim()}</p>}
      </div>

      {needsStation && (
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Station *</label>
          <select value={stationId} onChange={(e) => setStationId(e.target.value)} className={input} required>
            <option value="">Select station…</option>
            {stations.map((st) => <option key={st.id} value={st.id}>{st.name.trim()}</option>)}
          </select>
          <p className="mt-1 text-[11px] text-gray-400">This staff member has no station on their profile.</p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Date *</label>
          <input type="date" value={date} max={localDateKey(new Date())} onChange={(e) => setDate(e.target.value)} className={input} required />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Check-in time *</label>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={input} required />
        </div>
      </div>

      <p className="text-[11px] text-gray-400">The check-out is posted later, from the attendance list.</p>
      {error && <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
    </ModalShell>
  )
}

/* ── Post check-out ── */

export const CheckOutModal: React.FC<{
  shift: Shift
  onClose: () => void
  onSaved: (shift: Shift) => void
}> = ({ shift, onClose, onSaved }) => {
  const checkIn = useMemo(() => new Date(shift.checkInTime as string), [shift.checkInTime])
  const now = new Date()
  // Default: now if within 24h of check-in, otherwise the check-in day.
  const sameWindow = now.getTime() - checkIn.getTime() < 24 * 3_600_000
  const [date, setDate] = useState(localDateKey(sameWindow ? now : checkIn))
  const [time, setTime] = useState(sameWindow ? localTime(now) : '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!date || !time) return setError('Please enter the check-out date and time.')
    const out = new Date(`${date}T${time}:00`)
    if (out.getTime() <= checkIn.getTime()) return setError('Check-out must be after the check-in time.')
    if (out.getTime() - checkIn.getTime() > 24 * 3_600_000) return setError('Check-out must be within 24 hours of check-in.')
    setSaving(true)
    try {
      onSaved(await adminApiService.postManualCheckOut(shift.id, { date, check_out_time: time }))
    } catch (err) {
      setError((err as Error).message || 'Failed to post check-out')
    } finally {
      setSaving(false)
    }
  }

  return (
    <ModalShell title="Post Check-out" onClose={onClose} onSubmit={submit} saving={saving} submitLabel="Post check-out">
      <div className="rounded-md bg-gray-50 px-3 py-2 text-xs text-gray-600">
        <span className="font-semibold text-gray-900">{shift.userName.trim()}</span> · {shift.station_name.trim()}
        <div>Checked in {checkIn.toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Date *</label>
          <input type="date" value={date} min={localDateKey(checkIn)} onChange={(e) => setDate(e.target.value)} className={input} required />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-gray-600">Check-out time *</label>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={input} required />
        </div>
      </div>
      <p className="text-[11px] text-gray-400">For a night shift, set the date to the next morning.</p>
      {error && <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
    </ModalShell>
  )
}
