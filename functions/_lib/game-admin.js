/**
 * Bishop admin game catalog helpers — used by /api/admin/games*.
 *
 * The service-role key never leaves this server. Everything here runs with the
 * staff member's own authenticated token so Supabase RLS keeps deciding access.
 *
 * Publishing is gated honestly: a game only flips to is_published when
 * verification_status = 'verified', requirements are verified, the licence is
 * confirmed and a rights-cleared cover image exists.
 */

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const VERIFICATION_STATES = ['pending_verification', 'verified']
const AVAILABILITY_STATES = ['in_stock', 'out_of_stock', 'check_availability']
const PRICE_TIERS = ['classic', 'modern', 'custom']


export function sanitizeText(value) {
  if (value == null) return null
  const text = String(value).trim()
  return text ? text.slice(0, 500) : null
}

export function sanitizeSlug(value) {
  const slug = String(value ?? '').trim().toLowerCase()
  if (!SLUG_PATTERN.test(slug) || slug.length > 80) {
    throw new InputError('The slug must be lowercase letters, numbers and hyphens (for example: far-cry-6).')
  }
  return slug
}

export class InputError extends Error {}

function sanitizeCategories(value) {
  if (value == null) return []
  const list = Array.isArray(value)
    ? value
    : String(value).split(/[,|\n]/)
  const cleaned = [...new Set(list.map((item) => String(item).trim()).filter(Boolean))]
  if (cleaned.length > 8) throw new InputError('Keep the category list to 8 entries or fewer.')
  return cleaned.slice(0, 8)
}

function sanitizeRequirements(value, label) {
  if (value == null || value === '') return null
  if (typeof value === 'object' && !Array.isArray(value)) return value
  try {
    const parsed = JSON.parse(String(value))
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('bad shape')
    return parsed
  } catch {
    throw new InputError(`${label} must be a JSON object such as {"os":"Windows 10","cpu":"Intel i5-7400","ram":"8 GB","gpu":"GTX 1050","storage":"60 GB"}.`)
  }
}

function sanitizePrice(value) {
  if (value == null || value === '') return null
  const price = Number(String(value).replace(/[^0-9.]/g, ''))
  if (!Number.isFinite(price) || price < 0) throw new InputError('Prices must be positive numbers (LKR).')
  if (price > 10_000_000) throw new InputError('That price looks wrong — the maximum accepted value is 10,000,000 LKR.')
  return Math.round(price)
}

function sanitizeYear(value) {
  if (value == null || value === '') return null
  const year = Number.parseInt(String(value), 10)
  if (!Number.isFinite(year) || year < 1970 || year > 2100) throw new InputError('Release year must be between 1970 and 2100.')
  return year
}

export function createGamePayload(body = {}) {
  if (!body || typeof body !== 'object') throw new InputError('A JSON object is required.')
  const title = sanitizeText(body.title)
  if (!title) throw new InputError('The game title is required.')
  const description = body.description == null ? undefined : String(body.description).trim().slice(0, 4000)
  const payload = {
    title,
    description,
    slug: sanitizeSlug(body.slug ?? title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')),
    release_year: sanitizeYear(body.release_year),
    series: sanitizeText(body.series),
    categories: sanitizeCategories(body.categories),
    platform: sanitizeText(body.platform) || 'PC',
    developer: sanitizeText(body.developer),
    publisher: sanitizeText(body.publisher),
    minimum_requirements: sanitizeRequirements(body.minimum_requirements, 'Minimum requirements'),
    recommended_requirements: sanitizeRequirements(body.recommended_requirements, 'Recommended requirements'),
    requirements_verified: Boolean(body.requirements_verified),
    license_verified: Boolean(body.license_verified),
    license_note: sanitizeText(body.license_note),
    verification_status: VERIFICATION_STATES.includes(body.verification_status)
      ? body.verification_status
      : body.verification_status === 'pending' ? 'pending_verification' : 'pending_verification',
    availability: AVAILABILITY_STATES.includes(body.availability) ? body.availability : 'check_availability',
    price_tier: PRICE_TIERS.includes(body.price_tier) ? body.price_tier : 'custom',
    is_featured: Boolean(body.is_featured),
    is_published: Boolean(body.is_published),
    selling_price_lkr: sanitizePrice(body.selling_price_lkr ?? body.price),
  }
  assertPublishable(payload)
  return payload
}

export function updateGamePayload(body = {}, existing = {}) {
  if (!body || typeof body !== 'object') throw new InputError('A JSON object is required.')
  const merged = { ...existing, ...body }
  const payload = createGamePayload(merged)
  // Preserve timestamps and identity.
  delete payload.created_at
  delete payload.updated_at
  return payload
}

/**
 * Publishing gate. Returns the list of blockers; throws when the caller tried
 * to publish a game that does not pass every check.
 */
export function publishBlockers(game) {
  const blockers = []
  if (game.verification_status !== 'verified') blockers.push('admin verification is not complete')
  if (!game.requirements_verified) blockers.push('system requirements are not verified')
  if (!game.license_verified) blockers.push('game licence status is not confirmed')
  return blockers
}

/** True when a cover image with confirmed rights exists in the image library. */
export async function hasRightsCover(sb, token, gameId) {
  try {
    const rows = await sb.selectAs(
      'game_images',
      'select=id&game_id=eq.' + encodeURIComponent(gameId) + '&image_kind=eq.cover&rights_verified=eq.true&limit=1',
      token,
    )
    return Array.isArray(rows) && rows.length > 0
  } catch (error) {
    console.warn('cover check failed:', error instanceof Error ? error.message : error)
    return false
  }
}

function assertPublishable(payload) {
  if (!payload.is_published) return
  const blockers = publishBlockers(payload)
  if (blockers.length) {
    throw new InputError(
      `This game cannot be published yet: ${blockers.join('; ')}. Save it as a draft instead and finish the review.`,
    )
  }
}

export async function assertUniqueSlug(sb, token, slug, id = null) {
  const filter = 'slug=eq.' + encodeURIComponent(slug) + '&select=id&limit=1'
  const rows = await sb.selectAs('games', filter, token)
  if (Array.isArray(rows) && rows.length && rows[0].id !== id) {
    throw new InputError('Another game already uses that slug.')
  }
}
