import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { adminApiService, EmployeeDocument, Staff } from '../services/api'
import { AlertTriangle, ArrowLeft, Download, ExternalLink, FileText, Loader2, Pencil, Search, Trash2, Upload, X } from 'lucide-react'

export const DOC_TYPES: { key: string; label: string }[] = [
  { key: 'national_id', label: 'National ID' },
  { key: 'kra_pin', label: 'KRA PIN' },
  { key: 'sha', label: 'SHA / NHIF' },
  { key: 'nssf', label: 'NSSF' },
  { key: 'cv', label: 'CV' },
  { key: 'certificate', label: 'Certificate' },
  { key: 'contract', label: 'Contract' },
  { key: 'offer_letter', label: 'Offer letter' },
  { key: 'licence', label: 'Licence' },
  { key: 'medical', label: 'Medical' },
  { key: 'other', label: 'Other' },
]
export const docTypeLabel = (k: string) => DOC_TYPES.find((t) => t.key === k)?.label ?? k

const MAX_BYTES = 10 * 1024 * 1024
const ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx'

const pad = (n: number) => String(n).padStart(2, '0')
const todayKey = () => {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
const daysUntil = (k: string) =>
  Math.round((new Date(`${k}T00:00:00`).getTime() - new Date(`${todayKey()}T00:00:00`).getTime()) / 86_400_000)
const fmtDate = (k: string) => new Date(`${k.slice(0, 10)}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
const fmtSize = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)

/** Expiry badge: red when expired, amber within 30 days. */
const ExpiryCell: React.FC<{ date: string | null }> = ({ date }) => {
  if (!date) return <span className="text-gray-300">—</span>
  const d = daysUntil(date)
  const tone = d < 0 ? 'text-red-600' : d <= 30 ? 'text-amber-600' : 'text-gray-600'
  return (
    <span className={`whitespace-nowrap ${tone}`}>
      {fmtDate(date)}
      <span className="ml-1 text-[11px]">{d < 0 ? `(expired ${-d}d ago)` : d === 0 ? '(today)' : d <= 30 ? `(${d}d)` : ''}</span>
    </span>
  )
}

const UploadModal: React.FC<{ staff: Staff[]; defaultStaffId?: string; onClose: () => void; onUploaded: () => void }> = ({
  staff, defaultStaffId, onClose, onUploaded,
}) => {
  const [staffId, setStaffId] = useState(defaultStaffId ?? '')
  const [docType, setDocType] = useState('')
  const [title, setTitle] = useState('')
  const [expiry, setExpiry] = useState('')
  const [notes, setNotes] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const pickFile = (f: File | null) => {
    setError('')
    if (f && f.size > MAX_BYTES) {
      setError('File is larger than 10 MB')
      return setFile(null)
    }
    setFile(f)
    if (f && !title.trim()) setTitle(f.name.replace(/\.[^.]+$/, '').slice(0, 150))
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!staffId || !docType || !title.trim() || !file) return setError('Please choose the staff member, type, title and file.')
    setSaving(true)
    try {
      await adminApiService.uploadEmployeeDocument({
        file,
        staff_id: Number(staffId),
        doc_type: docType,
        title: title.trim(),
        expiry_date: expiry || undefined,
        notes: notes.trim() || undefined,
      })
      onUploaded()
    } catch (err) {
      setError((err as Error).message || 'Upload failed')
    } finally {
      setSaving(false)
    }
  }

  const input = 'w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-lg bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
          <h2 className="text-sm font-semibold text-gray-900">Upload Document</h2>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600" aria-label="Close"><X className="h-4 w-4" /></button>
        </div>
        <div className="space-y-3 px-4 py-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">Staff member *</label>
            <select value={staffId} onChange={(e) => setStaffId(e.target.value)} className={input} required>
              <option value="">Select staff…</option>
              {staff.map((s) => <option key={s.id} value={s.id}>{s.name.trim()}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">Type *</label>
              <select value={docType} onChange={(e) => setDocType(e.target.value)} className={input} required>
                <option value="">Select…</option>
                {DOC_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">Expiry date</label>
              <input type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} className={input} />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">File * <span className="font-normal text-gray-400">(PDF, image, Word or Excel · max 10 MB)</span></label>
            <input type="file" accept={ACCEPT} onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
              className="w-full text-xs file:mr-3 file:rounded-md file:border-0 file:bg-gray-100 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-gray-700 hover:file:bg-gray-200" />
            {file && <p className="mt-1 text-[11px] text-gray-500">{file.name} · {fmtSize(file.size)}</p>}
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">Title *</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={150} className={input} placeholder="e.g. National ID (front & back)" required />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">Notes</label>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} className={input} />
          </div>
          {error && <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-gray-200 px-4 py-3">
          <button type="button" onClick={onClose} className="rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
          <button type="submit" disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-800 disabled:opacity-50">
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />} Upload
          </button>
        </div>
      </form>
    </div>
  )
}

const EditModal: React.FC<{ doc: EmployeeDocument; onClose: () => void; onSaved: (d: EmployeeDocument) => void }> = ({ doc, onClose, onSaved }) => {
  const [docType, setDocType] = useState(doc.doc_type)
  const [title, setTitle] = useState(doc.title)
  const [expiry, setExpiry] = useState(doc.expiry_date ?? '')
  const [notes, setNotes] = useState(doc.notes ?? '')
  const [file, setFile] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const pickFile = (f: File | null) => {
    setError('')
    if (f && f.size > MAX_BYTES) {
      setError('File is larger than 10 MB')
      return setFile(null)
    }
    setFile(f)
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!title.trim()) return setError('Title is required.')
    // Only send what changed.
    const changes: Parameters<typeof adminApiService.updateEmployeeDocument>[1] = {}
    if (docType !== doc.doc_type) changes.doc_type = docType
    if (title.trim() !== doc.title) changes.title = title.trim()
    if (expiry !== (doc.expiry_date ?? '')) changes.expiry_date = expiry
    if (notes.trim() !== (doc.notes ?? '')) changes.notes = notes.trim()
    if (file) changes.file = file
    if (Object.keys(changes).length === 0) return onClose()
    setSaving(true)
    try {
      onSaved(await adminApiService.updateEmployeeDocument(doc.id, changes))
    } catch (err) {
      setError((err as Error).message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  const input = 'w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500'

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-lg bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
          <h2 className="text-sm font-semibold text-gray-900">Edit Document · {doc.staff_name ?? `#${doc.staff_id}`}</h2>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600" aria-label="Close"><X className="h-4 w-4" /></button>
        </div>
        <div className="space-y-3 px-4 py-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">Type *</label>
              <select value={docType} onChange={(e) => setDocType(e.target.value)} className={input}>
                {DOC_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">Expiry date</label>
              <input type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} className={input} />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">Title *</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={150} className={input} required />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">Notes</label>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} className={input} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">Replace file <span className="font-normal text-gray-400">(optional · max 10 MB)</span></label>
            <p className="mb-1 text-[11px] text-gray-500">Current: {doc.file_name} · {fmtSize(doc.size_bytes)}</p>
            <input type="file" accept={ACCEPT} onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
              className="w-full text-xs file:mr-3 file:rounded-md file:border-0 file:bg-gray-100 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-gray-700 hover:file:bg-gray-200" />
            {file && <p className="mt-1 text-[11px] text-amber-700">{file.name} ({fmtSize(file.size)}) will replace the current file.</p>}
          </div>
          {error && <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-gray-200 px-4 py-3">
          <button type="button" onClick={onClose} className="rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
          <button type="submit" disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-800 disabled:opacity-50">
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Save
          </button>
        </div>
      </form>
    </div>
  )
}

const EmployeeDocuments: React.FC = () => {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [docs, setDocs] = useState<EmployeeDocument[]>([])
  const [staff, setStaff] = useState<Staff[]>([])
  const [perm, setPerm] = useState({ canView: false, canEdit: false })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [showUpload, setShowUpload] = useState(false)
  const [editing, setEditing] = useState<EmployeeDocument | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)
  const staffFilter = params.get('staff') ?? ''
  const expiringOnly = params.get('expiring') === '1'

  const load = () => {
    setLoading(true)
    setError('')
    Promise.all([adminApiService.getHrRecordsPermissions(), adminApiService.getStaff(), adminApiService.getEmployeeDocuments()])
      .then(([p, st, d]) => {
        setPerm(p)
        setStaff((Array.isArray(st) ? st : []).filter((s) => Number(s.is_active) === 1).sort((a, b) => a.name.localeCompare(b.name)))
        setDocs(Array.isArray(d) ? d : [])
      })
      .catch((e) => {
        const msg = (e as Error)?.message || 'Failed to load documents'
        setError(/doesn't exist|ER_NO_SUCH_TABLE/i.test(msg) ? 'Documents are not set up yet. Run backend/database/hr-documents-contracts.sql on the database.' : msg)
      })
      .finally(() => setLoading(false))
  }
  useEffect(load, [])

  const setParam = (k: string, v: string) => {
    const next = new URLSearchParams(params)
    if (v) next.set(k, v)
    else next.delete(k)
    setParams(next, { replace: true })
  }

  const expiringCount = useMemo(() => docs.filter((d) => d.expiry_date && daysUntil(d.expiry_date) <= 30).length, [docs])

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return docs.filter(
      (d) =>
        (!staffFilter || String(d.staff_id) === staffFilter) &&
        (!typeFilter || d.doc_type === typeFilter) &&
        (!expiringOnly || (d.expiry_date != null && daysUntil(d.expiry_date) <= 30)) &&
        (!q || [d.title, d.file_name, d.staff_name ?? '', docTypeLabel(d.doc_type)].some((v) => v.toLowerCase().includes(q))),
    )
  }, [docs, staffFilter, typeFilter, expiringOnly, search])

  const open = async (d: EmployeeDocument, download: boolean) => {
    // Open the tab synchronously so pop-up blockers allow it, then point it at the signed link.
    const tab = download ? null : window.open('', '_blank')
    setBusyId(d.id)
    try {
      const { url } = await adminApiService.getEmployeeDocumentLink(d.id, download)
      if (tab) tab.location.href = url
      else window.location.href = url
    } catch (e) {
      tab?.close()
      setError((e as Error).message || 'Could not open the document')
    } finally {
      setBusyId(null)
    }
  }

  const remove = async (d: EmployeeDocument) => {
    if (!window.confirm(`Delete "${d.title}" for ${d.staff_name ?? 'this staff member'}? The file is removed permanently.`)) return
    setBusyId(d.id)
    try {
      await adminApiService.deleteEmployeeDocument(d.id)
      setDocs((prev) => prev.filter((x) => x.id !== d.id))
    } catch (e) {
      setError((e as Error).message || 'Delete failed')
    } finally {
      setBusyId(null)
    }
  }

  const sel = 'rounded-md border border-gray-300 bg-white px-2 py-1.5 text-xs focus:border-blue-500 focus:ring-1 focus:ring-blue-500'

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button onClick={() => navigate(-1)} className="p-1 text-gray-600 hover:text-gray-900" title="Back"><ArrowLeft className="h-4 w-4" /></button>
          <div>
            <h1 className="text-base font-bold text-gray-900">Employee Documents</h1>
            <p className="text-xs text-gray-500">{docs.length} document{docs.length === 1 ? '' : 's'} · files are private and open through a link that expires after 5 minutes</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={() => navigate('/contracts')} className="inline-flex items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50">
            <FileText className="h-3.5 w-3.5" /> Contracts
          </button>
          {perm.canEdit && (
            <button onClick={() => setShowUpload(true)} className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-800">
              <Upload className="h-3.5 w-3.5" /> Upload Document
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
        <select value={staffFilter} onChange={(e) => setParam('staff', e.target.value)} className={sel}>
          <option value="">All staff</option>
          {staff.map((s) => <option key={s.id} value={s.id}>{s.name.trim()}</option>)}
        </select>
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className={sel}>
          <option value="">All types</option>
          {DOC_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
        </select>
        <button onClick={() => setParam('expiring', expiringOnly ? '' : '1')}
          className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium ${
            expiringOnly ? 'border-amber-500 bg-amber-50 text-amber-800' : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'
          }`}>
          <AlertTriangle className="h-3.5 w-3.5" /> Expiring / expired <span className="opacity-60">{expiringCount}</span>
        </button>
        <div className="relative ml-auto w-full sm:w-60">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search title, file or staff…"
            className="w-full rounded-md border border-gray-300 py-1.5 pl-7 pr-2 text-xs focus:border-blue-500 focus:ring-1 focus:ring-blue-500" />
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
        {loading ? (
          <div className="flex justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-blue-500" /></div>
        ) : visible.length === 0 ? (
          <p className="py-10 text-center text-sm text-gray-500">{docs.length === 0 ? 'No documents uploaded yet.' : 'No documents match these filters.'}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-gray-200 bg-gray-50">
                <tr className="text-left text-xs font-semibold text-gray-600">
                  <th className="px-3 py-2">Staff</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Title</th>
                  <th className="px-3 py-2">Expiry</th>
                  <th className="px-3 py-2">Uploaded</th>
                  <th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {visible.map((d) => (
                  <tr key={d.id} className="hover:bg-gray-50">
                    <td className="px-3 py-2 font-medium text-gray-900">{d.staff_name ?? `#${d.staff_id}`}</td>
                    <td className="px-3 py-2"><span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-700">{docTypeLabel(d.doc_type)}</span></td>
                    <td className="px-3 py-2">
                      <div className="text-gray-800">{d.title}</div>
                      <div className="text-[11px] text-gray-400">{d.file_name} · {fmtSize(d.size_bytes)}{d.notes ? ` · ${d.notes}` : ''}</div>
                    </td>
                    <td className="px-3 py-2 text-xs"><ExpiryCell date={d.expiry_date} /></td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs text-gray-500">{fmtDate(d.created_at)}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      {busyId === d.id ? (
                        <Loader2 className="ml-auto h-3.5 w-3.5 animate-spin text-gray-400" />
                      ) : (
                        <span className="inline-flex items-center gap-2.5">
                          <button onClick={() => open(d, false)} title="Open" className="text-gray-500 hover:text-blue-600"><ExternalLink className="h-3.5 w-3.5" /></button>
                          <button onClick={() => open(d, true)} title="Download" className="text-gray-500 hover:text-blue-600"><Download className="h-3.5 w-3.5" /></button>
                          {perm.canEdit && (
                            <button onClick={() => setEditing(d)} title="Edit" className="text-gray-500 hover:text-gray-900"><Pencil className="h-3.5 w-3.5" /></button>
                          )}
                          {perm.canEdit && (
                            <button onClick={() => remove(d)} title="Delete" className="text-gray-400 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
                          )}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing && (
        <EditModal doc={editing} onClose={() => setEditing(null)}
          onSaved={(d) => { setDocs((prev) => prev.map((x) => (x.id === d.id ? d : x))); setEditing(null) }} />
      )}

      {showUpload && (
        <UploadModal staff={staff} defaultStaffId={staffFilter} onClose={() => setShowUpload(false)}
          onUploaded={() => { setShowUpload(false); load() }} />
      )}
    </div>
  )
}

export default EmployeeDocuments
