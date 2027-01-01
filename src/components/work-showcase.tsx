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

/** Only http(s) project URLs ever render as links. */
function siteUrl(item: WorkItem): string | undefined {
  const raw = (item.workUrl || item.demoUrl || item.url || '').trim()
  if (!raw) return undefined
  try {
    const parsed = new URL(raw)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? raw : undefined
  } catch {
    return undefined
  }
}

function siteLinkLabel(item: WorkItem, t: (key: string) => string): string {
  return item.linkLabel?.trim() || t('works.visitSite')
}

function whatsappHref(item: WorkItem, t: (key: string, vars?: Record<string, string | number>) => string): string {
  const custom = item.whatsappMessage?.trim()
  return waLink(custom || t(workMessageKey(item), { work: t(item.title) }))
}

function descriptionParagraphs(item: WorkItem): string[] | null {
  const text = item.description?.trim()
  return text ? text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean) : null
}

function CheckList({ values }: { values: string[] }) {
  return (
    <ul className="our-work-dialog-list">
      {values.map((value, i) => (
        <li key={`${value}-${i}`}>
          <span className="our-work-check" aria-hidden="true">
            <Check size={10} strokeWidth={3.4} />
          </span>
          {value}
        </li>
      ))}
    </ul>
  )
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
          {descriptionParagraphs(item) ? (
            descriptionParagraphs(item)!.map((paragraph, i) => (
              <p key={i} className="our-work-dialog-body">{paragraph}</p>
            ))
          ) : (
            <p className="our-work-dialog-body">{t(item.detail)}</p>
          )}

          <h3 className="our-work-dialog-h">{t('works.included')}</h3>
          <CheckList values={item.tags.map((key) => t(key))} />

          {!!item.highlights?.length && (
            <>
              <h3 className="our-work-dialog-h">{t('works.keyFeatures')}</h3>
              <CheckList values={item.highlights} />
            </>
          )}

          <h3 className="our-work-dialog-h">{t('software.detailsStartTitle')}</h3>
          <ol className="our-work-dialog-steps">
            <li>{t('works.step1')}</li>
            <li>{t('works.step2')}</li>
            <li>{t('works.step3')}</li>
          </ol>

          <div className="our-work-dialog-actions">
            <a
              className="btn btn-whatsapp"
              href={whatsappHref(item, t)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <WhatsAppIcon size={16} />
              <span>{t('software.cardWaLabel')}</span>
            </a>
            {siteUrl(item) && (
              <a className="btn btn-primary" href={siteUrl(item)} target="_blank" rel="noopener noreferrer">
                <span>{siteLinkLabel(item, t)}</span>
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
  badgeByHome = false,
  open = false,
  onToggleItem,
}: {
  item: WorkItem
  onDetails: (item: WorkItem) => void
  /** 'home' swaps the details/WhatsApp actions for an inline Expand/Collapse */
  variant?: 'default' | 'home'
  /** badge shows the showcase (home) category instead of the work category */
  badgeByHome?: boolean
  /** Home expand state — owned by the showcase so only one card is open */
  open?: boolean
  onToggleItem?: (id: string) => void
}) {
  const { t } = useApp()
  const Icon = item.icon
  const title = t(item.title)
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
        <span className="our-work-cat">{t(variant === 'home' || badgeByHome ? HOME_CATEGORY_LABEL_KEYS[item.homeCategory] : CATEGORY_LABEL_KEYS[item.category])}</span>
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
                {(descriptionParagraphs(item) || item.detail) && (
                  <>
                    <h4 className="our-work-dialog-h">{t('works.overview')}</h4>
                    {descriptionParagraphs(item) ? (
                      descriptionParagraphs(item)!.map((paragraph, i) => (
                        <p key={i} className="our-work-panel-body">{paragraph}</p>
                      ))
                    ) : (
                      <p className="our-work-panel-body">{t(item.detail)}</p>
                    )}
                  </>
                )}
                {!!item.highlights?.length ? (
                  <>
                    <h4 className="our-work-dialog-h">{t('works.keyFeatures')}</h4>
                    <CheckList values={item.highlights} />
                    {item.tags.length > 0 && (
                      <div className="our-work-tags">
                        {item.tags.map((key, i) => (
                          <span key={`${key}-${i}`} className="our-work-tag">{t(key)}</span>
                        ))}
                      </div>
                    )}
                  </>
                ) : item.tags.length > 0 ? (
                  <>
                    <h4 className="our-work-dialog-h">{t('works.keyFeatures')}</h4>
                    <CheckList values={item.tags.map((key) => t(key))} />
                  </>
                ) : null}
                {siteUrl(item) && (
                  <a
                    className="our-work-panel-link"
                    href={siteUrl(item)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <span>{siteLinkLabel(item, t)}</span>
                    <ArrowUpRight size={15} aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>
            <div className="our-work-expand-row">
              <button
                type="button"
                id={btnId}
                className="our-work-expand-btn"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => onToggleItem?.(item.id)}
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
                href={whatsappHref(item, t)}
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
  filterBy = 'category',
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
  /** 'homeCategory' filters/badges by project type (Our Software Work) */
  filterBy?: 'category' | 'homeCategory'
}) {
  const { t } = useApp()
  const [filter, setFilter] = useState<WorkFilterValue>('all')
  const [detailsFor, setDetailsFor] = useState<WorkItem | null>(null)
  /* Home expansion is single-open: only the clicked card (by stable id)
     shows its details; expanding another card collapses this one. */
  const [openId, setOpenId] = useState<string | null>(null)
  const byHome = variant === 'home' || filterBy === 'homeCategory'
  const matches = (item: WorkItem) => (byHome ? homeMatches(item, filter) : workMatches(item, filter))
  const visible = items.filter(matches)
  /* Showcase-category mode shows only filters that have matching work */
  const shownFilters = byHome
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
            <Reveal key={item.id} delay={(i % 3) * 70} className={variant === 'home' ? '' : 'h-full'}>
              <WorkCard
                item={item}
                onDetails={setDetailsFor}
                variant={variant}
                badgeByHome={byHome}
                open={openId === item.id}
                onToggleItem={(id) => setOpenId((prev) => (prev === id ? null : id))}
              />
            </Reveal>
          ))}
        </div>
      </div>

      {variant !== 'home' && <WorkDetailsDialog item={detailsFor} onClose={() => setDetailsFor(null)} />}
    </section>
  )
}
