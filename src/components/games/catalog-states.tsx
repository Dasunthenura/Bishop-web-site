import { ArrowRight, Gamepad2, Keyboard, SearchX, ServerCrash, ShieldAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { useApp } from '../../lib/store'
import { waGameLink } from '../../lib/game-logic'

/** Compact hero for the PC Games page — cinematic, no dead space. */
export function GameHero({ onRequest, gamesCount, hasGames }: { onRequest: (title?: string) => void; gamesCount: number; hasGames: boolean }) {
  const { navigate, t, lang } = useApp()
  const L = (en: string, si: string) => lang === 'si' ? si : en
  return (
    <section className="relative isolate overflow-hidden rounded-[24px] bg-[#0b141d] text-white shadow-[0_24px_60px_-34px_rgba(11,20,29,0.9)]">
      <img
        src="/hero/gaming.jpg"
        alt=""
        aria-hidden="true"
        className="absolute inset-0 h-full w-full object-cover object-right opacity-70"
        loading="eager"
        decoding="async"
      />
      <div className="absolute inset-0 bg-[linear-gradient(100deg,#0b141d_16%,rgba(11,20,29,0.92)_44%,rgba(11,20,29,0.35)_72%,rgba(11,20,29,0.55)_100%)]" />
      <div className="relative flex min-h-[236px] flex-col justify-center gap-3 px-5 py-7 sm:min-h-[260px] sm:px-9 sm:py-8 lg:min-h-[272px]">
        <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-emerald-300">BISHOP GAMING</p>
        <h1 className="max-w-[560px] text-[27px] font-black leading-[1.05] tracking-tight sm:text-[40px]">
          {t('games.heroTitle')}
        </h1>
        <p className="max-w-[440px] text-[13.5px] leading-6 text-white/75">
          {t('games.heroLead')}{gamesCount ? ` ${t('games.titlesReady', { n: gamesCount })}` : ''}
        </p>
        <div className="flex flex-wrap gap-2">
          <span className="rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-[12px] backdrop-blur-sm">
            <b>{L('Classic', 'පැරණි')}</b> <span className="ml-1.5 text-emerald-300">Rs. 100</span>
          </span>
          <span className="rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-[12px] backdrop-blur-sm">
            <b>{L('Modern', 'නවීන')}</b> <span className="ml-1.5 text-emerald-300">Rs. 250</span>
          </span>
          <span className="rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] text-white/60 backdrop-blur-sm">
            {L('Installation service only · licence not included', 'ස්ථාපන සේවාව පමණි · බලපත්‍රය ඇතුළත් නොවේ')}
          </span>
        </div>
        <div className="mt-1 flex flex-wrap gap-2.5">
          {hasGames && <button type="button" className="btn btn-primary whitespace-normal text-center" onClick={() => document.getElementById('pc-check')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
            <Keyboard size={16} /> {t('games.findForPc')}
          </button>}
          <button type="button" className="btn whitespace-normal border border-white/25 bg-white/10 text-center text-white hover:bg-white/20" onClick={() => onRequest('')}>
            <Gamepad2 size={16} /> {t('games.requestGame')}
          </button>
          {hasGames && <button type="button" className="btn whitespace-normal border border-white/25 bg-white/10 text-center text-white hover:bg-white/20" onClick={() => document.getElementById('all-games')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
            {t('games.browseCollection')} <ArrowRight size={15} />
          </button>}
        </div>
      </div>
    </section>
  )
}

export function CatalogLoading({ count = 10 }: { count?: number }) {
  const { t } = useApp()
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" aria-busy="true" aria-label={t('games.loading')}>
      {Array.from({ length: count }).map((_, index) => (
        <div key={index} className="overflow-hidden rounded-2xl border border-line bg-white">
          <div className="aspect-[3/4] animate-pulse bg-mist" />
          <div className="space-y-2 p-3.5">
            <div className="h-2.5 w-2/3 animate-pulse rounded bg-mist" />
            <div className="h-3.5 w-full animate-pulse rounded bg-mist" />
            <div className="h-5 w-1/2 animate-pulse rounded bg-mist" />
          </div>
        </div>
      ))}
    </div>
  )
}

type StatePanelProps = { title: string; body: ReactNode; icon: ReactNode; action?: ReactNode; tone?: 'info' | 'error' | 'warn' }

function StatePanel({ title, body, icon, action, tone = 'info' }: StatePanelProps) {
  const tones = {
    info: 'border-line bg-mist/60 text-slate-800',
    error: 'border-red-200 bg-red-50 text-red-950',
    warn: 'border-amber-200 bg-amber-50 text-amber-950',
  }
  return (
    <div className={`rounded-[22px] border px-5 py-10 text-center ${tones[tone]}`}>
      <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-white shadow-sm">{icon}</div>
      <h2 className="mt-4 text-lg font-bold">{title}</h2>
      <div className="mx-auto mt-2 max-w-xl text-sm leading-6 opacity-80">{body}</div>
      {action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  )
}

/** The database/API read failed — this is not "no games". */
export function CatalogDisconnected({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t, lang } = useApp()
  return (
    <StatePanel
      tone="error"
      icon={<ServerCrash size={22} className="text-red-600" />}
      title={t('games.connectionTitle')}
      body={
        <>
          {message} {t('games.connectionBody')}
        </>
      }
      action={
        <>
          <button type="button" className="btn btn-primary btn-sm" onClick={onRetry}>{t('games.retry')}</button>
          <a className="btn btn-ghost btn-sm" href={waGameLink('Hello Bishop Technologies, the games catalog page could not load. Can you help me check availability?')} target="_blank" rel="noreferrer">
            {lang === 'si' ? 'WhatsApp හරහා විමසන්න' : 'Ask on WhatsApp'}
          </a>
        </>
      }
    />
  )
}

/** Connected, but the public view returned zero published records. */
export function CatalogEmpty({ onRequest, isPreview }: { onRequest: (title?: string) => void; isPreview: boolean }) {
  const { t } = useApp()
  return (
    <StatePanel
      icon={<ShieldAlert size={22} className="text-emerald-deep" />}
      title={isPreview ? 'No games in the preview fixture' : t('games.emptyTitle')}
      body={
        isPreview ? (
          'The development fixture did not return any records. Check scripts/fixtures/bishop-pc-games.json.'
        ) : (
          <>
            {t('games.emptyBody')}
          </>
        )
      }
      action={
        <>
          <button type="button" className="btn btn-whatsapp btn-sm" onClick={() => onRequest('')}>
            {t('games.requestViaWhatsApp')}
          </button>
        </>
      }
    />
  )
}

/** Search/filters returned nothing — offer the request path with the query prefilled. */
export function CatalogNoResults({ query, onClear, onRequest }: { query: string; onClear: () => void; onRequest: (title?: string) => void }) {
  const { t, lang } = useApp()
  const L = (en: string, si: string) => lang === 'si' ? si : en
  const hasQuery = query.trim().length > 0
  return (
    <StatePanel
      icon={<SearchX size={22} className="text-muted" />}
      title={hasQuery ? L(`We couldn't find “${query.trim()}”.`, `“${query.trim()}” හමු නොවුණි.`) : t('games.noResults')}
      body={
        hasQuery ? (
          L('Looking for this game? Request it and we will check availability and the installation price for you.', 'මෙම ක්‍රීඩාව අවශ්‍යද? ඉල්ලීමක් යවන්න — ලබාගත හැකිදැයි සහ ස්ථාපන ගාස්තුව අපි දන්වන්නෙමු.')
        ) : (
          L('Try clearing a filter or browse the full collection.', 'පෙරහනක් ඉවත් කර හෝ සම්පූර්ණ එකතුව බලන්න.')
        )
      }
      action={
        <>
          {hasQuery && (
            <button type="button" className="btn btn-whatsapp btn-sm" onClick={() => onRequest(query.trim())}>
              {L(`Request ${query.trim()} via WhatsApp`, `WhatsApp හරහා ${query.trim()} ඉල්ලන්න`)}
            </button>
          )}
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClear}>{t('games.browseAll')}</button>
        </>
      }
    />
  )
}

export { SearchX }
