import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Check, ChevronDown } from 'lucide-react'
import { useApp } from '../lib/store'
import type { DictKey } from '../lib/i18n'
import { WhatsAppIcon, waLink } from './brand'
import { Reveal, SectionHead } from './layout'
import {
  CATEGORY_LABEL_KEYS,
  HOME_CATEGORY_LABEL_KEYS,
  STATUS_LABEL_KEYS,
  homeMatches,
  workMatches,
  type WorkFilterValue,
  type WorkItem,
} from '../data/works'

export interface WorkFilterDef {
  value: WorkFilterValue
  label: DictKey
}

function workMessageKey(item: WorkItem): DictKey {
  return item.kind === 'repair' ? 'works.whatsappRepair' : 'works.whatsappSoftware'
}

/* ------------------------------------------------------------------ */
/* Details dialog — native <dialog>, same pattern as the service cards */
/* ------------------------------------------------------------------ */

function WorkDetailsDialog({
  item,
  onClose,
}: {
  item: WorkItem | null
  onClose: () => void
}) {
  const { t } = useApp()
  const dialogRef = useRef<HTMLDialogElement | null>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (item && !dialog.open) dialog.showModal()
    if (!item && dialog.open) dialog.close()
  }, [item])

  const close = () => dialogRef.current?.close()
  const Icon = item?.icon

  return (
    <dialog
      ref={dialogRef}
      className="our-work-dialog"
      aria-labelledby="our-work-dialog-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      {item && Icon && (
        <>
          <button type="button" className="our-work-dialog-close" onClick={close} aria-label={t('common.close')}>
            <span aria-hidden="true">×</span>
          </button>
          <div
            className="our-work-dialog-preview"
            style={{ backgroundImage: `linear-gradient(135deg, ${item.gradient[0]}, ${item.gradient[1]})` }}
            role="img"
            aria-label={t(item.imageAlt)}
          >
            {item.image ? (
              <img src={item.image} alt="" loading="lazy" decoding="async" />
            ) : (
              <span className="our-work-preview-icon" aria-hidden="true">
                <Icon size={40} strokeWidth={1.4} />
              </span>
            )}
          </div>
          <div className="our-work-dialog-badges">
            <span className="our-work-cat" data-category={item.category}>
              {t(CATEGORY_LABEL_KEYS[item.category])}
            </span>
            <span className="our-work-dialog-status">{t(STATUS_LABEL_KEYS[item.status])}</span>
          </div>
          <h2 id="our-work-dialog-title" className="our-work-dialog-title">{t(item.title)}</h2>
          <p className="our-work-dialog-body">{t(item.detail)}</p>

          <h3 className="our-work-dialog-h">{t('works.included')}</h3>
          <ul className="our-work-dialog-list">
            {item.tags.map((key) => (
              <li key={key}>
                <span className="our-work-check" aria-hidden="true">
                  <Check size={10} strokeWidth={3.4} />
                </span>
                {t(key)}
              </li>
            ))}
          </ul>

          <h3 className="our-work-dialog-h">{t('software.detailsStartTitle')}</h3>
          <ol className="our-work-dialog-steps">
            <li>{t('works.step1')}</li>
            <li>{t('works.step2')}</li>
            <li>{t('works.step3')}</li>
          </ol>

          <div className="our-work-dialog-actions">
            <a
              className="btn btn-whatsapp"
              href={waLink(t(workMessageKey(item), { work: t(item.title) }))}
              target="_blank"
              rel="noopener noreferrer"
            >
              <WhatsAppIcon size={16} />
              <span>{t('software.cardWaLabel')}</span>
            </a>
            {(item.workUrl || item.demoUrl || item.url) && (
              <a className="btn btn-ghost" href={item.workUrl ?? item.demoUrl ?? item.url} target="_blank" rel="noopener noreferrer">
                {t('works.viewWork')}
                <ArrowUpRight size={15} aria-hidden="true" />
              </a>
            )}
            <button type="button" className="btn btn-ghost" onClick={close}>
              {t('common.close')}
            </button>
          </div>
        </>
      )}
    </dialog>
  )
}

/* ------------------------------------------------------------------ */
/* Card                                                                */
/* ------------------------------------------------------------------ */

function WorkCard({
  item,
  onDetails,
  variant = 'default',
}: {
  item: WorkItem
  onDetails: (item: WorkItem) => void
  /** 'home' swaps the details/WhatsApp actions for an inline Expand/Collapse */
  variant?: 'default' | 'home'
}) {
  const { t } = useApp()
  const Icon = item.icon
  const title = t(item.title)
  const [open, setOpen] = useState(false)
  const btnId = `${item.id}-expand`
  const panelId = `${item.id}-panel`
  return (
    <article id={`work-${item.id}`} className="our-work-card" data-category={item.category} data-kind={item.kind}>
      <div
        className="our-work-preview"
        style={{ backgroundImage: `linear-gradient(135deg, ${item.gradient[0]}, ${item.gradient[1]})` }}
        role="img"
        aria-label={t(item.imageAlt)}
      >
        {item.image ? (
          <img src={item.image} alt="" className="our-work-preview-img" loading="lazy" decoding="async" />
        ) : (
          <span className="our-work-preview-icon" aria-hidden="true">
            <Icon size={44} strokeWidth={1.4} />
          </span>
        )}
        <span className="our-work-cat">{t(variant === 'home' ? HOME_CATEGORY_LABEL_KEYS[item.homeCategory] : CATEGORY_LABEL_KEYS[item.category])}</span>
        <span className="our-work-status">{t(STATUS_LABEL_KEYS[item.status])}</span>
      </div>

      <div className="our-work-body">
        <h3 className="our-work-title">{title}</h3>
        <p className="our-work-summary">{t(item.body)}</p>
        <div className="our-work-tags">
          {item.tags.map((key) => (
            <span key={key} className="our-work-tag">{t(key)}</span>
          ))}
        </div>
        {variant === 'home' ? (
          <>
            <div
              id={panelId}
              role="region"
              aria-labelledby={btnId}
              className={`our-work-panel${open ? ' is-open' : ''}`}
              inert={!open}
            >
              <div className="our-work-panel-inner">
                {item.image && (
                  <img className="our-work-panel-img" src={item.image} alt={t(item.imageAlt)} loading="lazy" decoding="async" />
                )}
                <h4 className="our-work-dialog-h">{t('works.overview')}</h4>
                <p className="our-work-panel-body">{t(item.detail)}</p>
                <h4 className="our-work-dialog-h">{t('works.keyFeatures')}</h4>
                <ul className="our-work-dialog-list">
                  {item.tags.map((key) => (
                    <li key={key}>
                      <span className="our-work-check" aria-hidden="true">
                        <Check size={10} strokeWidth={3.4} />
                      </span>
                      {t(key)}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="our-work-expand-row">
              <button
                type="button"
                id={btnId}
                className="our-work-expand-btn"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => setOpen((v) => !v)}
              >
                <span>{t(open ? 'works.collapse' : 'works.expand')}</span>
                <ChevronDown size={15} className={`our-work-chevron${open ? ' is-up' : ''}`} aria-hidden="true" />
              </button>
            </div>
          </>
        ) : (
          <div className="our-work-actions">
            <>
              <button type="button" className="our-work-btn our-work-btn-primary" onClick={() => onDetails(item)} aria-haspopup="dialog">
                {t('works.viewDetails')}
              </button>
              <a
                className="our-work-btn our-work-btn-ghost"
                href={waLink(t(workMessageKey(item), { work: title }))}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${t('software.cardWaLabel')} — ${title}`}
              >
                <WhatsAppIcon size={15} />
                <span>{t('software.cardWaLabel')}</span>
              </a>
            </>
          </div>
        )}
      </div>
    </article>
  )
}

/* ------------------------------------------------------------------ */
/* Section: heading + centered filters + responsive grid               */
/* ------------------------------------------------------------------ */

export function WorkShowcase({
  id,
  eyebrowKey,
  titleKey,
  leadKey,
  items,
  filters,
  className = 'bg-white py-14 sm:py-20',
  variant = 'default',
}: {
  id?: string
  eyebrowKey?: DictKey
  titleKey: DictKey
  leadKey: DictKey
  items: WorkItem[]
  filters: WorkFilterDef[]
  className?: string
  /** 'home' = showcase-category filters + inline Expand/Collapse cards */
  variant?: 'default' | 'home'
}) {
  const { t } = useApp()
  const [filter, setFilter] = useState<WorkFilterValue>('all')
  const [detailsFor, setDetailsFor] = useState<WorkItem | null>(null)
  const matches = (item: WorkItem) => (variant === 'home' ? homeMatches(item, filter) : workMatches(item, filter))
  const visible = items.filter(matches)
  /* Home shows only filters that have matching work */
  const shownFilters =
    variant === 'home'
      ? filters.filter((f) => f.value === 'all' || items.some((item) => homeMatches(item, f.value)))
      : filters

  return (
    <section id={id} className={`our-work-section ${className}`}>
      <div className="wrap">
        <SectionHead
          eyebrow={eyebrowKey ? t(eyebrowKey) : undefined}
          title={t(titleKey)}
          lead={t(leadKey)}
        />

        <div className="our-work-filters" role="group" aria-label={t('works.filterLabel')}>
          {shownFilters.map((f) => {
            const active = f.value === filter
            return (
              <button
                key={f.value}
                type="button"
                className={`our-work-filter${active ? ' is-active' : ''}`}
                data-work-filter={f.value}
                aria-pressed={active}
                onClick={() => setFilter(f.value)}
              >
                {t(f.label)}
              </button>
            )
          })}
          <span className="sr-only" role="status" aria-live="polite">
            {t('works.showing', { n: visible.length })}
          </span>
        </div>

        <div className={`our-work-grid${variant === 'home' ? ' our-work-grid--home' : ''}`}>
          {visible.map((item, i) => (
            <Reveal key={item.id} delay={(i % 3) * 70} className="h-full">
              <WorkCard item={item} onDetails={setDetailsFor} variant={variant} />
            </Reveal>
          ))}
        </div>
      </div>

      {variant !== 'home' && <WorkDetailsDialog item={detailsFor} onClose={() => setDetailsFor(null)} />}
    </section>
  )
}
