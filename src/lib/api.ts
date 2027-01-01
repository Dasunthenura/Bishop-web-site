import type { Product, Project, Pulse } from './types'
import type { AdminTrackingTicket, PrivateTrackingTicket, TicketDraft, TrackingTicket } from './tracking-model'
import { cloudTrackingLookup, supabaseConfigured, TrackingNotFoundError, type CatalogGame } from './supabase'
import type { BookingRequest, ServiceBooking, ServicePackage } from './services'

export type SiteSnapshot = {
  tickets: TrackingTicket[]
  products: Product[]
  projects: Project[]
  demo: boolean
  games?: CatalogGame[]
  gamesError?: string | null
  services?: ServicePackage[]
  servicesError?: string | null
  pulse?: Pulse | null
}

export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
  }
}

/** True when the request reached a static host that has no /api Function behind it. */
export const isMissingApi = (error: unknown) =>
  error instanceof ApiError && error.status === 503 && error.message === 'The website service is temporarily unavailable.'

async function api<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  const timeout = AbortSignal.timeout(12_000)
  const response = await fetch('/api' + path, {
    method, signal: signal ? AbortSignal.any([signal, timeout]) : timeout, cache: 'no-store',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new ApiError(503, 'The website service is temporarily unavailable.')
  }
  const data = await response.json()
  if (!response.ok) throw new ApiError(response.status, data.error || 'The website service is temporarily unavailable.')
  return data as T
}

export const fetchSite = () => api<SiteSnapshot>('/site')

/** Public booking request. Returns the pending reference created by the database. */
export const createServiceBooking = (request: BookingRequest) =>
  api<ServiceBooking>('/bookings', 'POST', {
    service_slug: request.serviceSlug,
    customer_name: request.customerName,
    customer_phone: request.customerPhone,
    customer_location: request.customerLocation,
    device_type: request.deviceType,
    preferred_date: request.preferredDate || null,
    problem: request.problem,
    visit_type: request.visitType,
  })
export async function lookupTicket(ref: string, signal?: AbortSignal): Promise<TrackingTicket> {
  if (supabaseConfigured) {
    try { return await cloudTrackingLookup(ref) }
    catch (error) {
      // 404 only when the database answered with no record; network and database failures are 503.
      throw new ApiError(error instanceof TrackingNotFoundError ? 404 : 503, error instanceof Error ? error.message : 'Tracking lookup failed.')
    }
  }
  return api<TrackingTicket>('/tracking?ref=' + encodeURIComponent(ref), 'GET', undefined, signal)
}
export async function unlockTicket(ref: string, key: string, signal?: AbortSignal): Promise<PrivateTrackingTicket> {
  if (supabaseConfigured) return cloudTrackingLookup(ref)
  return api<PrivateTrackingTicket>('/tracking/access', 'POST', { ref, key }, signal)
}

export const getSessionEmail = async () => (await api<{ email: string | null }>('/session')).email
export const signIn = (username: string, password: string) => api<{ email: string }>('/session', 'POST', { username, password })
export const signOut = () => api('/session', 'DELETE')

export const adminListTickets = () => api<AdminTrackingTicket[]>('/admin/tickets')
export const adminSaveTicket = (ticket: TicketDraft) => {
  const endpoint = ticket.id ? '/admin/tickets/' + encodeURIComponent(ticket.id) : '/admin/tickets'
  return api<{ ticket: AdminTrackingTicket; accessKey?: string }>(endpoint, ticket.id ? 'PUT' : 'POST', ticket)
}
export const adminListProducts = () => api<Product[]>('/admin/products')
export const adminSaveProduct = (product: Product) => api<Product>('/admin/products/' + encodeURIComponent(product.id), 'PUT', product)
export const adminDeleteProduct = (id: string) => api('/admin/products/' + encodeURIComponent(id), 'DELETE')
export const adminUploadProductImage = (type: string, data: string) => api<{ image_url: string }>('/admin/uploads', 'POST', { type, data })

/* ------------------------ legacy service-centre admin ---------------------- */
export const adminListServices = () => api<unknown[]>('/admin/services')
export const adminSaveService = (service: unknown, id?: string) =>
  api<unknown>(id ? `/admin/services/${encodeURIComponent(id)}` : '/admin/services', id ? 'PUT' : 'POST', service)
export const adminArchiveService = (id: string) => api<unknown>(`/admin/services/${encodeURIComponent(id)}`, 'DELETE')
export const adminListServiceBookings = () => api<unknown[]>('/admin/bookings')
export const adminUpdateServiceBooking = (id: string, patch: { status?: string; internalNotes?: string }) =>
  api<unknown>(`/admin/bookings/${encodeURIComponent(id)}`, 'PATCH', patch)

/* --------------------- Supabase catalog via /api (Pages Function) --------------------- */

export type CloudProductRecord = Record<string, unknown>

async function staffApi<T>(token: string, path: string, method = 'GET', body?: unknown): Promise<T> {
  const timeout = AbortSignal.timeout(15_000)
  const response = await fetch('/api' + path, {
    method,
    cache: 'no-store',
    signal: timeout,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new ApiError(503, 'The website service is temporarily unavailable.')
  }
  const data = await response.json()
  if (!response.ok) throw new ApiError(response.status, data.error || 'The catalog service is temporarily unavailable.')
  return data as T
}

export const cloudAdminListProducts = (token: string) => staffApi<CloudProductRecord[]>(token, '/admin/products')
export const cloudAdminCreateProduct = (token: string, input: CloudProductRecord) =>
  staffApi<CloudProductRecord>(token, '/admin/products', 'POST', input)
export const cloudAdminUpdateProduct = (token: string, id: string, input: CloudProductRecord) =>
  staffApi<CloudProductRecord>(token, '/admin/products/' + encodeURIComponent(id), 'PUT', input)
export const cloudAdminArchiveProduct = (token: string, id: string) =>
  staffApi<Record<string, never>>(token, '/admin/products/' + encodeURIComponent(id), 'DELETE')

/* ------------------------- Staff work showcase (cloud) --------------------- */

export type CloudWorkRecord = {
  title: string
  summary: string
  description: string
  tags: string[]
  highlights: string[]
  year: string
  url: string | null
  cover_image_url: string | null
  link_label: string
  status_badge: 'live' | 'demo' | 'sample' | 'completed'
  whatsapp_message: string
  work_type: 'software' | 'repair'
  category: 'business' | 'personal' | 'automation' | 'hardware' | 'diagnostics' | 'upgrades'
  showcase_category: 'websites' | 'pos' | 'invitations' | 'cv' | 'automation' | 'repairs'
  gradient: string
  sort_order: number
  is_published: boolean
}

export const cloudAdminListWorks = (token: string) => staffApi<CloudWorkRecord[]>(token, '/admin/works')
export const cloudAdminCreateWork = (token: string, input: CloudWorkRecord) =>
  staffApi<CloudWorkRecord>(token, '/admin/works', 'POST', input)
export const cloudAdminUpdateWork = (token: string, id: string, input: CloudWorkRecord) =>
  staffApi<CloudWorkRecord>(token, '/admin/works/' + encodeURIComponent(id), 'PUT', input)
export const cloudAdminArchiveWork = (token: string, id: string) =>
  staffApi<Record<string, never>>(token, '/admin/works/' + encodeURIComponent(id), 'DELETE')

/* ------------------------- Staff game catalog (cloud) ---------------------- */

export type AdminGameCover = { storage_path: string; rights_verified: boolean }

export const cloudAdminListGames = (token: string) =>
  staffApi<{ games: CatalogGame[]; covers: Record<string, AdminGameCover> }>(token, '/admin/games')

export const cloudAdminCreateGame = (token: string, input: Record<string, unknown>) =>
  staffApi<CatalogGame>(token, '/admin/games', 'POST', input)

export const cloudAdminUpdateGame = (token: string, id: string, input: Record<string, unknown>) =>
  staffApi<CatalogGame>(token, '/admin/games/' + encodeURIComponent(id), 'PUT', input)

export const cloudAdminArchiveGame = (token: string, id: string) =>
  staffApi<Record<string, never>>(token, '/admin/games/' + encodeURIComponent(id), 'DELETE')

export type GameImportResult = {
  imported: { slug: string; id: string; action: 'created' | 'updated' }[]
  skipped: { slug: string; error: string }[]
}

export const cloudAdminImportGames = (token: string, games: unknown[]) =>
  staffApi<GameImportResult>(token, '/admin/games/import', 'POST', { games })

export function pulseFromJobs(jobs: TrackingTicket[]): Pulse {
  const weekAgo = Date.now() - 7 * 86_400_000
  return {
    repairsOpen: jobs.filter(job => job.kind === 'repair' && job.stage !== 'completed').length,
    buildsOpen: jobs.filter(job => job.kind === 'project' && job.stage !== 'completed').length,
    doneThisWeek: jobs.filter(job => job.completedAt && new Date(job.completedAt).getTime() >= weekAgo).length,
    updatedAt: jobs.reduce((latest, job) => job.updatedAt > latest ? job.updatedAt : latest, ''),
  }
}
