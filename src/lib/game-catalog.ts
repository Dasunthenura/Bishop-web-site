import type { CatalogGame } from './supabase'

export const GAME_CATEGORIES = [
  'Shooting & War', 'Racing', 'Action & Adventure', 'Open World', 'Horror & Survival',
  'Sports', 'Simulation', 'RPG & Fantasy', 'Strategy', 'Fighting', 'Low-End PC Games',
] as const

export const GAME_ALIASES: Record<string, string[]> = {
  'call of duty': ['cod'],
  'need for speed': ['nfs'],
  'call of duty: black ops ii': ['bo2', 'black ops 2'],
  'call of duty: modern warfare 2': ['mw2', 'modern warfare 2'],
  'call of duty: modern warfare 3': ['mw3', 'modern warfare 3'],
  'far cry 6': ['fc6'],
}

export const normalizedGameSearch = (value: string) => value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim()

export function gameMatchesSearch(game: CatalogGame, rawQuery: string) {
  const query = normalizedGameSearch(rawQuery)
  if (!query) return true
  const title = normalizedGameSearch(game.title)
  const aliasMatch = Object.entries(GAME_ALIASES).some(([canonical, aliases]) =>
    (title.includes(normalizedGameSearch(canonical)) || normalizedGameSearch(canonical).includes(title)) &&
    aliases.some(alias => normalizedGameSearch(alias) === query || query.includes(normalizedGameSearch(alias))),
  )
  return aliasMatch || [game.title, game.slug, game.series, ...(game.categories || [])]
    .filter(Boolean).some(value => normalizedGameSearch(String(value)).includes(query))
}

export function gameRequestUrl(message: string) {
  return `https://wa.me/94727484211?text=${encodeURIComponent(message)}`
}

export function gamePriceLabel(price: number | null | undefined) {
  return typeof price === 'number' ? `Rs. ${price.toLocaleString('en-LK')}.00` : 'Price on request'
}
