import { TechStoreFishing } from "../components/TechStoreFishing";
import { useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Gauge,
  Globe2,
  Layers,
  MapPin,
  Search,
  MonitorSmartphone,
  ShieldCheck,
  Store,
  Wrench,
  Zap,
} from 'lucide-react'
import { useApp, useLocalised } from '../lib/store'
import { site } from '../lib/i18n'
import { fmtRelative, shortMoney } from '../lib/format'
import { Reveal, SectionHead } from '../components/layout'
import { Logo, WhatsAppIcon, waLink } from '../components/brand'
import { TrackSearch } from '../components/track-search'
import { ProductCard } from '../components/store-card'
import { PublicServiceRow } from '../components/service-board'

/* --------------------------------- hero -------------------------------- */

function Hero() {
  const { t, navigate, lang, projects } = useApp()
  return (
    <section className="relative overflow-hidden bg-white">
      <div className="pointer-events-none absolute inset-0 circuit circuit-fade opacity-[0.85]" aria-hidden="true" />
      <div
        className="pointer-events-none absolute -right-24 -top-32 h-[420px] w-[420px] rounded-full bg-[radial-gradient(circle,rgba(16,185,129,.13),transparent_62%)] blur-2xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -left-32 bottom-0 h-[340px] w-[340px] rounded-full bg-[radial-gradient(circle,rgba(27,94,75,.08),transparent_65%)] blur-2xl"
        aria-hidden="true"
      />

      <div className="wrap relative pb-10 pt-8 sm:pb-14 sm:pt-12">
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-[1.04fr_.96fr] lg:gap-10">
          {/* ---------------- left: the pitch ---------------- */}
          <div className="min-w-0">
            <div className="inline-flex animate-[fade-up_.6s_cubic-bezier(.22,1,.36,1)_both] items-center gap-2 rounded-full border border-line bg-white/90 px-3 py-1.5 shadow-[0_6px_20px_-16px_rgba(19,34,31,.6)]">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-bright" aria-hidden="true" />
              <span className="text-[11px] text-slate-body" style={{ fontWeight: 600 }}>{t('hero.badge')}</span>
            </div>

            <h1
              className={`mt-3.5 ${lang === 'si'
                  ? 'text-[26px] leading-[1.5] sm:text-[36px] lg:text-[40px]'
                  : 'text-[30px] leading-[1.07] sm:text-[42px] sm:leading-[1.05] lg:text-[46px] lg:leading-[1.04]'
                }`}
            >
              <span className="block animate-[fade-up_.7s_cubic-bezier(.22,1,.36,1)_both]">{t('hero.title1')}</span>
              <span
                className="block animate-[fade-up_.7s_cubic-bezier(.22,1,.36,1)_both] bg-[linear-gradient(100deg,#13221F_10%,#1B5E4B_58%,#10B981_96%)] bg-clip-text text-transparent"
                style={{ animationDelay: '120ms' }}
              >
                {t('hero.title2')}
              </span>
            </h1>

            <p
              className={`mt-3.5 max-w-[480px] animate-[fade-up_.7s_cubic-bezier(.22,1,.36,1)_both] text-slate-body ${lang === 'si' ? 'text-[15.5px] leading-[1.8] sm:text-[15.5px]' : 'text-[15.5px] leading-[1.6] sm:text-[15px]'
                }`}
              style={{ animationDelay: '180ms' }}
            >
              {t('hero.lead')}
            </p>

            <div
              className="mt-6 flex animate-[fade-up_.7s_cubic-bezier(.22,1,.36,1)_both] flex-col gap-2.5 sm:flex-row sm:items-center"
              style={{ animationDelay: '250ms' }}
            >
              <button type="button" onClick={() => (projects.length ? navigate('/software', { hash: 'work' }) : navigate('/store'))} className="btn btn-primary group">
                {projects.length ? t('hero.workCta') : t('hero.storeCta')}
                <ArrowRight size={16} className="transition-transform duration-300 group-hover:translate-x-0.5" />
              </button>
              <a href={waLink(t('cta.message'))} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
                <WhatsAppIcon size={16} />
                {t('hero.ctaSecondary')}
              </a>
            </div>

            <div
              className="mt-4 flex animate-[fade-up_.7s_cubic-bezier(.22,1,.36,1)_both] flex-wrap items-center gap-x-4 gap-y-2"
              style={{ animationDelay: '330ms' }}
            >
              {[t('hero.trust1'), t('hero.trust2')].map((item) => (
                <span key={item} className="inline-flex items-center gap-1.5 text-[11.5px] text-slate-body" style={{ fontWeight: 550 }}>
                  <span className="grid h-4 w-4 place-items-center rounded-full bg-mint text-emerald-deep">
                    <Check size={10} strokeWidth={3.4} />
                  </span>
                  {item}
                </span>
              ))}
            </div>
          </div>

          {/* ---------------- right: the two crafts, side by side ---------------- */}
          <div
            className="relative min-w-0 animate-[fade-up_.85s_cubic-bezier(.22,1,.36,1)_both]"
            style={{ animationDelay: '200ms' }}
          >
            <HeroArt />
          </div>
        </div>

      </div>
    </section>
  )
}

/* the two uploaded renders: repair on the left, software on the right */
function HeroArt() {
  const { t, navigate } = useApp()
  const cards = [
    { key: 'repair', to: '/repair', img: '/hero/repair.webp', labelKey: 'hero.artRepair' },
    { key: 'software', to: '/software', img: '/hero/software.webp', labelKey: 'hero.artSoftware' },
  ] as const

  return (
    <div className="relative mx-auto w-full max-w-[460px] sm:max-w-[520px] lg:max-w-none">
      {/* soft cloud glow behind the pair */}
      <div
        className="pointer-events-none absolute inset-x-4 top-8 bottom-10 rounded-[999px] bg-[radial-gradient(ellipse_at_50%_60%,rgba(16,185,129,.16),rgba(27,94,75,.06)_48%,transparent_72%)] blur-2xl"
        aria-hidden="true"
      />

      <div className="relative grid grid-cols-2 items-stretch gap-2.5 sm:gap-4">
        {cards.map((card) => {
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => navigate(card.to)}
              className="group relative flex flex-col rounded-[18px] text-left outline-none transition-transform duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1.5 focus-visible:ring-2 focus-visible:ring-emerald/50 focus-visible:ring-offset-2 active:scale-[0.98] sm:rounded-[22px]"
              aria-label={t(card.labelKey)}
            >
              <img
                src={card.img}
                alt=""
                width={700}
                height={700}
                loading="eager"
                decoding="async"
                className="h-auto w-full drop-shadow-[0_14px_22px_rgba(19,34,31,.14)] transition-transform duration-[520ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.05]"
              />

              <span className="btn btn-primary mt-1.5 w-full gap-1.5 px-2 sm:mt-2 sm:gap-2 sm:px-3">
                <span
                  className="min-w-0 text-balance text-[12.5px] leading-[1.25] sm:text-[13.5px]"
                  style={{ fontWeight: 620, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}
                >
                  {t(card.labelKey)}
                </span>
                <span className="arrow-nudge grid shrink-0 place-items-center">
                  <ArrowRight size={16} />
                </span>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function HeroPanel() {
  const { t, pulse, products, jobs, lang, navigate, live, demo, error } = useApp()
  const featured = useMemo(() => products.filter((p) => p.featured).slice(0, 2), [products])
  const active = useMemo(
    () => jobs.filter(job => job.stage !== 'completed').slice(0, 2),
    [jobs],
  )

  return (
    <div className="relative mx-auto w-full max-w-[430px] lg:ml-auto">
      <div className="absolute -inset-3 rounded-[32px] bg-[linear-gradient(140deg,rgba(19,34,31,.06),rgba(16,185,129,.09))] blur-xl" aria-hidden="true" />
      <div className="relative overflow-hidden rounded-[26px] border border-line bg-white shadow-[0_30px_70px_-40px_rgba(19,34,31,.65)]">
        {/* pulse header */}
        <div className="relative overflow-hidden gradient-ink px-5 pb-5 pt-5 text-white">
          <div className="pointer-events-none absolute inset-0 circuit-light opacity-25" aria-hidden="true" />
          <div className="relative flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-[10.5px] uppercase tracking-[0.16em] text-white/60" style={{ fontWeight: 650 }}>
              {live && <><span className="dot-live" />{t('common.live')}</>}
              {demo && t('tracker.demo')}
            </span>
            <Logo size={26} showWordmark={false} />
          </div>
          <p className="relative mt-3 text-[13px] text-white/70">{t('pulse.title')}</p>

          <div className="relative mt-4 grid grid-cols-3 gap-2">
            <PulseStat value={pulse.repairsOpen} label={t('pulse.repairs')} />
            <PulseStat value={pulse.buildsOpen} label={t('pulse.builds')} />
            <PulseStat value={pulse.doneThisWeek} label={t('pulse.doneWeek')} />
          </div>
          <p className="relative mt-3 flex items-center gap-1.5 text-[10px] text-white/40">
            <Zap size={10} />
            {t('pulse.updated')}
            {pulse.updatedAt ? ` · ${fmtRelative(pulse.updatedAt, lang)}` : ''}
          </p>
        </div>

        {/* live queue preview */}
        <div className="px-4 pb-4 pt-4">
          <div className="mb-2.5 flex items-center justify-between">
            <p className="text-[10.5px] uppercase tracking-[0.13em] text-muted" style={{ fontWeight: 650 }}>
              {t('track.queueTitle')}
            </p>
            <button
              type="button"
              onClick={() => navigate('/track')}
              className="inline-flex items-center gap-0.5 text-[11px] text-emerald-deep"
              style={{ fontWeight: 620 }}
            >
              {t('common.viewAll')}
              <ChevronRight size={12} />
            </button>
          </div>
          <div className="space-y-2">
            {active.length === 0 && <p className="rounded-xl bg-mist px-3 py-3 text-[12px] text-muted">{t(error ? 'tracker.connectionError' : 'tracker.noServices')}</p>}
            {active.map((job) => (
              <PublicServiceRow key={job.ref} ticket={job} onOpen={() => navigate({ name: 'track', ref: job.ref })} />
            ))}
          </div>
        </div>

        {featured[0] && (
          <div className="flex items-center gap-3 border-t border-line/80 bg-mist/60 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="text-[9.5px] uppercase tracking-[0.14em] text-muted" style={{ fontWeight: 650 }}>
                {t('picks.title')}
              </p>
              <p className="mt-0.5 truncate text-[12.5px] text-ink" style={{ fontWeight: 600 }}>
                {lang === 'si' ? featured[0].name_si || featured[0].name : featured[0].name}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/store')}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[11.5px] text-ink shadow-sm"
              style={{ fontWeight: 620 }}
            >
              Rs {shortMoney(featured[0].price)}
              <ArrowUpRight size={12} />
            </button>
          </div>
        )}
      </div>

      {/* floating badges */}
      <div
        className="absolute -left-3 top-[38%] hidden animate-[float_6s_ease-in-out_infinite] items-center gap-1.5 rounded-full border border-line bg-white/95 px-3 py-1.5 shadow-[0_14px_30px_-20px_rgba(19,34,31,.6)] backdrop-blur sm:flex"
        aria-hidden="true"
      >
        <ShieldCheck size={13} className="text-emerald-deep" />
        <span className="text-[10.5px] text-ink" style={{ fontWeight: 620 }}>{t('software.homeBadge')}</span>
      </div>
    </div>
  )
}

function PulseStat({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-xl bg-white/[0.07] px-2 py-2.5 text-center backdrop-blur-sm">
      <p className="font-tabular text-[22px] leading-none text-white" style={{ fontWeight: 700 }}>
        {String(value).padStart(2, '0')}
      </p>
      <p className="mt-1.5 text-[9px] leading-tight text-white/50">{label}</p>
    </div>
  )
}

function TrackingBand() {
  const { t, demo, jobs, navigate } = useApp()
  const samples = jobs.filter(job => job.demo).slice(0, 3)
  return (
    <section className="relative border-y border-line bg-mist/70">
      <div className="pointer-events-none absolute inset-0 circuit opacity-50" aria-hidden="true" />
      <div className="wrap relative py-4 sm:py-5">
        <div className="mx-auto max-w-[760px]">
          <div className="flex items-center justify-center gap-2">
            <span className="grid h-5 w-5 place-items-center rounded-full bg-ink text-white">
              <Search size={11} strokeWidth={2.8} />
            </span>
            <p className="text-[13px] text-ink sm:text-[13.5px]" style={{ fontWeight: 650 }}>
              {t('trackBand.title')}
            </p>
          </div>
          <p className="mx-auto mt-1 max-w-[560px] text-center text-[11px] leading-relaxed text-slate-body sm:text-[11.5px]">
            {t('trackBand.hint')}
          </p>
          <div className="mt-2.5">
            <TrackSearch variant="hero" />
          </div>
          {demo && samples.length > 0 && <div className="mt-2 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1">
            <span className="text-[10.5px] text-muted">{t('tracker.demo')}</span>
            {samples.map(({ ref }) => (
              <button
                key={ref}
                type="button"
                onClick={() => navigate({ name: 'track', ref })}
                className="rounded-full border border-line bg-white px-2.5 py-1 font-tabular text-[10.5px] text-emerald-deep transition hover:border-emerald/40 hover:bg-white"
                style={{ fontWeight: 650 }}
              >
                {ref}
              </button>
            ))}
          </div>}
        </div>
      </div>
    </section>
  )
}

/* ------------------------ the store, as one big door ------------------------ */

function StoreBanner() {
  const { t, navigate, products } = useApp()
  // "Now in stock" is only true once there are published products.
  if (!products.length) return null
  return (
    <section className="bg-white py-6 sm:py-12">
      <div className="wrap">
        <button
          type="button"
          onClick={() => navigate('/store')}
          className="group relative block w-full overflow-hidden rounded-[24px] border border-line bg-[linear-gradient(150deg,#F7FAF9_0%,#FFFFFF_46%,#EEF8F3_100%)] text-left shadow-[0_20px_50px_-40px_rgba(19,34,31,.7)] transition-all duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:border-emerald/35 hover:shadow-[0_34px_70px_-42px_rgba(19,34,31,.55)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald/50 focus-visible:ring-offset-2 active:translate-y-0 active:scale-[0.995] sm:rounded-[30px]"
        >
          <span className="pointer-events-none absolute inset-0 circuit opacity-40" aria-hidden="true" />
          <span
            className="pointer-events-none absolute -right-10 top-1/2 hidden h-[280px] w-[280px] -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(16,185,129,.15),transparent_65%)] blur-2xl sm:block"
            aria-hidden="true"
          />

          <span className="relative flex flex-col items-center px-4 pb-4 pt-3 sm:flex-row sm:gap-7 sm:px-9 sm:py-8 lg:gap-10">
            <TechStoreFishing className="-mb-1 h-auto w-[112px] shrink-0 drop-shadow-[0_16px_26px_rgba(19,34,31,.16)] transition-transform duration-[520ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04] sm:mb-0 sm:w-[200px] lg:w-[240px]" />

            <span className="min-w-0 flex-1 text-center sm:text-left">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#cbe8db] bg-white px-2.5 py-1 text-[9.5px] uppercase tracking-[0.14em] text-emerald-deep" style={{ fontWeight: 700 }}>
                {t('storeBanner.eyebrow')}
              </span>
              <span className="mt-1 block text-[19px] leading-[1.18] text-ink sm:mt-2 sm:text-[26px] lg:text-[29px]">
                {t('storeBanner.title')}
              </span>
              <span className="mt-1.5 block max-w-[420px] text-[12.5px] leading-relaxed text-slate-body sm:text-[13.5px]">
                {t('storeBanner.body')}
              </span>

              <span className="mt-3 flex flex-col items-stretch gap-2 sm:mt-4 sm:flex-row sm:items-center">
                <span className="btn btn-primary w-full gap-1.5 sm:w-auto" aria-hidden="true">
                  {t('storeBanner.cta')}
                  <ArrowRight size={16} className="store-banner-arrow" />
                </span>
                <span className="hidden items-center gap-3 sm:flex">
                  {[t('storeBanner.trust1'), t('storeBanner.trust2')].map((item) => (
                    <span key={item} className="inline-flex items-center gap-1.5 text-[11px] text-slate-body" style={{ fontWeight: 550 }}>
                      <span className="grid h-3.5 w-3.5 place-items-center rounded-full bg-mint text-emerald-deep">
                        <Check size={9} strokeWidth={3.6} />
                      </span>
                      {item}
                    </span>
                  ))}
                </span>
              </span>
            </span>
          </span>

        </button>
      </div>
    </section>
  )
}

/* ------------------------------ why us -------------------------------- */

function Why() {
  const { t, lang } = useApp()
  const items = [
    { icon: Gauge, title: t('home.why1Title'), body: t('home.why1Body') },
    { icon: Zap, title: t('home.why2Title'), body: t('home.why2Body') },
    { icon: Layers, title: t('home.why3Title'), body: t('home.why3Body') },
    { icon: ShieldCheck, title: t('home.why4Title'), body: t('home.why4Body') },
  ]
  return (
    <section className="relative overflow-hidden bg-mist py-14 sm:py-20">
      <div className="pointer-events-none absolute inset-0 circuit opacity-[0.55]" aria-hidden="true" />
      <div className="wrap relative">
        <SectionHead eyebrow={t('home.whyEyebrow')} title={t('home.whyTitle')} />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((item, i) => (
            <Reveal key={item.title} delay={i * 80}>
              <div className="h-full rounded-[20px] border border-line bg-white p-5 transition-all duration-500 hover:-translate-y-1 hover:shadow-[0_22px_46px_-32px_rgba(19,34,31,.6)]">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-mint text-emerald-deep">
                  <item.icon size={17} strokeWidth={2} />
                </span>
                <h3 className="mt-3.5 text-[16px] leading-snug sm:text-[14.5px]">{item.title}</h3>
                <p className="mt-1.5 text-[14px] leading-relaxed text-slate-body sm:text-[12.5px]">{item.body}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}

/* --------------------------- featured picks ---------------------------- */

function FeaturedPicks() {
  const { t, lang, products, navigate } = useApp()
  const rail = useRef<HTMLDivElement>(null)
  const picks = useMemo(() => [...products].sort((a, b) => Number(b.featured) - Number(a.featured)).slice(0, 8), [products])

  const scrollBy = (dir: 1 | -1) => {
    const el = rail.current
    if (!el) return
    el.scrollBy({ left: dir * Math.min(el.clientWidth * 0.8, 340), behavior: 'smooth' })
  }

  if (!picks.length) return null

  return (
    <section className="bg-mist/60 py-14 sm:py-16">
      <div className="wrap">
        <SectionHead
          eyebrow={t('nav.store')}
          title={t('picks.title')}
          lead={t('picks.lead')}
          action={
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => scrollBy(-1)} className="btn btn-ghost btn-icon hidden sm:grid" aria-label={lang === 'si' ? 'පෙර' : 'Previous'}>
                <ChevronLeft size={17} />
              </button>
              <button type="button" onClick={() => scrollBy(1)} className="btn btn-ghost btn-icon hidden sm:grid" aria-label={lang === 'si' ? 'මීළඟ' : 'Next'}>
                <ChevronRight size={17} />
              </button>
              <button type="button" onClick={() => navigate('/store')} className="btn btn-quiet btn-sm">
                {t('common.viewAll')}
                <ArrowRight size={13} />
              </button>
            </div>
          }
        />
      </div>
      <div
        ref={rail}
        className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-[18px] pb-3 no-scrollbar sm:px-8"
        style={{ scrollPaddingInline: 18 }}
      >
        {picks.map((product) => (
          <div key={product.id} className="w-[172px] shrink-0 snap-start sm:w-[214px]">
            <ProductCard product={product} />
          </div>
        ))}
        <div className="w-2 shrink-0" aria-hidden="true" />
      </div>
    </section>
  )
}

/* --------------------------- software preview -------------------------- */

function SoftwarePreview() {
  const { t, projects, navigate } = useApp()
  const pick = useLocalised()
  const shown = projects.slice(0, 3)

  if (!shown.length) return null

  return (
    <section className="bg-white py-14 sm:py-20">
      <div className="wrap">
        <SectionHead
          eyebrow={t('nav.software')}
          title={t('work.title')}
          lead={t('work.lead')}
          action={
            <button type="button" onClick={() => navigate('/software')} className="btn btn-quiet btn-sm">
              {t('work.view')}
              <ArrowRight size={13} />
            </button>
          }
        />
        <div className="grid gap-3.5 sm:grid-cols-3">
          {shown.map((project, i) => (
            <Reveal key={project.id} delay={i * 90}>
              <button
                type="button"
                onClick={() => navigate('/software')}
                className="group flex h-full w-full flex-col overflow-hidden rounded-[20px] border border-line bg-white text-left transition-all duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:shadow-[0_26px_54px_-36px_rgba(19,34,31,.7)]"
              >
                <div className={`relative h-[112px] w-full bg-gradient-to-br ${project.gradient}`}>
                  <div className="pointer-events-none absolute inset-0 circuit-light opacity-30" aria-hidden="true" />
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_25%_15%,rgba(255,255,255,.14),transparent_60%)]" />
                  <span className="absolute bottom-3 left-4 text-[10px] uppercase tracking-[0.18em] text-white/55" style={{ fontWeight: 650 }}>
                    {project.year}
                  </span>
                  <span className="absolute right-3 top-3 grid h-7 w-7 place-items-center rounded-full bg-white/15 text-white/85 backdrop-blur-sm transition-transform duration-500 group-hover:rotate-45">
                    <ArrowUpRight size={13} />
                  </span>
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <h3 className="line-clamp-1 text-[16px] sm:text-[14.5px]" style={{ fontWeight: 620 }}>{pick(project.title, project.title_si)}</h3>
                  <p className="mt-0.5 text-[10.5px] text-muted">{project.client}</p>
                  <p className="mt-2 line-clamp-2 text-[14px] leading-relaxed text-slate-body sm:text-[12.5px]">
                    {pick(project.summary, project.summary_si)}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {project.tags.slice(0, 3).map((tag) => (
                      <span key={tag} className="rounded-full bg-mist px-2 py-0.5 text-[9.5px] text-slate-body" style={{ fontWeight: 600 }}>
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </button>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ------------------------------- CTA band ------------------------------ */

export function WhatsAppBand() {
  const { t } = useApp()
  return (
    <section className="px-[18px] pb-14 sm:px-8 sm:pb-20">
      <div className="wrap !px-0">
        <Reveal>
          <div className="relative overflow-hidden rounded-[26px] gradient-ink px-6 py-9 text-white sm:px-10 sm:py-12">
            <div className="pointer-events-none absolute inset-0 circuit-light opacity-[0.35]" aria-hidden="true" />
            <div
              className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-[radial-gradient(circle,rgba(16,185,129,.3),transparent_65%)] blur-2xl"
              aria-hidden="true"
            />
            <div className="relative grid grid-cols-[minmax(0,1fr)] items-center gap-6 sm:grid-cols-[1.5fr_auto]">
              <div>
                <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[10.5px] text-white/70" style={{ fontWeight: 620 }}>
                  <WhatsAppIcon size={12} />
                  WhatsApp
                </span>
                <h2 className="mt-3.5 max-w-[440px] text-[24px] leading-[1.12] sm:text-[32px]">{t('cta.title')}</h2>
                <p className="mt-2.5 max-w-[460px] text-[13px] leading-relaxed text-white/60 sm:text-[14px]">{t('cta.body')}</p>
              </div>
              <div className="flex flex-col gap-2.5">
                <a href={waLink(t('cta.message'))} target="_blank" rel="noopener noreferrer" className="btn btn-whatsapp btn-lg whitespace-normal text-center">
                  <WhatsAppIcon size={18} className="shrink-0" />
                  {t('cta.button')}
                </a>
                <a href={`tel:${site.hotline.number}`} className="btn btn-lg border-white/15 bg-white/[0.07] text-white hover:bg-white/[0.12]">
                  {site.hotline.display}
                </a>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  )
}

/* ------------------------------ nearby bar ----------------------------- */

function LocationStrip() {
  const { lang } = useApp()
  return (
    <div className="border-t border-line bg-mist/60">
      <div className="wrap flex flex-col gap-2 py-4 text-[11.5px] text-slate-body sm:flex-row sm:items-center sm:justify-between">
        <a href={site.mapUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 self-start hover:text-emerald-deep sm:self-auto">
          <MapPin size={13} className="shrink-0 text-emerald-deep" aria-hidden="true" />
          {lang === 'si' ? site.addressSi : site.addressEn}
        </a>
        <span className="inline-flex items-center gap-1.5">
          <Cpu size={13} className="text-emerald-deep" />
          {lang === 'si' ? site.hoursSi : site.hoursEn}
        </span>
      </div>
    </div>
  )
}

export default function HomePage() {
  return (
    <>
      <Hero />
      <TrackingBand />
      <StoreBanner />
      <Why />
      <FeaturedPicks />
      <SoftwarePreview />
      <WhatsAppBand />
      <LocationStrip />
    </>
  )
}
