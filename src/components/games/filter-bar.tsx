import { useEffect, useState } from 'react'
import { RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react'
import type { AdvancedGameFilters, GameSortId, QuickFilterId } from '../../lib/game-logic'
import { GAME_CATEGORIES } from '../../lib/game-catalog'
import { useApp } from '../../lib/store'
import type { DictKey } from '../../lib/i18n'

export const QUICK_FILTERS: { id: QuickFilterId; key?: DictKey; label?: string }[] = [
  { id: 'all', key: 'games.quickAll' }, { id: 'classic', key: 'games.quickClassic' }, { id: 'modern', key: 'games.quickModern' },
  { id: 'price-100', label: 'Rs. 100' }, { id: 'price-250', label: 'Rs. 250' },
  { id: 'low-end', key: 'games.quickLowEnd' }, { id: 'offline', key: 'games.quickOffline' },
  { id: 'shooting', key: 'games.quickShooting' }, { id: 'racing', key: 'games.quickRacing' }, { id: 'open-world', key: 'games.quickOpenWorld' },
]

const SORTS: { id: GameSortId; key: DictKey }[] = [
  { id: 'recent', key: 'games.recent' }, { id: 'newest', key: 'games.newest' }, { id: 'oldest', key: 'games.oldest' },
  { id: 'low', key: 'games.lowest' }, { id: 'high', key: 'games.highest' }, { id: 'az', key: 'games.az' }, { id: 'za', key: 'games.za' },
]

type Props = {
  query: string
  onQuery: (value: string) => void
  quick: QuickFilterId
  onQuick: (value: QuickFilterId) => void
  sort: GameSortId
  onSort: (value: GameSortId) => void
  advanced: AdvancedGameFilters
  onAdvanced: (value: AdvancedGameFilters) => void
  seriesList: string[]
  activeCount: number
  onClear: () => void
}

/** Compact horizontal filter system: search + quick chips + sort + drawer. */
export function FilterBar({
  query, onQuery, quick, onQuick, sort, onSort, advanced, onAdvanced, seriesList, activeCount, onClear,
}: Props) {
  const { t, lang } = useApp()
  const L = (en: string, si: string) => lang === 'si' ? si : en
  const [drawer, setDrawer] = useState(false)

  useEffect(() => {
    if (!drawer) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setDrawer(false) }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [drawer])

  const patchAdvanced = (patch: Partial<AdvancedGameFilters>) => onAdvanced({ ...advanced, ...patch })

  return (
    <div className="scroll-mt-24">
      <div className="relative">
        <label htmlFor="game-search" className="sr-only">{t('games.drawerSearch')}</label>
        <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" size={18} />
        <input
          id="game-search"
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          placeholder={t('games.search')}
          className="field w-full rounded-full pl-11 pr-11"
        />
        {query && (
          <button
            type="button"
            aria-label={L('Clear search', 'සෙවීම මකන්න')}
            onClick={() => onQuery('')}
            className="absolute right-3 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full bg-mist text-muted hover:text-ink"
          >
            <X size={14} />
          </button>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div className="-mx-1 flex min-w-0 flex-1 basis-full gap-1.5 overflow-x-auto px-1 pb-1 no-scrollbar md:basis-0" role="group" aria-label={t('games.quickFilters')}>
          {QUICK_FILTERS.map((filter) => (
            <button
              key={filter.id}
              type="button"
              aria-pressed={quick === filter.id}
              onClick={() => onQuick(filter.id)}
              className={`chip shrink-0 ${quick === filter.id ? 'chip-active' : ''}`}
            >
              {filter.key ? t(filter.key) : filter.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <label className="sr-only" htmlFor="game-sort">{L('Sort games', 'ක්‍රීඩා පෙළගැස්ම')}</label>
          <select
            id="game-sort"
            value={sort}
            onChange={(event) => onSort(event.target.value as GameSortId)}
            className="field min-h-9 w-auto rounded-full py-1 pl-3 pr-8 text-[12.5px]"
          >
            {SORTS.map((option) => <option key={option.id} value={option.id}>{t(option.key)}</option>)}
          </select>

          <button
            type="button"
            onClick={() => setDrawer(true)}
            className={`chip ${activeCount > 0 ? 'chip-active' : ''}`}
            aria-haspopup="dialog"
            aria-expanded={drawer}
          >
            <SlidersHorizontal size={14} />
            {t('games.filters')}
            {activeCount > 0 && (
              <span className="ml-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-white/20 px-1 text-[10px] font-bold">{activeCount}</span>
            )}
          </button>

          {activeCount > 0 && (
            <button type="button" onClick={onClear} className="chip" title={t('games.clearAll')}>
              <RotateCcw size={13} /> {t('games.clear')}
            </button>
          )}
        </div>
      </div>

      {drawer && (
        <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-labelledby="filter-drawer-title">
          <button type="button" aria-label={L('Close filters', 'පෙරහන් වසන්න')} className="absolute inset-0 bg-ink/45" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 right-0 flex w-[min(92vw,380px)] flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h2 id="filter-drawer-title" className="text-[15px] font-bold">{t('games.moreFilters')}</h2>
              <button type="button" onClick={() => setDrawer(false)} aria-label={L('Close', 'වසන්න')} className="grid h-9 w-9 place-items-center rounded-full bg-mist">
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
              <section>
                <p className="label">{t('games.minimumRam')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {([['any', L('Any', 'ඕනෑම')], ['4', '4 GB+'], ['8', '8 GB+'], ['16', '16 GB+']] as const).map(([value, label]) => (
                    <button key={value} type="button" className={`chip ${(advanced.ram ?? 'any') === value ? 'chip-active' : ''}`} onClick={() => patchAdvanced({ ram: value })}>
                      {label}
                    </button>
                  ))}
                </div>
              </section>

              <section>
                <p className="label">{t('games.graphics')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {([['any', L('Any', 'ඕනෑම')], ['integrated', L('Integrated', 'අන්තර්ගත')], ['dedicated', L('Dedicated', 'වෙනම කාඩ්පත')]] as const).map(([value, label]) => (
                    <button key={value} type="button" className={`chip ${(advanced.graphics ?? 'any') === value ? 'chip-active' : ''}`} onClick={() => patchAdvanced({ graphics: value })}>
                      {label}
                    </button>
                  ))}
                </div>
              </section>

              <section>
                <label className="label" htmlFor="filter-storage">{t('games.storage')}</label>
                <input
                  id="filter-storage"
                  type="number"
                  min={0}
                  className="field"
                  placeholder="e.g. 60"
                  value={advanced.storage ?? ''}
                  onChange={(event) => patchAdvanced({ storage: event.target.value ? Number(event.target.value) : null })}
                />
                <p className="mt-1 text-[11px] text-muted">{t('games.verifiedStorage')}</p>
              </section>

              <section className="grid grid-cols-2 gap-2">
                <div>
                  <label className="label" htmlFor="filter-year-from">{t('games.yearFrom')}</label>
                  <input id="filter-year-from" type="number" className="field" placeholder="2003" value={advanced.yearFrom ?? ''} onChange={(event) => patchAdvanced({ yearFrom: event.target.value ? Number(event.target.value) : null })} />
                </div>
                <div>
                  <label className="label" htmlFor="filter-year-to">{t('games.yearTo')}</label>
                  <input id="filter-year-to" type="number" className="field" placeholder="2022" value={advanced.yearTo ?? ''} onChange={(event) => patchAdvanced({ yearTo: event.target.value ? Number(event.target.value) : null })} />
                </div>
              </section>

              <section>
                <label className="label" htmlFor="filter-category">{L('Category', 'කාණ්ඩය')}</label>
                <select id="filter-category" className="field" value={advanced.category ?? ''} onChange={(event) => patchAdvanced({ category: event.target.value || null })}>
                  <option value="">{t('games.allCategories')}</option>
                  {GAME_CATEGORIES.map((category) => <option key={category} value={category}>{category}</option>)}
                </select>
              </section>

              <section>
                <label className="label" htmlFor="filter-series">{t('games.series')}</label>
                <select id="filter-series" className="field" value={advanced.series ?? ''} onChange={(event) => patchAdvanced({ series: event.target.value || null })}>
                  <option value="">{t('games.allSeries')}</option>
                  {seriesList.map((series) => <option key={series} value={series}>{series}</option>)}
                </select>
              </section>
            </div>
            <div className="flex gap-2 border-t border-line px-5 py-4">
              <button type="button" className="btn btn-ghost flex-1 py-2.5 text-[13px]" onClick={onClear}>{t('games.clearAll')}</button>
              <button type="button" className="btn btn-primary flex-1 py-2.5 text-[13px]" onClick={() => setDrawer(false)}>{t('games.showResults')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
