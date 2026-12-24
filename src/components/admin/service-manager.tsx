import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Archive, CalendarDays, Check, ClipboardList, Loader2, MapPin, Package, Pencil, Phone, Plus, RefreshCw, Save, Wrench, X } from 'lucide-react'
import { waLink, WhatsAppIcon } from '../brand'
import {
  BOOKING_STATUS_META,
  bookingFromRecord,
  DEVICE_TYPE_LABEL,
  serviceFromRecord,
  servicePriceLabel,
  SERVICE_CATEGORY_META,
  SERVICE_CATEGORY_ORDER,
  SERVICE_ICONS,
  type ServiceBooking,
  type ServiceBookingStatus,
  type ServiceCategory,
  type ServiceDeviceType,
  type ServicePackage,
  type ServicePriceType,
} from '../../lib/services'

export type AdminService = ServicePackage & { isPublished: boolean; isArchived: boolean }
export type AdminBooking = ServiceBooking

/** Storage the admin UI talks to: Supabase in cloud-admin, /api in the local admin. */
export type ServiceAdminAdapter = {
  listServices: () => Promise<unknown[]>
  saveService: (service: AdminService, id?: string) => Promise<unknown>
  archiveService: (id: string) => Promise<unknown>
  listBookings: () => Promise<unknown[]>
  updateBooking: (id: string, patch: { status?: ServiceBookingStatus; internalNotes?: string }) => Promise<unknown>
}

type Draft = {
  id?: string
  slug: string
  name: string
  nameSi: string
  category: ServiceCategory
  summary: string
  summarySi: string
  description: string
  priceType: ServicePriceType
  priceFrom: string
  priceTo: string
  priceNote: string
  featuresText: string
  suitableFor: string
  suitableForSi: string
  deviceTypes: ServiceDeviceType[]
  warranty: string
  badge: '' | 'most_popular' | 'best_seller'
  icon: string
  isAddon: boolean
  isFeatured: boolean
  isBookable: boolean
  isPublished: boolean
  sortOrder: string
}

const blankDraft = (): Draft => ({
  slug: '',
  name: '',
  nameSi: '',
  category: 'pc',
  summary: '',
  summarySi: '',
  description: '',
  priceType: 'range',
  priceFrom: '',
  priceTo: '',
  priceNote: '',
  featuresText: '',
  suitableFor: '',
  suitableForSi: '',
  deviceTypes: ['desktop'],
  warranty: '',
  badge: '',
  icon: 'wrench',
  isAddon: false,
  isFeatured: false,
  isBookable: true,
  isPublished: false,
  sortOrder: '0',
})

const draftFromService = (service: AdminService): Draft => ({
  id: service.id,
  slug: service.slug,
  name: service.name,
  nameSi: service.nameSi,
  category: service.category,
  summary: service.summary,
  summarySi: service.summarySi,
  description: service.description,
  priceType: service.priceType,
  priceFrom: String(service.priceFrom),
  priceTo: service.priceTo === null ? '' : String(service.priceTo),
  priceNote: service.priceNote,
  featuresText: service.features.join('\n'),
  suitableFor: service.suitableFor,
  suitableForSi: service.suitableForSi,
  deviceTypes: service.deviceTypes.length ? service.deviceTypes : ['desktop'],
  warranty: service.warranty,
  badge: (service.badge ?? '') as Draft['badge'],
  icon: service.icon,
  isAddon: service.isAddon,
  isFeatured: service.isFeatured,
  isBookable: service.isBookable,
  isPublished: service.isPublished,
  sortOrder: String(service.sortOrder),
})

const packageFromDraft = (draft: Draft): AdminService => ({
  id: draft.id ?? '',
  type: 'service',
  slug: draft.slug.trim().toLowerCase(),
  name: draft.name.trim(),
  nameSi: draft.nameSi.trim(),
  category: draft.category,
  summary: draft.summary.trim(),
  summarySi: draft.summarySi.trim(),
  description: draft.description.trim(),
  priceType: draft.priceType,
  priceFrom: Number(draft.priceFrom) || 0,
  priceTo: draft.priceType === 'fixed' || draft.priceTo === '' ? null : Number(draft.priceTo),
  priceNote: draft.priceNote.trim(),
  features: draft.featuresText.split('\n').map((line) => line.trim()).filter(Boolean),
  suitableFor: draft.suitableFor.trim(),
  suitableForSi: draft.suitableForSi.trim(),
  deviceTypes: draft.deviceTypes,
  warranty: draft.warranty.trim(),
  badge: draft.badge === '' ? null : draft.badge,
  icon: draft.icon,
  isAddon: draft.isAddon,
  isFeatured: draft.isFeatured,
  isBookable: draft.isBookable,
  sortOrder: Number(draft.sortOrder) || 0,
  isPublished: draft.isPublished,
  isArchived: false,
})

const inputClass = 'field mt-1 w-full text-[12.5px]'
const labelClass = 'text-[11px] font-semibold text-slate-body'
const dateLabel = (value: string | null) => {
  if (!value) return '—'
  const date = new Date(value.length <= 10 ? `${value}T00:00:00` : value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

export function ServiceManager({ adapter }: { adapter: ServiceAdminAdapter }) {
  const [tab, setTab] = useState<'packages' | 'bookings'>('packages')
  const [services, setServices] = useState<AdminService[]>([])
  const [bookings, setBookings] = useState<AdminBooking[]>([])
  const [draft, setDraft] = useState<Draft | null>(null)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [statusFilter, setStatusFilter] = useState<ServiceBookingStatus | 'all'>('all')
  const [notes, setNotes] = useState<Record<string, string>>({})

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [serviceRows, bookingRows] = await Promise.all([adapter.listServices(), adapter.listBookings()])
      setServices(serviceRows.map((row) => serviceFromRecord(row as Record<string, unknown>)))
      setBookings(bookingRows.map((row) => bookingFromRecord(row as Record<string, unknown>)))
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load the service centre records.')
    } finally {
      setLoading(false)
    }
  }, [adapter])

  useEffect(() => { void load() }, [load])

  const run = async (action: () => Promise<void>, message: string) => {
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await action()
      setNotice(message)
      await load()
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'The change could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (!draft) return
    if (!draft.slug.trim() || !draft.name.trim()) {
      setError('A slug and a service name are required.')
      return
    }
    const service = packageFromDraft(draft)
    await run(async () => {
      await adapter.saveService(service, draft.id)
      setDraft(null)
    }, draft.id ? 'Service updated.' : 'Service created.')
  }

  const visibleBookings = useMemo(
    () => (statusFilter === 'all' ? bookings : bookings.filter((booking) => booking.status === statusFilter)),
    [bookings, statusFilter],
  )
  const openBookings = bookings.filter((booking) => booking.status === 'pending').length

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setTab('packages')} aria-pressed={tab === 'packages'} className={'btn btn-sm ' + (tab === 'packages' ? 'btn-primary' : 'btn-ghost')}>
            <Wrench size={14} /> Service packages
          </button>
          <button type="button" onClick={() => setTab('bookings')} aria-pressed={tab === 'bookings'} className={'btn btn-sm ' + (tab === 'bookings' ? 'btn-primary' : 'btn-ghost')}>
            <ClipboardList size={14} /> Booking requests
            {openBookings > 0 && <span className="ml-1 rounded-full bg-emerald-bright px-1.5 text-[10px] font-bold text-white">{openBookings}</span>}
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void load()} disabled={loading || busy}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
          {tab === 'packages' && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => { setNotice(''); setError(''); setDraft(blankDraft()) }}>
              <Plus size={14} /> New service
            </button>
          )}
        </div>
      </div>

      {error && <p role="alert" className="rounded-xl border border-[#f2c4bf] bg-[#fdeceb] px-3 py-2 text-[12.5px] text-[#a63a2f]">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald/30 bg-mint px-3 py-2 text-[12.5px] text-emerald-deep">{notice}</p>}

      {draft && (
        <form onSubmit={save} className="card space-y-3 p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[15px]">{draft.id ? 'Edit service package' : 'New service package'}</h3>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDraft(null)}><X size={14} /> Cancel</button>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            <label>
              <span className={labelClass}>Service name</span>
              <input className={inputClass} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} required />
            </label>
            <label>
              <span className={labelClass}>Slug (URL key)</span>
              <input className={inputClass} value={draft.slug} onChange={(event) => setDraft({ ...draft, slug: event.target.value })} placeholder="pc-full-maintenance" required />
            </label>
            <label>
              <span className={labelClass}>Category</span>
              <select className={inputClass} value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value as ServiceCategory })}>
                {SERVICE_CATEGORY_ORDER.map((category) => (
                  <option key={category} value={category}>{SERVICE_CATEGORY_META[category].label}</option>
                ))}
              </select>
            </label>
            <label>
              <span className={labelClass}>Sinhala name</span>
              <input className={inputClass} value={draft.nameSi} onChange={(event) => setDraft({ ...draft, nameSi: event.target.value })} />
            </label>
            <label>
              <span className={labelClass}>Price type</span>
              <select className={inputClass} value={draft.priceType} onChange={(event) => setDraft({ ...draft, priceType: event.target.value as ServicePriceType })}>
                <option value="range">Range (from – to)</option>
                <option value="fixed">Fixed price</option>
                <option value="month">Monthly plan</option>
              </select>
            </label>
            <label>
              <span className={labelClass}>Sort order</span>
              <input type="number" className={inputClass} value={draft.sortOrder} onChange={(event) => setDraft({ ...draft, sortOrder: event.target.value })} />
            </label>
            <label>
              <span className={labelClass}>Price from (Rs.)</span>
              <input type="number" min="0" className={inputClass} value={draft.priceFrom} onChange={(event) => setDraft({ ...draft, priceFrom: event.target.value })} required />
            </label>
            <label>
              <span className={labelClass}>Price to (Rs.)</span>
              <input type="number" min="0" className={inputClass} value={draft.priceTo} onChange={(event) => setDraft({ ...draft, priceTo: event.target.value })} disabled={draft.priceType === 'fixed'} />
            </label>
            <label>
              <span className={labelClass}>Price note</span>
              <input className={inputClass} value={draft.priceNote} onChange={(event) => setDraft({ ...draft, priceNote: event.target.value })} placeholder="Parts charged separately." />
            </label>
            <label className="sm:col-span-2">
              <span className={labelClass}>Summary (shown on the card)</span>
              <input className={inputClass} value={draft.summary} onChange={(event) => setDraft({ ...draft, summary: event.target.value })} />
            </label>
            <label>
              <span className={labelClass}>Suitable for</span>
              <input className={inputClass} value={draft.suitableFor} onChange={(event) => setDraft({ ...draft, suitableFor: event.target.value })} />
            </label>
            <label className="sm:col-span-2 lg:col-span-3">
              <span className={labelClass}>Description</span>
              <textarea rows={2} className={inputClass} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} />
            </label>
            <label className="sm:col-span-2 lg:col-span-3">
              <span className={labelClass}>Included features (one per line)</span>
              <textarea rows={4} className={inputClass} value={draft.featuresText} onChange={(event) => setDraft({ ...draft, featuresText: event.target.value })} />
            </label>
            <label>
              <span className={labelClass}>Warranty</span>
              <input className={inputClass} value={draft.warranty} onChange={(event) => setDraft({ ...draft, warranty: event.target.value })} placeholder="1 month service warranty" />
            </label>
            <label>
              <span className={labelClass}>Badge</span>
              <select className={inputClass} value={draft.badge} onChange={(event) => setDraft({ ...draft, badge: event.target.value as Draft['badge'] })}>
                <option value="">No badge</option>
                <option value="most_popular">Most popular</option>
                <option value="best_seller">Best seller</option>
              </select>
            </label>
            <label>
              <span className={labelClass}>Icon</span>
              <select className={inputClass} value={draft.icon} onChange={(event) => setDraft({ ...draft, icon: event.target.value })}>
                {SERVICE_ICONS.map((icon) => <option key={icon} value={icon}>{icon}</option>)}
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] text-slate-body">
            <span className={`${labelClass} mr-1`}>Device types</span>
            {(['desktop', 'laptop', 'other'] as ServiceDeviceType[]).map((device) => (
              <label key={device} className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={draft.deviceTypes.includes(device)}
                  onChange={(event) => setDraft({
                    ...draft,
                    deviceTypes: event.target.checked
                      ? [...draft.deviceTypes, device]
                      : draft.deviceTypes.filter((value) => value !== device),
                  })}
                />
                {DEVICE_TYPE_LABEL[device].en}
              </label>
            ))}
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={draft.isPublished} onChange={(event) => setDraft({ ...draft, isPublished: event.target.checked })} /> Published on the website</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={draft.isBookable} onChange={(event) => setDraft({ ...draft, isBookable: event.target.checked })} /> Bookable</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={draft.isFeatured} onChange={(event) => setDraft({ ...draft, isFeatured: event.target.checked })} /> Featured</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={draft.isAddon} onChange={(event) => setDraft({ ...draft, isAddon: event.target.checked })} /> Show as add-on line item</label>
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} {draft.id ? 'Save changes' : 'Create service'}
            </button>
            <p className="self-center text-[11px] text-muted">Unpublished services stay hidden from the website and the booking form.</p>
          </div>
        </form>
      )}

      {tab === 'packages' && (
        <div className="space-y-2.5">
          {loading && !services.length ? (
            <div className="card p-6 text-center text-[13px] text-muted">Loading service packages…</div>
          ) : services.length === 0 ? (
            <div className="card p-6 text-center">
              <Package size={20} className="mx-auto text-muted/60" />
              <p className="mt-2 text-[13px] font-semibold">No service packages yet</p>
              <p className="mt-1 text-[12px] text-slate-body">Create one with “New service”, or apply the service-centre migration to load the approved price list.</p>
            </div>
          ) : (
            <div className="grid gap-2.5 lg:grid-cols-2">
              {services.map((service) => (
                <article key={service.id || service.slug} className="card flex flex-col gap-2 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase tracking-[0.1em] text-muted">{SERVICE_CATEGORY_META[service.category]?.label ?? service.category}</p>
                      <h3 className="text-[14px] leading-snug">{service.name}</h3>
                      <p className="font-tabular text-[12.5px] text-emerald-deep">{servicePriceLabel(service)}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className={`pill ${service.isPublished ? 'bg-mint text-emerald-deep' : 'bg-mist text-slate-body'}`}>
                        {service.isPublished ? 'Published' : 'Hidden'}
                      </span>
                      {service.isArchived && <span className="pill bg-[#fdeceb] text-[#a63a2f]">Archived</span>}
                      {service.badge && <span className="pill bg-ink text-white">{service.badge === 'most_popular' ? 'Popular' : 'Best seller'}</span>}
                    </div>
                  </div>
                  <p className="line-clamp-2 text-[11.5px] text-slate-body">{service.summary}</p>
                  <div className="mt-auto flex flex-wrap gap-2 pt-1">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setNotice(''); setError(''); setDraft(draftFromService(service)) }}>
                      <Pencil size={13} /> Edit
                    </button>
                    {!service.isArchived && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={busy}
                        onClick={() => {
                          if (!service.id) return
                          void run(async () => { await adapter.archiveService(service.id) }, 'Service archived — it is no longer shown on the website.')
                        }}
                      >
                        <Archive size={13} /> Archive
                      </button>
                    )}
                    <a href={waLink(`Hi Bishop Technologies, about the service: ${service.name}`)} target="_blank" rel="noopener noreferrer" className="btn btn-whatsapp btn-sm">
                      <WhatsAppIcon size={13} /> Share
                    </a>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'bookings' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => setStatusFilter('all')} aria-pressed={statusFilter === 'all'} className={`chip h-8 text-[11.5px] ${statusFilter === 'all' ? 'chip-active' : ''}`}>
              All · {bookings.length}
            </button>
            {(Object.keys(BOOKING_STATUS_META) as ServiceBookingStatus[]).map((status) => (
              <button key={status} type="button" onClick={() => setStatusFilter(status)} aria-pressed={statusFilter === status} className={`chip h-8 text-[11.5px] ${statusFilter === status ? 'chip-active' : ''}`}>
                {BOOKING_STATUS_META[status].label} · {bookings.filter((booking) => booking.status === status).length}
              </button>
            ))}
          </div>

          {loading && !bookings.length ? (
            <div className="card p-6 text-center text-[13px] text-muted">Loading booking requests…</div>
          ) : visibleBookings.length === 0 ? (
            <div className="card p-6 text-center">
              <CalendarDays size={20} className="mx-auto text-muted/60" />
              <p className="mt-2 text-[13px] font-semibold">No booking requests</p>
              <p className="mt-1 text-[12px] text-slate-body">Requests submitted from the Services page appear here. Nothing is confirmed automatically.</p>
            </div>
          ) : (
            visibleBookings.map((booking) => (
              <article key={booking.id} className="card space-y-2.5 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-tabular text-[13px] tracking-[0.04em] text-ink" style={{ fontWeight: 700 }}>{booking.reference}</p>
                    <h3 className="text-[14px]">{booking.serviceName}</h3>
                    <p className="text-[11.5px] text-muted">
                      {booking.quotedPrice} · {DEVICE_TYPE_LABEL[booking.deviceType]?.en ?? booking.deviceType} · {booking.visitType === 'home' ? 'Home visit' : 'Workshop drop-off'}
                    </p>
                  </div>
                  <span className={`pill ${BOOKING_STATUS_META[booking.status].tone}`}>{BOOKING_STATUS_META[booking.status].label}</span>
                </div>

                <div className="grid gap-1.5 text-[12px] text-slate-body sm:grid-cols-2">
                  <p><strong>{booking.customerName}</strong></p>
                  <p className="flex items-center gap-1.5"><Phone size={12} /> {booking.customerPhone}</p>
                  <p className="flex items-center gap-1.5"><MapPin size={12} /> {booking.customerLocation}</p>
                  <p className="flex items-center gap-1.5"><CalendarDays size={12} /> Preferred: {dateLabel(booking.preferredDate)}</p>
                  <p className="sm:col-span-2 text-[11.5px] text-muted">Requested {dateLabel(booking.createdAt)}</p>
                </div>

                {booking.problem && <p className="rounded-lg bg-mist px-2.5 py-2 text-[11.5px] leading-relaxed text-slate-body">{booking.problem}</p>}

                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-body">
                    Status
                    <select
                      className="field h-8 w-auto py-0 text-[12px]"
                      value={booking.status}
                      disabled={busy}
                      onChange={(event) => {
                        const status = event.target.value as ServiceBookingStatus
                        void run(async () => { await adapter.updateBooking(booking.id, { status }) }, `Booking ${booking.reference} marked ${BOOKING_STATUS_META[status].label.toLowerCase()}.`)
                      }}
                    >
                      {(Object.keys(BOOKING_STATUS_META) as ServiceBookingStatus[]).map((status) => (
                        <option key={status} value={status}>{BOOKING_STATUS_META[status].label}</option>
                      ))}
                    </select>
                  </label>
                  <a href={`tel:${booking.customerPhone.replace(/[^0-9+]/g, '')}`} className="btn btn-quiet btn-sm"><Phone size={13} /> Call</a>
                  <a
                    href={waLink(`Hi ${booking.customerName}, this is Bishop Technologies about your booking ${booking.reference} (${booking.serviceName}).`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-whatsapp btn-sm"
                  >
                    <WhatsAppIcon size={13} /> WhatsApp
                  </a>
                </div>

                <div className="flex flex-wrap items-end gap-2">
                  <label className="min-w-[200px] flex-1">
                    <span className={labelClass}>Internal notes (not public)</span>
                    <textarea
                      rows={2}
                      className={inputClass}
                      value={notes[booking.id] ?? booking.internalNotes}
                      onChange={(event) => setNotes({ ...notes, [booking.id]: event.target.value })}
                    />
                  </label>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={busy}
                    onClick={() => void run(async () => {
                      await adapter.updateBooking(booking.id, { internalNotes: notes[booking.id] ?? booking.internalNotes })
                    }, 'Internal notes saved.')}
                  >
                    <Check size={13} /> Save notes
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
      )}
    </div>
  )
}
