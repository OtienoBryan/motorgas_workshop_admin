import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { adminApiService, EmployeeDocument, Staff, StaffContract } from '../services/api'
import { ArrowLeft, FileText, Loader2, Paperclip, Pencil, Plus, RefreshCw, Search, ShieldCheck, X } from 'lucide-react'
import { docTypeLabel } from './EmployeeDocuments'

export const CONTRACT_TYPES: { key: string; label: string }[] = [
  { key: 'permanent', label: 'Permanent' },
  { key: 'fixed_term', label: 'Fixed term' },
  { key: 'casual', label: 'Casual' },
  { key: 'internship', label: 'Internship' },
]
const typeLabel = (k: string) => CONTRACT_TYPES.find((t) => t.key === k)?.label ?? k

const PROBATION_LABEL: Record<string, string> = {
  none: '—', in_progress: 'In progress', extended: 'Extended', confirmed: 'Confirmed', failed: 'Not passed',
}
const PROBATION_TONE: Record<string, string> = {
  in_progress: 'bg-sky-50 text-sky-700', extended: 'bg-amber-50 text-amber-700',
  confirmed: 'bg-emerald-50 text-emerald-700', failed: 'bg-red-50 text-red-700',
}
const STATUS_TONE: Record<string, string> = {
  active: 'bg-emerald-50 text-emerald-700', renewed: 'bg-gray-100 text-gray-600',
  ended: 'bg-gray-100 text-gray-600', terminated: 'bg-red-50 text-red-700',
}

type View = 'current' | 'ending' | 'probation' | 'missing' | 'history'
const VIEWS: { key: View; label: string }[] = [
  { key: 'current', label: 'Current' },
  { key: 'ending', label: 'Ending in 60 days' },
  { key: 'probation', label: 'On probation' },
  { key: 'missing', label: 'No contract' },
  { key: 'history', label: 'All / history' },
]

const pad = (n: number) => String(n).padStart(2, '0')
const todayKey = () => {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
const fmtDate = (k: string | null) => (k ? new Date(`${k.slice(0, 10)}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—')
const addMonthsKey = (k: string, months: number) => {
  const d = new Date(`${k}T00:00:00`)
  const r = new Date(d.getFullYear(), d.getMonth() + months, d.getDate() - 1)
  return `${r.getFullYear()}-${pad(r.getMonth() + 1)}-${pad(r.getDate())}`
}

const DaysLeft: React.FC<{ days: number | null; warnAt?: number }> = ({ days, warnAt = 30 }) => {
  if (days == null) return null
  const tone = days < 0 ? 'text-red-600' : days <= warnAt ? 'text-amber-600' : 'text-gray-400'
  return <span className={`ml-1 text-[11px] ${tone}`}>{days < 0 ? `(${-days}d overdue)` : days === 0 ? '(today)' : `(${days}d)`}</span>
}

const input = 'w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500'
const Label: React.FC<{ children: React.ReactNode }> = ({ children }) => <label className="mb-1 block text-xs font-medium text-gray-600">{children}</label>

const ModalShell: React.FC<{ title: string; onClose: () => void; onSubmit: (e: React.FormEvent) => void; error: string; saving: boolean; submitLabel: string; children: React.ReactNode }> = ({
  title, onClose, onSubmit, error, saving, submitLabel, children,
}) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
    <form onSubmit={onSubmit} onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-lg bg-white shadow-xl">
      <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
        <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
        <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600" aria-label="Close"><X className="h-4 w-4" /></button>
      </div>
      <div className="space-y-3 px-4 py-4">
        {children}
        {error && <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
      </div>
      <div className="flex justify-end gap-2 border-t border-gray-200 px-4 py-3">
        <button type="button" onClick={onClose} className="rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
        <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-800 disabled:opacity-50">
          {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />} {submitLabel}
        </button>
      </div>
    </form>
  </div>
)

/** Lists a staff member's documents so one can be attached as the signed contract. */
const useStaffDocuments = (staffId: string) => {
  const [docs, setDocs] = useState<EmployeeDocument[]>([])
  useEffect(() => {
    if (!staffId) return setDocs([])
    adminApiService.getEmployeeDocuments(Number(staffId)).then((d) => setDocs(Array.isArray(d) ? d : [])).catch(() => setDocs([]))
  }, [staffId])
  return docs
}

const ContractModal: React.FC<{ staff: Staff[]; contract?: StaffContract; presetStaffId?: string; onClose: () => void; onSaved: () => void }> = ({
  staff, contract, presetStaffId, onClose, onSaved,
}) => {
  const editing = !!contract
  const [staffId, setStaffId] = useState(contract ? String(contract.staff_id) : presetStaffId ?? '')
  const [type, setType] = useState(contract?.contract_type ?? 'fixed_term')
  const [start, setStart] = useState(contract?.start_date ?? todayKey())
  const [end, setEnd] = useState(contract?.end_date ?? '')
  const [probationMonths, setProbationMonths] = useState(editing ? '' : '3')
  const [probationEnd, setProbationEnd] = useState(contract?.probation_end_date ?? '')
  const [status, setStatus] = useState(contract?.status ?? 'active')
  const [notes, setNotes] = useState(contract?.notes ?? '')
  const [documentId, setDocumentId] = useState(contract?.document_id ? String(contract.document_id) : '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const docs = useStaffDocuments(staffId)

  // On a new contract, typing probation months fills the probation end date.
  useEffect(() => {
    if (editing) return
    const m = Number(probationMonths)
    setProbationEnd(start && Number.isInteger(m) && m > 0 ? addMonthsKey(start, m) : '')
  }, [probationMonths, start, editing])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!staffId || !type || !start) return setError('Please choose the staff member, contract type and start date.')
    if (type !== 'permanent' && !end) return setError('A fixed-term, casual or internship contract needs an end date.')
    if (end && end < start) return setError('The end date is before the start date.')
    setSaving(true)
    try {
      const common = {
        contract_type: type,
        start_date: start,
        end_date: end || null,
        probation_end_date: probationEnd || null,
        notes: notes.trim(),
        document_id: documentId ? Number(documentId) : null,
      }
      if (contract) await adminApiService.updateContract(contract.id, { ...common, status })
      else await adminApiService.createContract({ staff_id: Number(staffId), ...common })
      onSaved()
    } catch (err) {
      setError((err as Error).message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  return (
    <ModalShell title={editing ? `Edit contract · ${contract!.staff_name ?? ''}` : 'New Contract'} onClose={onClose} onSubmit={submit}
      error={error} saving={saving} submitLabel={editing ? 'Save' : 'Create contract'}>
      {!editing && (
        <div>
          <Label>Staff member *</Label>
          <select value={staffId} onChange={(e) => setStaffId(e.target.value)} className={input} required>
            <option value="">Select staff…</option>
            {staff.map((s) => <option key={s.id} value={s.id}>{s.name.trim()}</option>)}
          </select>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Contract type *</Label>
          <select value={type} onChange={(e) => setType(e.target.value)} className={input}>
            {CONTRACT_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
          </select>
        </div>
        {editing && (
          <div>
            <Label>Status</Label>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className={input}>
              <option value="active">Active</option>
              <option value="ended">Ended</option>
              <option value="terminated">Terminated</option>
              {contract!.status === 'renewed' && <option value="renewed">Renewed</option>}
            </select>
          </div>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label>Start date *</Label>
          <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className={input} required />
        </div>
        <div>
          <Label>End date {type === 'permanent' ? <span className="font-normal text-gray-400">(open-ended)</span> : '*'}</Label>
          <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className={input} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {!editing && (
          <div>
            <Label>Probation (months)</Label>
            <input type="number" min={0} max={12} value={probationMonths} onChange={(e) => setProbationMonths(e.target.value)} className={input} placeholder="0 = none" />
          </div>
        )}
        <div className={editing ? 'col-span-2' : ''}>
          <Label>Probation ends</Label>
          <input type="date" value={probationEnd} onChange={(e) => { setProbationEnd(e.target.value); if (!editing) setProbationMonths('') }} className={input} />
        </div>
      </div>
      <div>
        <Label>Signed contract document</Label>
        <select value={documentId} onChange={(e) => setDocumentId(e.target.value)} className={input} disabled={!staffId}>
          <option value="">{docs.length ? 'None' : staffId ? 'No documents uploaded for this person' : 'Choose staff first'}</option>
          {docs.map((d) => <option key={d.id} value={d.id}>{docTypeLabel(d.doc_type)} · {d.title}</option>)}
        </select>
      </div>
      <div>
        <Label>Notes</Label>
        <textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} rows={2} className={input} />
      </div>
    </ModalShell>
  )
}

const RenewModal: React.FC<{ contract: StaffContract; onClose: () => void; onSaved: () => void }> = ({ contract, onClose, onSaved }) => {
  const nextStart = (() => {
    if (!contract.end_date) return todayKey()
    const d = new Date(`${contract.end_date}T00:00:00`)
    d.setDate(d.getDate() + 1)
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  })()
  const [type, setType] = useState(contract.contract_type)
  const [start, setStart] = useState(nextStart)
  const [end, setEnd] = useState(contract.end_date && contract.contract_type !== 'permanent' ? addMonthsKey(nextStart, 12) : '')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (type !== 'permanent' && !end) return setError('Choose the end date of the new contract.')
    setSaving(true)
    try {
      await adminApiService.renewContract(contract.id, { contract_type: type, start_date: start, end_date: end || null, notes: notes.trim() || undefined })
      onSaved()
    } catch (err) {
      setError((err as Error).message || 'Renewal failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <ModalShell title={`Renew contract · ${contract.staff_name ?? ''}`} onClose={onClose} onSubmit={submit} error={error} saving={saving} submitLabel="Renew">
      <p className="text-xs text-gray-500">
        Current: {typeLabel(contract.contract_type)}, {fmtDate(contract.start_date)} – {fmtDate(contract.end_date)}. It will be marked as renewed and kept in history.
      </p>
      <div>
        <Label>New contract type</Label>
        <select value={type} onChange={(e) => setType(e.target.value)} className={input}>
          {CONTRACT_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div><Label>Start date *</Label><input type="date" value={start} onChange={(e) => setStart(e.target.value)} className={input} required /></div>
        <div><Label>End date {type === 'permanent' ? '' : '*'}</Label><input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className={input} /></div>
      </div>
      <div><Label>Notes</Label><input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} className={input} /></div>
    </ModalShell>
  )
}

const ProbationModal: React.FC<{ contract: StaffContract; onClose: () => void; onSaved: () => void }> = ({ contract, onClose, onSaved }) => {
  const [action, setAction] = useState<'confirm' | 'extend' | 'fail'>('confirm')
  const [newEnd, setNewEnd] = useState(contract.probation_end_date ? addMonthsKey(contract.probation_end_date, 1) : '')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (action === 'extend' && !newEnd) return setError('Choose the new probation end date.')
    setSaving(true)
    try {
      await adminApiService.contractProbationAction(contract.id, { action, new_end_date: action === 'extend' ? newEnd : undefined, note: note.trim() || undefined })
      onSaved()
    } catch (err) {
      setError((err as Error).message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  const choice = (key: typeof action, label: string, tone: string) => (
    <button type="button" onClick={() => setAction(key)}
      className={`flex-1 rounded-md border px-2 py-2 text-xs font-medium ${action === key ? tone : 'border-gray-300 text-gray-600 hover:bg-gray-50'}`}>
      {label}
    </button>
  )

  return (
    <ModalShell title={`Probation · ${contract.staff_name ?? ''}`} onClose={onClose} onSubmit={submit} error={error} saving={saving} submitLabel="Save">
      <p className="text-xs text-gray-500">
        Started {fmtDate(contract.start_date)} · probation ends {fmtDate(contract.probation_end_date)}
        <DaysLeft days={contract.days_to_probation_end} warnAt={14} />
      </p>
      <div className="flex gap-2">
        {choice('confirm', 'Confirm', 'border-emerald-500 bg-emerald-50 text-emerald-800')}
        {choice('extend', 'Extend', 'border-amber-500 bg-amber-50 text-amber-800')}
        {choice('fail', 'Not passed', 'border-red-500 bg-red-50 text-red-800')}
      </div>
      {action === 'extend' && (
        <div><Label>New probation end date *</Label><input type="date" value={newEnd} onChange={(e) => setNewEnd(e.target.value)} className={input} /></div>
      )}
      {action === 'fail' && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">This records the outcome only. To end the contract, edit it and set the status to Ended or Terminated.</p>
      )}
      <div><Label>Note</Label><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} className={input} placeholder="Recorded in the contract notes" /></div>
    </ModalShell>
  )
}

const Contracts: React.FC = () => {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const view = (VIEWS.some((v) => v.key === params.get('view')) ? params.get('view') : 'current') as View
  const setView = (v: View) => setParams(v === 'current' ? {} : { view: v }, { replace: true })

  const [current, setCurrent] = useState<StaffContract[]>([])
  const [history, setHistory] = useState<StaffContract[] | null>(null)
  const [missing, setMissing] = useState<{ id: number; name: string; role: string }[]>([])
  const [staff, setStaff] = useState<Staff[]>([])
  const [canEdit, setCanEdit] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [modal, setModal] = useState<
    { kind: 'new'; staffId?: string } | { kind: 'edit' | 'renew' | 'probation'; contract: StaffContract } | null
  >(null)

  const load = () => {
    setLoading(true)
    setError('')
    setHistory(null)
    Promise.all([
      adminApiService.getContracts(),
      adminApiService.getStaffWithoutContract(),
      adminApiService.getStaff(),
      adminApiService.getHrRecordsPermissions(),
    ])
      .then(([c, m, st, p]) => {
        setCurrent(Array.isArray(c) ? c : [])
        setMissing(Array.isArray(m) ? m : [])
        setStaff((Array.isArray(st) ? st : []).filter((s) => Number(s.is_active) === 1).sort((a, b) => a.name.localeCompare(b.name)))
        setCanEdit(p.canEdit)
      })
      .catch((e) => {
        const msg = (e as Error)?.message || 'Failed to load contracts'
        setError(/doesn't exist|ER_NO_SUCH_TABLE/i.test(msg) ? 'Contracts are not set up yet. Run backend/database/hr-documents-contracts.sql on the database.' : msg)
      })
      .finally(() => setLoading(false))
  }
  useEffect(load, [])

  useEffect(() => {
    if (view === 'history' && history === null) {
      adminApiService.getContracts({ history: true }).then((h) => setHistory(Array.isArray(h) ? h : [])).catch((e) => setError((e as Error).message))
    }
  }, [view, history])

  const ending = useMemo(() => current.filter((c) => c.days_to_end != null && c.days_to_end <= 60).sort((a, b) => a.days_to_end! - b.days_to_end!), [current])
  const onProbation = useMemo(
    () => current.filter((c) => c.days_to_probation_end != null).sort((a, b) => a.days_to_probation_end! - b.days_to_probation_end!),
    [current],
  )
  const counts: Record<View, number | null> = {
    current: current.length, ending: ending.length, probation: onProbation.length, missing: missing.length, history: history?.length ?? null,
  }

  const q = search.trim().toLowerCase()
  const rows = (view === 'ending' ? ending : view === 'probation' ? onProbation : view === 'history' ? history ?? [] : current)
    .filter((c) => !q || (c.staff_name ?? '').toLowerCase().includes(q) || typeLabel(c.contract_type).toLowerCase().includes(q))
  const missingRows = missing.filter((m) => !q || m.name.toLowerCase().includes(q))

  const openDoc = async (id: number) => {
    const tab = window.open('', '_blank')
    try {
      const { url } = await adminApiService.getEmployeeDocumentLink(id)
      if (tab) tab.location.href = url
    } catch (e) {
      tab?.close()
      setError((e as Error).message || 'Could not open the document')
    }
  }

  const done = () => { setModal(null); load() }

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button onClick={() => navigate(-1)} className="p-1 text-gray-600 hover:text-gray-900" title="Back"><ArrowLeft className="h-4 w-4" /></button>
          <div>
            <h1 className="text-base font-bold text-gray-900">Contracts &amp; Probation</h1>
            <p className="text-xs text-gray-500">{current.length} active contract{current.length === 1 ? '' : 's'} · {missing.length} active staff without a contract</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={() => navigate('/employee-documents')} className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50">
            <FileText className="h-3.5 w-3.5" /> Documents
          </button>
          {canEdit && (
            <button onClick={() => setModal({ kind: 'new' })} className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-800">
              <Plus className="h-3.5 w-3.5" /> New Contract
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-3 flex items-start justify-between gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <span>{error}</span>
          <button onClick={() => setError('')} aria-label="Dismiss"><X className="h-3.5 w-3.5" /></button>
        </div>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="inline-flex overflow-hidden rounded-md border border-gray-300 bg-white">
          {VIEWS.map((v, i) => (
            <button key={v.key} onClick={() => setView(v.key)}
              className={`px-3 py-1.5 text-xs font-medium ${i > 0 ? 'border-l border-gray-300' : ''} ${view === v.key ? 'bg-gray-900 text-white' : 'text-gray-700 hover:bg-gray-50'}`}>
              {v.label}{counts[v.key] != null && <span className="ml-1 opacity-60">{counts[v.key]}</span>}
            </button>
          ))}
        </div>
        <div className="relative ml-auto w-full sm:w-60">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search staff or type…"
            className="w-full rounded-md border border-gray-300 py-1.5 pl-7 pr-2 text-xs focus:border-blue-500 focus:ring-1 focus:ring-blue-500" />
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
        {loading || (view === 'history' && history === null) ? (
          <div className="flex justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-blue-500" /></div>
        ) : view === 'missing' ? (
          missingRows.length === 0 ? (
            <p className="py-10 text-center text-sm text-gray-500">Every active staff member has a contract.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="border-b border-gray-200 bg-gray-50">
                <tr className="text-left text-xs font-semibold text-gray-600"><th className="px-3 py-2">Staff</th><th className="px-3 py-2">Role</th><th className="px-3 py-2" /></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {missingRows.map((m) => (
                  <tr key={m.id}>
                    <td className="px-3 py-2 font-medium text-gray-900">{m.name}</td>
                    <td className="px-3 py-2 text-xs capitalize text-gray-500">{m.role?.toLowerCase() === 'hr' ? 'HR' : m.role || '—'}</td>
                    <td className="px-3 py-2 text-right">
                      {canEdit && (
                        <button onClick={() => setModal({ kind: 'new', staffId: String(m.id) })} className="text-xs font-medium text-blue-600 hover:underline">Add contract</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        ) : rows.length === 0 ? (
          <p className="py-10 text-center text-sm text-gray-500">
            {view === 'ending' ? 'No contracts end in the next 60 days.' : view === 'probation' ? 'Nobody is on probation.' : 'No contracts yet.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-gray-200 bg-gray-50">
                <tr className="text-left text-xs font-semibold text-gray-600">
                  <th className="px-3 py-2">Staff</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Start</th>
                  <th className="px-3 py-2">End</th>
                  <th className="px-3 py-2">Probation</th>
                  {view === 'history' && <th className="px-3 py-2">Status</th>}
                  <th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((c) => {
                  const active = c.status === 'active'
                  const probationOpen = c.probation_status === 'in_progress' || c.probation_status === 'extended'
                  return (
                    <tr key={c.id} className="hover:bg-gray-50">
                      <td className="px-3 py-2">
                        <div className="font-medium text-gray-900">{c.staff_name ?? `#${c.staff_id}`}</div>
                        {c.notes && <div className="max-w-xs truncate text-[11px] text-gray-400" title={c.notes}>{c.notes.split('\n').pop()}</div>}
                      </td>
                      <td className="px-3 py-2 text-gray-700">{typeLabel(c.contract_type)}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-xs text-gray-600">{fmtDate(c.start_date)}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-xs text-gray-600">
                        {c.end_date ? fmtDate(c.end_date) : <span className="text-gray-400">Open-ended</span>}
                        {active && <DaysLeft days={c.days_to_end} />}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-xs">
                        {c.probation_status === 'none' ? (
                          <span className="text-gray-300">—</span>
                        ) : (
                          <>
                            <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${PROBATION_TONE[c.probation_status] ?? 'bg-gray-100 text-gray-600'}`}>
                              {PROBATION_LABEL[c.probation_status] ?? c.probation_status}
                            </span>
                            {probationOpen && (
                              <span className="ml-1 text-gray-500">until {fmtDate(c.probation_end_date)}<DaysLeft days={c.days_to_probation_end} warnAt={14} /></span>
                            )}
                          </>
                        )}
                      </td>
                      {view === 'history' && (
                        <td className="px-3 py-2"><span className={`rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${STATUS_TONE[c.status] ?? ''}`}>{c.status}</span></td>
                      )}
                      <td className="whitespace-nowrap px-3 py-2 text-right">
                        <span className="inline-flex items-center gap-2.5">
                          {c.document_id && (
                            <button onClick={() => openDoc(c.document_id!)} title="Open signed contract" className="text-gray-500 hover:text-blue-600"><Paperclip className="h-3.5 w-3.5" /></button>
                          )}
                          {canEdit && probationOpen && active && (
                            <button onClick={() => setModal({ kind: 'probation', contract: c })} title="Probation decision" className="text-gray-500 hover:text-emerald-600"><ShieldCheck className="h-3.5 w-3.5" /></button>
                          )}
                          {canEdit && active && (
                            <button onClick={() => setModal({ kind: 'renew', contract: c })} title="Renew" className="text-gray-500 hover:text-blue-600"><RefreshCw className="h-3.5 w-3.5" /></button>
                          )}
                          {canEdit && (
                            <button onClick={() => setModal({ kind: 'edit', contract: c })} title="Edit" className="text-gray-500 hover:text-gray-900"><Pencil className="h-3.5 w-3.5" /></button>
                          )}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modal?.kind === 'new' && <ContractModal staff={staff} presetStaffId={modal.staffId} onClose={() => setModal(null)} onSaved={done} />}
      {modal?.kind === 'edit' && <ContractModal staff={staff} contract={modal.contract} onClose={() => setModal(null)} onSaved={done} />}
      {modal?.kind === 'renew' && <RenewModal contract={modal.contract} onClose={() => setModal(null)} onSaved={done} />}
      {modal?.kind === 'probation' && <ProbationModal contract={modal.contract} onClose={() => setModal(null)} onSaved={done} />}
    </div>
  )
}

export default Contracts
