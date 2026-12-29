import { ArrowRight, Check, Clock3, ShieldCheck } from 'lucide-react'
import { useApp } from '../../lib/store'
import { WhatsAppIcon, waLink } from '../brand'
import { ServiceIcon } from './service-icon'
import {
  BADGE_LABEL,
  DEVICE_TYPE_LABEL,
  SERVICE_CATEGORY_META,
  serviceEnquiryMessage,
  servicePriceLabel,
  type ServicePackage,
} from '../../lib/services'

type Props = {
  service: ServicePackage
  variant?: 'page' | 'store'
  onBook?: (service: ServicePackage) => void
}

/**
 * A service package card. Deliberately card/panel based like the product cards, but
 * every purchase affordance is a booking or WhatsApp enquiry — services never ship
 * and never touch physical stock.
 */
export function ServiceCard({ service, variant = 'page', onBook }: Props) {
  const { lang } = useApp()
  const L = (en: string, si: string) => (lang === 'si' ? si : en)
  const name = lang === 'si' && service.nameSi ? service.nameSi : service.name
  const summary = lang === 'si' && service.summarySi ? service.summarySi : service.summary
  const suitable = lang === 'si' && service.suitableForSi ? service.suitableForSi : service.suitableFor
  const badge = service.badge ? BADGE_LABEL[service.badge] : null
  const isStore = variant === 'store'
  const categoryLabel = SERVICE_CATEGORY_META[service.category]?.label ?? service.category

  const book = () => {
    if (onBook) onBook(service)
  }

  return (
    <article className={`card card-hover group flex h-full flex-col overflow-hidden ${isStore ? '' : 'sm:p-1'}`}>
      <div className="relative flex items-start gap-3 border-b border-line/70 bg-mist/60 p-4">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[13px] bg-ink text-white">
          <ServiceIcon name={service.icon} size={19} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-muted">{categoryLabel}</p>
          <h3 className="mt-0.5 text-[16px] leading-[1.3] text-ink sm:text-[15px]" style={{ fontWeight: 650 }}>{name}</h3>
        </div>
        {badge && (
          <span className="absolute right-3 top-3 rounded-full bg-emerald-deep px-2 py-[3px] text-[9px] font-bold uppercase tracking-[0.06em] text-white">
            {lang === 'si' ? badge.si : badge.en}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4 pt-3.5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <p className="font-tabular text-[17px] leading-none text-ink" style={{ fontWeight: 720 }}>
            {servicePriceLabel(service)}
          </p>
          {service.priceType === 'month' && (
            <span className="pill bg-mist text-[9.5px] text-slate-body">{L('Monthly plan', 'මාසික සැලැස්ම')}</span>
          )}
        </div>
        {service.priceNote && <p className="mt-1.5 text-[10.5px] leading-relaxed text-muted">{service.priceNote}</p>}

        <p className="mt-2 text-[12.5px] leading-relaxed text-slate-body">{summary}</p>

        <details className="group/details mt-2.5 rounded-xl border border-line px-3 py-2 text-[11.5px] text-slate-body" open={!isStore && false}>
          <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-emerald-deep">
            {L(`What's included (${service.features.length})`, `ඇතුළත් දේ (${service.features.length})`)}
            <ArrowRight size={12} className="transition-transform group-open/details:rotate-90" />
          </summary>
          <ul className="mt-2 space-y-1.5">
            {service.features.map((feature) => (
              <li key={feature} className="flex gap-1.5">
                <Check size={12} className="mt-[3px] shrink-0 text-emerald" aria-hidden="true" />
                <span>{feature}</span>
              </li>
            ))}
          </ul>
          {service.description && <p className="mt-2.5 border-t border-line/70 pt-2 leading-relaxed">{service.description}</p>}
        </details>

        <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 text-[10.5px] text-muted">
          {suitable && <span className="inline-flex items-center gap-1"><Clock3 size={11} /> {L('For', 'සඳහා')}: {suitable}</span>}
          {service.warranty && <span className="inline-flex items-center gap-1"><ShieldCheck size={11} /> {service.warranty}</span>}
          {service.deviceTypes.length > 0 && (
            <span>{service.deviceTypes.map((device) => (lang === 'si' ? DEVICE_TYPE_LABEL[device]?.si : DEVICE_TYPE_LABEL[device]?.en) ?? device).join(' · ')}</span>
          )}
        </div>

        <div className="mt-auto grid grid-cols-2 gap-2 pt-3">
          <button
            type="button"
            onClick={book}
            disabled={!service.isBookable}
            className="btn btn-primary btn-sm w-full disabled:cursor-not-allowed disabled:opacity-50"
          >
            {L('Book service', 'සේවාව වෙන්කරන්න')}
          </button>
          <a
            href={waLink(serviceEnquiryMessage(service))}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-whatsapp btn-sm w-full"
          >
            <WhatsAppIcon size={14} /> {L('WhatsApp', 'WhatsApp')}
          </a>
        </div>
      </div>
    </article>
  )
}

/** Compact row used for add-on services, which are line items rather than full cards. */
export function ServiceAddonRow({ service, onBook }: Props) {
  const { lang } = useApp()
  const L = (en: string, si: string) => (lang === 'si' ? si : en)
  const name = lang === 'si' && service.nameSi ? service.nameSi : service.name
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line/70 py-3 last:border-b-0">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-mist text-emerald-deep">
        <ServiceIcon name={service.icon} size={15} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] text-ink" style={{ fontWeight: 620 }}>{name}</p>
        <p className="text-[11px] text-muted">{service.summary}</p>
      </div>
      <p className="font-tabular text-[13px] text-ink" style={{ fontWeight: 680 }}>{servicePriceLabel(service)}</p>
      <button type="button" onClick={() => onBook?.(service)} className="btn btn-quiet btn-sm">
        {L('Add to booking', 'වෙන්කිරීමට එකතු කරන්න')}
      </button>
    </li>
  )
}
