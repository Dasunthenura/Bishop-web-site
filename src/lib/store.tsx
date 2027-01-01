import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { dict } from './i18n'
import type { DictKey } from './i18n'
import { fetchSite, isMissingApi, pulseFromJobs } from './api'
import { warmRoute } from './warm-route'
import type { TrackingTicket } from './tracking-model'
import type { Lang, Product, Project, Pulse } from './types'
import { fetchSupabaseSnapshot, supabaseConfigured, type CatalogGame } from './supabase'
import type { ServicePackage } from './services'
import { gamesPreviewEnabled, previewGames, previewProducts } from './game-preview'

type Route =
  | { name: 'home' }
  | { name: 'track'; ref?: string }
  | { name: 'store' }
  | { name: 'games' }
  | { name: 'game-detail'; slug: string }
  | { name: 'repair'; hash?: string }
  | { name: 'services' }
  | { name: 'software'; hash?: string; category?: string }
  | { name: 'contact' }
  | { name: 'admin' }
  | { name: 'privacy' }
  | { name: 'terms' }
  | { name: 'notfound' }

const parsePath = (rawPath: string): Route => {
  // Hash always comes last in a URL (path?query#hash) — split it off first so
  // query params such as ?category=business survive alongside it.
  const hashIdx = rawPath.indexOf('#')
  const hash = hashIdx >= 0 ? rawPath.slice(hashIdx + 1) : undefined
  const noHash = hashIdx >= 0 ? rawPath.slice(0, hashIdx) : rawPath
  const [pathname, search = ''] = noHash.split('?')
  const params = new URLSearchParams(search)
  const ref = params.get('ref') || undefined
  const category = params.get('category') || undefined
  const clean = pathname.replace(/\/+$/, '') || '/'
  if (clean === '/') return { name: 'home' }
  if (clean === '/track') return { name: 'track', ref }
  if (clean === '/store') return { name: 'store' }
  if (clean === '/store/games') return { name: 'games' }
  if (clean.startsWith('/store/games/')) return { name: 'game-detail', slug: decodeURIComponent(clean.slice('/store/games/'.length)) }
  if (clean === '/repair') return { name: 'repair', hash }
  if (clean === '/services') return { name: 'services' }
  if (clean === '/store/services') return { name: 'store' }
  if (clean === '/software') return { name: 'software', hash, category }
  if (clean === '/contact') return { name: 'contact' }
  if (clean.startsWith('/admin')) return { name: 'admin' }
  if (clean === '/privacy') return { name: 'privacy' }
  if (clean === '/terms') return { name: 'terms' }
  return { name: 'notfound' }
}

export const routeToPath = (route: Route) => {
  switch (route.name) {
    case 'home': return '/'
    case 'track': return '/track'
    case 'store': return '/store'
    case 'games': return '/store/games'
    case 'game-detail': return `/store/games/${encodeURIComponent(route.slug)}`
    case 'repair': return route.hash ? `/repair#${route.hash}` : '/repair'
    case 'services': return '/services'
    case 'software': {
      const query = route.category ? `?category=${encodeURIComponent(route.category)}` : ''
      return `/software${query}${route.hash ? `#${route.hash}` : ''}`
    }
    case 'contact': return '/contact'
    case 'admin': return '/admin'
    case 'privacy': return '/privacy'
    case 'terms': return '/terms'
    default: return '/404'
  }
}

interface AppContextValue {
  lang: Lang
  setLang: (l: Lang) => void
  toggleLang: () => void
  t: (key: DictKey | string, vars?: Record<string, string | number>) => string
  route: Route
  navigate: (route: Route | string, opts?: { replace?: boolean; ref?: string; hash?: string }) => void
  menuOpen: boolean
  setMenuOpen: (v: boolean) => void
  jobs: TrackingTicket[]
  products: Product[]
  games: CatalogGame[]
  services: ServicePackage[]
  projects: Project[]
  pulse: Pulse
  loading: boolean
  error: string
  refresh: () => Promise<void>
  demo: boolean
  live: boolean
  /** Set when the games read failed — never flattened into an empty list. */
  gamesError: string | null
  /** 'preview' while the development fixture drives the catalog. */
  gamesSource: 'live' | 'preview'
  /** Set when the service price list could not be read — never flattened to an empty list. */
  servicesError: string | null
}

const AppContext = createContext<AppContextValue | null>(null)

const detectLang = (): Lang => {
  const stored = localStorage.getItem('bishop-lang')
  if (stored === 'en' || stored === 'si') return stored
  const nav = navigator.language || 'en'
  return nav.toLowerCase().startsWith('si') ? 'si' : 'en'
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    try {
      return detectLang()
    } catch {
      return 'en'
    }
  })
  // Include the hash — parsePath needs it for software deep links
  // (?category=x#card) on direct visits, refresh and Back/Forward. Without
  // it the initial route and popstate handling silently lose the target.
  const currentPath = () => `${window.location.pathname}${window.location.search}${window.location.hash}`
  const [route, setRoute] = useState<Route>(() => parsePath(currentPath()))
  const [menuOpen, setMenuOpen] = useState(false)
  const [jobs, setJobs] = useState<TrackingTicket[]>([])
  const [demo, setDemo] = useState(false)
  const [live, setLive] = useState(false)
  const [products, setProducts] = useState<Product[]>([])
  const [games, setGames] = useState<CatalogGame[]>([])
  const [gamesError, setGamesError] = useState<string | null>(null)
  const [gamesSource, setGamesSource] = useState<'live' | 'preview'>('live')
  const [services, setServices] = useState<ServicePackage[]>([])
  const [servicesError, setServicesError] = useState<string | null>(null)
  const [projects, setProjects] = useState<Project[]>([])
  const [cloudPulse, setCloudPulse] = useState<Pulse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const loadedOnce = useRef(false)
  const refreshRequest = useRef(0)

  const setLang = useCallback((l: Lang) => {
    setLangState(l)
    try {
      localStorage.setItem('bishop-lang', l)
    } catch {
      /* ignore */
    }
  }, [])

  const toggleLang = useCallback(() => setLang(lang === 'en' ? 'si' : 'en'), [lang, setLang])

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const t = useCallback(
    (key: DictKey | string, vars?: Record<string, string | number>) => {
      const table = dict[lang] as Record<string, string>
      let value = table[key] ?? (dict.en as Record<string, string>)[key] ?? key
      if (vars) {
        for (const [k, v] of Object.entries(vars)) {
          value = value.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v))
        }
      }
      return value
    },
    [lang],
  )

  const navigate = useCallback((next: Route | string, opts?: { replace?: boolean; ref?: string; hash?: string }) => {
    let target: Route = typeof next === 'string' ? parsePath(next) : next
    if (opts?.hash) target = { ...target, hash: opts.hash } as Route
    // Kick off the destination page's chunk before the route swaps — on
    // cold loads this is the single biggest lever for a snappy transition.
    warmRoute(target.name)
    let path = routeToPath(target)
    if (opts?.ref && target.name === 'track') {
      target = { name: 'track', ref: opts.ref }
      path = `/track?ref=${encodeURIComponent(opts.ref)}`
    }
    if (opts?.replace) {
      window.history.replaceState({}, '', path)
    } else {
      window.history.pushState({}, '', path)
    }
    setRoute(target)
    setMenuOpen(false)
    const hash = (target as { hash?: string }).hash
    // Software deep links (?category=x#card) are scrolled + highlighted by the
    // software page itself once its filter is applied — don't race it here.
    const softwareDeepLink = target.name === 'software' && !!(target as { category?: string }).category
    if (hash && !softwareDeepLink) {
      // the destination page may still be lazy-loading; retry briefly, then give up
      let tries = 0
      const seek = () => {
        const el = document.getElementById(hash)
        if (el) {
          const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
          el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
          return
        }
        if (tries++ < 40) requestAnimationFrame(seek)
      }
      requestAnimationFrame(seek)
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
    }
  }, [])

  useEffect(() => {
    const onPop = () => setRoute(parsePath(currentPath()))
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const refresh = useCallback(async () => {
    const request = ++refreshRequest.current
    if (!loadedOnce.current) setLoading(true)
    try {
      // Primary path: the same-origin /api/site Function reads the Postgres catalog
      // (Cloudflare Pages Functions in production, Vite adapter locally). Static-only
      // hosts without an API keep the previous direct read of the public Supabase views.
      let snapshot
      try {
        snapshot = await fetchSite()
      } catch (error) {
        if (isMissingApi(error) && supabaseConfigured) snapshot = await fetchSupabaseSnapshot()
        else if (isMissingApi(error) && import.meta.env.PROD) throw new Error('Production requires VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY; SQLite fallback is disabled.')
        else throw error
      }
      if (request !== refreshRequest.current) return
      let loadedProducts: Product[] = snapshot.products.map(product => {
        const availability = product.availability || (product.stock > 0 ? 'in_stock' : 'out_of_stock')
        return { ...product, availability, stock: availability === 'in_stock' ? 4 : availability === 'out_of_stock' ? 0 : -1 }
      })
      let loadedGames = 'games' in snapshot && snapshot.games ? snapshot.games as CatalogGame[] : []
      let loadedGamesError = (snapshot as { gamesError?: string | null }).gamesError ?? null
      const loadedServices = 'services' in snapshot && snapshot.services ? snapshot.services as ServicePackage[] : []
      const loadedServicesError = (snapshot as { servicesError?: string | null }).servicesError ?? null

      // Development-only fixture preview (VITE_GAMES_PREVIEW=true). Guarded by
      // import.meta.env.DEV so production builds always read the public API.
      if (import.meta.env.DEV && gamesPreviewEnabled) {
        loadedGames = await previewGames()
        loadedGamesError = null
        loadedProducts = previewProducts()
        if (request !== refreshRequest.current) return
        setGamesSource('preview')
      } else {
        setGamesSource('live')
      }

      setJobs(snapshot.tickets)
      setProducts(loadedProducts)
      setGames(loadedGames)
      setGamesError(loadedGamesError)
      setServices(loadedServices)
      setServicesError(loadedServicesError)
      setProjects(snapshot.projects)
      setCloudPulse('pulse' in snapshot ? snapshot.pulse as Pulse : null)
      setDemo(snapshot.demo)
      setLive(!snapshot.demo)
      setError('')
    } catch (e) {
      if (request !== refreshRequest.current) return
      setLive(false)
      console.warn('Website data could not be loaded:', e)
      setError(e instanceof Error ? e.message : 'Could not load data')
    } finally {
      if (request === refreshRequest.current) {
        loadedOnce.current = true
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    const id = window.setInterval(() => { if (document.visibilityState === 'visible') void refresh() }, 30_000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refresh])

  useEffect(() => {
    const syncFromUrl = () => setRoute(parsePath(currentPath()))
    window.addEventListener('bishop:pathchange', syncFromUrl)
    return () => window.removeEventListener('bishop:pathchange', syncFromUrl)
  }, [])

  useEffect(() => {
    if (menuOpen) {
      const original = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = original
      }
    }
  }, [menuOpen])

  const pulse = useMemo(() => cloudPulse ?? pulseFromJobs(jobs), [cloudPulse, jobs])

  const value = useMemo<AppContextValue>(
    () => ({
      lang, setLang, toggleLang, t,
      route, navigate, menuOpen, setMenuOpen,
jobs, products, games, services, projects, pulse,
      loading, error, refresh, demo, live, gamesError, gamesSource, servicesError,
    }),
    [lang, setLang, toggleLang, t, route, navigate, menuOpen, jobs, products, games, services, projects, pulse, loading, error, refresh, demo, live, gamesError, gamesSource, servicesError],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used inside AppProvider')
  return ctx
}

/** Language-aware field picker for records that carry EN + SI copy. */
export function useLocalised() {
  const { lang } = useApp()
  return useCallback(
    (en: string | null | undefined, si: string | null | undefined) => {
      if (lang === 'si') return (si && si.trim()) || en || ''
      return (en && en.trim()) || si || ''
    },
    [lang],
  )
}
