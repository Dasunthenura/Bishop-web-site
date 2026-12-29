import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  ChevronRight,
  CircleDollarSign,
  Gamepad2,
  LayoutList,
  Monitor,
  PackageSearch,
  RotateCcw,
  Search,
  Smartphone,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Wrench,
  X,
} from 'lucide-react'
import { useApp } from '../lib/store'
import { priceBandOf, stockState } from '../lib/format'
import type { PriceBand, StockFilter, StoreQuery } from '../lib/types'
import { Reveal } from '../components/layout'
import { WhatsAppIcon, waLink } from '../components/brand'
import { ProductCard } from '../components/store-card'
import { ServiceCard } from '../components/services/service-card'
import {
  DEVICE_TYPE_LABEL,
  groupServicesByCategory,
  SERVICE_CATEGORY_META,
  serviceMatchesSearch,
  servicePriceLabel,
  type ServiceCategory,
  type ServicePackage,
} from '../lib/services'
import { GameCard } from '../components/games/game-card'
import { RequestCenter } from '../components/request-center'
import { gameMatchesSearch } from '../lib/game-logic'
import { gamePriceLabel } from '../lib/game-catalog'
import type { DictKey } from '../lib/i18n'

const stockOptions: { id: StockFilter; key: DictKey }[] = [
  { id: 'any', key: 'store.stockAny' },
  { id: 'in', key: 'store.inStock' },
  { id: 'out', key: 'store.outStock' },
  { id: 'check', key: 'store.stockAny' },
]

const bandOptions: { id: PriceBand | 'any'; key: DictKey }[] = [
  { id: 'any', key: 'store.priceAny' },
  { id: 'under', key: 'store.priceUnder' },
  { id: 'mid', key: 'store.priceMid' },
  { id: 'high', key: 'store.priceHigh' },
  { id: 'top', key: 'store.priceTop' },
]

const sortOptions: { id: StoreQuery['sort']; key: DictKey }[] = [
  { id: 'new', key: 'store.sortNew' },
  { id: 'low', key: 'store.sortLow' },
  { id: 'high', key: 'store.sortHigh' },
  { id: 'name', key: 'store.sortName' },
]

/** Quick budget filters requested for the hardware store. */
const BUDGET_CAPS = [500, 1000, 2500, 5000, 10000] as const

const DEFAULT_QUERY: StoreQuery = { search: '', categories: [], band: 'any', stock: 'any', sort: 'new' }

type Panel = 'filters' | 'categories'
type DepartmentId = '' | 'mobile' | 'computer' | 'games' | 'services'

const DEPARTMENT_META: { id: Exclude<DepartmentId, ''>; label: string; department: string | null; description: string; image: string; button: string; Icon: typeof Smartphone; theme: string }[] = [
  {
    id: 'mobile', label: 'Mobile Accessories', department: 'Mobile Accessories',
    description: 'Power, connect and upgrade your mobile experience.',
    image: '/departments/mobile.jpg', button: 'Shop Mobile', Icon: Smartphone,
    theme: 'from-emerald-900/85 via-emerald-900/55 to-transparent',
  },
  {
    id: 'computer', label: 'Computer & Laptop', department: 'Computer & Laptop Accessories',
    description: 'Everything you need for work, study and gaming.',
    image: '/departments/computer.jpg', button: 'Shop Computer', Icon: Monitor,
    theme: 'from-slate-900/90 via-slate-900/55 to-transparent',
  },
  {
    id: 'games', label: 'PC Games', department: null,
    description: 'Discover legendary classics and modern adventures.',
    image: '/departments/games.jpg', button: 'Explore Games', Icon: Gamepad2,
    theme: 'from-purple-950/90 via-purple-900/50 to-transparent',
  },
  {
    id: 'services', label: 'Services & Repairs', department: null,
    description: 'Repairs, cleaning, Windows installs and home visits.',
    image: '/hero/repair.webp', button: 'Book a Service', Icon: Wrench,
    theme: 'from-slate-950/92 via-emerald-950/60 to-transparent',
  },
]

function SectionHeading({ id, eyebrow, title, action }: { id?: string; eyebrow: string; title: string; action?: React.ReactNode }) {
  return (
    <div className="mb-3.5 flex flex-wrap items-end justify-between gap-2">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h2 id={id} className="mt-1 text-lg font-bold sm:text-xl">{title}</h2>
      </div>
      {action}
    </div>
  )
}

export default function StorePage() {
  const { t, lang, products, games, services, loading, navigate, gamesError, servicesError, refresh, error } = useApp()
  const L = (en: string, si: string) => lang === 'si' ? si : en
  const under = (amount: string) => L(`Under ${amount}`, `${amount} ට අඩු`)
  const itemsLabel = (n: number) => L(`${n} ${n === 1 ? 'item' : 'items'}`, `භාණ්ඩ ${n}ක්`)
  const [query, setQuery] = useState<StoreQuery>(DEFAULT_QUERY)
  const [maxPrice, setMaxPrice] = useState<number | null>(null)
  const [department, setDepartment] = useState<DepartmentId>(() => {
    if (typeof window === 'undefined') return ''
    const value = new URLSearchParams(window.location.search).get('department')
    return value === 'mobile' || value === 'computer' || value === 'games' || value === 'services' ? value : ''
  })
  const [openPanel, setOpenPanel] = useState<Panel | null>(null)

  const patch = (p: Partial<StoreQuery>) => setQuery((q) => ({ ...q, ...p }))
  const togglePanel = (p: Panel) => setOpenPanel((cur) => (cur === p ? null : p))
  const closePanel = () => setOpenPanel(null)

  const resetAll = () => { setQuery(DEFAULT_QUERY); setMaxPrice(null); setDepartment(''); syncUrl('') }
  const resetFilters = () => { setQuery((q) => ({ ...q, categories: [], band: 'any', stock: 'any' })); setMaxPrice(null) }

  const syncUrl = (value: DepartmentId) => {
    const url = new URL(window.location.href)
    if (value) url.searchParams.set('department', value)
    else url.searchParams.delete('department')
    window.history.pushState({}, '', `${url.pathname}${url.search}`)
    window.dispatchEvent(new Event('popstate'))
  }

  const selectDepartment = (value: DepartmentId) => {
    setDepartment(current => (current === value ? '' : value))
    const next = department === value ? '' : value
    syncUrl(next)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // Keep the department in sync with browser back/forward.
  useEffect(() => {
    const sync = () => {
      const value = new URLSearchParams(window.location.search).get('department')
      setDepartment(value === 'mobile' || value === 'computer' || value === 'games' || value === 'services' ? value : '')
    }
    window.addEventListener('popstate', sync)
    return () => window.removeEventListener('popstate', sync)
  }, [])

  const categorySelected = query.categories[0] ?? 'all'
  const selectCategory = (id: string) => { patch({ categories: id === 'all' ? [] : [id] }); closePanel() }

  useEffect(() => {
    if (!openPanel) return
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null
      if (target?.closest?.('[data-panel-toggle]') || target?.closest?.('[data-panel]')) return
      closePanel()
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closePanel() }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [openPanel])

  useEffect(() => {
    if (openPanel !== 'filters') return
    if (!window.matchMedia('(max-width: 639px)').matches) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [openPanel])

  const departmentProducts = useMemo(
    () => products.filter((p) => !department || department === 'games' || department === 'services' || p.department === (DEPARTMENT_META.find((d) => d.id === department)?.department ?? '')),
    [products, department],
  )

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>()
    departmentProducts.forEach((p) => map.set(p.category, (map.get(p.category) || 0) + 1))
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b))
  }, [departmentProducts])

  const results = useMemo(() => {
    const q = query.search.trim().toLowerCase()
    const list = departmentProducts.filter((p) => {
      if (query.categories.length > 0 && !query.categories.includes(p.category)) return false
      if (query.band !== 'any' && (p.priceStatus === 'on_request' || priceBandOf(p.priceLKR ?? p.price) !== query.band)) return false
      if (maxPrice != null && (p.priceStatus === 'on_request' || (p.priceLKR ?? p.price) > maxPrice)) return false
      if (query.stock !== 'any' && stockState(p) !== query.stock) return false
      if (!q) return true
      return (
        p.name.toLowerCase().includes(q) ||
        p.name_si.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.detail || '').toLowerCase().includes(q)
      )
    })
    switch (query.sort) {
      case 'low': return [...list].sort((a, b) => (a.priceStatus === 'on_request' ? Infinity : a.priceLKR ?? a.price) - (b.priceStatus === 'on_request' ? Infinity : b.priceLKR ?? b.price))
      case 'high': return [...list].sort((a, b) => (b.priceStatus === 'on_request' ? -1 : b.priceLKR ?? b.price) - (a.priceStatus === 'on_request' ? -1 : a.priceLKR ?? a.price))
      case 'name': return [...list].sort((a, b) => a.name.localeCompare(b.name))
      default: return [...list].sort((a, b) => Number(b.featured) - Number(a.featured) || (a.updated_at < b.updated_at ? 1 : -1))
    }
  }, [departmentProducts, query, maxPrice])

  /* ------------------------- highlight selections ------------------------- */
  const searchTrimmed = query.search.trim()

  const featured = useMemo(
    () => results.filter((p) => p.featured).slice(0, 8),
    [results],
  )
  const newArrivals = useMemo(() => {
    const featuredIds = new Set(featured.map((p) => p.id))
    return results.filter((p) => !featuredIds.has(p.id)).slice(0, 8)
  }, [results, featured])
  const budgetDeals = useMemo(() => {
    const used = new Set([...featured, ...newArrivals].map((p) => p.id))
    return results
      .filter((p) => !used.has(p.id) && p.priceStatus !== 'on_request' && (p.priceLKR ?? p.price) > 0)
      .sort((a, b) => (a.priceLKR ?? a.price) - (b.priceLKR ?? b.price))
      .slice(0, 8)
  }, [results, featured, newArrivals])

  const matchingGames = useMemo(() => {
    if (!searchTrimmed) return []
    return games.filter((game) => gameMatchesSearch(game, searchTrimmed)).slice(0, 5)
  }, [games, searchTrimmed])

  const popularGames = useMemo(() => {
    const sorted = [...games].sort((a, b) => Number(b.is_featured) - Number(a.is_featured) || Number(b.release_year || 0) - Number(a.release_year || 0))
    return sorted.slice(0, 5)
  }, [games])

  const activeFilterCount =
    (query.categories.length > 0 ? 1 : 0) + (query.band !== 'any' ? 1 : 0) + (query.stock !== 'any' ? 1 : 0) + (maxPrice != null ? 1 : 0)
  const inStockCount = results.filter((p) => ['in', 'low'].includes(stockState(p))).length
  const sortLabel = t(sortOptions.find((o) => o.id === query.sort)?.key ?? 'store.sortNew')
  const bandLabel = bandOptions.find((o) => o.id === query.band)?.key
  const stockLabel = stockOptions.find((o) => o.id === query.stock)?.key

  const counts = useMemo(() => ({
    mobile: products.filter((p) => p.department === 'Mobile Accessories').length,
    computer: products.filter((p) => p.department === 'Computer & Laptop Accessories').length,
    games: games.length,
    services: services.length,
  }), [products, games, services])

  /* ------------------------- services department ------------------------- */
  const [serviceCategory, setServiceCategory] = useState<ServiceCategory | 'all'>('all')
  const serviceGroups = useMemo(() => groupServicesByCategory(services), [services])
  const visibleServices = useMemo(() => {
    const list = services.filter((service) =>
      (serviceCategory === 'all' || service.category === serviceCategory)
      && serviceMatchesSearch(service, query.search)
      && (maxPrice == null || service.priceFrom <= maxPrice)
      && (query.band === 'any' || priceBandOf(service.priceFrom) === query.band))
    switch (query.sort) {
      case 'low': return [...list].sort((a, b) => a.priceFrom - b.priceFrom)
      case 'high': return [...list].sort((a, b) => b.priceFrom - a.priceFrom)
      case 'name': return [...list].sort((a, b) => a.name.localeCompare(b.name))
      default: return [...list].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
    }
  }, [services, serviceCategory, query.search, query.band, query.sort, maxPrice])

  const panelButtonClass = (active: boolean) =>
    `grid h-11 w-full place-items-center gap-1.5 rounded-[14px] border px-3 text-[12px] transition-colors active:scale-95 ${
      active ? 'border-ink bg-ink text-white' : 'border-line bg-white text-ink hover:border-line-strong'
    }`

  const filterPanel = (
    <div className="flex flex-col gap-4">
      <section>
        <p className="label">{t('store.availability')}</p>
        <div className="flex flex-wrap gap-1.5">
          {stockOptions.map((opt) => {
            const active = query.stock === opt.id
            return (
              <button key={opt.id} type="button" aria-pressed={active} onClick={() => patch({ stock: active ? 'any' : opt.id })} className="chip h-9 text-[12.5px]">
                {opt.id === 'check' ? L('Check availability', 'විමසිය යුතු') : t(opt.key)}
              </button>
            )
          })}
        </div>
      </section>

      <section>
        <p className="label">{t('store.price')}</p>
        <div className="flex flex-wrap gap-1.5">
          {bandOptions.map((opt) => {
            const active = query.band === opt.id
            return (
              <button key={opt.id} type="button" aria-pressed={active} onClick={() => patch({ band: active ? 'any' : opt.id })} className="chip h-9 text-[12.5px]">
                {t(opt.key)}
              </button>
            )
          })}
        </div>
      </section>

      <section>
        <p className="label">{L('Quick budget', 'ඉක්මන් අයවැය')}</p>
        <div className="flex flex-wrap gap-1.5">
          {BUDGET_CAPS.map((cap) => {
            const active = maxPrice === cap
            return (
              <button key={cap} type="button" aria-pressed={active} onClick={() => setMaxPrice(active ? null : cap)} className="chip h-9 text-[12.5px]">
                {under(`Rs ${cap.toLocaleString('en-LK')}`)}
              </button>
            )
          })}
        </div>
      </section>

      <section>
        <p className="label">{t('store.sort')}</p>
        <div className="flex flex-wrap gap-1.5">
          {sortOptions.map((opt) => (
            <button key={opt.id} type="button" aria-pressed={query.sort === opt.id} onClick={() => patch({ sort: opt.id })} className="chip h-9 text-[12.5px]">
              {t(opt.key)}
            </button>
          ))}
        </div>
      </section>

      <div className="mt-1 flex gap-2 border-t border-line pt-4">
        <button type="button" onClick={resetAll} className="btn btn-ghost flex-1 py-2.5 text-[13px]">{t('store.reset')}</button>
        <button type="button" onClick={closePanel} className="btn btn-primary flex-1 py-2.5 text-[13px]">{t('store.showResults', { n: results.length })}</button>
      </div>
    </div>
  )

  const showHighlights = department === '' && !searchTrimmed
  const showProducts = department !== 'games' && department !== 'services'

  return (
    <div className="page-enter">
      {/* --------------------------- compact hero --------------------------- */}
      <section className="border-b border-line bg-white">
        <div className="wrap pb-6 pt-7 sm:pb-8 sm:pt-9">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="max-w-[560px]">
              <p className="eyebrow">{t('store.stockNote')}</p>
              <h1 className="mt-2 text-[28px] leading-[1.08] font-black tracking-tight sm:text-[36px]">Bishop Store</h1>
              <p className="mt-2 text-[14.5px] leading-relaxed text-slate-body">{t('store.pageLead')}</p>
            </div>
            <p className="hidden text-right text-[11.5px] leading-5 text-muted sm:block">
              {L('Hardware · Mobile accessories', 'දෘඩාංග · ජංගම උපාංග')}<br />{L('PC game installation from Rs 100', 'PC ක්‍රීඩා ස්ථාපනය රු. 100 සිට')}
            </p>
          </div>

          <div className="relative mt-4 max-w-2xl">
            <label htmlFor="store-search" className="sr-only">{t('store.searchPlaceholder')}</label>
            <Search size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
            <input
              id="store-search"
              value={query.search}
              onChange={(e) => patch({ search: e.target.value })}
              placeholder={L('Search products, brands, SKUs or games…', 'භාණ්ඩ, වෙළඳ නාම, SKU හෝ ක්‍රීඩා සොයන්න…')}
              className="field w-full rounded-full pl-11 pr-11"
            />
            {query.search && (
              <button type="button" aria-label={t('common.clear')} onClick={() => patch({ search: '' })} className="absolute right-3 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full bg-mist text-muted">
                <X size={14} />
              </button>
            )}
          </div>
        </div>
      </section>

      <div className="bg-mist/40 pb-14 pt-5 sm:pb-18">
        <div className="wrap">
          {/* ---------------------- department cards ---------------------- */}
          <section aria-label={L('Departments', 'අංශ')} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {DEPARTMENT_META.map(({ id, description, image, Icon, theme }) => {
              const label = t(`store.department.${id}` as DictKey)
              const departmentDescription = t(`store.department.${id}Lead` as DictKey)
              const button = id === 'games' ? t('store.exploreGames') : id === 'services' ? t('store.bookService') : id === 'mobile' ? t('store.shopMobile') : t('store.shopComputer')
              const active = department === id
              const count = counts[id]
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => selectDepartment(id)}
                  aria-pressed={active}
                  className={`group relative isolate flex min-h-[200px] flex-col justify-end overflow-hidden rounded-[22px] p-4 text-left text-white transition duration-300 hover:-translate-y-1 sm:min-h-[220px] ${active ? 'ring-2 ring-emerald-500' : 'ring-1 ring-black/10'}`}
                >
                  <img src={image} alt="" aria-hidden="true" loading="lazy" decoding="async" className="absolute inset-0 -z-20 h-full w-full object-cover transition duration-500 group-hover:scale-[1.06]" />
                  <span className={`absolute inset-0 -z-10 bg-gradient-to-r ${theme}`} />
                  {count > 0 && (
                    <span className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-black/40 px-2.5 py-1 text-[10.5px] font-bold backdrop-blur-sm">
                      <Icon size={12} /> {id === 'games' ? L(`${count} titles`, `ක්‍රීඩා ${count}ක්`) : id === 'services' ? L(`${count} services`, `සේවා ${count}ක්`) : L(`${count} products`, `භාණ්ඩ ${count}ක්`)}
                    </span>
                  )}
                  <span className="text-[15.5px] font-black tracking-tight sm:text-lg">{label}</span>
                  <span className="mt-1 max-w-[240px] text-[12.5px] leading-5 text-white/75">{departmentDescription}</span>
                  {id === 'games' && (
                    <span className="mt-1.5 text-[12px] font-bold text-emerald-300">{L('Installation from Rs.100', 'ස්ථාපනය රු. 100 සිට')}</span>
                  )}
                  {id === 'services' && (
                    <span className="mt-1.5 text-[12px] font-bold text-emerald-300">{L('From Rs.500 · Home visits available', 'රු. 500 සිට · ගෙන්වා සේවා ඇත')}</span>
                  )}
                  <span className="mt-3 inline-flex w-fit items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[12.5px] font-bold text-slate-900 transition group-hover:gap-2.5">
                    {button} <ArrowRight size={14} />
                  </span>
                </button>
              )
            })}
          </section>

          {/* games department view */}
          {department === 'games' && (
            <section className="mt-8" aria-labelledby="dept-games-heading">
              <SectionHeading
                id="dept-games-heading"
                eyebrow={L('Department', 'අංශය')}
                title={t('store.department.games')}
                action={
                  <button type="button" className="btn btn-quiet btn-sm" onClick={() => navigate('/store/games')}>
                    {t('store.openGames')} <ArrowRight size={14} />
                  </button>
                }
              />
              {gamesError ? (
                <div className="rounded-[22px] border border-red-200 bg-red-50 px-5 py-8 text-center text-sm text-red-900">
                  {gamesError}
                  <div className="mt-3"><button type="button" className="btn btn-ghost btn-sm" onClick={() => void refresh()}>{L('Retry', 'නැවත උත්සාහ කරන්න')}</button></div>
                </div>
              ) : games.length === 0 ? (
                <div className="rounded-[22px] border border-dashed border-line-strong bg-white px-5 py-10 text-center">
                  <Gamepad2 className="mx-auto text-emerald-deep" />
                  <p className="mt-3 font-bold">{t('store.noPublishedGames')}</p>
                  <p className="mt-1 text-sm text-slate-body">{t('store.gameChecksPending')}</p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                    {games.filter((game) => !searchTrimmed || gameMatchesSearch(game, searchTrimmed)).map((game) => (
                      <GameCard key={game.slug} game={game} />
                    ))}
                  </div>
                  <div className="mt-5 rounded-2xl bg-white p-4 text-center text-sm text-slate-body">
                    {t('store.installOnly')}{' '}
                    <button type="button" className="font-semibold text-emerald-deep underline" onClick={() => navigate('/store/games')}>
                      {t('store.gamesDetails')}
                    </button>
                  </div>
                </>
              )}
            </section>
          )}

          {/* services department view */}
          {department === 'services' && (
            <section className="mt-8" aria-labelledby="dept-services-heading">
              <SectionHeading
                id="dept-services-heading"
                eyebrow={L('Department', 'අංශය')}
                title={t('store.department.services')}
                action={
                  <button type="button" className="btn btn-quiet btn-sm" onClick={() => navigate('/services')}>
                    {L('Full service centre', 'සම්පූර්ණ සේවා මධ්‍යස්ථානය')} <ArrowRight size={14} />
                  </button>
                }
              />
              {servicesError ? (
                <div className="rounded-[22px] border border-amber-300 bg-amber-50 px-5 py-8 text-center text-sm text-amber-950">
                  {L(
                    'The service price list could not be loaded right now. This is a connection problem, not an empty list.',
                    'සේවා මිල ලැයිස්තුව දැන් පූරණය කළ නොහැක. මෙය සම්බන්ධතා ගැටලුවක් මිස හිස් ලැයිස්තුවක් නොවේ.',
                  )}
                  <div className="mt-3">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => void refresh()}>{L('Retry', 'නැවත උත්සාහ කරන්න')}</button>
                  </div>
                </div>
              ) : services.length === 0 ? (
                <div className="rounded-[22px] border border-dashed border-line-strong bg-white px-5 py-10 text-center">
                  <Wrench className="mx-auto text-emerald-deep" size={22} />
                  <p className="mt-3 font-bold">{L('No services are published yet', 'තවම සේවා ප්‍රකාශිත නැත')}</p>
                  <p className="mt-1 text-sm text-slate-body">{L('Ask us on WhatsApp and we will quote the work directly.', 'WhatsApp හරහා අසන්න — අපි මිල සෘජුවම දන්වන්නෙමු.')}</p>
                  <a href={waLink(L('Hi Bishop Technologies, please quote a repair for me.', 'ආයුබෝවන් Bishop Technologies, අලුත්වැඩියාවකට මිල දන්වන්න.'))} target="_blank" rel="noopener noreferrer" className="btn btn-whatsapp btn-sm mt-3">
                    <WhatsAppIcon size={14} /> {L('Ask on WhatsApp', 'WhatsApp හරහා අසන්න')}
                  </a>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      <button type="button" aria-pressed={serviceCategory === 'all'} onClick={() => setServiceCategory('all')} className={`chip h-9 ${serviceCategory === 'all' ? 'chip-active' : ''}`}>
                        {t('common.all')} · {services.length}
                      </button>
                      {serviceGroups.map((group) => (
                        <button
                          key={group.category}
                          type="button"
                          aria-pressed={serviceCategory === group.category}
                          onClick={() => setServiceCategory(group.category)}
                          className={`chip h-9 ${serviceCategory === group.category ? 'chip-active' : ''}`}
                        >
                          {lang === 'si' ? group.meta.labelSi : group.meta.label}
                        </button>
                      ))}
                    </div>
                    <label className="flex items-center gap-2 text-[11.5px] text-muted">
                      {L('Sort', 'පිළිවෙළ')}
                      <select className="field h-9 w-auto py-0 text-[12px]" value={query.sort} onChange={(event) => patch({ sort: event.target.value as StoreQuery['sort'] })}>
                        {sortOptions.map((option) => <option key={option.id} value={option.id}>{t(option.key)}</option>)}
                      </select>
                    </label>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-muted">
                    <span>{L(`${visibleServices.length} service packages`, `සේවා පැකේජ ${visibleServices.length}ක්`)}</span>
                    <span className="inline-flex items-center gap-1"><CircleDollarSign size={12} /> {L('Final price confirmed after diagnosis', 'අවසාන මිල පරීක්ෂාවෙන් පසු තහවුරු කරයි')}</span>
                  </div>

                  {visibleServices.length === 0 ? (
                    <div className="mt-3 rounded-[22px] border border-line bg-white px-5 py-12 text-center">
                      <Wrench size={22} className="mx-auto text-muted/60" />
                      <h3 className="mt-3 text-[16px]">{L('No service matches those filters', 'එම පෙරහන් සමඟ සේවා නැත')}</h3>
                      <button type="button" className="btn btn-quiet btn-sm mt-3" onClick={() => { setServiceCategory('all'); patch({ search: '', band: 'any' }); setMaxPrice(null) }}>
                        {t('store.reset')}
                      </button>
                    </div>
                  ) : (
                    <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                      {visibleServices.map((service, index) => (
                        <Reveal key={service.slug} delay={Math.min(index * 30, 240)}>
                          <ServiceCard
                            service={service}
                            variant="store"
                            onBook={(picked) => navigate(`/services?book=${encodeURIComponent(picked.slug)}`, { hash: 'book' })}
                          />
                        </Reveal>
                      ))}
                    </div>
                  )}

                  <p className="mt-4 rounded-2xl bg-white px-4 py-3 text-[12px] leading-relaxed text-slate-body">
                    {L(
                      'Service packages are booked, not shipped, and they never reserve or reduce physical stock. Replacement parts and software licences are quoted separately.',
                      'සේවා පැකේජ වෙන්කරනු ලැබේ, නැව්ගත නොවේ; ඒවා භෞතික තොග වෙන් නොකරයි. ප්‍රතිස්ථාපන කොටස් සහ මෘදුකාංග බලපත්‍ර වෙන්ව දක්වා ඇත.',
                    )}
                  </p>
                </>
              )}
            </section>
          )}

          {/* ---------------------- search game matches -------------------- */}
          {searchTrimmed && matchingGames.length > 0 && (
            <section className="mt-8" aria-labelledby="search-games-heading">
              <SectionHeading id="search-games-heading" eyebrow={t('store.department.games')} title={`${t('store.department.games')} · ${searchTrimmed}`} />
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {matchingGames.map((game) => <GameCard key={game.slug} game={game} compact />)}
              </div>
            </section>
          )}

          {showProducts && (
            <>
              {/* ------------------------ highlights ------------------------ */}
              {showHighlights && featured.length > 0 && (
                <section className="mt-8" aria-labelledby="featured-heading">
                  <SectionHeading
                    id="featured-heading"
                    eyebrow={t('store.handPicked')}
                    title={t('store.featured')}
                    action={<span className="text-xs text-muted">{itemsLabel(featured.length)}</span>}
                  />
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                    {featured.map((product, i) => (
                      <Reveal key={product.id} delay={Math.min(i * 35, 240)}><ProductCard product={product} /></Reveal>
                    ))}
                  </div>
                </section>
              )}

              {showHighlights && newArrivals.length > 0 && (
                <section className="mt-9" aria-labelledby="arrivals-heading">
                  <SectionHeading id="arrivals-heading" eyebrow={t('store.freshStock')} title={t('store.newArrivals')} action={<span className="text-xs text-muted">{t('store.recentlyUpdated')}</span>} />
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                    {newArrivals.map((product, i) => (
                      <Reveal key={product.id} delay={Math.min(i * 35, 240)}><ProductCard product={product} /></Reveal>
                    ))}
                  </div>
                </section>
              )}

              {showHighlights && popularGames.length > 0 && (
                <section className="mt-9" aria-labelledby="popular-games-heading">
                  <SectionHeading
                    id="popular-games-heading"
                    eyebrow={t('store.installFrom')}
                    title={t('store.popularGames')}
                    action={
                      <button type="button" className="btn btn-quiet btn-sm" onClick={() => navigate('/store/games')}>
                        {L(`All ${games.length} games`, `සියලු ක්‍රීඩා (${games.length})`)} <ArrowRight size={14} />
                      </button>
                    }
                  />
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                    {popularGames.map((game) => <GameCard key={game.slug} game={game} compact />)}
                  </div>
                </section>
              )}

              {showHighlights && budgetDeals.length > 0 && (
                <section className="mt-9" aria-labelledby="deals-heading">
                  <SectionHeading id="deals-heading" eyebrow={t('store.saveMoney')} title={t('store.budgetDeals')} action={<Tag size={14} className="text-emerald-deep" />} />
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                    {budgetDeals.map((product, i) => (
                      <Reveal key={product.id} delay={Math.min(i * 35, 240)}><ProductCard product={product} /></Reveal>
                    ))}
                  </div>
                </section>
              )}

              {/* ------------------------ all products ---------------------- */}
              <section id="all-products" className="mt-9 scroll-mt-24" aria-labelledby="all-products-heading">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="eyebrow">{t('store.catalog')}</p>
                    <h2 id="all-products-heading" className="mt-1 text-xl font-bold">
                      {department === 'mobile' ? t('store.department.mobile') : department === 'computer' ? t('store.department.computer') : t('store.allProducts')}
                    </h2>
                    <p className="mt-1 text-[13px] text-slate-body">
                      {t('store.itemCount', { n: results.length })}
                      <span className="text-muted"> · {inStockCount} {t('store.inStock').toLowerCase()}</span>
                    </p>
                  </div>
                  <div className="relative flex flex-wrap items-center gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      {BUDGET_CAPS.map((cap) => (
                        <button key={cap} type="button" aria-pressed={maxPrice === cap} onClick={() => setMaxPrice(maxPrice === cap ? null : cap)} className={`chip h-9 ${maxPrice === cap ? 'chip-active' : ''}`}>
                          {under(cap >= 1000 ? `${cap / 1000}k` : String(cap))}
                        </button>
                      ))}
                    </div>
                    <button type="button" data-panel-toggle="filters" onClick={() => togglePanel('filters')} aria-expanded={openPanel === 'filters'} className={panelButtonClass(openPanel === 'filters')}>
                      <SlidersHorizontal size={15} /> {t('store.filters')}
                      {activeFilterCount > 0 && <span className="grid h-4 min-w-4 place-items-center rounded-full bg-emerald-bright px-1 text-[9px] font-bold text-white">{activeFilterCount}</span>}
                    </button>
                    <button type="button" data-panel-toggle="categories" onClick={() => togglePanel('categories')} aria-expanded={openPanel === 'categories'} className={panelButtonClass(openPanel === 'categories')}>
                      <LayoutList size={15} />
                      <span className="max-w-[110px] truncate">{categorySelected === 'all' ? t('store.allCategories') : categorySelected}</span>
                    </button>

                    {/* desktop popovers */}
                    {openPanel === 'filters' && (
                      <div data-panel="filters" className="absolute right-0 top-[calc(100%+8px)] z-40 hidden max-h-[72vh] w-[min(88vw,360px)] overflow-y-auto rounded-2xl border border-line bg-white p-5 shadow-[0_24px_60px_-20px_rgba(19,34,31,0.35)] sm:block">
                        {filterPanel}
                      </div>
                    )}
                    {openPanel === 'categories' && (
                      <div data-panel="categories" className="absolute right-0 top-[calc(100%+8px)] z-40 max-h-[70vh] w-[min(84vw,320px)] overflow-y-auto rounded-2xl border border-line bg-white py-1.5 shadow-[0_24px_60px_-20px_rgba(19,34,31,0.35)]">
                        <p className="px-3 pb-1.5 pt-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">{t('store.category')}</p>
                        {[{ id: 'all', count: departmentProducts.length }, ...categoryCounts.map(([id, count]) => ({ id, count }))].map(({ id, count }) => {
                          const active = categorySelected === id
                          return (
                            <button key={id} type="button" aria-pressed={active} onClick={() => selectCategory(id)} className={`flex w-full items-center justify-between gap-2 rounded-[10px] px-3 py-2.5 text-left text-[13px] transition-colors ${active ? 'bg-ink text-white' : 'text-ink hover:bg-mist'}`}>
                              <span className="truncate">{id === 'all' ? t('common.all') : id}</span>
                              <span className={`font-tabular text-[10.5px] ${active ? 'text-white/60' : 'text-muted'}`}>{count}</span>
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* active filter pills */}
                {activeFilterCount > 0 && (
                  <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
                    {categorySelected !== 'all' && (
                      <button type="button" onClick={() => selectCategory('all')} className="pill pill-ink cursor-pointer transition hover:opacity-70">
                        {categorySelected} <X size={10} />
                      </button>
                    )}
                    {query.band !== 'any' && bandLabel && (
                      <button type="button" onClick={() => patch({ band: 'any' })} className="pill pill-ink cursor-pointer transition hover:opacity-70">{t(bandLabel)} <X size={10} /></button>
                    )}
                    {maxPrice != null && (
                      <button type="button" onClick={() => setMaxPrice(null)} className="pill pill-ink cursor-pointer transition hover:opacity-70">{under(`Rs ${maxPrice.toLocaleString('en-LK')}`)} <X size={10} /></button>
                    )}
                    {query.stock !== 'any' && stockLabel && (
                      <button type="button" onClick={() => patch({ stock: 'any' })} className="pill pill-ink cursor-pointer transition hover:opacity-70">{query.stock === 'check' ? L('Check availability', 'විමසිය යුතු') : t(stockLabel)} <X size={10} /></button>
                    )}
                    <button type="button" onClick={resetFilters} className="ml-1 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-deep transition hover:underline">
                      <RotateCcw size={10} /> {t('store.reset')}
                    </button>
                  </div>
                )}

                <div className="mt-4">
                  {loading && products.length === 0 ? (
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                      {Array.from({ length: 8 }).map((_, i) => (
                        <div key={i} className="card overflow-hidden">
                          <div className="aspect-[4/3] animate-pulse bg-mist" />
                          <div className="space-y-2 p-3.5">
                            <div className="h-2.5 w-1/3 animate-pulse rounded bg-mist" />
                            <div className="h-3.5 w-full animate-pulse rounded bg-mist" />
                            <div className="h-5 w-1/2 animate-pulse rounded bg-mist" />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : results.length === 0 ? (
                    <div className="rounded-[22px] border border-line bg-white px-5 py-14 text-center">
                      <PackageSearch size={26} className="mx-auto text-muted/60" />
                      <h3 className="mt-3 text-[17px]">{searchTrimmed ? L(`Nothing matches “${searchTrimmed}”`, `“${searchTrimmed}” සඳහා ප්‍රතිඵල නැත`) : t(products.length ? 'store.emptyTitle' : error ? 'store.unavailableTitle' : 'store.noProductsTitle')}</h3>
                      <p className="mt-1.5 text-[14px] text-slate-body">{t(products.length ? 'store.emptyBody' : error ? 'app.loadError' : 'store.noProductsBody')}</p>
                      <div className="mt-4 flex flex-wrap justify-center gap-2">
                        {products.length > 0 && <button type="button" onClick={resetAll} className="btn btn-quiet btn-sm">{t('store.reset')}</button>}
                        <button type="button" className="btn btn-whatsapp btn-sm" onClick={() => window.open(waLink(L(`Hello Bishop Technologies, do you stock: ${searchTrimmed || 'this item'}?`, `ආයුබෝවන් Bishop Technologies, ඔබ ළඟ ${searchTrimmed || 'මේ භාණ්ඩය'} තිබේද?`)), '_blank', 'noopener,noreferrer')}>
                          <WhatsAppIcon size={15} /> {L('Ask on WhatsApp', 'WhatsApp හරහා විමසන්න')}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                      {results.map((product, i) => (
                        <Reveal key={product.id} delay={Math.min(i * 35, 280)}>
                          <ProductCard product={product} />
                        </Reveal>
                      ))}
                    </div>
                  )}
                </div>

                {/* sort + quick summary row */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[11.5px] text-muted"><Sparkles size={12} /> {sortLabel}</span>
                  <span className="text-[11.5px] text-muted">{t('store.stockNote')}</span>
                </div>
              </section>
            </>
          )}

          {/* --------------------- customer request center ------------------ */}
          <div className="mt-9">
            <RequestCenter />
          </div>

          {/* --------------------------- CTA ------------------------------- */}
          <div className="mt-8 overflow-hidden rounded-[22px] gradient-ink px-5 py-6 text-white sm:px-8 sm:py-8">
            <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="pointer-events-none absolute inset-0 circuit-light opacity-25" aria-hidden="true" />
              <div className="relative">
                <h2 className="text-[19px] leading-snug sm:text-[23px]">{t('cta.title')}</h2>
                <p className="mt-1.5 max-w-[460px] text-[14px] leading-relaxed text-white/60 sm:text-[12.5px]">{t('store.stockNote')}</p>
              </div>
              <a href={waLink(t('cta.message'))} target="_blank" rel="noopener noreferrer" className="btn btn-whatsapp relative shrink-0">
                <WhatsAppIcon size={17} />
                {t('cta.button')}
              </a>
            </div>
          </div>

          <p className="mt-4 flex items-center gap-2 text-[11.5px] text-muted">
            <ChevronRight size={12} />
            {L('PC game prices are for the installation service only. Game and software licences are not included.', 'PC ක්‍රීඩා මිල ගණන් ස්ථාපන සේවාව සඳහා පමණි. ක්‍රීඩා සහ මෘදුකාංග බලපත්‍ර ඇතුළත් නොවේ.')}
          </p>
        </div>
      </div>

      {/* mobile filter sheet */}
      <div className={`fixed inset-0 z-[60] sm:hidden ${openPanel === 'filters' ? '' : 'pointer-events-none'}`} inert={openPanel !== 'filters'}>
        <div onClick={closePanel} className={`absolute inset-0 bg-ink/45 transition-opacity duration-300 ${openPanel === 'filters' ? 'opacity-100' : 'opacity-0'}`} />
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('store.filters')}
          data-panel="filters"
          className={`absolute inset-x-0 bottom-0 max-h-[88vh] overflow-y-auto rounded-t-[24px] bg-white p-5 pb-8 transition-transform duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${openPanel === 'filters' ? 'translate-y-0' : 'translate-y-full'}`}
        >
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-[15px]">{t('store.filters')}</h2>
            <button type="button" onClick={closePanel} className="grid h-9 w-9 place-items-center rounded-full bg-mist" aria-label={t('common.close')}>
              <X size={16} />
            </button>
          </div>
          {filterPanel}
        </div>
      </div>
    </div>
  )
}
