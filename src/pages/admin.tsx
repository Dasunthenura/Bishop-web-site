import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { AlertTriangle, Archive, Check, Clipboard, LogOut, Package, Plus, RefreshCw, Save, Sparkles, Trash2, Wrench, X } from 'lucide-react'
import { BoardFilters, emptyFilters, filterServices, ServiceBoard, ServiceStats, ServiceTabs } from '../components/service-board'
import { useApp } from '../lib/store'
import { readLegacyTickets } from '../lib/legacy-tracking'
import { adminArchiveService, adminDeleteProduct, adminListProducts, adminListServiceBookings, adminListServices, adminListTickets, adminSaveProduct, adminSaveService, adminSaveTicket, adminUpdateServiceBooking, adminUploadProductImage, ApiError, getSessionEmail, signIn, signOut } from '../lib/api'
import { ServiceManager, type ServiceAdminAdapter, type AdminService } from '../components/admin/service-manager'
import type { ServiceBookingStatus } from '../lib/services'
import { categories, priorities, stages, updateStage } from '../lib/tracking-model'
import type { AdminTrackingTicket, TicketDraft, TrackingKind } from '../lib/tracking-model'
import type { Product } from '../lib/types'

type Panel = 'tracking' | 'store' | 'services' | 'pulse'

const newTicket = (kind: TrackingKind): TicketDraft => ({
  id: '', ref: '', kind, version: 0, category: Object.keys(categories[kind])[0],
  stage: stages[kind][0].id, progress: 0, priority: 'normal',
  startedOn: new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Colombo' }),
  dueOn: null, title: '', model: '', issue: '', assignee: '', internalNotes: '',
  customerName: '', customerPhone: '', published: true, archived: false,
})

const emptyProduct = (): Product => ({
  id: crypto.randomUUID(), name: '', name_si: '', sku: '', category: 'Accessories',
  brand: '', price: 0, priceLKR: 0, priceStatus: 'draft', stock: 0, department: 'Mobile Accessories', detail: '', image_url: null, imageAlt: '', warranty: '', featured: false,
  published: false, updated_at: new Date().toISOString(),
})

export default function AdminPage() {
  const { t, refresh, demo, live } = useApp()
  const [email, setEmail] = useState<string | null>(null)
  const [checking, setChecking] = useState(true)
  const [panel, setPanel] = useState<Panel>('tracking')
  const [kind, setKind] = useState<TrackingKind>('repair')
  const [tickets, setTickets] = useState<AdminTrackingTicket[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(null)
  const [editingTicket, setEditingTicket] = useState<TicketDraft | null>(null)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [handover, setHandover] = useState<{ ref: string; accessKey: string } | null>(null)
  const [filters, setFilters] = useState({ project: emptyFilters, repair: emptyFilters })
  const [showArchived, setShowArchived] = useState(false)
  const [stockSearch, setStockSearch] = useState('')
  const [legacyTickets, setLegacyTickets] = useState<TicketDraft[]>([])
  const tabsId = useId()

  const serviceAdapter: ServiceAdminAdapter = {
    listServices: () => adminListServices(),
    saveService: (service: AdminService, id?: string) => adminSaveService(service, id),
    archiveService: (id: string) => adminArchiveService(id),
    listBookings: () => adminListServiceBookings(),
    updateBooking: (id: string, patch: { status?: ServiceBookingStatus; internalNotes?: string }) => adminUpdateServiceBooking(id, patch),
  }

  const forgetSession = useCallback(() => {
    setEmail(null)
    setTickets([])
    setProducts([])
    setEditingTicket(null)
    setEditingProduct(null)
    setHandover(null)
  }, [])

  const reportError = useCallback((error: unknown) => {
    if (error instanceof ApiError && error.status === 401) forgetSession()
    setNotice({ error: true, text: error instanceof Error ? error.message : t('admin.saveFailed') })
  }, [forgetSession, t])

  const loadRecords = useCallback(async () => {
    setLoading(true)
    try {
      const [nextTickets, nextProducts] = await Promise.all([adminListTickets(), adminListProducts()])
      setTickets(nextTickets)
      setProducts(nextProducts)
    } catch (error) {
      reportError(error)
    } finally {
      setLoading(false)
    }
  }, [reportError])

  useEffect(() => {
    let current = true
    getSessionEmail()
      .then(value => { if (current) setEmail(value) })
      .catch(error => { if (current) reportError(error) })
      .finally(() => { if (current) setChecking(false) })
    return () => { current = false }
  }, [reportError])

  useEffect(() => {
    if (!email) return
    setLegacyTickets(readLegacyTickets())
    void loadRecords()
  }, [email, loadRecords])

  const run = async (action: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    setNotice(null)
    try {
      await action()
    } catch (error) {
      reportError(error)
      if (error instanceof ApiError && error.status === 409) void loadRecords()
    } finally {
      setBusy(false)
    }
  }

  const persistTicket = (draft: TicketDraft, closeEditor = true) => void run(async () => {
    const saved = await adminSaveTicket(draft)
    setTickets(list => [saved.ticket, ...list.filter(ticket => ticket.id !== saved.ticket.id)])
    if (closeEditor) setEditingTicket(null)
    if (saved.accessKey) setHandover({ ref: saved.ticket.ref, accessKey: saved.accessKey })
    setNotice({ error: false, text: t('common.saved') })
    void refresh()
  })

  const persistProduct = (product: Product) => void run(async () => {
    const saved = await adminSaveProduct(product)
    setProducts(list => [saved, ...list.filter(item => item.id !== saved.id)])
    setEditingProduct(null)
    setNotice({ error: false, text: t('common.saved') })
    void refresh()
  })

  const deleteProduct = (product: Product) => {
    if (!window.confirm(t('admin.deleteConfirm'))) return
    void run(async () => {
      await adminDeleteProduct(product.id)
      setProducts(list => list.filter(item => item.id !== product.id))
      setNotice({ error: false, text: t('common.saved') })
      void refresh()
    })
  }

  if (checking) return <div role="status" aria-label={t('common.loading')} className="grid min-h-[60vh] place-items-center"><RefreshCw size={22} className="animate-spin text-emerald-deep" /></div>
  if (!email) return <SignInCard onSignedIn={value => { setNotice(null); setEmail(value) }} />

  const waitingToImport = legacyTickets.filter(legacy => !tickets.some(ticket => ticket.ref === legacy.ref))
  const importLegacy = () => void run(async () => {
    try {
      for (const legacy of waitingToImport) {
        const { ticket } = await adminSaveTicket(legacy)
        setTickets(list => [ticket, ...list.filter(item => item.id !== ticket.id)])
      }
      setNotice({ error: false, text: t('tracker.imported') })
    } catch (error) {
      void loadRecords()
      throw error
    }
  })

  const currentTickets = tickets.filter(ticket => ticket.kind === kind && ticket.archived === showArchived)
  const visible = filterServices(currentTickets, filters[kind], true)
  const assignees = [...new Set(currentTickets.map(ticket => ticket.assignee).filter(Boolean))].sort()
  const stock = products.filter(product => [product.name, product.sku, product.brand].some(value => value.toLowerCase().includes(stockSearch.trim().toLowerCase())))

  return (
    <div className="service-page min-h-[75vh]">
      <header className="service-hero">
        <div className="wrap py-6 sm:py-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-[28px] leading-[1.12] sm:text-[32px]">{t('admin.title')}</h1>
              <p className="mt-2 break-all text-[13px] text-slate-body">{email}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {demo && <span className="service-demo">{t('tracker.demo')}</span>}
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => void loadRecords()} disabled={loading || busy}><RefreshCw size={14} />{t('tracker.refresh')}</button>
              <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void run(async () => { await signOut(); forgetSession() })}>
                <LogOut size={14} />{t('admin.signOut')}
              </button>
            </div>
          </div>
          <nav aria-label={t('nav.admin')} className="mt-5 flex flex-wrap gap-2">
            {([
              ['tracking', t('track.queueTitle'), Wrench],
              ['store', t('admin.tabStore'), Package],
              ['services', t('store.servicesCategory'), Wrench],
              ['pulse', t('admin.tabPulse'), Sparkles],
            ] as const).map(([id, label, Icon]) => (
              <button key={id} type="button" onClick={() => setPanel(id)} aria-pressed={panel === id} className={'btn btn-sm ' + (panel === id ? 'btn-primary' : 'btn-ghost')}>
                <Icon size={15} />{label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <div className="wrap space-y-4 py-6 sm:py-8">
        {notice && !editingTicket && !editingProduct && (
          <div className="service-notice" data-error={notice.error} role={notice.error ? 'alert' : 'status'}>
            {notice.error ? <AlertTriangle size={16} /> : <Check size={16} />}
            <span>{notice.text}</span>
          </div>
        )}
        {handover && <AccessKeyCard refCode={handover.ref} accessKey={handover.accessKey} onClose={() => setHandover(null)} />}
        {panel === 'tracking' && !loading && live && waitingToImport.length > 0 && (
          <div className="service-notice">
            <span>{t('tracker.legacyNotice')}</span>
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={importLegacy}>{t('tracker.importLegacy')}</button>
          </div>
        )}
        {loading && <div role="status" aria-label={t('common.loading')} className="service-skeleton h-10" />}
        {panel === 'tracking' && <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <ServiceTabs kind={kind} id={tabsId} onChange={setKind} />
            <div className="flex flex-wrap gap-2">
              <button type="button" aria-pressed={showArchived} onClick={() => setShowArchived(value => !value)} className={'btn btn-sm ' + (showArchived ? 'btn-primary' : 'btn-ghost')}>
                <Archive size={14} />{t('tracker.archive')}
              </button>
              <button type="button" disabled={busy || loading} className="btn btn-primary btn-sm" onClick={() => { setNotice(null); setEditingTicket(newTicket(kind)) }}>
                <Plus size={15} />{t(kind === 'repair' ? 'admin.newRepair' : 'admin.newProject')}
              </button>
            </div>
          </div>
          <div role="tabpanel" id={tabsId + '-panel'} aria-labelledby={tabsId + '-' + kind} tabIndex={0} className="service-enter min-w-0 space-y-4" key={kind}>
            <BoardFilters kind={kind} filters={filters[kind]} onChange={next => setFilters(previous => ({ ...previous, [kind]: next }))} assignees={assignees} />
            {!visible.length && <p className="service-empty">{t(currentTickets.length ? 'tracker.noMatches' : 'tracker.noServices')}</p>}
            <ServiceBoard
              kind={kind} tickets={visible}
              onOpen={ticket => { setNotice(null); setEditingTicket(ticket) }}
              onMove={busy || showArchived ? undefined : (ticket, stage) => persistTicket(updateStage(ticket, stage), false)}
            />
          </div>
        </>}
        {panel === 'store' && <>
          <div className="flex flex-wrap gap-2">
            <input type="search" className="field min-w-0 flex-[1_1_240px]" aria-label={t('admin.search')} placeholder={t('admin.search')} value={stockSearch} onChange={e => setStockSearch(e.target.value)} />
            <button type="button" className="btn btn-primary btn-sm" onClick={() => { setNotice(null); setEditingProduct(emptyProduct()) }}><Plus size={15} />{t('admin.newItem')}</button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {stock.map(product => (
              <article className="card min-w-0 space-y-2 p-4" key={product.id}>
                <p className="text-[11px] text-muted">{product.sku}</p>
                <h2 className="text-[16px]">{product.name}</h2>
                <p className="text-[12px] text-slate-body">{product.department ? `${product.department} · ` : ''}{product.category} · {product.stock} units · {product.priceLKR == null ? 'Contact for price' : `${product.priceStatus === 'draft' ? 'Draft estimate: ' : 'LKR '}${product.priceLKR.toLocaleString('en-LK')}`} · {product.published ? 'Published' : 'Hidden'}</p>
                <div className="flex gap-2">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setNotice(null); setEditingProduct(product) }}>{t('admin.edit')}</button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => deleteProduct(product)} disabled={busy} aria-label={t('admin.delete')}><Trash2 size={14} /></button>
                </div>
              </article>
            ))}
          </div>
          {!stock.length && <p className="service-empty">{t('tracker.noMatches')}</p>}
        </>}
        {panel === 'services' && (
          <section className="space-y-3">
            <div>
              <h2 className="text-lg">Service packages & bookings</h2>
              <p className="text-[12.5px] text-slate-body">Local records. Production uses the Supabase dashboard on the same tab, backed by Postgres RLS.</p>
            </div>
            <ServiceManager adapter={serviceAdapter} />
          </section>
        )}
        {panel === 'pulse' && (['repair', 'project'] as const).map(type => (
          <section key={type} className="space-y-3">
            <h2 className="text-lg">{t(type === 'repair' ? 'tracker.repairTeam' : 'tracker.softwareTeam')}</h2>
            <ServiceStats tickets={tickets.filter(ticket => ticket.kind === type && !ticket.archived)} kind={type} />
          </section>
        ))}
      </div>
      {editingTicket && (
        <TicketEditor
          ticket={editingTicket} busy={busy} error={notice?.error ? notice.text : ''}
          onClose={() => { setEditingTicket(null); setNotice(null) }} onSave={persistTicket}
        />
      )}
      {editingProduct && (
        <ProductEditor
          product={editingProduct} busy={busy}
          onClose={() => { setEditingProduct(null); setNotice(null) }} onSave={persistProduct}
          error={notice?.error ? notice.text : ''}
        />
      )}
    </div>
  )
}

function AccessKeyCard({ refCode, accessKey, onClose }: { refCode: string; accessKey: string; onClose: () => void }) {
  const { t } = useApp()
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(refCode + '\n' + accessKey)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }
  return (
    <section className="card min-w-0 space-y-2 p-4" aria-label={t('tracker.accessKey')}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[15px]">{t('tracker.accessKey')} · {refCode}</h2>
        <button type="button" className="btn btn-ghost btn-icon" aria-label={t('common.close')} onClick={onClose}><X size={15} /></button>
      </div>
      <p className="text-[13px] text-slate-body">{t('tracker.shareKey')}</p>
      <code className="block break-all rounded-lg bg-mist p-3 text-[14px]">{accessKey}</code>
      {navigator.clipboard && (
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => void copy()}>
          <Clipboard size={14} />{t(copied ? 'common.copied' : 'common.copy')}
        </button>
      )}
    </section>
  )
}

function Modal({ title, onClose, actions, children }: { title: string; onClose: () => void; actions: ReactNode; children: ReactNode }) {
  const { t } = useApp()
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])
  return (
    <dialog ref={dialog} aria-labelledby={titleId} className="service-dialog" onCancel={event => { event.preventDefault(); onClose() }}>
      <div className="service-dialog-inner">
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
          <h2 id={titleId} className="min-w-0 text-[18px]">{title}</h2>
          <button type="button" className="btn btn-ghost btn-icon shrink-0" onClick={onClose} aria-label={t('common.close')}><X size={15} /></button>
        </header>
        <div className="min-h-0 overflow-y-auto overscroll-contain p-5">{children}</div>
        <div className="flex flex-wrap gap-2 border-t border-line px-5 py-3">{actions}</div>
      </div>
    </dialog>
  )
}

function TicketEditor({ ticket, busy, error, onClose, onSave }: {
  ticket: TicketDraft
  busy: boolean
  error: string
  onClose: () => void
  onSave: (ticket: TicketDraft) => void
}) {
  const { t, lang } = useApp()
  const [draft, setDraft] = useState(ticket)
  const formId = useId()
  const isRepair = draft.kind === 'repair'
  const set = <K extends keyof TicketDraft,>(field: K, value: TicketDraft[K]) =>
    setDraft(previous => ({ ...previous, [field]: value }))
  const submit = (event: FormEvent) => { event.preventDefault(); onSave(draft) }

  return (
    <Modal
      title={ticket.id ? t('tracker.editTicket') + ' · ' + ticket.ref : t(isRepair ? 'admin.newRepair' : 'admin.newProject')}
      onClose={onClose}
      actions={<>
        <button type="button" className="btn btn-ghost flex-1" onClick={onClose}>{t('common.close')}</button>
        <button type="submit" className="btn btn-primary flex-1" form={formId} disabled={busy}><Save size={15} />{t(busy ? 'admin.saving' : 'admin.save')}</button>
      </>}
    >
      <form id={formId} onSubmit={submit} className="service-editor">
        {error && <p role="alert" className="service-notice sm:col-span-2" data-error="true"><AlertTriangle size={15} />{error}</p>}
        <label>
          <span className="label">{t('tracker.trackingId')}</span>
          <input className="field" maxLength={24} value={draft.ref} readOnly={Boolean(ticket.id)} placeholder={isRepair ? 'BT-' : 'SW-'} onChange={e => set('ref', e.target.value)} />
          {!ticket.id && <span className="text-[11px] text-muted">{t('tracker.autoId')}</span>}
        </label>
        <label>
          <span className="label">{t(isRepair ? 'tracker.deviceCategory' : 'tracker.projectCategory')}</span>
          <select className="field" value={draft.category} onChange={e => set('category', e.target.value)}>
            {Object.entries(categories[draft.kind]).map(([key, label]) => <option value={key} key={key}>{label[lang]}</option>)}
          </select>
        </label>
        <label>
          <span className="label">{t(isRepair ? 'tracker.deviceModel' : 'tracker.projectTitle')}</span>
          <input className="field" maxLength={160} required={!isRepair} value={isRepair ? draft.model : draft.title} onChange={e => set(isRepair ? 'model' : 'title', e.target.value)} />
        </label>
        <label>
          <span className="label">{t('tracker.assigned')}</span>
          <input className="field" maxLength={100} value={draft.assignee} onChange={e => set('assignee', e.target.value)} />
        </label>
        <label>
          <span className="label">{t('tracker.status')}</span>
          <select className="field" value={draft.stage} onChange={e => setDraft(previous => updateStage(previous, e.target.value))}>
            {stages[draft.kind].map(stage => <option value={stage.id} key={stage.id}>{stage[lang]}</option>)}
          </select>
        </label>
        <label>
          <span className="label">{t('tracker.progress')} (%)</span>
          <input className="field" type="number" required min={0} max={draft.stage === 'completed' ? 100 : 99} readOnly={draft.stage === 'completed'} value={draft.progress} onChange={e => set('progress', Number(e.target.value))} />
        </label>
        <label>
          <span className="label">{t('tracker.priority')}</span>
          <select className="field" value={draft.priority} onChange={e => set('priority', e.target.value as TicketDraft['priority'])}>
            {Object.entries(priorities).map(([key, label]) => <option value={key} key={key}>{label[lang]}</option>)}
          </select>
        </label>
        <label>
          <span className="label">{t(isRepair ? 'tracker.receivedOn' : 'tracker.startedOn')}</span>
          <input className="field" type="date" required value={draft.startedOn} onChange={e => set('startedOn', e.target.value)} />
        </label>
        <label>
          <span className="label">{t('tracker.estimate')}</span>
          <input className="field" type="date" min={draft.startedOn} value={draft.dueOn ?? ''} onChange={e => set('dueOn', e.target.value || null)} />
        </label>
        <label>
          <span className="label">{t('tracker.customerName')}</span>
          <input className="field" maxLength={160} value={draft.customerName} onChange={e => set('customerName', e.target.value)} />
        </label>
        <label>
          <span className="label">{t('tracker.customerPhone')}</span>
          <input className="field" type="tel" maxLength={40} value={draft.customerPhone} onChange={e => set('customerPhone', e.target.value)} />
        </label>
        <label className="sm:col-span-2">
          <span className="label">{t(isRepair ? 'tracker.issue' : 'tracker.projectDescription')}</span>
          <textarea className="field" rows={2} maxLength={2000} value={draft.issue} onChange={e => set('issue', e.target.value)} />
        </label>
        <label className="sm:col-span-2">
          <span className="label">{t('tracker.internalNotes')}</span>
          <textarea className="field" rows={2} maxLength={6000} value={draft.internalNotes} onChange={e => set('internalNotes', e.target.value)} />
        </label>
        <label className="sm:col-span-2">
          <span className="label">{t('tracker.customerUpdate')}</span>
          <textarea className="field" rows={2} maxLength={2000} value={draft.customerUpdate ?? ''} onChange={e => set('customerUpdate', e.target.value)} />
        </label>
        {'updates' in ticket && (ticket as AdminTrackingTicket).updates.length > 0 && (
          <p className="sm:col-span-2 whitespace-pre-wrap break-words text-[12px] text-slate-body">
            {t('tracker.latestUpdate')} · {(ticket as AdminTrackingTicket).updates[0].text}
          </p>
        )}
        <label className="service-checkbox">
          <input type="checkbox" checked={draft.published} onChange={e => set('published', e.target.checked)} />{t('tracker.publicBoard')}
        </label>
        {ticket.id && <>
          <label className="service-checkbox"><input type="checkbox" checked={draft.archived} onChange={e => set('archived', e.target.checked)} />{t('tracker.archiveTicket')}</label>
          <label className="service-checkbox sm:col-span-2"><input type="checkbox" checked={draft.rotateKey ?? false} onChange={e => set('rotateKey', e.target.checked)} />{t('tracker.rotateKey')}</label>
        </>}
      </form>
    </Modal>
  )
}

function SignInCard({ onSignedIn }: { onSignedIn: (email: string) => void }) {
  const { t } = useApp()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const result = await signIn(email, password)
      onSignedIn(result.email || email)
    } catch (error) {
      setError(error instanceof Error ? error.message : t('admin.signInFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="relative grid min-h-[78vh] place-items-center overflow-hidden bg-mist/50 px-4 py-12">
      <div className="pointer-events-none absolute inset-0 circuit circuit-fade opacity-70" aria-hidden="true" />
      <div className="relative w-full max-w-[400px] rounded-[24px] border border-line bg-white p-6 shadow-[0_30px_70px_-50px_rgba(19,34,31,.8)] sm:p-7">
        <span className="grid h-11 w-11 place-items-center rounded-[13px] bg-ink text-white">
          <Wrench size={19} />
        </span>
        <h1 className="mt-4 text-[20px]">{t('admin.signIn')}</h1>
        <p className="mt-1.5 text-[14px] leading-relaxed text-slate-body">{t('admin.signInBody')}</p>

        <form onSubmit={submit} className="mt-5 space-y-3">
          <div>
            <label htmlFor="admin-email" className="label">Username</label>
            <input
              id="admin-email"
              type="text"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="field text-[14px]"
              placeholder="bishop"
            />
          </div>
          <div>
            <label htmlFor="admin-password" className="label">{t('admin.password')}</label>
            <input
              id="admin-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="field text-[14px]"
              placeholder="••••••••"
            />
          </div>
          {error && <p className="rounded-lg bg-[#fdeceb] px-3 py-2 text-[12px] text-[#a63a2f]">{error}</p>}
          <button type="submit" disabled={busy} className="btn btn-primary w-full">
            {busy ? t('admin.saving') : t('admin.signInButton')}
          </button>
        </form>

      </div>
    </div>
  )
}

function ProductEditor({
  product,
  busy,
  error,
  onClose,
  onSave,
}: {
  product: Product
  busy: boolean
  error: string
  onClose: () => void
  onSave: (product: Product) => void
}) {
  const { t } = useApp()
  const [draft, setDraft] = useState<Product>(product)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const upload = async (file?: File) => {
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5_000_000) {
      setUploadError('Use a JPG, PNG or WebP image up to 5 MB.')
      return
    }
    setUploading(true); setUploadError('')
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader(); reader.onerror = () => reject(new Error('Could not read image.'))
        reader.onload = () => resolve(String(reader.result)); reader.readAsDataURL(file)
      })
      const result = await adminUploadProductImage(file.type, dataUrl.split(',')[1])
      setDraft(current => ({ ...current, image_url: result.image_url, imageAlt: current.imageAlt || current.name }))
    } catch (error) { setUploadError(error instanceof Error ? error.message : 'Upload failed.') }
    finally { setUploading(false) }
  }

  return (
    <Modal
      title={t('admin.newItem')}
      onClose={onClose}
      actions={
        <>
          <button type="button" onClick={onClose} className="btn btn-ghost flex-1">{t('common.close')}</button>
          <button type="button" disabled={busy || uploading} onClick={() => onSave(draft)} className="btn btn-primary flex-1">
            <Save size={15} />
            {busy ? t('admin.saving') : t('admin.save')}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        {error && <p role="alert" className="service-notice" data-error="true">{error}</p>}
        <div>
          <label className="label" htmlFor="p-name">Name (EN)</label>
          <input id="p-name" className="field text-[13.5px]" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="p-name-si">Name (සිංහල)</label>
          <input id="p-name-si" className="field text-[13.5px]" value={draft.name_si} onChange={(e) => setDraft({ ...draft, name_si: e.target.value })} />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="label" htmlFor="p-sku">{t('admin.sku')}</label>
            <input id="p-sku" className="field font-tabular text-[13px]" value={draft.sku} onChange={(e) => setDraft({ ...draft, sku: e.target.value.toUpperCase() })} />
          </div>
          <div>
            <label className="label" htmlFor="p-brand">{t('store.brand')}</label>
            <input id="p-brand" className="field text-[13.5px]" value={draft.brand} onChange={(e) => setDraft({ ...draft, brand: e.target.value })} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2.5 min-[420px]:grid-cols-3">
          <div>
            <label className="label" htmlFor="p-price">{t('admin.price')}</label>
            <input
              id="p-price"
              type="number"
              min={0}
              className="field font-tabular text-[13px]"
              value={draft.priceLKR ?? ''}
              onChange={(e) => setDraft({ ...draft, price: Number(e.target.value || 0), priceLKR: e.target.value === '' ? null : Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="label" htmlFor="p-stock">{t('admin.stock')}</label>
            <input
              id="p-stock"
              type="number"
              min={0}
              className="field font-tabular text-[13px]"
              value={draft.stock}
              onChange={(e) => setDraft({ ...draft, stock: Number(e.target.value) })}
            />
          </div>
          <div>
            <label className="label" htmlFor="p-cat">{t('admin.category')}</label>
            <input id="p-cat" className="field text-[13px]" value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })} />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="p-department">Department</label>
          <select id="p-department" className="field text-[13px]" value={draft.department || ''} onChange={e => setDraft({ ...draft, department: e.target.value })}>
            <option>Mobile Accessories</option><option>Computer &amp; Laptop Accessories</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="p-detail">Product details</label>
          <textarea id="p-detail" className="field text-[13px]" rows={5} maxLength={4000} value={draft.detail || ''} onChange={e => setDraft({ ...draft, detail: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="p-image-file">Product photo (JPG, PNG or WebP; max 5 MB)</label>
          <input id="p-image-file" type="file" accept="image/jpeg,image/png,image/webp" className="field text-[12px]" disabled={uploading} onChange={e => void upload(e.target.files?.[0])} />
          {uploading && <p className="mt-1 text-xs text-muted">Uploading photo…</p>}
          {uploadError && <p role="alert" className="mt-1 text-xs text-red-700">{uploadError}</p>}
          {draft.image_url && <img src={draft.image_url} alt={draft.imageAlt || draft.name} className="mt-2 h-28 w-36 rounded-lg border border-line bg-white object-contain p-1" />}
          <div className="mt-2 grid grid-cols-2 gap-2.5">
            <input aria-label="Image alt text" className="field text-[12px]" placeholder="Accessible image description" value={draft.imageAlt || ''} onChange={e => setDraft({ ...draft, imageAlt: e.target.value })} />
            <input aria-label="Image URL (optional)" className="field text-[12px]" placeholder="Or approved HTTPS image URL" value={draft.image_url || ''} onChange={e => setDraft({ ...draft, image_url: e.target.value || null })} />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="p-warranty">{t('store.warranty')}</label>
          <input id="p-warranty" className="field text-[13px]" value={draft.warranty} onChange={(e) => setDraft({ ...draft, warranty: e.target.value })} />
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[12px] text-amber-900">
          Imported values are estimates. Review the selling price before approval. Draft estimates are hidden from the public store.
          <label className="mt-2 flex items-center gap-2 font-semibold">
            <input type="checkbox" checked={draft.priceStatus === 'approved' || draft.priceStatus === 'on_request'} onChange={e => setDraft({ ...draft, priceStatus: e.target.checked ? (draft.priceLKR == null ? 'on_request' : 'approved') : 'draft' })} className="h-4 w-4 accent-[#1B5E4B]" />
            Approve price / mark contact-for-price
          </label>
        </div>
        <div className="flex flex-wrap gap-3">
          <label className="flex items-center gap-2 text-[12.5px] text-slate-body">
            <input type="checkbox" checked={draft.featured} onChange={(e) => setDraft({ ...draft, featured: e.target.checked })} className="h-4 w-4 accent-[#1B5E4B]" />
            Featured pick
          </label>
          <label className="flex items-center gap-2 text-[12.5px] text-slate-body">
            <input type="checkbox" checked={draft.published} onChange={(e) => setDraft({ ...draft, published: e.target.checked })} className="h-4 w-4 accent-[#1B5E4B]" />
            {t('admin.published')}
          </label>
        </div>

      </div>
    </Modal>
  )
}
