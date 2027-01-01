import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Product, Project, Pulse } from './types'
import { normaliseTrackingRef, stages, type PrivateTrackingTicket, type TrackingTicket } from './tracking-model'

export type CatalogGame = {
  id: string
  slug: string
  title: string
  description: string
  platform: string
  release_year: number | null
  developer: string | null
  publisher: string | null
  minimum_requirements: Record<string, string>
  recommended_requirements: Record<string, string>
  selling_price_lkr: number | null
  availability: 'in_stock' | 'out_of_stock' | 'check_availability'
  license_note: string
  cover_url: string | null
  screenshot_urls?: string[]
  series?: string | null
  categories?: string[]
  price_tier?: 'classic' | 'modern' | 'custom' | null
  is_featured?: boolean
  is_published?: boolean
  is_archived?: boolean
  license_verified?: boolean
  requirements_verified?: boolean
  verification_status?: 'pending_verification' | 'verified' | string
  created_at?: string
  updated_at?: string
}

type PublicProduct = {
  id: string; sku: string; name: string; brand: string | null; category_name: string | null
  department: 'computer' | 'mobile' | null; subcategory: string | null; description: string; specifications: Record<string, unknown>
  selling_price_lkr: number | null; availability: 'in_stock' | 'out_of_stock' | 'check_availability'
  warranty: string | null; is_featured: boolean; updated_at: string
}

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
export const supabaseConfigured = Boolean(url && anonKey)
export const supabase: SupabaseClient | null = supabaseConfigured
  ? createClient(url!, anonKey!, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : null

function publicImageUrl(bucket: string, path: string | null | undefined) {
  if (!path || !supabase) return null
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl
}

export async function fetchSupabaseCatalog(): Promise<{ products: Product[]; games: CatalogGame[]; gamesError: string | null }> {
  if (!supabase) throw new Error('Supabase is not configured.')
  const [productsResult, imagesResult, gamesResult, gameImagesResult] = await Promise.all([
    supabase.from('public_catalog').select('*').order('updated_at', { ascending: false }),
    supabase.from('public_product_images').select('product_id,storage_path,alt_text,is_primary,sort_order').order('sort_order'),
    supabase.from('public_games').select('*').order('title'),
    supabase.from('public_game_images').select('game_id,storage_path,image_kind,sort_order').order('sort_order'),
  ])
  // Products are the core of the Store: their failure is fatal. A games failure
  // is reported separately so the UI can say "database unreachable" instead of
  // pretending the collection is empty.
  for (const result of [productsResult, imagesResult]) if (result.error) throw result.error
  const gamesError = gamesResult.error || gameImagesResult.error
    ? 'The PC games catalog could not be read from the database right now. This is a connection problem, not an empty collection.'
    : null
  const imagesByProduct = new Map<string, { path: string; alt: string }>()
  const allImagesByProduct = new Map<string, string[]>()
  for (const image of imagesResult.data ?? []) {
    const previous = imagesByProduct.get(image.product_id)
    if (!previous || image.is_primary) imagesByProduct.set(image.product_id, { path: image.storage_path, alt: image.alt_text })
    const urls=allImagesByProduct.get(image.product_id)||[]
    const fullUrl=publicImageUrl('product-images',image.storage_path)
    if(fullUrl) urls.push(fullUrl)
    allImagesByProduct.set(image.product_id,urls)
  }
  const products: Product[] = (productsResult.data as PublicProduct[] ?? []).map(row => {
    const image = imagesByProduct.get(row.id)
    const specs = Object.entries(row.specifications ?? {}).map(([key, value]) => `${key}: ${String(value)}`).join(' · ')
    return {
      id: row.id, name: row.name, name_si: '', sku: row.sku, category: row.subcategory || row.category_name || 'Accessories',
      brand: row.brand || '', price: row.selling_price_lkr ?? 0, priceLKR: row.selling_price_lkr,
      priceStatus: row.selling_price_lkr == null ? 'on_request' : 'approved',
      // Only the coarse public availability is exposed, never exact stock quantity.
      stock: row.availability === 'in_stock' ? 1 : row.availability === 'out_of_stock' ? 0 : -1,
      availability: row.availability,
      department: row.department === 'mobile' ? 'Mobile Accessories' : 'Computer & Laptop Accessories', detail: [row.description, specs].filter(Boolean).join('\n'),
      image_url: publicImageUrl('product-images', image?.path), image_urls:allImagesByProduct.get(row.id)||[], imageAlt: image?.alt || row.name,
      warranty: row.warranty || '', featured: row.is_featured, published: true, updated_at: row.updated_at,
    }
  })
  const gameCovers = new Map<string, string>()
  const screenshots = new Map<string,string[]>()
  for (const image of gameImagesResult.data ?? []) {
    if (image.image_kind === 'cover' && !gameCovers.has(image.game_id)) gameCovers.set(image.game_id, image.storage_path)
    if (image.image_kind === 'screenshot') { const list=screenshots.get(image.game_id)||[]; const url=publicImageUrl('game-screenshots',image.storage_path); if(url)list.push(url); screenshots.set(image.game_id,list) }
  }
  const games: CatalogGame[] = (gamesResult.data ?? []).map(row => ({
    ...row,
    cover_url: publicImageUrl('game-covers', gameCovers.get(row.id)),
    screenshot_urls:screenshots.get(row.id)||[],
  })) as CatalogGame[]
  return { products, games, gamesError }
}

export async function adminRoleForUser(userId: string) {
  if (!supabase) return false
  const { data, error } = await supabase.from('profiles').select('role').eq('id', userId).maybeSingle()
  if (error) throw error
  return data?.role === 'admin'
}

export type CloudSnapshot = { tickets: TrackingTicket[]; products: Product[]; games: CatalogGame[]; gamesError?: string | null; projects: Project[]; pulse: Pulse; demo: false }

function mapBoardRow(row: any): TrackingTicket {
  const kind = row.kind === 'repair' ? 'repair' : 'project'
  const stage = String(row.stage || stages[kind][0].id)
  const index = stages[kind].findIndex(item => item.id === stage)
  const completedStages = index > 0 ? stages[kind].slice(0, index).map(item => item.id) : []
  return {
    ref: String(row.ref), kind, category: String(row.category || (kind === 'repair' ? 'other' : 'custom')),
    stage, completedStages, progress: Math.max(0, Math.min(100, Number(row.progress) || 0)),
    priority: 'normal', assigned: false,
    startedOn: String(row.started_on || ''), dueOn: row.due_on || null,
    updatedAt: String(row.updated_at || new Date().toISOString()), completedAt: row.completed_at || null,
    latestUpdate: row.latest_update ? { text: String(row.latest_update.text || ''), at: String(row.latest_update.at || '') } : null,
    demo: false,
  }
}

export async function fetchSupabaseSnapshot(): Promise<CloudSnapshot> {
  if (!supabase) throw new Error('Cloud mode is enabled but Supabase credentials are missing.')
  const [catalog, portfolio, stats] = await Promise.all([
    fetchSupabaseCatalog(),
    supabase.from('public_portfolio').select('*').order('sort_order'),
    supabase.rpc('public_service_stats'),
  ])
  if (portfolio.error) throw portfolio.error
  if (stats.error) throw stats.error
  // Tracking records are intentionally never listed publicly. Customers use a high-entropy code with the rate-limited RPC.
  const tickets: TrackingTicket[] = []
  const projects: Project[] = (portfolio.data ?? []).map((row: any) => ({
    id: row.id, title: row.title, title_si: '', client: '', summary: row.summary || '', summary_si: '',
    tags: row.tags || [], year: row.year, url: row.url, gradient: row.gradient,
    published: true, sort: row.sort_order,
    workType: row.work_type === 'repair' ? 'repair' : 'software',
    category: row.category || undefined,
    showcaseCategory: row.showcase_category || undefined,
    description: row.description || '',
    coverImage: row.cover_image_url || null,
    linkLabel: row.link_label || '',
    statusBadge: row.status_badge || undefined,
    highlights: row.highlights || [],
    whatsappMessage: row.whatsapp_message || '',
  }))
  const counts=stats.data as any
  const pulse:Pulse={repairsOpen:Number(counts?.repairsOpen)||0,buildsOpen:Number(counts?.buildsOpen)||0,doneThisWeek:Number(counts?.doneThisWeek)||0,updatedAt:String(counts?.updatedAt||'')}
  return { ...catalog, tickets, projects, pulse, demo: false }
}

export async function cloudSignIn(email: string, password: string) {
  if (!supabase) throw new Error('Supabase is not configured.')
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error || !data.user) throw error || new Error('Sign-in failed.')
  if (!(await adminRoleForUser(data.user.id))) {
    await supabase.auth.signOut()
    throw new Error('This account is not authorized to administer the website.')
  }
  return { id: data.user.id, email: data.user.email || email }
}

export async function currentCloudAdmin() {
  if (!supabase) return null
  const { data, error } = await supabase.auth.getSession()
  if (error) throw error
  const user = data.session?.user
  if (!user) return null
  if (!(await adminRoleForUser(user.id))) {
    await supabase.auth.signOut()
    return null
  }
  return { id: user.id, email: user.email || '' }
}

export const cloudSignOut = async () => { if (supabase) await supabase.auth.signOut() }

/** Current staff access token, forwarded to /api/admin/* so Postgres RLS authorizes writes. */
export async function cloudAccessToken(): Promise<string> {
  if (!supabase) throw new Error('Supabase is not configured.')
  const { data, error } = await supabase.auth.getSession()
  if (error) throw error
  const token = data.session?.access_token
  if (!token) throw new Error('Sign in again to continue.')
  return token
}

export async function cloudAdminList<T = any>(table: string, order = 'updated_at') {
  if (!supabase) throw new Error('Supabase is not configured.')
  const { data, error } = await supabase.from(table).select('*').order(order, { ascending: false })
  if (error) throw error
  return (data || []) as T[]
}

/** The code matched nothing: unknown, not public, or the database rate limit was reached. */
export class TrackingNotFoundError extends Error {}

export async function cloudTrackingLookup(reference: string): Promise<PrivateTrackingTicket> {
  if (!supabase) throw new Error('Supabase is not configured.')
  const code = normaliseTrackingRef(reference)
  const functionName = code.startsWith('BT-') ? 'track_repair' : code.startsWith('SW-') ? 'track_software_project' : ''
  if (!functionName) throw new TrackingNotFoundError('Enter a valid repair (BT-) or software project (SW-) tracking code.')
  const { data, error } = await supabase.rpc(functionName, { p_code: code })
  if (error) throw error
  if (!data) throw new TrackingNotFoundError('Tracking code not found, or too many lookups. Check the code and try again shortly.')
  const raw = data as any
  const kind = raw.kind === 'repair' ? 'repair' : 'project'
  const ticket: PrivateTrackingTicket = {
    ref: raw.ref, kind, category: raw.category || (kind==='repair'?'other':'custom'), stage: raw.stage, displayStage:String(raw.status||raw.stage).replaceAll('_',' '),
    completedStages: [], progress: Number(raw.progress)||0, priority:'normal', assigned:false,
    startedOn:String(raw.startedOn||''), dueOn:raw.dueOn||null, updatedAt:String(raw.updatedAt||''),
    completedAt:raw.completedAt||null, latestUpdate:raw.latestUpdate||null, demo:false,
    title:String(raw.title||''), model:String(raw.model||''), issue:String(raw.issue||''),
    updates:Array.isArray(raw.updates)?raw.updates:[],
  }
  return ticket
}

export async function cloudWarrantyLookup(reference: string) {
  if (!supabase) throw new Error('Supabase is not configured.')
  const code=normaliseTrackingRef(reference)
  if(!code.startsWith('WR-')) throw new Error('Enter a valid warranty reference.')
  const {data,error}=await supabase.rpc('lookup_warranty',{p_reference:code})
  if(error) throw error
  if(!data) throw new Error('Warranty reference not found, or too many lookups. Try again shortly.')
  return data as {item:string;date:string;months:number;expiry:string;status:string;conditions:string}
}
