import { useEffect, useMemo, useState } from 'react'
import { ChevronRight, Gamepad2, MessageCircle } from 'lucide-react'
import { useApp } from '../lib/store'
import type { CatalogGame } from '../lib/supabase'
import {
  gameMatchesAdvancedFilters,
  gameMatchesQuickFilter,
  gameMatchesSearch,
  sortGames,
  waGameLink,
  type AdvancedGameFilters,
  type GameSortId,
  type QuickFilterId,
} from '../lib/game-logic'
import { GameCard, GameCardSkeleton } from '../components/games/game-card'
import { CollectionCards } from '../components/games/collection-cards'
import { FilterBar } from '../components/games/filter-bar'
import { GameHero, CatalogLoading, CatalogDisconnected, CatalogEmpty, CatalogNoResults } from '../components/games/catalog-states'
import { GamePackDock } from '../components/games/game-pack-panel'
import { BudgetFinder } from '../components/games/budget-finder'
import { PcCheck } from '../components/games/pc-check'
import { GameDetail } from '../components/games/game-detail'
import { RequestCenter } from '../components/request-center'
import { useGamePack } from '../lib/game-pack'

const DEFAULT_ADVANCED: AdvancedGameFilters = { ram: 'any', graphics: 'any', storage: null, yearFrom: null, yearTo: null, category: null, series: null }

export function GamesPage({ slug }: { slug?: string }) {
  const { games, loading, error, gamesError, gamesSource, refresh, navigate, t, lang } = useApp()
  const L = (en: string, si: string) => lang === 'si' ? si : en
  const { hydrate } = useGamePack()

  const [query, setQuery] = useState(() => {
    if (typeof window === 'undefined') return ''
    return new URLSearchParams(window.location.search).get('q') || ''
  })
  const [quick, setQuick] = useState<QuickFilterId>('all')
  const [sort, setSort] = useState<GameSortId>('recent')
  const [advanced, setAdvanced] = useState<AdvancedGameFilters>(DEFAULT_ADVANCED)
  const [limit, setLimit] = useState(20)
  const [requestTitle, setRequestTitle] = useState('')

  useEffect(() => { hydrate(games) }, [games, hydrate])

  const game = slug ? games.find(item => item.slug === slug) : undefined

  const seriesList = useMemo(
    () => [...new Set(games.map(item => item.series).filter((value): value is string => Boolean(value)))].sort(),
    [games],
  )

  const matching = useMemo(() => {
    const filtered = games.filter(item =>
      gameMatchesSearch(item, query)
      && gameMatchesQuickFilter(item, quick)
      && gameMatchesAdvancedFilters(item, advanced))
    return sortGames(filtered, sort)
  }, [games, query, quick, advanced, sort])

  const activeFilterCount =
    (advanced.ram && advanced.ram !== 'any' ? 1 : 0)
    + (advanced.graphics && advanced.graphics !== 'any' ? 1 : 0)
    + (advanced.storage ? 1 : 0)
    + (advanced.yearFrom ? 1 : 0)
    + (advanced.yearTo ? 1 : 0)
    + (advanced.category ? 1 : 0)
    + (advanced.series ? 1 : 0)

  const clearFilters = () => {
    setQuery('')
    setQuick('all')
    setSort('recent')
    setAdvanced(DEFAULT_ADVANCED)
    setLimit(20)
  }

  const openRequest = (title?: string) => {
    const value = title ?? query
    setRequestTitle(value)
    window.setTimeout(() => {
      document.getElementById('request-game')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 60)
  }

  const exploreSeries = (series: string) => {
    setAdvanced(current => ({ ...current, series: current.series === series ? null : series }))
    setLimit(20)
    window.setTimeout(() => document.getElementById('all-games')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
  }

  const related = useMemo(() => {
    if (!game) return []
    const pool = games.filter(item => item.slug !== game.slug)
    const sameSeries = pool.filter(item => item.series && item.series === game.series)
    const sameCategory = pool.filter(item => !sameSeries.includes(item) && (item.categories || []).some(category => (game.categories || []).includes(category)))
    return [...sameSeries, ...sameCategory].slice(0, 4)
  }, [game, games])

  const catalogFailed = Boolean(gamesError || error)

  /* ------------------------------ detail view ----------------------------- */
  if (slug && game) return (
    <div className="wrap py-6 sm:py-9">
      <GameDetail game={game} related={related} />
      <div className="mt-8"><GamePackDock /></div>
    </div>
  )

  if (slug && !game) {
    return (
      <div className="wrap py-10">
        {loading ? <CatalogLoading count={8} /> : (
          <div className="rounded-[22px] border border-line bg-white px-5 py-14 text-center">
            <Gamepad2 size={30} className="mx-auto text-emerald-deep" />
            <h1 className="mt-3 text-xl font-bold">{t(catalogFailed ? 'games.connectionTitle' : 'games.notAvailable')}</h1>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-body">
              {t(catalogFailed ? 'games.connectionBody' : 'games.unpublished')}
            </p>
            {catalogFailed && <button type="button" className="btn btn-quiet mt-5 mr-2" onClick={() => void refresh()}>{t('games.retry')}</button>}
            <button className="btn btn-primary mt-5" onClick={() => navigate('/store/games')}>{t('games.browseAll')}</button>
          </div>
        )}
      </div>
    )
  }

  /* ------------------------------- list view ----------------------------- */
  const showDisconnected = Boolean(gamesError) || (Boolean(error) && !loading && games.length === 0)
  const showEmpty = !loading && !showDisconnected && games.length === 0

  return (
    <div className="wrap py-6 sm:py-9">
      <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-2 text-xs text-muted">
        <button onClick={() => navigate('/')} className="hover:text-emerald-deep">{t('nav.home')}</button>
        <ChevronRight size={13} />
        <button onClick={() => navigate('/store')} className="hover:text-emerald-deep">{t('nav.store')}</button>
        <ChevronRight size={13} />
        <span className="font-semibold text-slate-900">{t('games.breadcrumb')}</span>
      </nav>

      <GameHero onRequest={openRequest} gamesCount={games.length} hasGames={loading || games.length > 0} />

      {gamesSource === 'preview' && (
        <p className="mt-3 inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11.5px] font-semibold text-amber-900">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
          {t('games.preview', { n: games.length })}
        </p>
      )}

      <div className="mt-5">
        <FilterBar
          query={query} onQuery={(value) => { setQuery(value); setLimit(20) }}
          quick={quick} onQuick={(value) => { setQuick(value); setLimit(20) }}
          sort={sort} onSort={setSort}
          advanced={advanced} onAdvanced={(value) => { setAdvanced(value); setLimit(20) }}
          seriesList={seriesList}
          activeCount={activeFilterCount}
          onClear={clearFilters}
        />
      </div>

      <div className="mt-6">
        <CollectionCards games={games} active={advanced.series || ''} onExplore={exploreSeries} />
      </div>

      <section id="all-games" className="mt-8 scroll-mt-24" aria-labelledby="catalog-heading">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">{t('games.catalog')}</p>
            <h2 id="catalog-heading" className="mt-1 text-2xl font-bold">{t('games.allTitles')}</h2>
            <p className="mt-1 text-sm text-slate-body">
              {loading ? t('games.loading') : matching.length !== games.length
                ? L(`${matching.length} of ${games.length} titles`, `ක්‍රීඩා ${games.length} න් ${matching.length}ක්`)
                : L(`${matching.length} ${matching.length === 1 ? 'title' : 'titles'}`, `ක්‍රීඩා ${matching.length}ක්`)}
              {activeFilterCount > 0 && <span className="text-muted"> · {L(`${activeFilterCount} filter${activeFilterCount > 1 ? 's' : ''} active`, `පෙරහන් ${activeFilterCount}ක් යොදා ඇත`)}</span>}
            </p>
          </div>
          <p className="max-w-xs text-[11.5px] leading-4 text-muted">
            {t('games.installOnly')}
          </p>
        </div>

        {loading && games.length === 0 ? (
          <CatalogLoading />
        ) : showDisconnected ? (
          <CatalogDisconnected message={L('The catalog service did not respond.', 'නාමාවලි සේවාවෙන් පිළිතුරක් නොලැබුණි.')} onRetry={() => void refresh()} />
        ) : showEmpty ? (
          <CatalogEmpty onRequest={openRequest} isPreview={gamesSource === 'preview'} />
        ) : matching.length === 0 ? (
          <CatalogNoResults query={query} onClear={clearFilters} onRequest={openRequest} />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {matching.slice(0, limit).map(item => <GameCard key={item.slug} game={item} />)}
              {loading && matching.length === 0 && Array.from({ length: 5 }).map((_, index) => <GameCardSkeleton key={index} />)}
            </div>
            {matching.length > limit && (
              <div className="mt-6 text-center">
                <button type="button" className="btn btn-quiet" onClick={() => setLimit(value => value + 20)}>
                  {L(`Load more games (${matching.length - limit} remaining)`, `තවත් ක්‍රීඩා පෙන්වන්න (${matching.length - limit}ක් ඉතිරියි)`)}
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {!showDisconnected && !showEmpty && (
        <div className="mt-8 grid gap-5">
          <BudgetFinder games={games} onOpenGame={(target) => navigate(`/store/games/${target}`)} />
          <PcCheck games={games} onOpenGame={(target) => navigate(`/store/games/${target}`)} />
        </div>
      )}

      <div id="request-game" className="mt-8 scroll-mt-24">
        <RequestCenter initialKind="game" initialTitle={requestTitle} />
      </div>

      <div className="mt-5 flex flex-col items-start justify-between gap-3 rounded-2xl border border-line bg-mist px-5 py-5 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-bold">{t('games.compatibility')}</h2>
          <p className="mt-1 text-sm text-slate-body">{t('games.compatibilityLead')}</p>
        </div>
        <a className="btn btn-whatsapp" href={waGameLink('Hello Bishop Technologies, I would like help checking PC compatibility for a game.')} target="_blank" rel="noreferrer">
          <MessageCircle size={16} /> {L('Ask for compatibility help', 'ගැළපුම ගැන විමසන්න')}
        </a>
      </div>

      <GamePackDock />
    </div>
  )
}
