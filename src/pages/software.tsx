import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react'
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
  useMotionValue,
  useMotionValueEvent,
  type MotionValue,
} from 'framer-motion'
import {
  ArrowUpRight,
  Bot,
  CalendarCheck,
  Check,
  FileText,
  Globe2,
  Heart,
  Layers,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Store,
} from 'lucide-react'
import { useApp, useLocalised } from '../lib/store'
import type { DictKey } from '../lib/i18n'
import { WhatsAppIcon, waLink } from '../components/brand'
import { site } from '../lib/i18n'
import { Reveal, SectionHead } from '../components/layout'
import { WhatsAppBand } from './home'
import { BishopAssembly, FORGE_PALETTES, TIGHT_VIEWPORT, type ForgeThemeKey } from '../components/ForgeBishopAssembly'
import ForgeHeroParticles from '../components/ForgeHeroParticles'
import { WorkShowcase } from '../components/work-showcase'
import { mergeWorks } from '../data/works'

/* ------------------------------------------------------------------
   The Digital Forge — transparent floating plexus bishop.
   One continuous sequence: hero copy on the left, the single bishop
   in the right rail (same instance throughout), nine filterable
   scrolling service cards + final contact CTA. 768px+ = two columns; phones stack with a
   compact sticky artwork above the scrolling content. One 0%→100%
   scroll-driven assembly, reverse-on-scroll-up, reduced motion =
   completed state.
------------------------------------------------------------------ */

type ServiceCategory = Exclude<ForgeThemeKey, 'all'>
/** filter state — 'all' shows every service in Business → Personal → Automation order */
type ForgeFilter = ForgeThemeKey

interface ServiceDef {
  id: string
  /** stable deep-link anchor, e.g. /software?category=business#custom-pos */
  anchor: string
  category: ServiceCategory
  icon: ComponentType<{ size?: number | string; strokeWidth?: number | string }>
  title: DictKey
  /** small accent tag under the title (POS only) */
  accentTag?: DictKey
  body: DictKey
  points: DictKey[]
  /** one-paragraph detail shown in the details dialog */
  detail: DictKey
  priceLabel: DictKey
  priceValue: DictKey
}

const CATEGORY_KEYS: Record<ServiceCategory, DictKey> = {
  business: 'software.filterBusiness',
  personal: 'software.filterPersonal',
  automation: 'software.filterAutomation',
}

const FILTERS: { value: ForgeFilter; label: DictKey }[] = [
  { value: 'all', label: 'software.filterAll' },
  { value: 'business', label: 'software.filterBusiness' },
  { value: 'personal', label: 'software.filterPersonal' },
  { value: 'automation', label: 'software.filterAutomation' },
]

/* The nine services, in Business → Personal → Automation order.
   Where copy already existed for a service it is reused as-is. */
const SERVICES: ServiceDef[] = [
  {
    id: 'pos',
    anchor: 'custom-pos',
    category: 'business',
    icon: Store,
    title: 'software.svc1Primary',
    accentTag: 'software.svcPosTag',
    body: 'software.svcPosBody',
    points: ['software.svcPosPoint1', 'software.svcPosPoint2', 'software.svcPosPoint3'],
    detail: 'software.svcPosDetail',
    priceLabel: 'software.priceLabel',
    priceValue: 'software.priceCustomQuote',
  },
  {
    id: 'websites',
    anchor: 'business-websites',
    category: 'business',
    icon: Globe2,
    title: 'software.svcWebTitle',
    body: 'software.stage2Body',
    points: ['software.svcWebPoint1', 'software.svcWebPoint2', 'software.svcWebPoint3'],
    detail: 'software.svcWebDetail',
    priceLabel: 'software.priceLabel',
    priceValue: 'software.priceCustomQuote',
  },
  {
    id: 'mobile-apps',
    anchor: 'mobile-apps',
    category: 'business',
    icon: Smartphone,
    title: 'software.svcMobileTitle',
    body: 'software.stage3Body',
    points: ['software.stage3Point1', 'software.stage3Point2', 'software.stage3Point3'],
    detail: 'software.svcMobileDetail',
    priceLabel: 'software.priceLabel',
    priceValue: 'software.priceCustomQuote',
  },
  {
    id: 'maintenance',
    anchor: 'maintenance',
    category: 'business',
    icon: ShieldCheck,
    title: 'software.svc4Primary',
    body: 'software.stage4Body',
    points: ['software.stage4Point1', 'software.stage4Point2', 'software.stage4Point3'],
    detail: 'software.svcMaintDetail',
    priceLabel: 'software.priceLabel',
    priceValue: 'software.priceCustomQuote',
  },
  {
    id: 'wedding-invitations',
    anchor: 'wedding-invitations',
    category: 'personal',
    icon: Heart,
    title: 'software.svcWeddingTitle',
    body: 'software.svcWeddingBody',
    points: ['software.svcWeddingPoint1', 'software.svcWeddingPoint2', 'software.svcWeddingPoint3'],
    detail: 'software.svcWeddingDetail',
    priceLabel: 'software.priceStartingFrom',
    priceValue: 'software.svcWeddingPrice',
  },
  {
    id: 'digital-cv',
    anchor: 'portfolios-bio-cards',
    category: 'personal',
    icon: FileText,
    title: 'software.svcCvTitle',
    body: 'software.svcCvBody',
    points: ['software.svcCvPoint1', 'software.svcCvPoint2', 'software.svcCvPoint3'],
    detail: 'software.svcCvDetail',
    priceLabel: 'software.priceStartingFrom',
    priceValue: 'software.svcCvPrice',
  },
  {
    id: 'solo-booking',
    anchor: 'solo-booking',
    category: 'personal',
    icon: CalendarCheck,
    title: 'software.svcSoloTitle',
    body: 'software.svcSoloBody',
    points: ['software.svcSoloPoint1', 'software.svcSoloPoint2', 'software.svcSoloPoint3'],
    detail: 'software.svcSoloDetail',
    priceLabel: 'software.priceStartingFrom',
    priceValue: 'software.svcSoloPrice',
  },
  {
    id: 'whatsapp-chatbots',
    anchor: 'whatsapp-chatbots',
    category: 'automation',
    icon: Bot,
    title: 'software.svcBotTitle',
    body: 'software.svcBotBody',
    points: ['software.svcBotPoint1', 'software.svcBotPoint2', 'software.svcBotPoint3'],
    detail: 'software.svcBotDetail',
    priceLabel: 'software.priceLabel',
    priceValue: 'software.priceCustomQuote',
  },
  {
    id: 'ai-workflows',
    anchor: 'ai-workflows',
    category: 'automation',
    icon: Sparkles,
    title: 'software.svcAiTitle',
    body: 'software.svcAiBody',
    points: ['software.svcAiPoint1', 'software.svcAiPoint2', 'software.svcAiPoint3'],
    detail: 'software.svcAiDetail',
    priceLabel: 'software.priceLabel',
    priceValue: 'software.priceCustomQuote',
  },
]

/* Per-card reveal window (master progress), re-derived from the *visible*
   card count after every filter change: cards reveal across the whole
   0→1 master timeline, so even a 2-card filter still reaches 100%.
   The transform ranges/timings inside StageCard are unchanged. */
function revealWindow(index: number, count: number): [number, number] {
  if (count <= 0) return [0, 0.16]
  const step = 1 / count
  const start = index === 0 ? 0 : index * step + step * 0.18
  const end = Math.min(0.98, start + step * 0.72)
  return [start, Math.max(end, start + 0.04)]
}

/* ==================================================================
   One service card (left column)
   ================================================================== */

function StageCard({
  service,
  progress,
  animated,
  reveal,
  onDetails,
  spotlight = false,
}: {
  service: ServiceDef
  progress: MotionValue<number>
  animated: boolean
  reveal: [number, number]
  onDetails: (service: ServiceDef) => void
  /** deep-link highlight — independent of the reveal animation */
  spotlight?: boolean
}) {
  const { t } = useApp()
  const Icon = service.icon
  const title = t(service.title)
  const cardRef = useRef<HTMLElement | null>(null)
  const [active, setActive] = useState(false)
  const [ra, rb] = reveal
  const cardOpacity = useTransform(progress, [ra, rb], [0, 1])
  const cardY = useTransform(progress, [ra, rb], [28, 0])

  useEffect(() => {
    const el = cardRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((e) => setActive(e.isIntersecting)),
      { rootMargin: '-38% 0px -38% 0px', threshold: 0.01 },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <motion.article
      ref={cardRef as never}
      id={service.anchor}
      data-category={service.category}
      aria-label={title}
      aria-current={active ? 'step' : undefined}
      style={animated ? { opacity: cardOpacity, y: cardY } : undefined}
      className={`forge-card${active ? ' is-active' : ''}${spotlight ? ' forge-card--spotlight' : ''}`}
    >
      <div className="forge-badge-row">
        <span className="forge-card-cat">{t(CATEGORY_KEYS[service.category])}</span>
      </div>

      <div className="flex items-center gap-3">
        <span className="forge-icon" aria-hidden="true">
          <Icon size={20} strokeWidth={1.9} />
        </span>
        <div className="min-w-0">
          <h2 className="forge-card-title">{title}</h2>
          {service.accentTag && <span className="forge-card-tag">{t(service.accentTag)}</span>}
        </div>
      </div>

      <p className="forge-card-body">{t(service.body)}</p>

      <ul className="forge-points">
        {service.points.map((key) => (
          <li key={key}>
            <span className="forge-point-mark" aria-hidden="true">
              <Check size={10} strokeWidth={3.4} />
            </span>
            {t(key)}
          </li>
        ))}
      </ul>

      <div className="forge-price-row">
        <span className="forge-price-label">{t(service.priceLabel)}</span>
        <span className="forge-price-value">{t(service.priceValue)}</span>
      </div>

      <div className="forge-actions">
        <button
          type="button"
          className="forge-btn forge-btn-details"
          onClick={() => onDetails(service)}
          aria-haspopup="dialog"
        >
          {t('software.cardDetailsCta')}
        </button>
        <a
          className="forge-btn forge-btn-whatsapp"
          href={waLink(t('software.cardMessageAsk', { svc: title }))}
          target="_blank"
          rel="noopener noreferrer"
        >
          <WhatsAppIcon size={15} />
          <span>{t('software.cardWaLabel')}</span>
        </a>
      </div>
    </motion.article>
  )
}


/* ==================================================================
   Hero — copy only; the bishop lives in the right rail for the whole
   sequence. The scroll link jumps to the POS Systems card.
   ================================================================== */

function Hero({
  bandRef,
  showBand = true,
}: {
  bandRef: React.RefObject<HTMLDivElement | null>
  /** desktop-only: hero particles anchor here (phones hide the band) */
  showBand?: boolean
}) {
  const { t } = useApp()
  return (
    <header className="forge-hero" aria-labelledby="forge-hero-title">
      <div className="forge-hero-copy">
        <h1 id="forge-hero-title" className="forge-hero-title">
          {t('software.heroHeading')}
        </h1>
        <p className="forge-hero-description">{t('software.heroDescription')}</p>
      </div>

      {/* particle band — the floating hero particles start here */}
      {showBand && <div className="forge-particle-band" ref={bandRef} aria-hidden="true" />}
    </header>
  )
}

/* ==================================================================
   Floating pill — live assembly % under the bishop
   ================================================================== */

function AssemblyPill({ progress, reduced }: { progress: MotionValue<number>; reduced: boolean }) {
  const { t } = useApp()
  /* percentage only — the strip shows no service name and no price;
     the value is kept in state (rounded) for the accessible progressbar */
  const [pct, setPct] = useState(reduced ? 100 : 0)
  useMotionValueEvent(progress, 'change', (v) => {
    const next = reduced ? 100 : Math.round(v * 100)
    setPct((prev) => (prev === next ? prev : next))
  })
  useEffect(() => {
    if (reduced) setPct(100)
  }, [reduced])
  const barWidth = useTransform(progress, (v) => `${Math.round(v * 100)}%`)
  return (
    <div
      className="forge-pill"
      role="progressbar"
      aria-label={t('software.assemblyProgressLabel')}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
    >
      <span className="forge-pill-dot" aria-hidden="true" />
      <span className="forge-pill-pct">{pct}%</span>
      <span className="forge-pill-bar" aria-hidden="true">
        <motion.span className="forge-pill-bar-fill" style={{ width: barWidth }} />
      </span>
    </div>
  )
}

/* ------------------------------------------------------------------
   Phones — normal-flow centered bishop above an expandable service list
   ------------------------------------------------------------------ */

/** Tracks the <768px breakpoint. SSR renders desktop (mobile layout swaps in on hydration). */
function useMobile(): boolean {
  const [matches, setMatches] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches,
  )
  useEffect(() => {
    const media = window.matchMedia('(max-width: 767px)')
    const handler = () => setMatches(media.matches)
    handler()
    media.addEventListener('change', handler)
    return () => media.removeEventListener('change', handler)
  }, [])
  return matches
}

function MobileStageCard({
  service,
  t,
  onDetails,
  spotlight = false,
}: {
  service: ServiceDef
  t: (key: DictKey, vars?: Record<string, string | number>) => string
  onDetails: (service: ServiceDef) => void
  /** deep-link highlight — independent of the reveal animation */
  spotlight?: boolean
}) {
  const Icon = service.icon
  const title = t(service.title)
  const href = waLink(t('software.cardMessageAsk', { svc: title }))
  return (
    <article id={service.anchor} data-forge-card data-category={service.category} className={`forge-card forge-mobile-card${spotlight ? ' forge-card--spotlight' : ''}`}>
      <div className="forge-badge-row">
        <span className="forge-card-cat">{t(CATEGORY_KEYS[service.category])}</span>
      </div>
      <span className="forge-mobile-card-icon" aria-hidden="true">
        <Icon size={20} strokeWidth={1.9} />
      </span>
      <span className="forge-card-title">{title}</span>
      {service.accentTag && <span className="forge-card-tag">{t(service.accentTag)}</span>}
      <span className="forge-card-body">{t(service.body)}</span>
      <ul className="forge-points">
        {service.points.map((key) => (
          <li key={key}>
            <span className="forge-point-mark" aria-hidden="true">
              <Check size={10} strokeWidth={3.4} />
            </span>
            {t(key)}
          </li>
        ))}
      </ul>
      <div className="forge-price-row">
        <span className="forge-price-label">{t(service.priceLabel)}</span>
        <span className="forge-price-value">{t(service.priceValue)}</span>
      </div>
      <div className="forge-actions">
        <button
          type="button"
          className="forge-btn forge-btn-details"
          onClick={() => onDetails(service)}
          aria-haspopup="dialog"
        >
          {t('software.cardDetailsCta')}
        </button>
        <a
          className="forge-btn forge-btn-whatsapp"
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${t('software.cardWaLabel')} — ${title}`}
        >
          <WhatsAppIcon size={15} />
          <span>{t('software.cardWaLabel')}</span>
        </a>
      </div>
    </article>
  )
}

/* ==================================================================
   Service details dialog — native <dialog> (Esc/backdrop close, focus
   management by the platform). Opened from each card's View Details.
   ================================================================== */

function ServiceDetailsDialog({
  service,
  onClose,
}: {
  service: ServiceDef | null
  onClose: () => void
}) {
  const { t, projects } = useApp()
  const dialogRef = useRef<HTMLDialogElement | null>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (service && !dialog.open) dialog.showModal()
    if (!service && dialog.open) dialog.close()
  }, [service])

  const close = () => dialogRef.current?.close()

  return (
    <dialog
      ref={dialogRef}
      className="forge-details-dialog"
      aria-labelledby="forge-details-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      {service && (
        <>
          <button
            type="button"
            className="forge-details-close"
            onClick={close}
            aria-label={t('common.close')}
          >
            <span aria-hidden="true">×</span>
          </button>
          <span className="forge-card-cat" data-category={service.category}>{t(CATEGORY_KEYS[service.category])}</span>
          <h2 id="forge-details-title" className="forge-details-title">{t(service.title)}</h2>
          <p className="forge-details-body">{t(service.detail)}</p>

          <h3 className="forge-details-h">{t('software.detailsIncluded')}</h3>
          <ul className="forge-details-list">
            {service.points.map((key) => (
              <li key={key}>
                <span className="forge-point-mark" aria-hidden="true">
                  <Check size={10} strokeWidth={3.4} />
                </span>
                {t(key)}
              </li>
            ))}
          </ul>

          <h3 className="forge-details-h">{t('software.detailsStartTitle')}</h3>
          <ol className="forge-details-steps">
            <li>{t('software.detailsStep1')}</li>
            <li>{t('software.detailsStep2')}</li>
            <li>{t('software.detailsStep3')}</li>
          </ol>

          <div className="forge-details-actions">
            <a
              className="btn btn-whatsapp"
              href={waLink(t('software.cardMessageAsk', { svc: t(service.title) }))}
              target="_blank"
              rel="noopener noreferrer"
            >
              <WhatsAppIcon size={16} />
              <span>{t('software.cardWaLabel')}</span>
            </a>
            {projects.length > 0 && (
              <a href="#work" className="btn btn-ghost" onClick={close}>
                {t('software.detailsSeeWork')}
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

/* ==================================================================
   Category filters — centered pill row below the hero.
   Native buttons (keyboard accessible) with aria-pressed + visible focus.
   ================================================================== */

function CategoryFilters({
  value,
  onChange,
  count,
}: {
  value: ForgeFilter
  onChange: (next: ForgeFilter) => void
  count: number
}) {
  const { t } = useApp()
  return (
    <div className="forge-filters" role="group" aria-label={t('software.filterLabel')}>
      {FILTERS.map((f) => {
        const active = f.value === value
        return (
          <button
            key={f.value}
            type="button"
            className={`forge-filter${active ? ' is-active' : ''}`}
            data-filter={f.value}
            aria-pressed={active}
            onClick={() => onChange(f.value)}
          >
            {t(f.label)}
          </button>
        )
      })}
      <span className="sr-only" role="status" aria-live="polite">
        {t('software.filterShowing', { n: count })}
      </span>
    </div>
  )
}

/* ==================================================================
   Forge grid — left cards, right sticky floating bishop
   ================================================================== */

function readSafeAreaTop(): number {
  if (typeof document === 'undefined') return 0
  const probe = document.createElement('div')
  probe.style.cssText =
    'position:absolute;left:-9999px;top:0;height:0;padding-top:env(safe-area-inset-top);visibility:hidden;'
  document.body.appendChild(probe)
  const h = probe.offsetHeight
  probe.remove()
  return h
}

function ForgeSequence({ reduced }: { reduced: boolean }) {
  const { t, route } = useApp()
  const isMobile = useMobile()
  /* Deep link: /software?category=<category>#<service anchor>. The router
     hands us the params, so direct visits, in-app navigation and
     Back/Forward all activate the same category + theme. Absent or invalid
     category falls back to All. */
  const routeCategoryRaw = route.name === 'software' ? route.category : undefined
  const routeHash = route.name === 'software' ? route.hash : undefined
  const routeCategory: ForgeFilter | undefined =
    routeCategoryRaw === 'business' || routeCategoryRaw === 'personal' || routeCategoryRaw === 'automation'
      ? routeCategoryRaw
      : undefined
  /* category filter — lives here so the sequence (and the single Bishop
     instance inside it) stays mounted across filter changes; only the
     visible card list + palette change. No intro replay. */
  const [filter, setFilter] = useState<ForgeFilter>(() => routeCategory ?? 'all')
  /* Sync when the URL's category changes while this page stays mounted
     (e.g. browser Back/Forward between deep links): valid category wins,
     absent/invalid resets to All — always matching the URL. Manual filter
     clicks never touch the URL, so this can't fight the user's selection. */
  useEffect(() => {
    setFilter(routeCategory ?? 'all')
  }, [routeCategory])
  /* Deep-link arrival: once the filtered list has rendered the target card,
     scroll it under the sticky header/rail and pulse it once. Guarded to a
     single run per deep-link navigation; unknown hashes simply never match
     and the page stays put. */
  const [spotlight, setSpotlight] = useState<string | null>(null)
  const deepLinkHandledRef = useRef<string | null>(null)
  useEffect(() => {
    if (!routeHash) return
    const key = `${routeCategoryRaw ?? ''}|${routeHash}`
    if (deepLinkHandledRef.current === key) return
    deepLinkHandledRef.current = key
    let cancelled = false
    let tries = 0
    let userScrolled = false
    let clearTimer: ReturnType<typeof setTimeout> | undefined
    let settleTimer: ReturnType<typeof setTimeout> | undefined
    const markUserScroll = () => {
      userScrolled = true
    }
    window.addEventListener('wheel', markUserScroll, { passive: true })
    window.addEventListener('touchmove', markUserScroll, { passive: true })
    window.addEventListener('keydown', markUserScroll)
    const seek = () => {
      if (cancelled) return
      const el = document.getElementById(routeHash)
      /* exact card only — it must be mounted by the ACTIVE filter (an old
         list from a previous category must never satisfy the seek) */
      if (el && el.classList.contains('forge-card') && (!routeCategory || el.dataset.category === routeCategory)) {
        const headerH = document.querySelector('[data-site-header]')?.getBoundingClientRect().height ?? 88
        let offset = headerH + 14
        if (window.matchMedia('(max-width: 767px)').matches) {
          const rail = sequenceRef.current?.querySelector<HTMLElement>('.forge-rail')
          offset = Math.max(offset, 76 + (rail?.offsetHeight ?? 118) + 10)
        }
        const scrollToCard = (target: HTMLElement, behavior: ScrollBehavior) => {
          const top = Math.max(0, target.getBoundingClientRect().top + window.scrollY - offset)
          window.scrollTo({ top, behavior })
        }
        /* Instant arrival: deep links must land deterministically on the
           exact card — a smooth scroll through this scroll-driven sequence
           can be interrupted (chunk load, layout shift, intro tween) and
           leave the visitor at the top / on the first card. Reduced-motion
           users get the same instant jump; the highlight pulse below is
           motion-safe (static ring under prefers-reduced-motion). */
        scrollToCard(el, 'instant' as ScrollBehavior)
        setSpotlight(routeHash)
        clearTimer = setTimeout(
          () => {
            if (!cancelled) setSpotlight(null)
          },
          1800,
        )
        /* Settle check: if anything moved the page after arrival (late
           layout shift) and the visitor hasn't taken over, put the exact
           card back under the sticky elements. Never fights a user scroll. */
        settleTimer = setTimeout(() => {
          if (cancelled || userScrolled) return
          const now = document.getElementById(routeHash)
          if (!now) return
          if (Math.abs(now.getBoundingClientRect().top - offset) > 140) scrollToCard(now, 'instant' as ScrollBehavior)
        }, 900)
        return
      }
      if (tries++ < 120) requestAnimationFrame(seek)
    }
    requestAnimationFrame(seek)
    return () => {
      cancelled = true
      window.removeEventListener('wheel', markUserScroll)
      window.removeEventListener('touchmove', markUserScroll)
      window.removeEventListener('keydown', markUserScroll)
      if (clearTimer) clearTimeout(clearTimer)
      if (settleTimer) clearTimeout(settleTimer)
    }
  }, [routeCategoryRaw, routeHash, reduced])
  const visibleServices = useMemo(
    () => (filter === 'all' ? SERVICES : SERVICES.filter((s) => s.category === filter)),
    [filter],
  )
  const palette = FORGE_PALETTES[filter]
  /* details dialog target — opening it never touches the Bishop or master progress */
  const [detailsFor, setDetailsFor] = useState<ServiceDef | null>(null)
  /* after a filter change the sequence height/card positions changed —
     nudge a remeasure so the scroll-progress milestones (useScroll target
     measurements + the mobile reading-area stages) reflect the new list */
  useEffect(() => {
    const raf = requestAnimationFrame(() => window.dispatchEvent(new Event('resize')))
    return () => cancelAnimationFrame(raf)
  }, [filter])
  const sequenceRef = useRef<HTMLDivElement | null>(null)
  const cardsRef = useRef<HTMLDivElement | null>(null)
  /* mobile — the target assembly progress driven by which card is in the
     reading area (set during scrolling; the rAF loop damps to it) */
  const mobileStageRef = useRef(0.2)
  const bandRef = useRef<HTMLDivElement | null>(null)
  const particleLayerRef = useRef<SVGSVGElement | null>(null)
  const particleGroupRef = useRef<SVGGElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const railRef = useRef<HTMLDivElement | null>(null)
  const clipBandRef = useRef<HTMLDivElement | null>(null)
  const headerRef = useRef<HTMLElement | null>(null)
  const safeAreaRef = useRef(0)
  const headerHRef = useRef(66)
  const railHRef = useRef(118)

  const { scrollYProgress } = useScroll({
    target: sequenceRef,
    offset: ['start start', 'end 85%'],
  })
  const master = useMotionValue(0)
  // One continuous timeline. On first load at the top, the intro plays
  // automatically (dots travel right, the base assembles, the first card
  // fades in). As soon as the visitor scrolls, the same value is driven by
  // scrolling — the bishop continues from wherever the intro left off.
  useEffect(() => {
    if (reduced) {
      master.set(1)
      return
    }
    const INTRO_END = 0.168
    const DURATION = 2600
    let cancelled = false
    let introActive = true
    let stuck = INTRO_END
    const startTime = performance.now()

    if (Math.abs(window.scrollY) > 4) {
      // Loaded mid-page: no intro — snap straight to scroll state.
      introActive = false
      stuck = INTRO_END
      master.set(stuck + (1 - stuck) * scrollYProgress.get())
    }

    const onScroll = () => {
      if (introActive) {
        introActive = false
        stuck = master.get()
      }
    }
    window.addEventListener('scroll', onScroll, { passive: true })

    let raf = 0
    let lastTime: number | null = null
    const frame = (now: number) => {
      if (cancelled) return
      if (introActive) {
        const t = Math.min(1, (now - startTime) / DURATION)
        const eased = t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t
        master.set(INTRO_END * eased)
        if (t >= 1) {
          introActive = false
          stuck = INTRO_END
        }
      } else {
        const dt = lastTime === null ? 16 : Math.min(64, now - lastTime)
        const isMobileView = window.matchMedia('(max-width: 767px)').matches
        let target: number
        if (isMobileView) {
          // Phones — advance/rewind the bishop to the card currently in the
          // reading area (set by the scroll handler below)
          target = mobileStageRef.current
        } else {
          const sp = scrollYProgress.get()
          const base = stuck
          target = base + (1 - base) * sp
        }
        const cur = master.get()
        const ratio = Math.min(1, Math.max(0, dt / 16.7))
        const factor = 1 - Math.pow(1 - 0.16, ratio)
        master.set(Math.abs(target - cur) < 0.0005 ? target : cur + (target - cur) * factor)
      }
      lastTime = now
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)

    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
    }
  }, [reduced, master, scrollYProgress])

  /* ------------------------------------------------------------------
     Phones — read the card currently entering the reading area and drive
     the master progress to its stage. The scroll handler only updates the
     target; the rAF loop damps toward it, so a stage keeps finishing even
     after the visitor stops scrolling (and rewinds on the way back up).
     ------------------------------------------------------------------ */
  useEffect(() => {
    if (!isMobile) return
    const onUpdate = () => {
      const nav = document.querySelector('.fixed.inset-x-0.bottom-0')
      const navH = nav ? nav.getBoundingClientRect().height : 62
      const navTop = window.innerHeight - navH
      const cards = Array.from(
        sequenceRef.current?.querySelectorAll<HTMLElement>('[data-forge-card]') ?? [],
      )
      let stage = 1 // the first card is in the reading area from the start
      for (let i = 1; i < cards.length; i++) {
        // a card has entered the reading area once its top edge crosses the
        // reading area's bottom edge (just above the fixed bottom navigation)
        if (cards[i].getBoundingClientRect().top <= navTop - 4) stage = i + 1
      }
      mobileStageRef.current = Math.min(1, stage / Math.max(1, visibleServices.length))
    }
    onUpdate()
    window.addEventListener('scroll', onUpdate, { passive: true })
    window.addEventListener('resize', onUpdate, { passive: true })
    return () => {
      window.removeEventListener('scroll', onUpdate)
      window.removeEventListener('resize', onUpdate)
    }
    // re-measure after every filter change: the visible card set (and its
    // positions) changed, so the reading-area stage recomputes from the DOM
    // above — with 2 cards the last one still targets 100%
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMobile, filter])

  /* Measure the real header + rail heights (never fixed rem values) and keep
     the mobile clip band glued to the lower edge of the bishop area. */
  useEffect(() => {
    const sequence = sequenceRef.current
    headerRef.current = document.querySelector('[data-site-header]')
    safeAreaRef.current = readSafeAreaTop()

    let lastHeaderH = -1

    const syncVars = () => {
      const headerH = headerRef.current?.offsetHeight ?? 0
      if (headerH !== lastHeaderH) {
        lastHeaderH = headerH
        headerHRef.current = headerH
        sequence?.style.setProperty('--header-h', `${headerH}px`)
      }
    }
    syncVars()

    const sync = () => {
      safeAreaRef.current = readSafeAreaTop()
      syncVars()
    }
    window.addEventListener('resize', sync)
    const header = headerRef.current
    let ro: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined' && header) {
      ro = new ResizeObserver(syncVars)
      ro.observe(header)
    }

    /* desktop — clip band glued to the lower edge of the bishop area */
    const rail = railRef.current
    const clipBand = clipBandRef.current
    if (rail && sequence && clipBand) {
      let lastRailH = -1
      const syncRail = () => {
        const railH = rail.offsetHeight
        if (railH !== lastRailH) {
          lastRailH = railH
          railHRef.current = railH
          sequence.style.setProperty('--rail-h', `${railH}px`)
        }
      }
      syncRail()
      if (typeof ResizeObserver !== 'undefined') {
        const ro2 = new ResizeObserver(syncRail)
        ro2.observe(rail)
        void ro2 // desktop cleanup below (rAF + observers share `ro`)
      }
    }

    return () => {
      window.removeEventListener('resize', sync)
      ro?.disconnect()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /* Scroll cue — visibility is fully independent of the Bishop's own scroll
     progress: an IntersectionObserver on the cue wrapper fades it out once
     it scrolls past, and back in on return. The wrapper keeps its layout
     footprint (opacity/visibility only), so hiding never moves content. */
  const cueRef = useRef<HTMLDivElement | null>(null)
  const [cueVisible, setCueVisible] = useState(true)
  useEffect(() => {
    const el = cueRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(
      ([entry]) => setCueVisible(entry.isIntersecting),
      { threshold: 0 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])
  const scrollToFirstCard = () => {
    const first = visibleServices[0]
    if (!first) return
    const el = document.getElementById(first.anchor)
    if (!el) return
    const headerH = document.querySelector('[data-site-header]')?.getBoundingClientRect().height ?? 88
    let offset = headerH + 14
    if (window.matchMedia('(max-width: 767px)').matches) {
      const rail = sequenceRef.current?.querySelector<HTMLElement>('.forge-rail')
      offset = Math.max(offset, 76 + (rail?.offsetHeight ?? 118) + 10)
    }
    const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY - offset)
    window.scrollTo({ top, behavior: reduced ? ('instant' as ScrollBehavior) : 'smooth' })
  }
  const scrollCue = (
    <div ref={cueRef} className={`forge-scroll-cue-wrap${cueVisible ? '' : ' is-hidden'}`}>
      <button
        type="button"
        className="forge-scroll-cue"
        onClick={scrollToFirstCard}
        disabled={!cueVisible}
        aria-label={t('software.scrollDown')}
      >
        <span className="forge-mouse" aria-hidden="true">
          <span className="forge-mouse-pill" />
        </span>
        <span className="forge-scroll-cue-label" aria-hidden="true">{t('software.scrollDown')}</span>
      </button>
    </div>
  )

  if (isMobile) {
    /* ------- phones — sticky centered Bishop above five always-expanded cards ------- */
    return (
      <div ref={sequenceRef} className="forge-sequence forge-sequence-mobile" data-forge-theme={filter} aria-label={t('software.heroServices')}>
        <Hero bandRef={bandRef} />

        <CategoryFilters value={filter} onChange={setFilter} count={visibleServices.length} />

        {scrollCue}

        {/* particle layer — hero particles ride this layer into the sticky bishop */}
        <svg ref={particleLayerRef} className="forge-particle-layer" aria-hidden="true">
          <g ref={particleGroupRef} />
        </svg>
        <ForgeHeroParticles
          containerRef={sequenceRef}
          bandRef={bandRef}
          canvasRef={canvasRef}
          layerRef={particleLayerRef}
          groupRef={particleGroupRef}
          progress={master}
          reduced={reduced}
          viewport={TIGHT_VIEWPORT}
        />

        {/* sticky artwork — fills the band, never covers card text */}
        <div className="forge-mobile-sticky">
          <div className="forge-mobile-sticky-fill">
            <BishopAssembly
              progress={master}
              ariaLabel={t('software.figureLabel')}
              canvasRef={canvasRef}
              viewport={TIGHT_VIEWPORT}
              palette={palette}
            />
          </div>
          <div className="forge-mobile-fade" aria-hidden="true" />
        </div>

        {/* services — visible always-expanded cards, one scroll */}
        <div className="forge-mobile-services">
          <h2 className="forge-mobile-services-title">{t('software.heroServices')}</h2>
          <ol className="forge-mobile-card-list">
            {visibleServices.map((service) => (
              <li key={service.id}>
                <MobileStageCard service={service} t={t} onDetails={setDetailsFor} spotlight={spotlight === service.anchor} />
              </li>
            ))}
          </ol>
        </div>

        <ServiceDetailsDialog service={detailsFor} onClose={() => setDetailsFor(null)} />
      </div>
    )
  }
  return (
    <div ref={sequenceRef} className="forge-sequence" data-forge-theme={filter} aria-label={t('software.heroServices')}>
      <Hero bandRef={bandRef} />

      <CategoryFilters value={filter} onChange={setFilter} count={visibleServices.length} />

      {scrollCue}

      {/* particle layer — hero particles ride this layer into the rail */}
      <svg ref={particleLayerRef} className="forge-particle-layer" aria-hidden="true">
        <g ref={particleGroupRef} />
      </svg>
      <ForgeHeroParticles
        containerRef={sequenceRef}
        bandRef={bandRef}
        canvasRef={canvasRef}
        layerRef={particleLayerRef}
        groupRef={particleGroupRef}
        progress={master}
        reduced={reduced}
      />

      <div className="forge-body">
        {/* left column — visible scrolling service cards + final contact CTA */}
        <div ref={cardsRef} className="forge-cards">
          {visibleServices.map((service, i) => (
            <StageCard
              key={service.id}
              service={service}
              progress={master}
              animated={!reduced}
              reveal={revealWindow(i, visibleServices.length)}
              onDetails={setDetailsFor}
              spotlight={spotlight === service.anchor}
            />
          ))}
        </div>

        {/* right rail — background-free floating bishop + live pill */}
        <div className="forge-rail" ref={railRef}>
          {/* mobile clip band — opaque paper strip masking card content at the
              lower edge of the bishop area; hidden on desktop (display:none) */}
          <div ref={clipBandRef} className="forge-clip-band" aria-hidden="true" />
          <div className="forge-rail-inner">
            <div className="forge-artwork">
              <div className="forge-ambient" aria-hidden="true" />
              <span className="forge-tick forge-tick-tl" aria-hidden="true">+</span>
              <span className="forge-tick forge-tick-tr" aria-hidden="true">+</span>
              <span className="forge-tick forge-tick-bl" aria-hidden="true">+</span>
              <span className="forge-tick forge-tick-br" aria-hidden="true">+</span>
              <BishopAssembly progress={master} ariaLabel={t('software.figureLabel')} canvasRef={canvasRef} palette={palette} />
            </div>
            <AssemblyPill progress={master} reduced={reduced} />
          </div>
        </div>
      </div>

      <ServiceDetailsDialog service={detailsFor} onClose={() => setDetailsFor(null)} />
    </div>
  )
}

/* ==================================================================
   Page
   ================================================================== */

export default function SoftwarePage() {
  const reduced = useReducedMotion()
  const { projects } = useApp()
  const softwareShowcaseWorks = mergeWorks(projects).filter((w) => w.kind === 'software')

  return (
    <div className="page-enter">
      <ForgeSequence reduced={!!reduced} />

      {/* Our Software Work — outside the sticky forge sequence and its
          measured scroll area; filters are independent of the service filters */}
      <WorkShowcase
        titleKey="works.softwareTitle"
        leadKey="works.softwareLead"
        items={softwareShowcaseWorks}
        filterBy="homeCategory"
        filters={[
          { value: 'all', label: 'software.filterAll' },
          { value: 'websites', label: 'works.catWebsites' },
          { value: 'pos', label: 'works.catPos' },
          { value: 'invitations', label: 'works.catInvitations' },
          { value: 'cv', label: 'works.catCv' },
          { value: 'automation', label: 'software.filterAutomation' },
        ]}
        className="bg-mist py-14 sm:py-20"
      />

      <TrackAndPortfolio />
    </div>
  )
}

/* ==================================================================
   Track + portfolio + CTA band (unchanged content)
   ================================================================== */

function TrackAndPortfolio() {
  const { t, projects, navigate } = useApp()
  const pick = useLocalised()
  return (
    <>
      <div className="wrap relative">
        <div className="track-banner">
          <span className="track-banner-icon" aria-hidden="true">
            <Layers size={19} strokeWidth={1.9} />
          </span>
          <div className="track-banner-copy">
            <h3>{t('software.trackBannerTitle')}</h3>
            <p>{t('software.trackBannerBody')}</p>
          </div>
          <button type="button" onClick={() => navigate('/track')} className="btn btn-ghost btn-sm">
            {t('software.trackCta')}
            <ArrowUpRight size={15} />
          </button>
        </div>
      </div>

      {/* ---------------- portfolio (kept for #work deep-link) ---------------- */}
      {projects.length > 0 && <section id="work" className="relative scroll-mt-20 overflow-hidden bg-mist py-14 sm:py-20">
        <div className="pointer-events-none absolute inset-0 circuit opacity-50" aria-hidden="true" />
        <div className="wrap relative">
          <SectionHead
            eyebrow={t('work.view')}
            title={t('software.portfolioTitle')}
            lead={t('software.portfolioLead')}
          />
          <div className="grid gap-3.5 sm:grid-cols-2">
            {projects.map((project, i) => (
              <Reveal key={project.id} delay={i * 80}>
                <article className="group flex h-full flex-col overflow-hidden rounded-[22px] border border-line bg-white transition-all duration-[420ms] hover:-translate-y-1 hover:shadow-[0_28px_56px_-38px_rgba(19,34,31,.7)]">
                  <div className={`relative h-[130px] w-full bg-gradient-to-br ${project.gradient}`}>
                    <div className="pointer-events-none absolute inset-0 circuit-light opacity-30" aria-hidden="true" />
                    <div className="absolute inset-0 bg-[radial-gradient(circle_at_22%_18%,rgba(255,255,255,.16),transparent_58%)]" />
                    <span className="absolute left-4 top-4 rounded-full bg-white/15 px-2 py-0.5 text-[9.5px] uppercase tracking-[0.14em] text-white/80 backdrop-blur-sm" style={{ fontWeight: 650 }}>
                      {project.year}
                    </span>
                    <span className="absolute right-4 top-4 grid h-8 w-8 place-items-center rounded-full bg-white/15 text-white/85 backdrop-blur-sm transition-transform duration-500 group-hover:rotate-45">
                      <ArrowUpRight size={14} />
                    </span>
                    <span className="absolute bottom-3.5 left-4 text-[15px] text-white/90" style={{ fontWeight: 650 }}>
                      {pick(project.title, project.title_si)}
                    </span>
                  </div>
                  <div className="flex flex-1 flex-col p-4 sm:p-5">
                    <p className="text-[10.5px] uppercase tracking-[0.12em] text-muted" style={{ fontWeight: 650 }}>
                      {project.client}
                    </p>
                    <p className="mt-2 flex-1 text-[14px] leading-relaxed text-slate-body sm:text-[13px]">
                      {pick(project.summary, project.summary_si)}
                    </p>
                    <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1.5">
                        {project.tags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full bg-mist px-2 py-0.5 text-[9.5px] text-slate-body"
                            style={{ fontWeight: 600 }}
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                      <span className="pill pill-mint">
                        <Check size={10} strokeWidth={3} />
                        {t('software.delivered')}
                      </span>
                    </div>
                  </div>
                </article>
              </Reveal>
            ))}
          </div>

          <Reveal>
            <div className="stack-band">
              <div>
                <p className="stack-title">{t('software.stackTitle')}</p>
                <p className="stack-body">{t('software.stackBody')}</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['React', 'TypeScript', 'Supabase', 'Cloudflare', 'Node'].map((tech) => (
                  <span
                    key={tech}
                    className="rounded-full border border-line bg-white px-2.5 py-1 text-[10.5px] text-slate-body"
                    style={{ fontWeight: 600 }}
                  >
                    {tech}
                  </span>
                ))}
              </div>
            </div>
          </Reveal>
        </div>
      </section>}

      <WhatsAppBand />
      <div className="border-t border-line bg-mist/60">
        <div className="wrap py-4 text-center text-[11.5px] text-slate-body">
          <a href={`tel:${site.hotline.number}`} className="hover:text-ink hover:underline">
            {site.hotline.display}
          </a>
          {site.email && ` · ${site.email}`}
        </div>
      </div>
    </>
  )
}
