import type { CatalogGame } from './supabase'
import { demoProducts } from './demo-data'
import type { Product } from './types'
import imageManifest from '../../scripts/fixtures/game-image-manifest.json'

/**
 * Development-only catalog preview.
 *
 * VITE_GAMES_PREVIEW=true (development builds only) serves the approved
 * 19-game fixture plus the sample product list so the Store and PC Games
 * design can be inspected before the production database carries the data.
 *
 * This module is NEVER bundled into a production build: `import.meta.env.DEV`
 * is statically false for `vite build`, so tree-shaking drops the fixture
 * import entirely. Production always reads the public API.
 */

export const gamesPreviewEnabled =
  import.meta.env.DEV && String(import.meta.env.VITE_GAMES_PREVIEW || '').trim().toLowerCase() === 'true'

type FixtureGame = {
  slug: string
  title: string
  description: string
  platform: string
  release_year: number | null
  series: string | null
  categories: string[]
  selling_price_lkr: number | null
  price_tier: 'classic' | 'modern' | 'custom'
  availability: 'in_stock' | 'out_of_stock' | 'check_availability'
  license_note: string
  license_verified: boolean
  requirements_verified: boolean
  verification_status: string
  is_published: boolean
  is_archived: boolean
  minimum_requirements: Record<string, string>
  recommended_requirements: Record<string, string>
  developer?: string | null
  publisher?: string | null
}

async function loadFixture(): Promise<FixtureGame[]> {
  // No import attribute: Vite serves JSON as a JS module in development.
  const module = await import('../../scripts/fixtures/bishop-pc-games.json')
  return (module.default ?? module) as FixtureGame[]
}

export async function previewGames(): Promise<CatalogGame[]> {
  const fixture = await loadFixture()
  return fixture.map((game) => {
    const images = imageManifest[game.slug as keyof typeof imageManifest]
    return {
      id: `preview-${game.slug}`,
      slug: game.slug,
      title: game.title,
      description: game.description || '',
      platform: game.platform,
      release_year: game.release_year,
      developer: game.developer ?? null,
      publisher: game.publisher ?? null,
      minimum_requirements: game.minimum_requirements || {},
      recommended_requirements: game.recommended_requirements || {},
      selling_price_lkr: game.selling_price_lkr,
      availability: game.availability,
      license_note: game.license_note,
      cover_url: images?.cover ? `/${images.cover}` : null,
      screenshot_urls: (images?.screenshots || []).map((path) => `/${path}`),
      series: game.series,
      categories: game.categories,
      price_tier: game.price_tier,
      is_featured: game.slug === 'call-of-duty-black-ops-ii-2012' || game.slug === 'far-cry-6-2021',
      is_published: game.is_published,
      is_archived: false,
      license_verified: game.license_verified,
      requirements_verified: game.requirements_verified,
      verification_status: game.verification_status,
      created_at: new Date(0).toISOString(),
      updated_at: new Date().toISOString(),
    } satisfies CatalogGame
  })
}

/** Sample products so the Store layout can be reviewed without a database. */
export function previewProducts(): Product[] {
  return demoProducts.map((product, index) => ({
    ...product,
    // Stagger timestamps so "New arrivals" ordering is visible in preview.
    updated_at: new Date(Date.now() - index * 86_400_000).toISOString(),
  }))
}

export const PREVIEW_NOTICE =
  'Development preview: local fixture data (19 approved game records + sample products). Production reads the live API.'
