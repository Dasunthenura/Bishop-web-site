import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { CatalogGame } from './supabase'
import { gamePackTotals, type GamePackTotals } from './game-logic'

const PACK_KEY = 'bishop-game-pack-v1'
const LEGACY_PACK_KEY = 'bishop-my-games-v1'
const WISHLIST_KEY = 'bishop-wishlist-v1'
const PACK_BUDGET_KEY = 'bishop-game-pack-budget-v1'

type GamePackValue = {
  slugs: string[]
  wishlist: string[]
  budget: number | null
  totals: GamePackTotals
  games: CatalogGame[]
  isInPack: (slug: string) => boolean
  isWished: (slug: string) => boolean
  toggle: (game: CatalogGame) => void
  remove: (slug: string) => void
  toggleWishlist: (slug: string) => void
  clear: () => void
  setBudget: (value: number | null) => void
  /** Resolve the stored slugs against the live catalogue. */
  hydrate: (all: CatalogGame[]) => void
}

const GamePackContext = createContext<GamePackValue | null>(null)

const readList = (key: string): string[] => {
  try {
    const raw = localStorage.getItem(key)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}

const writeList = (key: string, value: string[]) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage unavailable — selection stays in memory */
  }
}

export function GamePackProvider({ children }: { children: ReactNode }) {
  const [slugs, setSlugs] = useState<string[]>(() => {
    const current = readList(PACK_KEY)
    if (current.length) return current
    // Migrate the earlier "My Games" selection so nobody loses their pick.
    const legacy = readList(LEGACY_PACK_KEY)
    if (legacy.length) {
      writeList(PACK_KEY, legacy)
      return legacy
    }
    return []
  })
  const [wishlist, setWishlist] = useState<string[]>(() => readList(WISHLIST_KEY))
  const [budget, setBudgetState] = useState<number | null>(() => {
    try {
      const raw = localStorage.getItem(PACK_BUDGET_KEY)
      return raw ? Number(raw) : null
    } catch {
      return null
    }
  })
  const [catalog, setCatalog] = useState<CatalogGame[]>([])

  useEffect(() => { writeList(PACK_KEY, slugs) }, [slugs])
  useEffect(() => { writeList(WISHLIST_KEY, wishlist) }, [wishlist])

  const hydrate = useCallback((all: CatalogGame[]) => setCatalog(all), [])
  const isInPack = useCallback((slug: string) => slugs.includes(slug), [slugs])
  const isWished = useCallback((slug: string) => wishlist.includes(slug), [wishlist])

  const toggle = useCallback((game: CatalogGame) => {
    setSlugs(current => (current.includes(game.slug) ? current.filter(item => item !== game.slug) : [...current, game.slug]))
  }, [])
  const remove = useCallback((slug: string) => setSlugs(current => current.filter(item => item !== slug)), [])
  const toggleWishlist = useCallback((slug: string) => {
    setWishlist(current => (current.includes(slug) ? current.filter(item => item !== slug) : [...current, slug]))
  }, [])
  const clear = useCallback(() => setSlugs([]), [])
  const setBudget = useCallback((value: number | null) => {
    setBudgetState(value)
    try {
      if (value == null) localStorage.removeItem(PACK_BUDGET_KEY)
      else localStorage.setItem(PACK_BUDGET_KEY, String(value))
    } catch { /* ignore */ }
  }, [])

  const games = useMemo(
    () => slugs.map(slug => catalog.find(game => game.slug === slug)).filter((game): game is CatalogGame => Boolean(game)),
    [slugs, catalog],
  )
  const totals = useMemo(() => gamePackTotals(games), [games])

  const value = useMemo<GamePackValue>(() => ({
    slugs, wishlist, budget, totals, games, isInPack, isWished, toggle, remove, toggleWishlist, clear, setBudget, hydrate,
  }), [slugs, wishlist, budget, totals, games, isInPack, isWished, toggle, remove, toggleWishlist, clear, setBudget, hydrate])

  return <GamePackContext.Provider value={value}>{children}</GamePackContext.Provider>
}

export function useGamePack() {
  const ctx = useContext(GamePackContext)
  if (!ctx) throw new Error('useGamePack must be used inside GamePackProvider')
  return ctx
}
