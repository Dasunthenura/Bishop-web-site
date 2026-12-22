import type { CatalogGame } from './supabase'

/**
 * Pure catalogue logic for the Bishop Technologies PC Games experience.
 * Kept free of DOM, storage and Supabase side effects so it can be unit
 * tested directly (see scripts/game-logic.test.mjs).
 */

export type QuickFilterId =
  | 'all' | 'classic' | 'modern' | 'price-100' | 'price-250'
  | 'low-end' | 'offline' | 'shooting' | 'racing' | 'open-world'

export type GameSortId = 'recent' | 'newest' | 'oldest' | 'low' | 'high' | 'az' | 'za'

/* ------------------------------- search -------------------------------- */

export const GAME_ALIASES: Record<string, string[]> = {
  'call of duty': ['cod'],
  'need for speed': ['nfs'],
  'call of duty: black ops ii': ['bo2', 'black ops 2'],
  'call of duty: black ops': ['bo1', 'black ops 1'],
  'call of duty: modern warfare 2': ['mw2', 'modern warfare 2'],
  'call of duty: modern warfare 3': ['mw3', 'modern warfare 3'],
  'call of duty: modern warfare': ['mw1', 'cod4'],
  'call of duty 4: modern warfare': ['cod4'],
  'far cry 6': ['fc6', 'far cry six'],
  'need for speed: underground': ['nfs underground', 'nfsu'],
  'need for speed: underground 2': ['nfsu2', 'nfs underground 2'],
  'need for speed: rivals': ['nfs rivals'],
  'need for speed: unbound': ['nfs unbound'],
  'shift 2: unleashed': ['shift 2'],
  'grand theft auto': ['gta'],
}

export const normaliseGameSearch = (value: string) =>
  value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim()

export function gameMatchesSearch(game: CatalogGame, rawQuery: string): boolean {
  const query = normaliseGameSearch(rawQuery)
  if (!query) return true
  const title = normaliseGameSearch(game.title)
  const aliasMatch = Object.entries(GAME_ALIASES).some(([canonical, aliases]) => {
    const canonicalNormalised = normaliseGameSearch(canonical)
    const canonicalMatches = title.includes(canonicalNormalised) || canonicalNormalised.includes(title)
    if (!canonicalMatches) return false
    return aliases.some(alias => {
      const normalised = normaliseGameSearch(alias)
      return normalised === query || query.includes(normalised) || normalised.includes(query)
    })
  })
  if (aliasMatch) return true
  // "mw2" should also match "modern warfare 2" directly inside the title.
  const aliasDirect = Object.values(GAME_ALIASES).flat().some(alias => {
    const normalised = normaliseGameSearch(alias)
    return normalised.length > 2 && (query === normalised || query.includes(normalised))
  })
  if (aliasDirect) {
    const haystack = normaliseGameSearch([game.title, game.series, ...(game.categories || [])].filter(Boolean).join(' '))
    const matchedAlias = Object.values(GAME_ALIASES).flat().find(alias => query.includes(normaliseGameSearch(alias)) || normaliseGameSearch(alias).includes(query))
    if (matchedAlias && haystack.includes(normaliseGameSearch(matchedAlias).split(' ')[0])) return true
  }
  return [game.title, game.slug, game.series, ...(game.categories || [])]
    .filter(Boolean)
    .some(value => normaliseGameSearch(String(value)).includes(query))
}

/* ------------------------------ quick filters --------------------------- */

export function isLowEndFriendly(game: CatalogGame): boolean {
  // Do not infer hardware support from release age or price: only classify titles
  // when the minimum RAM requirement was explicitly verified.
  if (!game.requirements_verified) return false
  const ramText = String(game.minimum_requirements?.memory ?? game.minimum_requirements?.ram ?? '')
  const ram = Number.parseFloat(ramText)
  return Number.isFinite(ram) && ram > 0 && ram <= 8
}

export function isOfflineFriendly(game: CatalogGame): boolean {
  if (!game.requirements_verified) return false
  const online = game.minimum_requirements?.online ?? game.recommended_requirements?.online
  if (typeof online === 'string') {
    if (/not required|not needed|offline|single[ -]player/i.test(online)) return true
    if (/required|always|online only|internet connection/i.test(online)) return false
  }
  return false
}

export function gameMatchesQuickFilter(game: CatalogGame, filter: QuickFilterId): boolean {
  switch (filter) {
    case 'all': return true
    case 'classic': return game.price_tier === 'classic' || Number(game.selling_price_lkr) === 100
    case 'modern': return game.price_tier === 'modern' || Number(game.selling_price_lkr) === 250
    case 'price-100': return Number(game.selling_price_lkr) === 100
    case 'price-250': return Number(game.selling_price_lkr) === 250
    case 'low-end': return isLowEndFriendly(game)
    case 'offline': return isOfflineFriendly(game)
    case 'shooting': return (game.categories || []).some(c => /shooting|war/i.test(c))
    case 'racing': return (game.categories || []).some(c => /racing/i.test(c))
    case 'open-world': return (game.categories || []).some(c => /open world/i.test(c))
  }
}

export type AdvancedGameFilters = {
  ram?: 'any' | '4' | '8' | '16'
  graphics?: 'any' | 'integrated' | 'dedicated'
  storage?: number | null
  yearFrom?: number | null
  yearTo?: number | null
  category?: string | null
  series?: string | null
}

export function gameMatchesAdvancedFilters(game: CatalogGame, filters: AdvancedGameFilters): boolean {
  if (filters.series && game.series !== filters.series) return false
  if (filters.category && !(game.categories || []).includes(filters.category)) return false
  if (filters.yearFrom && Number(game.release_year || 0) < filters.yearFrom) return false
  if (filters.yearTo && Number(game.release_year || 0) > filters.yearTo) return false
  const minRam = Number(game.minimum_requirements?.memory ?? game.minimum_requirements?.ram ?? 0)
  if (filters.ram && filters.ram !== 'any' && game.requirements_verified && minRam) {
    if (minRam > Number(filters.ram)) return false
  }
  const storage = gameStorageGb(game)
  if (filters.storage && storage && storage > filters.storage) return false
  if (filters.graphics === 'dedicated' || filters.graphics === 'integrated') {
    const gpu = String(game.minimum_requirements?.graphics ?? game.minimum_requirements?.gpu ?? '')
    if (game.requirements_verified && gpu) {
      const needsDedicated = /geforce|radeon|rtx|gtx|rx\b/i.test(gpu)
      if (filters.graphics === 'dedicated' && !needsDedicated) return false
      if (filters.graphics === 'integrated' && needsDedicated) return false
    }
  }
  return true
}

/* -------------------------------- sorting ------------------------------- */

export function sortGames(games: CatalogGame[], sort: GameSortId): CatalogGame[] {
  const list = [...games]
  switch (sort) {
    case 'newest': return list.sort((a, b) => Number(b.release_year || 0) - Number(a.release_year || 0))
    case 'oldest': return list.sort((a, b) => Number(a.release_year || 0) - Number(b.release_year || 0))
    case 'low': return list.sort((a, b) => Number(a.selling_price_lkr || 0) - Number(b.selling_price_lkr || 0))
    case 'high': return list.sort((a, b) => Number(b.selling_price_lkr || 0) - Number(a.selling_price_lkr || 0))
    case 'az': return list.sort((a, b) => a.title.localeCompare(b.title))
    case 'za': return list.sort((a, b) => b.title.localeCompare(a.title))
    case 'recent':
    default:
      return list.sort((a, b) => Date.parse(b.created_at || b.updated_at || '') - Date.parse(a.created_at || a.updated_at || ''))
  }
}

/* ------------------------------- storage -------------------------------- */

/** Reads a gigabyte figure out of a requirements string such as "20 GB available space". */
export function parseStorageGb(value: unknown): number | null {
  if (value == null) return null
  const text = String(value).toLowerCase()
  if (!text.trim()) return null
  const tb = text.match(/(\d+(?:\.\d+)?)\s*tb/)
  if (tb) return Math.round(Number(tb[1]) * 1024)
  const gb = text.match(/(\d+(?:\.\d+)?)\s*gb/)
  if (gb) return Number(gb[1])
  const mb = text.match(/(\d+(?:\.\d+)?)\s*mb/)
  if (mb) return Math.round(Number(mb[1]) / 1024)
  return null
}

export function gameStorageGb(game: CatalogGame): number | null {
  if (!game.requirements_verified) return null
  const min = parseStorageGb(game.minimum_requirements?.storage ?? game.minimum_requirements?.disk_space)
  const rec = parseStorageGb(game.recommended_requirements?.storage ?? game.recommended_requirements?.disk_space)
  return min ?? rec
}

/* ------------------------------ game pack ------------------------------- */

export type GamePackTotals = {
  count: number
  totalPrice: number
  knownStorageGb: number
  unknownStorage: number
  slugs: string[]
}

export function gamePackTotals(games: CatalogGame[]): GamePackTotals {
  const seen = new Set<string>()
  const unique: CatalogGame[] = []
  for (const game of games) {
    if (seen.has(game.slug)) continue
    seen.add(game.slug)
    unique.push(game)
  }
  let knownStorageGb = 0
  let unknownStorage = 0
  for (const game of unique) {
    const storage = gameStorageGb(game)
    if (storage == null) unknownStorage += 1
    else knownStorageGb += storage
  }
  return {
    count: unique.length,
    totalPrice: unique.reduce((sum, game) => sum + Number(game.selling_price_lkr || 0), 0),
    knownStorageGb,
    unknownStorage,
    slugs: unique.map(game => game.slug),
  }
}

export const moneyLkr = (value: number) => `Rs. ${Math.round(value).toLocaleString('en-LK')}`

export function gameAvailabilityLabel(game: CatalogGame, lang: 'en' | 'si' = 'en'): string {
  if (game.availability === 'in_stock') return lang === 'si' ? 'විමසිය හැක' : 'Available to inquire'
  if (game.availability === 'out_of_stock') return lang === 'si' ? 'දැනට නොමැත' : 'Currently unavailable'
  return lang === 'si' ? 'ලබාගත හැකිදැයි විමසන්න' : 'Check availability'
}

/* --------------------------- WhatsApp messages -------------------------- */

export const BISHOP_WHATSAPP_NUMBER = '94727484211'
export const BISHOP_WHATSAPP_DISPLAY = '0727484211'
export const waGameLink = (message: string) =>
  `https://wa.me/${BISHOP_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`

export function buildGamePackMessage(games: CatalogGame[]): string {
  const totals = gamePackTotals(games)
  const lines = [
    'Hello Bishop Technologies!',
    '',
    'I am interested in the following PC game installation services.',
    '',
  ]
  games.forEach((game, index) => {
    lines.push(`${index + 1}. ${game.title} - ${moneyLkr(Number(game.selling_price_lkr || 0))}`)
  })
  lines.push('', `Total Games: ${totals.count}`, `Total Service Charge: ${moneyLkr(totals.totalPrice)}`, '')
  if (totals.unknownStorage > 0) {
    lines.push(
      totals.knownStorageGb > 0
        ? `Known storage requirement: ${totals.knownStorageGb} GB (${totals.unknownStorage} game(s) still unverified)`
        : `Storage requirements are not verified yet for ${totals.unknownStorage} of these games`,
      '',
    )
  }
  lines.push('Please confirm availability and compatibility.')
  return lines.join('\n')
}

export type GameRequestInput = {
  titles: string[]
  version?: string
  device?: string
  processor?: string
  ram?: string
  graphics?: string
  storage?: string
  message?: string
}

export function buildGameRequestMessage(input: GameRequestInput): string {
  const lines = ['Hello Bishop Technologies!', '', 'I would like to request a PC game.', '']
  input.titles.filter(Boolean).forEach(title => lines.push(`Game: ${title}`))
  const optional: [string, string | undefined][] = [
    ['Version', input.version], ['Device', input.device], ['Processor', input.processor],
    ['RAM', input.ram], ['Graphics Card', input.graphics], ['Available storage', input.storage],
    ['Message', input.message],
  ]
  optional.forEach(([label, value]) => { if (value && value.trim()) lines.push(`${label}: ${value.trim()}`) })
  lines.push('', 'Please confirm availability and installation price.')
  return lines.join('\n')
}

export function buildProductRequestMessage(kind: 'accessory' | 'part' | 'build', fields: Record<string, string>): string {
  const heading = kind === 'accessory' ? 'I would like to request a mobile accessory.'
    : kind === 'part' ? 'I would like to request a computer part.'
      : 'I would like to request a custom PC build.'
  const lines = ['Hello Bishop Technologies!', '', heading, '']
  Object.entries(fields).forEach(([label, value]) => { if (value && value.trim()) lines.push(`${label}: ${value.trim()}`) })
  lines.push('', 'Please check availability and get back to me. Thank you!')
  return lines.join('\n')
}

/* ---------------------------- budget finder ----------------------------- */

export type BudgetRecommendation = {
  selected: CatalogGame[]
  total: number
  remaining: number
  knownStorageGb: number
  unknownStorage: number
  fitsFully: boolean
}

/**
 * Picks the most games that fit inside the budget, preferring a mix of
 * series and genres when the customer named any. Never exceeds the budget
 * and never invents a discount — totals are the real installation prices.
 */
export function recommendForBudget(
  games: CatalogGame[],
  budget: number,
  preferredCategories: string[] = [],
): BudgetRecommendation {
  const eligible = games.filter(game => Number(game.selling_price_lkr || 0) > 0)
  const preferred = preferredCategories.length
    ? eligible.filter(game => (game.categories || []).some(c => preferredCategories.includes(c)))
    : eligible
  const pool = preferred.length ? preferred : eligible

  const cheapestFirst = [...pool].sort((a, b) => Number(a.selling_price_lkr || 0) - Number(b.selling_price_lkr || 0))
  const selected: CatalogGame[] = []
  let total = 0
  const usedSeries = new Set<string>()
  const taken = new Set<string>()

  // Prefer variety: take the cheapest title from an unused series first.
  for (const game of cheapestFirst) {
    if (selected.length >= 6) break
    if (usedSeries.has(game.series || game.slug)) continue
    const price = Number(game.selling_price_lkr || 0)
    if (total + price > budget) continue
    selected.push(game); total += price; taken.add(game.slug); usedSeries.add(game.series || game.slug)
  }
  // Then fill the remaining budget with the cheapest remaining titles.
  for (const game of cheapestFirst) {
    if (selected.length >= 8 || taken.has(game.slug)) continue
    const price = Number(game.selling_price_lkr || 0)
    if (total + price > budget) continue
    selected.push(game); total += price; taken.add(game.slug)
  }
  let knownStorageGb = 0, unknownStorage = 0
  for (const game of selected) {
    const storage = gameStorageGb(game)
    if (storage == null) unknownStorage += 1
    else knownStorageGb += storage
  }
  return { selected, total, remaining: Math.max(0, budget - total), knownStorageGb, unknownStorage, fitsFully: selected.length > 0 }
}

/* --------------------------- PC compatibility --------------------------- */

export { evaluateCompatibility } from './pc-compat'
export type { PcSpecification, CompatibilityStatus, CompatibilityResult } from './pc-compat'
