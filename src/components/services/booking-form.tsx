import { useEffect, useId, useMemo, useState } from 'react'
import { CheckCircle2, Loader2, Phone, Send } from 'lucide-react'
import { useApp } from '../../lib/store'
import { createServiceBooking } from '../../lib/api'
import { site } from '../../lib/i18n'
import { WhatsAppIcon, waLink } from '../brand'
import {
  bookingFollowUpMessage,
  DEVICE_TYPE_LABEL,
  groupServicesByCategory,
  normalisePhone,
  servicePriceLabel,
  todayInputValue,
  validateBooking,
  type BookingRequest,
  type ServiceDeviceType,
  type ServicePackage,
} from '../../lib/services'

type Props = {
  services: ServicePackage[]
  initialSlug?: string
  onBooked?: (booking: { reference: string; request: BookingRequest }) => void
}

const EMPTY = (slug = ''): BookingRequest => ({
  serviceSlug: slug,
  customerName: '',
  customerPhone: '',
  customerLocation: '',
  deviceType: 'laptop',
  preferredDate: '',
  problem: '',
  visitType: 'workshop',
})

/**
 * Booking request form. It writes to the database through POST /api/bookings and shows the
 * pending reference the database returned. It never shows a confirmation the workshop has
 * not given: the status stays "pending" until staff confirm it.
 */
export function BookingForm({ services, initialSlug = '', onBooked }: Props) {
  const { lang } = useApp()
  const L = (en: string, si: string) => (lang === 'si' ? si : en)
  const formId = useId()
  const bookable = useMemo(() => services.filter((service) => service.isBookable && !service.isAddon), [services])
  const grouped = useMemo(() => groupServicesByCategory(bookable), [bookable])
  const [request, setRequest] = useState<BookingRequest>(() => EMPTY(initialSlug))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [result, setResult] = useState<{ reference: string; request: BookingRequest } | null>(null)

  const selected = services.find((service) => service.slug === request.serviceSlug)

  useEffect(() => {
    if (!initialSlug) return
    setRequest((current) => ({ ...current, serviceSlug: initialSlug }))
    setResult(null)
  }, [initialSlug])

  useEffect(() => {
    if (!selected) return
    setRequest((current) => ({
      ...current,
      visitType: selected.category === 'home' ? 'home' : current.visitType,
      deviceType: selected.deviceTypes.includes(current.deviceType) ? current.deviceType : (selected.deviceTypes[0] ?? 'laptop'),
    }))
  }, [selected])

  const update = <K extends keyof BookingRequest>(key: K, value: BookingRequest[K]) => {
    setRequest((current) => ({ ...current, [key]: value }))
    setErrors((current) => {
      if (!current[key as string]) return current
      const next = { ...current }
      delete next[key as string]
      return next
    })
    setSubmitError('')
  }

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (submitting) return
    const found = validateBooking(request)
    setErrors(found)
    if (Object.keys(found).length) {
      document.getElementById(`${formId}-errors`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }
    setSubmitting(true)
    setSubmitError('')
    try {
      const booking = await createServiceBooking({ ...request, customerPhone: normalisePhone(request.customerPhone) })
      const stored: BookingRequest = { ...request, customerPhone: normalisePhone(request.customerPhone) }
      setResult({ reference: booking.reference, request: stored })
      setRequest(EMPTY(initialSlug))
      onBooked?.({ reference: booking.reference, request: stored })
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : L('The booking could not be sent. Please try again.', 'වෙන්කිරීම යැවිය නොහැකි විය. නැවත උත්සාහ කරන්න.'))
    } finally {
      setSubmitting(false)
    }
  }

  const field = 'field mt-1 w-full'
  const label = 'text-[11.5px] font-semibold text-slate-body'
  const error = 'mt-1 text-[11px] font-medium text-[#a63a2f]'

  if (result) {
    return (
      <div className="card p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <CheckCircle2 size={22} className="mt-0.5 shrink-0 text-emerald" />
          <div className="min-w-0">
            <h3 className="text-[18px]">{L('Request received', 'ඉල්ලීම ලැබුණි')}</h3>
            <p className="mt-1 text-[13px] leading-relaxed text-slate-body">
              {L(
                'Your booking request is saved as pending. Our team will confirm the date, the exact price and any parts with you on WhatsApp. Nothing is confirmed until we reply.',
                'ඔබේ වෙන්කිරීම් ඉල්ලීම pending ලෙස සුරකිනු ලැබීය. දිනය, නිශ්චිත මිල සහ අවශ්‍ය කොටස් අපගේ කණ්ඩායම WhatsApp හරහා තහවුරු කරනු ඇත. අපගේ පිළිතුර ලැබෙන තෙක් තහවුරු වී නැත.',
              )}
            </p>
            <p className="mt-3 rounded-xl bg-mist px-3 py-2.5 font-tabular text-[15px] tracking-[0.06em] text-ink" style={{ fontWeight: 700 }}>
              {result.reference}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <a
                href={waLink(bookingFollowUpMessage(result.reference, services.find((service) => service.slug === result.request.serviceSlug), result.request))}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-whatsapp btn-sm"
              >
                <WhatsAppIcon size={14} /> {L('Send on WhatsApp', 'WhatsApp හරහා යවන්න')}
              </a>
              <a href={`tel:${site.hotline.number}`} className="btn btn-quiet btn-sm">
                <Phone size={14} /> {site.hotline.display}
              </a>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setResult(null)}>
                {L('Send another request', 'තවත් ඉල්ලීමක් යවන්න')}
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={submit} className="card p-5 sm:p-6" noValidate>
      <h3 className="text-[18px] sm:text-[19px]">{L('Book a service', 'සේවාවක් වෙන්කරන්න')}</h3>
      <p className="mt-1 text-[12.5px] leading-relaxed text-slate-body">
        {L(
          'Send a request and we will confirm the time and final price with you. This form does not confirm a booking by itself.',
          'ඉල්ලීමක් යවන්න — වේලාව සහ අවසාන මිල අපි තහවුරු කරමු. මෙම පෝරමයෙන් වෙන්කිරීම ස්වයංක්‍රීයව තහවුරු නොවේ.',
        )}
      </p>

      {Object.keys(errors).length > 0 && (
        <ul id={`${formId}-errors`} role="alert" className="mt-3 rounded-xl border border-[#f2c4bf] bg-[#fdeceb] px-3 py-2 text-[12px] text-[#a63a2f]">
          {Object.entries(errors).map(([key, message]) => <li key={key}>{message}</li>)}
        </ul>
      )}
      {submitError && (
        <p role="alert" className="mt-3 rounded-xl border border-[#f2c4bf] bg-[#fdeceb] px-3 py-2 text-[12px] text-[#a63a2f]">{submitError}</p>
      )}

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="sm:col-span-2">
          <span className={label}>{L('Service / package', 'සේවාව / පැකේජය')}</span>
          <select className={field} value={request.serviceSlug} onChange={(event) => update('serviceSlug', event.target.value)} required>
            <option value="">{L('Choose a service', 'සේවාවක් තෝරන්න')}</option>
            {grouped.map((group) => (
              <optgroup key={group.category} label={lang === 'si' ? group.meta.labelSi : group.meta.label}>
                {group.services.map((service) => (
                  <option key={service.slug} value={service.slug}>
                    {lang === 'si' && service.nameSi ? service.nameSi : service.name} — {servicePriceLabel(service)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          {errors.serviceSlug && <span className={error}>{errors.serviceSlug}</span>}
        </label>

        <label>
          <span className={label}>{L('Your name', 'ඔබේ නම')}</span>
          <input className={field} value={request.customerName} onChange={(event) => update('customerName', event.target.value)} autoComplete="name" required />
          {errors.customerName && <span className={error}>{errors.customerName}</span>}
        </label>

        <label>
          <span className={label}>{L('Contact number', 'දුරකථන අංකය')}</span>
          <input className={field} value={request.customerPhone} onChange={(event) => update('customerPhone', event.target.value)} inputMode="tel" autoComplete="tel" placeholder="07X XXX XXXX" required />
          {errors.customerPhone && <span className={error}>{errors.customerPhone}</span>}
        </label>

        <label>
          <span className={label}>{L('Location / town', 'ස්ථානය / නගරය')}</span>
          <input className={field} value={request.customerLocation} onChange={(event) => update('customerLocation', event.target.value)} autoComplete="address-level2" required />
          {errors.customerLocation && <span className={error}>{errors.customerLocation}</span>}
        </label>

        <label>
          <span className={label}>{L('Device type', 'උපාංග වර්ගය')}</span>
          <select className={field} value={request.deviceType} onChange={(event) => update('deviceType', event.target.value as ServiceDeviceType)}>
            {(['laptop', 'desktop', 'other'] as ServiceDeviceType[]).map((device) => (
              <option key={device} value={device}>{lang === 'si' ? DEVICE_TYPE_LABEL[device].si : DEVICE_TYPE_LABEL[device].en}</option>
            ))}
          </select>
        </label>

        <label>
          <span className={label}>{L('Preferred date', 'කැමති දිනය')}</span>
          <input type="date" min={todayInputValue()} className={field} value={request.preferredDate} onChange={(event) => update('preferredDate', event.target.value)} />
          {errors.preferredDate && <span className={error}>{errors.preferredDate}</span>}
        </label>

        <label>
          <span className={label}>{L('Visit type', 'පැමිණීමේ වර්ගය')}</span>
          <select className={field} value={request.visitType} onChange={(event) => update('visitType', event.target.value as 'workshop' | 'home')}>
            <option value="workshop">{L('Bring to workshop (Padukka)', 'වැඩපොළට ගෙනඑනවා (පාදුක්ක)')}</option>
            <option value="home">{L('Home visit', 'ගෙන්වා සේවාව')}</option>
          </select>
        </label>

        <label className="sm:col-span-2">
          <span className={label}>{L('Describe the problem', 'ගැටලුව විස්තර කරන්න')}</span>
          <textarea className={field} rows={3} value={request.problem} onChange={(event) => update('problem', event.target.value)} placeholder={L('For example: the laptop gets hot and shuts down while gaming.', 'උදා: ගේම් කරද්දී ලැප්ටොප් රත්වී නතර වෙනවා.')} />
          {errors.problem && <span className={error}>{errors.problem}</span>}
        </label>
      </div>

      {selected && (
        <p className="mt-3 rounded-xl bg-mist px-3 py-2.5 text-[11.5px] leading-relaxed text-slate-body">
          {L('Selected', 'තෝරාගත්')}: <strong>{selected.name}</strong> · {servicePriceLabel(selected)}
          {selected.priceNote ? ` · ${selected.priceNote}` : ''}
          {' '}— {L('the final price is confirmed after diagnosis.', 'අවසාන මිල නිර්ණය කරනු ලබන්නේ පරීක්ෂාවෙන් පසුවය.')}
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="submit" disabled={submitting} className="btn btn-primary">
          {submitting ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
          {submitting ? L('Sending…', 'යවමින්…') : L('Submit booking request', 'වෙන්කිරීම් ඉල්ලීම යවන්න')}
        </button>
        <a
          href={waLink(selected ? `Hi Bishop Technologies, I would like to book: ${selected.name} (${servicePriceLabel(selected)}).` : 'Hi Bishop Technologies, I would like to book a service.')}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-whatsapp"
        >
          <WhatsAppIcon size={15} /> {L('Book on WhatsApp', 'WhatsApp හරහා වෙන්කරන්න')}
        </a>
      </div>
      <p className="mt-2.5 text-[11px] leading-relaxed text-muted">
        {L(
          'Home visit charges may vary depending on distance. Your number is used only to contact you about this request.',
          'ගෙන්වා සේවා ගාස්තු දුරස්ථභාවය අනුව වෙනස් විය හැක. ඔබේ අංකය මෙම ඉල්ලීම සම්බන්ධව පමණක් භාවිත වේ.',
        )}
      </p>
    </form>
  )
}
