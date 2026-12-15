import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { adminApiService, LeavePermissions, LeaveType, Staff, StaffLeave } from '../services/api'
import { ArrowLeft, Check, Loader2, Paperclip, Plus, Search, X, SlidersHorizontal } from 'lucide-react'

type StatusFilter = 'all' | 'pending' | 'approved' | 'rejected'

const STATUS_FILTERS: { key: StatusFilter; label: string }[] = [
  { key: 'pending', label: 'Pending' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'all', label: 'All' },
]

const STATUS_BADGE: Record<StaffLeave['status'], string> = {
  pending: 'bg-amber-50 text-amber-700',
  approved: 'bg-emerald-50 text-emerald-700',
  rejected: 'bg-red-50 text-red-700',
  cancelled: 'bg-gray-100 text-gray-500',
}

const dateOnly = (v: string) => String(v).slice(0, 10)
const fmtDate = (v: string) =>
  new Date(`${dateOnly(v)}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
const daysBetween = (start: string, end: string) => {
  const s = new Date(`${dateOnly(start)}T00:00:00`).getTime()
  const e = new Date(`${dateOnly(end)}T00:00:00`).getTime()
  return e < s ? 0 : Math.round((e - s) / 86_400_000) + 1
}
const todayKey = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const ApprovalStep: React.FC<{ label: string; by: string }> = ({ label, by }) => (
  <div className={by ? 'text-emerald-700' : 'text-gray-400'}>
    {by ? '✓' : '○'} {label}{by ? `: ${by}` : ' — waiting'}
  </div>
)

/* ── New leave modal ── */

const NewLeaveModal: React.FC<{
  staff: Staff[]
  types: LeaveType[]
  onClose: () => void
  onCreated: () => void
}> = ({ staff, types, onClose, onCreated }) => {
  const [staffId, setStaffId] = useState('')
  const [typeId, setTypeId] = useState('')
  const [startDate, setStartDate] = useState(todayKey())
  const [endDate, setEndDate] = useState(todayKey())
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const days = startDate && endDate ? daysBetween(startDate, endDate) : 0
  const selectedType = types.find((t) => String(t.id) === typeId)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!staffId || !typeId || !startDate || !endDate) {
      setError('Please fill in staff, leave type, start date and end date.')
      return
    }
    if (endDate < startDate) {
      setError('End date cannot be before start date.')
      return
    }
    setSaving(true)
    try {
      await adminApiService.createStaffLeave({
        staff_id: Number(staffId),
        leave_type_id: Number(typeId),
        start_date: startDate,
        end_date: endDate,
        reason: reason.trim() || undefined,
      })
      onCreated()
    } catch (err) {
      setError((err as Error).message || 'Failed to save leave')
    } finally {
      setSaving(false)
    }
  }

  const input = 'w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-lg bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
          <h2 className="text-sm font-semibold text-gray-900">New Leave</h2>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 px-4 py-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">Staff member *</label>
            <select value={staffId} onChange={(e) => setStaffId(e.target.value)} className={input} required>
              <option value="">Select staff…</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name.trim()}{s.role ? ` — ${s.role.toLowerCase() === 'hr' ? 'HR' : s.role}` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">Leave type *</label>
            <select value={typeId} onChange={(e) => setTypeId(e.target.value)} className={input} required>
              <option value="">Select leave type…</option>
              {types.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
            {selectedType?.default_days != null && (
              <p className="mt-1 text-[11px] text-gray-400">Entitlement: {selectedType.default_days} days</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">Start date *</label>
              <input type="date" value={startDate} onChange={(e) => {
                setStartDate(e.target.value)
                if (endDate && e.target.value > endDate) setEndDate(e.target.value)
              }} className={input} required />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">End date *</label>
              <input type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} className={input} required />
            </div>
          </div>
          {days > 0 && <p className="text-xs text-gray-500">{days} day{days === 1 ? '' : 's'}</p>}

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">Reason (optional)</label>
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={2000} className={input} />
          </div>

          <p className="text-[11px] text-gray-400">New leave is saved as <strong>Pending</strong> until both an Executive and Management (staff #30) approve it.</p>

          {error && <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
        </div>

        <div className="flex justify-end gap-2 border-t border-gray-200 px-4 py-3">
          <button type="button" onClick={onClose} className="rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50">
            Cancel
          </button>
          <button type="submit" disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-60">
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Save leave
          </button>
        </div>
      </form>
    </div>
  )
}

/* ── page ── */

const Leaves: React.FC = () => {
  const navigate = useNavigate()
  const [leaves, setLeaves] = useState<StaffLeave[]>([])
  const [staff, setStaff] = useState<Staff[]>([])
  const [types, setTypes] = useState<LeaveType[]>([])
  const [perm, setPerm] = useState<LeavePermissions>({ canApprove: false, canManageTypes: false, exec: false, mgmt: false, userId: 0 })
  const canApprove = perm.canApprove
  const [loading, setLoading] = useState(true)
  const [status, setStatus] = useState<StatusFilter>('pending')
  const [search, setSearch] = useState('')
  const [showNew, setShowNew] = useState(false)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [notice, setNotice] = useState('')

  const openAttachment = async (id: number) => {
    // Open the tab now (pop-up blockers allow it on a click), then point it at the signed link.
    const tab = window.open('', '_blank')
    try {
      const { url } = await adminApiService.getLeaveAttachmentLink(id)
      if (tab) tab.location.href = url
      else window.location.href = url
    } catch (err) {
      tab?.close()
      setNotice((err as Error).message || 'Could not open the attachment')
    }
  }

  const load = () => {
    setLoading(true)
    Promise.all([
      adminApiService.getStaffLeaves(),
      adminApiService.getStaff(),
      adminApiService.getLeaveTypes().catch(() => [] as LeaveType[]),
      adminApiService.getLeavePermissions(),
    ])
      .then(([lv, st, ty, perm]) => {
        setLeaves(Array.isArray(lv) ? lv : [])
        setStaff(Array.isArray(st) ? st : [])
        setTypes(Array.isArray(ty) ? ty : [])
        setPerm(perm ?? { canApprove: false, canManageTypes: false, exec: false, mgmt: false, userId: 0 })
      })
      .finally(() => setLoading(false))
  }

  useEffect(load, [])

  const staffById = useMemo(() => new Map(staff.map((s) => [s.id, s])), [staff])
  const typeById = useMemo(() => new Map(types.map((t) => [t.id, t])), [types])
  const activeStaff = useMemo(
    () => staff.filter((s) => Number(s.is_active) === 1).sort((a, b) => a.name.trim().localeCompare(b.name.trim())),
    [staff],
  )

  const counts = useMemo(() => {
    const c: Record<StatusFilter, number> = { all: leaves.length, pending: 0, approved: 0, rejected: 0 }
    for (const l of leaves) if (l.status in c) c[l.status as StatusFilter] += 1
    return c
  }, [leaves])

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return leaves
      .filter((l) => status === 'all' || l.status === status)
      .filter((l) => {
        if (!q) return true
        const name = staffById.get(l.staff_id)?.name ?? ''
        const type = typeById.get(l.leave_type_id)?.name ?? ''
        return name.toLowerCase().includes(q) || type.toLowerCase().includes(q)
      })
      .sort((a, b) => dateOnly(b.start_date).localeCompare(dateOnly(a.start_date)) || b.id - a.id)
  }, [leaves, status, search, staffById, typeById])

  /** Can the logged-in user sign an approval step that's still open on this leave? */
  const canSignStep = (l: StaffLeave) => {
    if (l.hr_approved_by === perm.userId || l.mgmt_approved_by === perm.userId) return false
    return (perm.exec && !l.hr_approved_by) || (perm.mgmt && !l.mgmt_approved_by)
  }

  const decide = async (leave: StaffLeave, decision: 'approved' | 'rejected') => {
    const name = staffById.get(leave.staff_id)?.name.trim() ?? 'this staff member'
    if (!confirm(`${decision === 'approved' ? 'Approve' : 'Reject'} leave for ${name}?`)) return
    setBusyId(leave.id)
    try {
      const updated = await adminApiService.updateStaffLeaveStatus(leave.id, decision)
      setLeaves((prev) => prev.map((l) => (l.id === leave.id ? { ...l, ...updated } : l)))
      if (decision === 'rejected') setNotice(`Leave rejected for ${name}.`)
      else if (updated.status === 'approved') setNotice(`Leave fully approved for ${name}.`)
      else setNotice(`Your approval is recorded for ${name}. Waiting for ${updated.hr_approved_by ? 'Management (staff #30)' : 'an Executive'} to approve.`)
    } catch (err) {
      alert((err as Error).message || 'Failed to update leave')
    } finally {
      setBusyId(null)
    }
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
            <h1 className="text-base font-bold text-gray-900">Staff Leaves</h1>
            <p className="text-xs text-gray-500">
              Leave needs two approvals: an Executive and Management (staff #30).
              {perm.exec && perm.mgmt ? ' You can sign either step.' : perm.exec ? ' You sign the Executive step.' : perm.mgmt ? ' You sign the Management step.' : ''}
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => navigate('/leaves/report')}
            className="rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
          >
            Report
          </button>
          <button
            onClick={() => navigate('/leave-types')}
            className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" /> Leave Days Setup
          </button>
          <button
            onClick={() => setShowNew(true)}
            className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-800"
          >
            <Plus className="h-3.5 w-3.5" /> New Leave
          </button>
        </div>
      </div>

      {notice && (
        <div className="mb-3 flex items-center justify-between rounded-md bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          {notice}
          <button onClick={() => setNotice('')} aria-label="Dismiss"><X className="h-3.5 w-3.5" /></button>
        </div>
      )}

      {/* Filters */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="inline-flex overflow-hidden rounded-md border border-gray-300 bg-white">
          {STATUS_FILTERS.map((f, i) => (
            <button
              key={f.key}
              onClick={() => setStatus(f.key)}
              className={`px-3 py-1.5 text-xs font-medium ${i > 0 ? 'border-l border-gray-300' : ''} ${
                status === f.key ? 'bg-gray-900 text-white' : 'text-gray-700 hover:bg-gray-50'
              }`}
            >
              {f.label} <span className={status === f.key ? 'text-gray-300' : 'text-gray-400'}>({counts[f.key]})</span>
            </button>
          ))}
        </div>
        <div className="relative ml-auto w-full sm:w-60">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search staff or leave type…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-md border border-gray-300 py-1.5 pl-7 pr-2 text-xs focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
        {loading ? (
          <div className="flex items-center justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-blue-500" /></div>
        ) : rows.length === 0 ? (
          <p className="py-10 text-center text-sm text-gray-500">
            {status === 'all' ? 'No leave records yet.' : `No ${status} leave.`}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-gray-200 bg-gray-50 text-left text-xs font-semibold text-gray-600">
                <tr>
                  <th className="px-3 py-2">Staff Member</th>
                  <th className="px-3 py-2">Leave Type</th>
                  <th className="px-3 py-2">Start</th>
                  <th className="px-3 py-2">End</th>
                  <th className="px-3 py-2 text-right">Days</th>
                  <th className="px-3 py-2">Reason</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Approvals</th>
                  {canApprove && <th className="px-3 py-2 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((l) => {
                  const person = staffById.get(l.staff_id)
                  const nameOf = (id?: number | null) => (id ? staffById.get(id)?.name.trim() ?? `Staff #${id}` : '')
                  const legacyApproved = l.status === 'approved' && !l.hr_approved_by && !l.mgmt_approved_by
                  const mayApprove = l.status === 'pending' && canSignStep(l)
                  return (
                    <tr key={l.id} className="hover:bg-gray-50">
                      <td className="px-3 py-2 font-medium text-gray-900">{person?.name.trim() ?? `Staff #${l.staff_id}`}</td>
                      <td className="px-3 py-2 text-gray-700">{typeById.get(l.leave_type_id)?.name ?? `Type #${l.leave_type_id}`}</td>
                      <td className="px-3 py-2 text-gray-700">{fmtDate(l.start_date)}</td>
                      <td className="px-3 py-2 text-gray-700">{fmtDate(l.end_date)}</td>
                      <td className="px-3 py-2 text-right text-gray-700">{l.is_half_day ? 0.5 : daysBetween(l.start_date, l.end_date)}</td>
                      <td className="max-w-[220px] px-3 py-2 text-gray-500">
                        <div className="truncate" title={l.reason ?? ''}>{l.reason || '—'}</div>
                        {l.attachment_url && perm.canManageTypes && (
                          <button
                            onClick={() => openAttachment(l.id)}
                            className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:underline"
                          >
                            <Paperclip className="h-3 w-3" /> Attachment
                          </button>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATUS_BADGE[l.status]}`}>{l.status}</span>
                      </td>
                      <td className="px-3 py-2 text-xs">
                        {l.status === 'rejected' ? (
                          <span className="text-red-700">Rejected by {nameOf(l.approved_by) || '—'}</span>
                        ) : legacyApproved ? (
                          <span className="text-gray-500">Approved by {nameOf(l.approved_by) || '—'}</span>
                        ) : (
                          <div className="space-y-0.5">
                            <ApprovalStep label="Executive" by={nameOf(l.hr_approved_by)} />
                            <ApprovalStep label="Management" by={nameOf(l.mgmt_approved_by)} />
                          </div>
                        )}
                      </td>
                      {canApprove && (
                        <td className="px-3 py-2 text-right">
                          {l.status === 'pending' ? (
                            <div className="inline-flex gap-1.5">
                              {mayApprove && <button
                                onClick={() => decide(l, 'approved')}
                                disabled={busyId === l.id}
                                className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-1 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                              >
                                {busyId === l.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />} Approve
                              </button>}
                              <button
                                onClick={() => decide(l, 'rejected')}
                                disabled={busyId === l.id}
                                className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                              >
                                <X className="h-3 w-3" /> Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-gray-300">—</span>
                          )}
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showNew && (
        <NewLeaveModal
          staff={activeStaff}
          types={types}
          onClose={() => setShowNew(false)}
          onCreated={() => {
            setShowNew(false)
            setStatus('pending')
            setNotice('Leave saved as pending.')
            load()
          }}
        />
      )}
    </div>
  )
}

export default Leaves
