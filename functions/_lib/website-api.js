/**
 * Cloudflare Pages Functions (and local Vite adapter) implementation of the
 * website API. Catalog reads and staff product writes go to the same Supabase
 * Postgres catalog:
 *   - public Store reads use the anonymous key against the public views only;
 *   - staff writes forward the signed-in Supabase user's JWT, verified here and
 *     enforced again by Postgres RLS (public.is_site_admin()).
 * Tracking lookups can still be delegated to the legacy Node service through
 * BISHOP_TRACKING_UPSTREAM_URL; that dependency is isolated so an unavailable
 * Node upstream can never break the Store.
 */
import { createSupabaseRest, normalizeSupabaseConfig, SupabaseRequestError } from './supabase-rest.js'
import {
  createProductPayload,
  createWorkPayload,
  isValidUuid,
  mapPublicCatalog,
  mapPublicGames,
  mapPublicProjects,
  mapPublicPulse,
  ProductInputError,
  updateProductPayload,
  updateWorkPayload,
  WorkInputError,
} from './catalog.js'
import {
  InputError as GameInputError,
  assertUniqueSlug as assertUniqueGameSlug,
  createGamePayload,
  hasRightsCover,
  updateGamePayload,
} from './game-admin.js'
import {
  mapPublicServices,
  parseBookingInput,
  parseServicePackagePatch,
  SERVICE_BOOKING_STATUSES,
  ServiceInputError,
} from './services.js'

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
}

class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.name = 'HttpError'
    this.status = status
  }
}

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...headers } })

function normalizeUpstreamUrl(value) {
  if (!value) return null
  try {
    const parsed = new URL(String(value).trim())
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
    return (parsed.origin + parsed.pathname).replace(/\/+$/, '')
  } catch {
    return null
  }
}

async function fetchWithTimeout(fetchImpl, url, options = {}, timeoutMs = 4000) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetchImpl(url, { ...options, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

async function readJsonBody(request, maximum = 128_000) {
  const contentType = (request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
  if (contentType !== 'application/json') throw new HttpError(415, 'Send JSON data.')
  const declared = Number(request.headers.get('content-length') || 0)
  if (Number.isFinite(declared) && declared > maximum) throw new HttpError(413, 'The request is too large.')
  const text = await request.text()
  if (text.length > maximum) throw new HttpError(413, 'The request is too large.')
  let value
  try {
    value = JSON.parse(text)
  } catch {
    value = null
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new HttpError(400, 'The request contains invalid data.')
  }
  return value
}

const workflowStages = {
  repair: ['received', 'diagnosing', 'parts', 'repairing', 'quality', 'ready', 'completed'],
  project: ['request', 'planning', 'design', 'development', 'testing', 'deployment', 'completed'],
}

function mapTrackingRpc(raw) {
  const kind = raw.kind === 'repair' ? 'repair' : 'project'
  const stage = String(raw.stage || workflowStages[kind][0])
  const stages = workflowStages[kind]
  const index = stages.indexOf(stage)
  return {
    ref: raw.ref,
    kind,
    category: raw.category || (kind === 'repair' ? 'other' : 'custom'),
    stage,
    displayStage: String(raw.status || raw.stage || '').replaceAll('_', ' '),
    completedStages: index > 0 ? stages.slice(0, index) : [],
    progress: Math.max(0, Math.min(100, Number(raw.progress) || 0)),
    priority: 'normal',
    assigned: false,
    startedOn: String(raw.startedOn || ''),
    dueOn: raw.dueOn || null,
    updatedAt: String(raw.updatedAt || ''),
    completedAt: raw.completedAt || null,
    latestUpdate: raw.latestUpdate || null,
    demo: false,
    title: String(raw.title || ''),
    model: String(raw.model || ''),
    issue: String(raw.issue || ''),
    updates: Array.isArray(raw.updates) ? raw.updates : [],
  }
}

function mapAdminSupabaseError(error) {
  if (!(error instanceof SupabaseRequestError)) return error
  if (error.code === '23505') return new HttpError(409, 'That SKU is already assigned to another product.')
  if (error.code === '23503') return new HttpError(400, 'Select a valid category.')
  if (error.code === '23514' || error.code === '22003') {
    return new HttpError(400, 'Check the product details — a value is outside the allowed range.')
  }
  if (error.status === 401 || error.status === 403 || error.code === '42501') {
    return new HttpError(403, 'This account is not authorized to administer the website.')
  }
  if (error.status === 400) return new HttpError(400, 'The request contains invalid data.')
  console.error('Supabase admin request failed:', error.status, error.code, error.message)
  return new HttpError(503, 'The catalog service is temporarily unavailable.')
}

function requireClient(client) {
  if (!client) throw new HttpError(503, 'The online catalog is temporarily unavailable.')
  return client
}

export function createWebsiteApiHandler(env = {}, options = {}) {
  const fetchImpl = options.fetchImpl || globalThis.fetch?.bind(globalThis)
  const config = normalizeSupabaseConfig(env)
  const client = config && fetchImpl ? createSupabaseRest(config, fetchImpl) : null
  const upstream = normalizeUpstreamUrl(env.BISHOP_TRACKING_UPSTREAM_URL)

  const supabase = () => requireClient(client)

  async function callAdmin(query) {
    try {
      return await query()
    } catch (error) {
      throw mapAdminSupabaseError(error)
    }
  }

  async function loadTicketsFromUpstream() {
    if (!upstream || !fetchImpl) return []
    try {
      const response = await fetchWithTimeout(fetchImpl, upstream + '/api/site', { headers: { Accept: 'application/json' } }, 3500)
      if (!response.ok) return []
      const data = await response.json()
      return data && Array.isArray(data.tickets) ? data.tickets : []
    } catch (error) {
      console.warn('Tracking upstream unavailable while loading /api/site:', error instanceof Error ? error.message : error)
      return []
    }
  }

  async function proxyTracking(request, url) {
    if (!fetchImpl) throw new HttpError(503, 'The tracking service is temporarily unavailable.')
    const target = upstream + url.pathname + url.search
    const headers = {}
    for (const [key, value] of request.headers) {
      if (['host', 'connection', 'content-length', 'accept-encoding'].includes(key.toLowerCase())) continue
      headers[key] = value
    }
    try {
      const init = { method: request.method, headers }
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        init.body = await request.arrayBuffer()
      }
      const response = await fetchWithTimeout(fetchImpl, target, init, 5000)
      const body = await response.arrayBuffer()
      return new Response(body, {
        status: response.status,
        headers: {
          ...JSON_HEADERS,
          'Content-Type': response.headers.get('content-type') || JSON_HEADERS['Content-Type'],
        },
      })
    } catch (error) {
      console.warn('Tracking upstream unavailable:', error instanceof Error ? error.message : error)
      throw new HttpError(503, 'The tracking service is temporarily unavailable.')
    }
  }

  async function loadGames(sb) {
    // A failed games read is surfaced to the client as `gamesError` instead of
    // being flattened to an empty list: customers must be able to tell
    // "no published games" apart from "the catalog database is unreachable".
    try {
      const [games, images] = await Promise.all([
        sb.publicSelect('public_games', 'select=*&order=title'),
        sb.publicSelect('public_game_images', 'select=game_id,storage_path,image_kind,sort_order&order=sort_order'),
      ])
      return { games: mapPublicGames(games, images, sb.url), error: null }
    } catch (error) {
      console.error('Public games unavailable while loading /api/site:', error instanceof Error ? error.message : error)
      return {
        games: [],
        error:
          'The PC games catalog could not be read from the database right now. This is a connection problem, not an empty collection.',
      }
    }
  }

  async function loadServices(sb) {
    // Same honesty rule as games: a failed read is reported, never shown as an empty
    // service centre. The page then offers a retry and the WhatsApp fallback.
    try {
      const rows = await sb.publicSelect('public_services', 'select=*&order=sort_order')
      return { services: mapPublicServices(rows), error: null }
    } catch (error) {
      console.error('Public services unavailable while loading /api/site:', error instanceof Error ? error.message : error)
      return {
        services: [],
        error:
          'The service centre price list could not be read from the database right now. This is a connection problem, not an empty list.',
      }
    }
  }

  async function loadProjects(sb) {
    try {
      const rows = await sb.publicSelect('public_portfolio', 'select=*&order=sort_order')
      return mapPublicProjects(rows)
    } catch (error) {
      console.warn('Public portfolio unavailable while loading /api/site:', error instanceof Error ? error.message : error)
      return []
    }
  }

  async function loadPulse(sb) {
    try {
      const stats = await sb.publicRpc('public_service_stats', {})
      return mapPublicPulse(stats)
    } catch (error) {
      console.warn('Public service stats unavailable while loading /api/site:', error instanceof Error ? error.message : error)
      return null
    }
  }

  async function requireAdmin(request) {
    const sb = supabase()
    const header = request.headers.get('authorization') || ''
    const match = header.match(/^Bearer\s+(\S+)$/i)
    if (!match) throw new HttpError(401, 'Sign in to access staff records.')
    const token = match[1]
    let user
    try {
      user = await sb.getUser(token)
    } catch (error) {
      console.error('Supabase auth check failed:', error instanceof Error ? error.message : error)
      throw new HttpError(503, 'The staff sign-in service is temporarily unavailable.')
    }
    if (!user || !user.id) throw new HttpError(401, 'Sign in to access staff records.')
    let profile
    try {
      profile = await sb.selectAs(
        'profiles',
        'select=role&id=eq.' + encodeURIComponent(user.id) + '&limit=1',
        token,
      )
    } catch (error) {
      if (error instanceof SupabaseRequestError && (error.status === 401 || error.status === 403)) {
        throw new HttpError(401, 'Sign in to access staff records.')
      }
      console.error('Supabase admin role check failed:', error instanceof Error ? error.message : error)
      throw new HttpError(503, 'The staff sign-in service is temporarily unavailable.')
    }
    if (!Array.isArray(profile) || profile[0]?.role !== 'admin') {
      throw new HttpError(403, 'This account is not authorized to administer the website.')
    }
    return { sb, token, user }
  }

  async function assertUniqueSku(sb, token, sku, excludeId) {
    // Case-insensitive duplicate check. Quote the value for PostgREST when it
    // contains reserved syntax characters; the JS comparison below is the final
    // word and the products.sku unique index still backstops exact duplicates.
    const quoted = /[,.:()"\\]/.test(sku) ? '"' + sku.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"' : sku
    const query =
      'select=id,sku&sku=ilike.' + encodeURIComponent(quoted) + '&limit=100' + (excludeId ? '&id=neq.' + excludeId : '')
    const rows = await callAdmin(() => sb.selectAs('products', query, token))
    const lowered = sku.toLowerCase()
    if (Array.isArray(rows) && rows.some((row) => String(row.sku || '').toLowerCase() === lowered)) {
      throw new HttpError(409, 'That SKU is already assigned to another product.')
    }
  }

  async function audit(sb, token, user, action, entityType, entityId) {
    try {
      await sb.insertAs(
        'admin_activity_logs',
        { actor_id: user.id, action, entity_type: entityType, entity_id: entityId },
        token,
      )
    } catch (error) {
      console.warn('Admin audit log failed:', error instanceof Error ? error.message : error)
    }
  }

  async function dispatch(request, url) {
    const method = request.method
    const pathname = url.pathname

    if (method !== 'GET' && method !== 'HEAD') {
      if (request.headers.get('sec-fetch-site') === 'cross-site') {
        throw new HttpError(403, 'Cross-site requests are unavailable.')
      }
      const origin = request.headers.get('origin')
      if (origin) {
        let originUrl
        try {
          originUrl = new URL(origin)
        } catch {
          throw new HttpError(403, 'Open the website directly before submitting this request.')
        }
        if (url.host !== originUrl.host) {
          throw new HttpError(403, 'Open the website directly before submitting this request.')
        }
      }
    }

    /* --------------------------- public site catalog -------------------------- */
    if (method === 'GET' && pathname === '/api/site') {
      const sb = supabase()
      let products
      let images
      try {
        ;[products, images] = await Promise.all([
          sb.publicSelect('public_catalog', 'select=*&order=updated_at.desc'),
          sb.publicSelect('public_product_images', 'select=product_id,storage_path,alt_text,is_primary,sort_order&order=sort_order'),
        ])
      } catch (error) {
        console.error('Public catalog read failed:', error instanceof Error ? error.message : error)
        throw new HttpError(503, 'The online catalog is temporarily unavailable.')
      }
      const [gamesResult, servicesResult, projects, pulse, tickets] = await Promise.all([
        loadGames(sb),
        loadServices(sb),
        loadProjects(sb),
        loadPulse(sb),
        loadTicketsFromUpstream(),
      ])
      return json({
        tickets,
        products: mapPublicCatalog(products, images, sb.url),
        games: gamesResult.games,
        gamesError: gamesResult.error,
        services: servicesResult.services,
        servicesError: servicesResult.error,
        projects,
        pulse,
        demo: false,
      })
    }

    /* --------------------------- public booking request ----------------------- */
    if (method === 'POST' && pathname === '/api/bookings') {
      const sb = supabase()
      const body = await readJsonBody(request)
      let input
      try {
        input = parseBookingInput(body)
      } catch (error) {
        if (error instanceof ServiceInputError) throw new HttpError(400, error.message)
        throw error
      }
      let created
      try {
        created = await sb.publicRpc('create_service_booking', { payload: input })
      } catch (error) {
        if (error instanceof SupabaseRequestError) {
          const code = error.code
          if (code === '22023' || code === '23514' || error.status === 400) {
            // The database re-validates everything, including rate limits and price
            // snapshots, and its message is safe to show to the customer.
            throw new HttpError(400, error.message)
          }
        }
        console.error('Service booking failed:', error instanceof Error ? error.message : error)
        throw new HttpError(503, 'The booking service is temporarily unavailable. Please contact us on WhatsApp.')
      }
      const booking = Array.isArray(created) ? created[0] : created
      if (!booking || typeof booking !== 'object' || !booking.reference) {
        throw new HttpError(503, 'The booking service is temporarily unavailable. Please contact us on WhatsApp.')
      }
      return json(booking, 201)
    }

    /* ------------------------------- tracking -------------------------------- */
    if (method === 'GET' && pathname === '/api/tracking') {
      if (upstream) return proxyTracking(request, url)
      // No Node upstream: use the Supabase tracking RPCs (same RPCs the browser
      // uses in cloud mode). The codes must be the full high-entropy code.
      const sb = supabase()
      const code = String(url.searchParams.get('ref') ?? '').trim().toUpperCase()
      if (!code) throw new HttpError(400, 'Enter a valid tracking ID.')
      const ip = request.headers.get('cf-connecting-ip')?.trim()
      if (!ip) throw new HttpError(503, 'The tracking service is temporarily unavailable.')
      const rpcHeaders = { 'X-Forwarded-For': ip }
      let raw = null
      try {
        if (code.startsWith('BT-')) {
          raw = await sb.publicRpc('track_repair', { p_code: code }, rpcHeaders)
        } else if (code.startsWith('SW-')) {
          raw = await sb.publicRpc('track_software_project', { p_code: code }, rpcHeaders)
        }
      } catch (error) {
        console.warn('Supabase tracking lookup failed:', error instanceof Error ? error.message : error)
        throw new HttpError(503, 'The tracking service is temporarily unavailable.')
      }
      if (!raw || typeof raw !== 'object') throw new HttpError(404, 'No public record matches that ID.')
      return json(mapTrackingRpc(raw))
    }

    if (method === 'POST' && pathname === '/api/tracking/access') {
      if (upstream) return proxyTracking(request, url)
      // Private-key unlock is a legacy SQLite workflow. The Supabase schema uses
      // high-entropy tracking codes with public progress-only lookups.
      throw new HttpError(404, 'The tracking ID or private access key was not recognised.')
    }

    /* ------------------------------ staff session ---------------------------- */
    if (method === 'GET' && pathname === '/api/session') {
      const sb = supabase()
      const header = request.headers.get('authorization') || ''
      const match = header.match(/^Bearer\s+(\S+)$/i)
      if (!match) return json({ email: null })
      try {
        const user = await sb.getUser(match[1])
        if (!user?.id) return json({ email: null })
        const profile = await sb.selectAs('profiles', 'select=role&id=eq.' + encodeURIComponent(user.id) + '&limit=1', match[1])
        return json({ email: Array.isArray(profile) && profile[0]?.role === 'admin' ? user.email || null : null })
      } catch (error) {
        if (error instanceof SupabaseRequestError && (error.status === 401 || error.status === 403)) {
          return json({ email: null })
        }
        console.error('Session lookup failed:', error instanceof Error ? error.message : error)
        throw new HttpError(503, 'The staff sign-in service is temporarily unavailable.')
      }
    }

    /* --------------------------- staff product catalog ----------------------- */
    if (pathname === '/api/admin/products' && (method === 'GET' || method === 'POST')) {
      const { sb, token, user } = await requireAdmin(request)
      if (method === 'GET') {
        const rows = await callAdmin(() => sb.selectAs('products', 'select=*&order=updated_at.desc', token))
        return json(Array.isArray(rows) ? rows : [])
      }
      const body = await readJsonBody(request)
      const payload = createProductPayload(body)
      await assertUniqueSku(sb, token, payload.sku)
      const created = await callAdmin(() => sb.insertAs('products', payload, token))
      const row = Array.isArray(created) ? created[0] : created
      if (!row || !row.id) throw new HttpError(503, 'The catalog service is temporarily unavailable.')
      await audit(sb, token, user, 'product.created', 'products', row.id)
      return json(row, 201)
    }

    const productMatch = pathname.match(/^\/api\/admin\/products\/([^/]+)$/)
    if (productMatch && (method === 'PUT' || method === 'PATCH' || method === 'DELETE')) {
      const id = decodeURIComponent(productMatch[1])
      if (!isValidUuid(id)) throw new HttpError(404, 'This product no longer exists.')
      const { sb, token, user } = await requireAdmin(request)
      if (method === 'DELETE') {
        const archived = await callAdmin(() =>
          sb.patchAs('products', 'id=eq.' + id, { is_archived: true, is_published: false }, token),
        )
        if (!Array.isArray(archived) || !archived[0]) throw new HttpError(404, 'This product no longer exists.')
        await audit(sb, token, user, 'product.archived', 'products', id)
        return json({})
      }
      const body = await readJsonBody(request)
      const existing = await callAdmin(() =>
        sb.selectAs('products', 'select=*&id=eq.' + id + '&limit=1', token),
      )
      if (!Array.isArray(existing) || !existing[0]) throw new HttpError(404, 'This product no longer exists.')
      const patch = updateProductPayload(body, existing[0])
      if (!Object.keys(patch).length) throw new HttpError(400, 'No product changes were provided.')
      if (patch.sku !== undefined) await assertUniqueSku(sb, token, patch.sku, id)
      const updated = await callAdmin(() => sb.patchAs('products', 'id=eq.' + id, patch, token))
      const row = Array.isArray(updated) ? updated[0] : updated
      if (!row) throw new HttpError(404, 'This product no longer exists.')
      await audit(sb, token, user, 'product.updated', 'products', id)
      return json(row)
    }

    /* --------------------------- staff work showcase ----------------------- */
    if (pathname === '/api/admin/works' && (method === 'GET' || method === 'POST')) {
      const { sb, token, user } = await requireAdmin(request)
      if (method === 'GET') {
        const rows = await callAdmin(() => sb.selectAs('portfolio_projects', 'select=*&order=sort_order,created_at', token))
        return json(Array.isArray(rows) ? rows : [])
      }
      const body = await readJsonBody(request)
      const payload = createWorkPayload(body)
      const created = await callAdmin(() => sb.insertAs('portfolio_projects', payload, token))
      const row = Array.isArray(created) ? created[0] : created
      if (!row || !row.id) throw new HttpError(503, 'The work showcase service is temporarily unavailable.')
      await audit(sb, token, user, 'work.created', 'portfolio_projects', row.id)
      return json(row, 201)
    }

    const workMatch = pathname.match(/^\/api\/admin\/works\/([^/]+)$/)
    if (workMatch && (method === 'PUT' || method === 'PATCH' || method === 'DELETE')) {
      const id = decodeURIComponent(workMatch[1])
      if (!isValidUuid(id)) throw new HttpError(404, 'This work no longer exists.')
      const { sb, token, user } = await requireAdmin(request)
      if (method === 'DELETE') {
        const archived = await callAdmin(() =>
          sb.patchAs('portfolio_projects', 'id=eq.' + id, { is_published: false }, token),
        )
        if (!Array.isArray(archived) || !archived[0]) throw new HttpError(404, 'This work no longer exists.')
        await audit(sb, token, user, 'work.archived', 'portfolio_projects', id)
        return json({})
      }
      const body = await readJsonBody(request)
      const existing = await callAdmin(() =>
        sb.selectAs('portfolio_projects', 'select=*&id=eq.' + id + '&limit=1', token),
      )
      if (!Array.isArray(existing) || !existing[0]) throw new HttpError(404, 'This work no longer exists.')
      const patch = updateWorkPayload(body, existing[0])
      if (!Object.keys(patch).length) throw new HttpError(400, 'No work changes were provided.')
      const updated = await callAdmin(() => sb.patchAs('portfolio_projects', 'id=eq.' + id, patch, token))
      const row = Array.isArray(updated) ? updated[0] : updated
      if (!row) throw new HttpError(404, 'This work no longer exists.')
      await audit(sb, token, user, 'work.updated', 'portfolio_projects', id)
      return json(row)
    }

    /* ---------------------------- staff game catalog ------------------------ */
    if (pathname === '/api/admin/games' && (method === 'GET' || method === 'POST')) {
      const { sb, token, user } = await requireAdmin(request)
      if (method === 'GET') {
        const rows = await callAdmin(() => sb.selectAs('games', 'select=*&order=created_at.desc', token))
        const games = Array.isArray(rows) ? rows : []
        let covers = []
        try {
          covers = await callAdmin(() =>
            sb.selectAs('game_images', 'select=game_id,image_kind,storage_path,rights_verified&image_kind=eq.cover&limit=500', token),
          )
        } catch (error) {
          console.warn('game cover lookup failed:', error instanceof Error ? error.message : error)
        }
        const idToSlug = {}
        for (const game of games) idToSlug[game.id] = game.slug
        const coversBySlug = {}
        for (const image of Array.isArray(covers) ? covers : []) {
          const slug = idToSlug[image.game_id]
          if (slug && !coversBySlug[slug]) {
            coversBySlug[slug] = {
              storage_path: image.storage_path,
              rights_verified: Boolean(image.rights_verified),
            }
          }
        }
        return json({ games, covers: coversBySlug })
      }
      const body = await readJsonBody(request)
      try {
        const payload = createGamePayload(body)
        if (payload.is_published) {
          throw new GameInputError(
            'A new game starts as a draft: save it, upload a rights-verified cover image, then publish it from the review tab.',
          )
        }
        await assertUniqueGameSlug(sb, token, payload.slug)
        const created = await callAdmin(() => sb.insertAs('games', payload, token))
        const row = Array.isArray(created) ? created[0] : created
        if (!row || !row.id) throw new HttpError(503, 'The games catalog service is temporarily unavailable.')
        await audit(sb, token, user, 'game.created', 'games', row.id)
        return json(row, 201)
      } catch (error) {
        if (error instanceof GameInputError) throw new HttpError(400, error.message)
        throw error
      }
    }

    if (pathname === '/api/admin/games/import' && method === 'POST') {
      const { sb, token, user } = await requireAdmin(request)
      const body = await readJsonBody(request, 512_000)
      const incoming = Array.isArray(body?.games) ? body.games : Array.isArray(body) ? body : null
      if (!incoming) throw new HttpError(400, 'Send { "games": [ ... ] } with the records you want to import.')
      if (!incoming.length) throw new HttpError(400, 'The import list is empty.')
      if (incoming.length > 40) throw new HttpError(400, 'Import at most 40 games per request — split larger lists into batches.')

      const imported = []
      const skipped = []
      for (const entry of incoming) {
        try {
          const candidate = createGamePayload(entry)
          const existingRows = await callAdmin(() =>
            sb.selectAs('games', 'select=*&slug=eq.' + encodeURIComponent(candidate.slug) + '&limit=1', token),
          )
          const existing = Array.isArray(existingRows) ? existingRows[0] : null
          const payload = existing ? updateGamePayload(entry, existing) : candidate
          if (payload.is_published) {
            if (!existing?.id) {
              throw new GameInputError('New games are imported as drafts — upload a cover and publish from the review tab.')
            }
            if (!(await hasRightsCover(sb, token, existing.id))) {
              throw new GameInputError('No rights-verified cover image is in the image library for this game.')
            }
          }
          if (existing?.id) {
            const updated = await callAdmin(() => sb.patchAs('games', 'id=eq.' + existing.id, payload, token))
            const row = Array.isArray(updated) ? updated[0] : null
            if (row) imported.push({ slug: payload.slug, id: row.id, action: 'updated' })
          } else {
            const created = await callAdmin(() => sb.insertAs('games', payload, token))
            const row = Array.isArray(created) ? created[0] : created
            if (row?.id) imported.push({ slug: payload.slug, id: row.id, action: 'created' })
          }
        } catch (error) {
          skipped.push({
            slug: typeof entry?.slug === 'string' ? entry.slug : String(entry?.title ?? 'unknown'),
            error: error instanceof Error ? error.message : 'Import failed.',
          })
        }
      }
      if (imported.length) await audit(sb, token, user, 'game.imported', 'games', null)
      return json({ imported, skipped })
    }

    const gameMatch = pathname.match(/^\/api\/admin\/games\/([^/]+)$/)
    if (gameMatch && (method === 'PUT' || method === 'PATCH' || method === 'DELETE')) {
      const id = decodeURIComponent(gameMatch[1])
      if (!isValidUuid(id)) throw new HttpError(404, 'This game no longer exists.')
      const { sb, token, user } = await requireAdmin(request)
      if (method === 'DELETE') {
        const archived = await callAdmin(() =>
          sb.patchAs('games', 'id=eq.' + id, { is_archived: true, is_published: false }, token),
        )
        if (!Array.isArray(archived) || !archived[0]) throw new HttpError(404, 'This game no longer exists.')
        await audit(sb, token, user, 'game.archived', 'games', id)
        return json({})
      }
      const body = await readJsonBody(request)
      const existing = await callAdmin(() => sb.selectAs('games', 'select=*&id=eq.' + id + '&limit=1', token))
      if (!Array.isArray(existing) || !existing[0]) throw new HttpError(404, 'This game no longer exists.')
      try {
        const patch = updateGamePayload(body, existing[0])
        await assertUniqueGameSlug(sb, token, patch.slug, id)
        if (patch.is_published && !(await hasRightsCover(sb, token, id))) {
          throw new GameInputError(
            'This game cannot be published yet: no rights-verified cover image is in the image library. Upload the cover and confirm its rights first.',
          )
        }
        const updated = await callAdmin(() => sb.patchAs('games', 'id=eq.' + id, patch, token))
        const row = Array.isArray(updated) ? updated[0] : updated
        if (!row) throw new HttpError(404, 'This game no longer exists.')
        await audit(sb, token, user, 'game.updated', 'games', id)
        return json(row)
      } catch (error) {
        if (error instanceof GameInputError) throw new HttpError(400, error.message)
        throw error
      }
    }

    /* --------------------------- staff service centre ----------------------- */
    if (pathname === '/api/admin/services' && (method === 'GET' || method === 'POST')) {
      const { sb, token, user } = await requireAdmin(request)
      if (method === 'GET') {
        const rows = await callAdmin(() =>
          sb.selectAs('service_packages', 'select=*&order=category&order=sort_order', token),
        )
        return json(Array.isArray(rows) ? rows : [])
      }
      const body = await readJsonBody(request)
      let payload
      try {
        payload = parseServicePackagePatch(body, {})
      } catch (error) {
        if (error instanceof ServiceInputError) throw new HttpError(400, error.message)
        throw error
      }
      if (!payload.slug) throw new HttpError(400, 'Enter a slug for the new service.')
      if (!payload.name) throw new HttpError(400, 'Enter the service name.')
      if (!payload.category) throw new HttpError(400, 'Choose a service category.')
      if (payload.price_from_lkr === undefined) throw new HttpError(400, 'Enter a starting price in LKR.')
      const created = await callAdmin(() => sb.insertAs('service_packages', payload, token))
      const row = Array.isArray(created) ? created[0] : created
      if (!row?.id) throw new HttpError(503, 'The service centre is temporarily unavailable.')
      await audit(sb, token, user, 'service.created', 'service_packages', row.id)
      return json(row, 201)
    }

    const serviceMatch = pathname.match(/^\/api\/admin\/services\/([^/]+)$/)
    if (serviceMatch && (method === 'PUT' || method === 'PATCH' || method === 'DELETE')) {
      const id = decodeURIComponent(serviceMatch[1])
      if (!isValidUuid(id)) throw new HttpError(404, 'This service no longer exists.')
      const { sb, token, user } = await requireAdmin(request)
      if (method === 'DELETE') {
        const archived = await callAdmin(() =>
          sb.patchAs('service_packages', 'id=eq.' + id, { is_archived: true, is_published: false }, token),
        )
        if (!Array.isArray(archived) || !archived[0]) throw new HttpError(404, 'This service no longer exists.')
        await audit(sb, token, user, 'service.archived', 'service_packages', id)
        return json({})
      }
      const body = await readJsonBody(request)
      const existing = await callAdmin(() =>
        sb.selectAs('service_packages', 'select=*&id=eq.' + id + '&limit=1', token),
      )
      if (!Array.isArray(existing) || !existing[0]) throw new HttpError(404, 'This service no longer exists.')
      let patch
      try {
        patch = parseServicePackagePatch(body, existing[0])
      } catch (error) {
        if (error instanceof ServiceInputError) throw new HttpError(400, error.message)
        throw error
      }
      if (!Object.keys(patch).length) throw new HttpError(400, 'No service changes were provided.')
      const updated = await callAdmin(() => sb.patchAs('service_packages', 'id=eq.' + id, patch, token))
      const row = Array.isArray(updated) ? updated[0] : updated
      if (!row) throw new HttpError(404, 'This service no longer exists.')
      await audit(sb, token, user, 'service.updated', 'service_packages', id)
      return json(row)
    }

    if (pathname === '/api/admin/bookings' && method === 'GET') {
      const { sb, token } = await requireAdmin(request)
      const rows = await callAdmin(() =>
        sb.selectAs('service_bookings', 'select=*&order=created_at.desc&limit=200', token),
      )
      return json(Array.isArray(rows) ? rows : [])
    }

    const bookingMatch = pathname.match(/^\/api\/admin\/bookings\/([^/]+)$/)
    if (bookingMatch && (method === 'PUT' || method === 'PATCH')) {
      const id = decodeURIComponent(bookingMatch[1])
      if (!isValidUuid(id)) throw new HttpError(404, 'This booking no longer exists.')
      const { sb, token, user } = await requireAdmin(request)
      const body = await readJsonBody(request)
      const patch = {}
      if (body.status !== undefined) {
        const status = String(body.status).trim().toLowerCase()
        if (!SERVICE_BOOKING_STATUSES.includes(status)) {
          throw new HttpError(400, `Status must be one of: ${SERVICE_BOOKING_STATUSES.join(', ')}.`)
        }
        patch.status = status
      }
      if (body.internalNotes !== undefined || body.internal_notes !== undefined) {
        patch.internal_notes = String(body.internalNotes ?? body.internal_notes ?? '').slice(0, 2000)
      }
      if (!Object.keys(patch).length) throw new HttpError(400, 'Send a status or internal notes to update.')
      const updated = await callAdmin(() => sb.patchAs('service_bookings', 'id=eq.' + id, patch, token))
      const row = Array.isArray(updated) ? updated[0] : updated
      if (!row) throw new HttpError(404, 'This booking no longer exists.')
      await audit(sb, token, user, 'booking.updated', 'service_bookings', id)
      return json(row)
    }

    throw new HttpError(404, 'The requested resource is unavailable.')
  }

  return async function handleRequest(request) {
    try {
      const url = new URL(request.url)
      return await dispatch(request, url)
    } catch (error) {
      if (error instanceof HttpError) return json({ error: error.message }, error.status)
      if (error instanceof ProductInputError) return json({ error: error.message }, 400)
      if (error instanceof WorkInputError) return json({ error: error.message }, 400)
      if (error instanceof ServiceInputError) return json({ error: error.message }, 400)
      if (error instanceof SupabaseRequestError) {
        const mapped = mapAdminSupabaseError(error)
        if (mapped instanceof HttpError) return json({ error: mapped.message }, mapped.status)
      }
      console.error('Website API error:', error)
      return json({ error: 'The server could not complete your request.' }, 500)
    }
  }
}
