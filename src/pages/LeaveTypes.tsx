import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { adminApiService, LeaveType } from '../services/api'
import { ArrowLeft, Loader2, Plus, Save, X } from 'lucide-react'

interface Draft {
  name: string
  description: string
  default_days: string
}

const toDraft = (t: LeaveType): Draft => ({
  name: t.name,
  description: t.description ?? '',
  default_days: t.default_days == null ? '' : String(t.default_days),
})

const parseDays = (v: string): number | null => {
  if (!/^\d+$/.test(v.trim())) return null
  const n = Number(v)
  return n >= 0 && n <= 366 ? n : null
}

const LeaveTypes: React.FC = () => {
  const navigate = useNavigate()
  const [types, setTypes] = useState<LeaveType[]>([])
  const [drafts, setDrafts] = useState<Record<number, Draft>>({})
  const [canEdit, setCanEdit] = useState(false)
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState<number | null>(null)
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  const [showAdd, setShowAdd] = useState(false)
  const [newType, setNewType] = useState<Draft>({ name: '', description: '', default_days: '' })
  const [adding, setAdding] = useState(false)

  const load = () => {
    setLoading(true)
    Promise.all([adminApiService.getAllLeaveTypes(), adminApiService.getLeavePermissions()])
      .then(([ty, perm]) => {
        const list = Array.isArray(ty) ? ty : []
        setTypes(list)
        setDrafts(Object.fromEntries(list.map((t) => [t.id, toDraft(t)])))
        setCanEdit(Boolean(perm?.canManageTypes))
      })
      .catch((e) => setNotice({ kind: 'err', text: (e as Error).message || 'Failed to load leave types' }))
      .finally(() => setLoading(false))
  }

  useEffect(load, [])

  const isDirty = (t: LeaveType) => {
    const d = drafts[t.id]
    if (!d) return false
    const o = toDraft(t)
    return d.name !== o.name || d.description !== o.description || d.default_days !== o.default_days
  }

  const setDraft = (id: number, patch: Partial<Draft>) =>
    setDrafts((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }))

  const replaceType = (updated: LeaveType) => {
    setTypes((prev) => prev.map((t) => (t.id === updated.id ? updated : t)))
    setDrafts((prev) => ({ ...prev, [updated.id]: toDraft(updated) }))
  }

  const save = async (t: LeaveType) => {
    const d = drafts[t.id]
    const days = parseDays(d.default_days)
    if (!d.name.trim()) return setNotice({ kind: 'err', text: 'Name cannot be empty.' })
    if (days === null) return setNotice({ kind: 'err', text: `Days for "${d.name}" must be a whole number from 0 to 366.` })
    setSavingId(t.id)
    try {
      const updated = await adminApiService.updateLeaveType(t.id, {
        name: d.name.trim(),
        description: d.description.trim(),
        default_days: days,
      })
      replaceType(updated)
      setNotice({ kind: 'ok', text: `${updated.name} saved — ${updated.default_days} days.` })
    } catch (e) {
      setNotice({ kind: 'err', text: (e as Error).message || 'Failed to save' })
    } finally {
      setSavingId(null)
    }
  }

  const toggleActive = async (t: LeaveType) => {
    const activate = Number(t.is_active) !== 1
    if (!activate && !confirm(`Deactivate "${t.name}"? It will no longer be offered when recording new leave. Existing leave records are kept.`)) return
    setSavingId(t.id)
    try {
      const updated = await adminApiService.updateLeaveType(t.id, { is_active: activate })
      replaceType(updated)
      setNotice({ kind: 'ok', text: `${updated.name} ${activate ? 'activated' : 'deactivated'}.` })
    } catch (e) {
      setNotice({ kind: 'err', text: (e as Error).message || 'Failed to update' })
    } finally {
      setSavingId(null)
    }
  }

  const add = async (e: React.FormEvent) => {
    e.preventDefault()
    const days = parseDays(newType.default_days)
    if (!newType.name.trim()) return setNotice({ kind: 'err', text: 'Enter a name for the new leave type.' })
    if (days === null) return setNotice({ kind: 'err', text: 'Days must be a whole number from 0 to 366.' })
    setAdding(true)
    try {
      const created = await adminApiService.createLeaveType({
        name: newType.name.trim(),
        description: newType.description.trim() || undefined,
        default_days: days,
      })
      setTypes((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)))
      setDrafts((prev) => ({ ...prev, [created.id]: toDraft(created) }))
      setNewType({ name: '', description: '', default_days: '' })
      setShowAdd(false)
      setNotice({ kind: 'ok', text: `${created.name} added — ${created.default_days} days.` })
    } catch (err) {
      setNotice({ kind: 'err', text: (err as Error).message || 'Failed to add leave type' })
    } finally {
      setAdding(false)
    }
  }

  const input = 'w-full rounded-md border border-gray-300 px-2 py-1 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 disabled:bg-gray-50 disabled:text-gray-500'

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      {/* Header */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button onClick={() => navigate(-1)} className="p-1 text-gray-600 hover:text-gray-900" title="Back">
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="text-base font-bold text-gray-900">Leave Types</h1>
            <p className="text-xs text-gray-500">
              {canEdit ? 'Set how many days each type of leave allows per year.' : 'Only HR or a leave approver can change leave days.'}
            </p>
          </div>
        </div>
        {canEdit && !showAdd && (
          <button
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-800"
          >
            <Plus className="h-3.5 w-3.5" /> Add Leave Type
          </button>
        )}
      </div>

      {notice && (
        <div className={`mb-3 flex items-center justify-between rounded-md px-3 py-2 text-xs ${
          notice.kind === 'ok' ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'
        }`}>
          {notice.text}
          <button onClick={() => setNotice(null)} aria-label="Dismiss"><X className="h-3.5 w-3.5" /></button>
        </div>
      )}

      {/* Add form */}
      {showAdd && (
        <form onSubmit={add} className="mb-3 flex flex-wrap items-end gap-2 rounded-lg border border-gray-200 bg-white p-3">
          <div className="w-48">
            <label className="mb-1 block text-xs font-medium text-gray-600">Name *</label>
            <input value={newType.name} onChange={(e) => setNewType({ ...newType, name: e.target.value })} maxLength={100} className={input} autoFocus />
          </div>
          <div className="min-w-[200px] flex-1">
            <label className="mb-1 block text-xs font-medium text-gray-600">Description</label>
            <input value={newType.description} onChange={(e) => setNewType({ ...newType, description: e.target.value })} maxLength={1000} className={input} />
          </div>
          <div className="w-24">
            <label className="mb-1 block text-xs font-medium text-gray-600">Days *</label>
            <input type="number" min={0} max={366} value={newType.default_days}
              onChange={(e) => setNewType({ ...newType, default_days: e.target.value })} className={`${input} text-right`} />
          </div>
          <button type="submit" disabled={adding}
            className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-60">
            {adding && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Add
          </button>
          <button type="button" onClick={() => setShowAdd(false)}
            className="rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50">
            Cancel
          </button>
        </form>
      )}

      {/* Table */}
      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
        {loading ? (
          <div className="flex items-center justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-blue-500" /></div>
        ) : types.length === 0 ? (
          <p className="py-10 text-center text-sm text-gray-500">No leave types yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-gray-200 bg-gray-50 text-left text-xs font-semibold text-gray-600">
                <tr>
                  <th className="px-3 py-2">Leave Type</th>
                  <th className="px-3 py-2">Description</th>
                  <th className="w-28 px-3 py-2 text-right">Days / Year</th>
                  <th className="px-3 py-2">Status</th>
                  {canEdit && <th className="px-3 py-2 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {types.map((t) => {
                  const d = drafts[t.id] ?? toDraft(t)
                  const active = Number(t.is_active) === 1
                  const dirty = isDirty(t)
                  const busy = savingId === t.id
                  return (
                    <tr key={t.id} className={active ? '' : 'bg-gray-50/60'}>
                      <td className="px-3 py-2">
                        <input value={d.name} disabled={!canEdit} maxLength={100}
                          onChange={(e) => setDraft(t.id, { name: e.target.value })}
                          className={`${input} font-medium ${active ? '' : 'text-gray-400'}`} />
                      </td>
                      <td className="px-3 py-2">
                        <input value={d.description} disabled={!canEdit} maxLength={1000}
                          onChange={(e) => setDraft(t.id, { description: e.target.value })} className={input} />
                      </td>
                      <td className="px-3 py-2">
                        <input type="number" min={0} max={366} value={d.default_days} disabled={!canEdit}
                          onChange={(e) => setDraft(t.id, { default_days: e.target.value })}
                          onKeyDown={(e) => { if (e.key === 'Enter' && dirty) save(t) }}
                          className={`${input} text-right font-semibold`} />
                      </td>
                      <td className="px-3 py-2">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${active ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>
                          {active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      {canEdit && (
                        <td className="px-3 py-2">
                          <div className="flex justify-end gap-1.5">
                            {dirty && (
                              <>
                                <button onClick={() => save(t)} disabled={busy}
                                  className="inline-flex items-center gap-1 rounded-md bg-gray-900 px-2 py-1 text-xs font-medium text-white hover:bg-gray-800 disabled:opacity-50">
                                  {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />} Save
                                </button>
                                <button onClick={() => setDraft(t.id, toDraft(t))} disabled={busy}
                                  className="rounded-md border border-gray-300 px-2 py-1 text-xs text-gray-700 hover:bg-gray-50">
                                  Undo
                                </button>
                              </>
                            )}
                            {!dirty && (
                              <button onClick={() => toggleActive(t)} disabled={busy}
                                className={`rounded-md border px-2 py-1 text-xs font-medium disabled:opacity-50 ${
                                  active ? 'border-gray-300 text-gray-600 hover:bg-gray-50' : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                                }`}>
                                {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : active ? 'Deactivate' : 'Activate'}
                              </button>
                            )}
                          </div>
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
    </div>
  )
}

export default LeaveTypes
