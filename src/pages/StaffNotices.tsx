import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { adminApiService, StaffNotice, StaffNoticeInput, Station } from '../services/api'
import { AlertTriangle, ArrowLeft, Eye, EyeOff, Loader2, Megaphone, Pencil, Pin, Plus, Search, Trash2, X } from 'lucide-react'

const input = 'w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500'

/** Local YYYY-MM-DD (never toISOString, which shifts the day). */
const todayKey = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const fmtDate = (s: string | null) =>
  s ? new Date(`${s.slice(0, 10)}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—'

type Status = 'live' | 'hidden' | 'expired'
const statusOf = (n: StaffNotice): Status => (!n.is_active ? 'hidden' : n.expires_on && n.expires_on < todayKey() ? 'expired' : 'live')
const STATUS_TONE: Record<Status, string> = {
  live: 'bg-emerald-50 text-emerald-700',
  hidden: 'bg-gray-100 text-gray-500',
  expired: 'bg-amber-50 text-amber-700',
}

const EMPTY: StaffNoticeInput = { title: '', body: '', priority: 'normal', station_id: null, pinned: false, expires_on: null, is_active: true }

const NoticeModal: React.FC<{
  notice: StaffNotice | null // null = new
  stations: Station[]
  onClose: () => void
  onSaved: (msg: string) => void
}> = ({ notice, stations, onClose, onSaved }) => {
  const [form, setForm] = useState<StaffNoticeInput>(
    notice
      ? { title: notice.title, body: notice.body, priority: notice.priority, station_id: notice.station_id, pinned: notice.pinned, expires_on: notice.expires_on, is_active: notice.is_active }
      : EMPTY,
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = <K extends keyof StaffNoticeInput>(k: K, v: StaffNoticeInput[K]) => setForm((f) => ({ ...f, [k]: v }))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.title.trim() || !form.body.trim()) return setError('Please enter a title and the notice text.')
    setSaving(true)
    setError('')
    try {
      const data = { ...form, title: form.title.trim(), body: form.body.trim(), expires_on: form.expires_on || null }
      if (notice) await adminApiService.updateStaffNotice(notice.id, data)
      else await adminApiService.createStaffNotice(data)
      onSaved(notice ? 'Notice updated' : 'Notice posted')
    } catch (err) {
      setError((err as Error).message || 'Failed to save notice')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-lg bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
          <h2 className="text-sm font-semibold text-gray-900">{notice ? 'Edit Notice' : 'Post Notice'}</h2>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600" aria-label="Close"><X className="h-4 w-4" /></button>
        </div>
        <div className="space-y-3 px-4 py-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">Title *</label>
            <input value={form.title} onChange={(e) => set('title', e.target.value)} maxLength={150} className={input} placeholder="e.g. Staff meeting on Friday" required />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">Notice *</label>
            <textarea value={form.body} onChange={(e) => set('body', e.target.value)} maxLength={5000} rows={6} className={input} required />
            <div className="mt-0.5 text-right text-[10px] text-gray-400">{form.body.length} / 5000</div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">Who sees it</label>
              <select
                value={form.station_id ?? ''}
                onChange={(e) => set('station_id', e.target.value ? Number(e.target.value) : null)}
                className={input}
              >
                <option value="">All staff</option>
                {stations.map((s) => <option key={s.id} value={s.id}>{s.name} only</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">Show until <span className="font-normal text-gray-400">(optional)</span></label>
              <input type="date" value={form.expires_on ?? ''} onChange={(e) => set('expires_on', e.target.value || null)} className={input} />
            </div>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2 pt-1 text-sm text-gray-700">
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={form.priority === 'important'} onChange={(e) => set('priority', e.target.checked ? 'important' : 'normal')} className="rounded border-gray-300" />
              Mark as important
            </label>
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={form.pinned} onChange={(e) => set('pinned', e.target.checked)} className="rounded border-gray-300" />
              Pin to top
            </label>
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={form.is_active} onChange={(e) => set('is_active', e.target.checked)} className="rounded border-gray-300" />
              Visible to staff
            </label>
          </div>
          {error && <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-gray-200 px-4 py-3">
          <button type="button" onClick={onClose} className="rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
          <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-800 disabled:opacity-60">
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />} {notice ? 'Save changes' : 'Post notice'}
          </button>
        </div>
      </form>
    </div>
  )
}

const StaffNotices: React.FC = () => {
  const navigate = useNavigate()
  const [notices, setNotices] = useState<StaffNotice[]>([])
  const [stations, setStations] = useState<Station[]>([])
  const [canManage, setCanManage] = useState<boolean | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editing, setEditing] = useState<StaffNotice | null | undefined>(undefined) // undefined = closed, null = new
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<'all' | Status>('all')
  const [busyId, setBusyId] = useState<number | null>(null)

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      setNotices(await adminApiService.getStaffNotices())
    } catch (e) {
      setError((e as Error).message || 'Failed to load notices')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    adminApiService.getStaffNoticePermissions().then((p) => {
      setCanManage(p.canManage)
      if (p.canManage) {
        load()
        adminApiService.getStations().then(setStations).catch(() => setStations([]))
      } else setLoading(false)
    })
  }, [])

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(''), 3000)
    return () => clearTimeout(t)
  }, [notice])

  const counts = useMemo(() => {
    const c = { all: notices.length, live: 0, hidden: 0, expired: 0 }
    notices.forEach((n) => { c[statusOf(n)]++ })
    return c
  }, [notices])

  const shown = notices.filter((n) => {
    if (filter !== 'all' && statusOf(n) !== filter) return false
    const q = search.trim().toLowerCase()
    return !q || n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q)
  })

  const toggleVisible = async (n: StaffNotice) => {
    setBusyId(n.id)
    try {
      await adminApiService.updateStaffNotice(n.id, { is_active: !n.is_active })
      setNotice(n.is_active ? 'Notice hidden from staff' : 'Notice visible to staff')
      await load()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  const remove = async (n: StaffNotice) => {
    if (!window.confirm(`Delete "${n.title}"? Staff will no longer see it.`)) return
    setBusyId(n.id)
    try {
      await adminApiService.deleteStaffNotice(n.id)
      setNotice('Notice deleted')
      await load()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  if (canManage === false) {
    return (
      <div className="min-h-screen bg-gray-50 p-4">
        <p className="rounded-md bg-amber-50 px-4 py-3 text-sm text-amber-800">Only HR and admins can manage the staff notice board.</p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button onClick={() => navigate(-1)} className="p-1 text-gray-600 hover:text-gray-900" title="Back"><ArrowLeft className="h-4 w-4" /></button>
          <div>
            <h1 className="text-base font-bold text-gray-900">Staff Notice Board</h1>
            <p className="text-xs text-gray-500">Announcements shown in the staff check-in app</p>
          </div>
        </div>
        <button onClick={() => setEditing(null)} className="inline-flex items-center gap-1.5 rounded-md bg-gray-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-gray-800">
          <Plus className="h-3.5 w-3.5" /> Post Notice
        </button>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        {(['all', 'live', 'hidden', 'expired'] as const).map((k) => (
          <button
            key={k}
            onClick={() => setFilter(k)}
            className={`rounded-full px-3 py-1 text-xs font-medium ${filter === k ? 'bg-gray-900 text-white' : 'bg-white text-gray-600 ring-1 ring-gray-200 hover:bg-gray-50'}`}
          >
            {k === 'all' ? 'All' : k === 'live' ? 'Live' : k === 'hidden' ? 'Hidden' : 'Expired'} ({counts[k]})
          </button>
        ))}
        <div className="relative ml-auto">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search notices…" className="w-56 rounded-md border border-gray-300 py-1.5 pl-7 pr-2 text-xs focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
        </div>
      </div>

      {notice && <p className="mb-3 rounded-md bg-emerald-50 px-3 py-2 text-xs text-emerald-700">{notice}</p>}
      {error && <p className="mb-3 rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}

      {loading ? (
        <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div>
      ) : shown.length === 0 ? (
        <div className="flex flex-col items-center rounded-lg bg-white px-6 py-14 text-center shadow-sm">
          <Megaphone className="h-7 w-7 text-gray-300" />
          <p className="mt-2 text-sm text-gray-600">{notices.length ? 'No notices match.' : 'No notices yet.'}</p>
          {!notices.length && <p className="mt-1 text-xs text-gray-400">Post one and it appears in every staff member\'s app.</p>}
        </div>
      ) : (
        <div className="space-y-2">
          {shown.map((n) => {
            const st = statusOf(n)
            const pct = n.audience_count ? Math.round((n.read_count / n.audience_count) * 100) : 0
            return (
              <div key={n.id} className={`rounded-lg bg-white p-4 shadow-sm ring-1 ${n.priority === 'important' ? 'ring-rose-200' : 'ring-gray-100'}`}>
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${STATUS_TONE[st]}`}>{st}</span>
                      {n.pinned && <span className="inline-flex items-center gap-0.5 rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-semibold text-gray-600"><Pin className="h-3 w-3" /> Pinned</span>}
                      {n.priority === 'important' && <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700"><AlertTriangle className="h-3 w-3" /> Important</span>}
                      <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700">{n.station_name ? `${n.station_name} only` : 'All staff'}</span>
                    </div>
                    <h3 className="mt-1.5 text-sm font-semibold text-gray-900">{n.title}</h3>
                    <p className="mt-0.5 line-clamp-3 whitespace-pre-wrap text-sm text-gray-600">{n.body}</p>
                    <p className="mt-2 text-[11px] text-gray-400">
                      Posted {fmtDate(n.created_at)}{n.created_by_name ? ` by ${n.created_by_name}` : ''}
                      {n.expires_on ? ` · shown until ${fmtDate(n.expires_on)}` : ''}
                    </p>
                  </div>
                  <div className="w-40 shrink-0">
                    <div className="text-[11px] text-gray-500">Read by <b className="text-gray-800">{n.read_count}</b> of {n.audience_count}</div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-100">
                      <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, pct)}%` }} />
                    </div>
                    <div className="mt-3 flex justify-end gap-1">
                      <button onClick={() => setEditing(n)} className="rounded p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-800" title="Edit"><Pencil className="h-3.5 w-3.5" /></button>
                      <button onClick={() => toggleVisible(n)} disabled={busyId === n.id} className="rounded p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-800 disabled:opacity-40" title={n.is_active ? 'Hide from staff' : 'Show to staff'}>
                        {n.is_active ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                      <button onClick={() => remove(n)} disabled={busyId === n.id} className="rounded p-1.5 text-gray-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-40" title="Delete"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {editing !== undefined && (
        <NoticeModal
          notice={editing}
          stations={stations}
          onClose={() => setEditing(undefined)}
          onSaved={(msg) => { setEditing(undefined); setNotice(msg); load() }}
        />
      )}
    </div>
  )
}

export default StaffNotices
