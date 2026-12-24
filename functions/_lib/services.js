/**
 * Service-centre catalog and booking helpers shared by the Cloudflare Pages Function,
 * the Vite dev adapter, the legacy SQLite server and Node tests.
 *
 * Service packages are a separate product type from physical products: they carry no
 * stock quantity and are never written into `public.products`.
 */

export const SERVICE_CATEGORIES = ['pc', 'laptop', 'addon', 'care', 'windows', 'home']
export const SERVICE_DEVICE_TYPES = ['laptop', 'desktop', 'other']
export const SERVICE_BOOKING_STATUSES = ['pending', 'confirmed', 'in_progress', 'completed', 'cancelled']
export const SERVICE_ICONS = [
  'sparkles', 'wrench', 'gamepad', 'zap', 'monitor', 'laptop', 'download', 'stethoscope',
  'hard-drive', 'cpu', 'thermometer', 'clock', 'truck', 'clipboard', 'calendar', 'rocket',
  'gauge', 'shield', 'home',
]

export class ServiceInputError extends Error {
  constructor(message) {
    super(message)
    this.name = 'ServiceInputError'
  }
}

const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{2,79}$/
/** Sri Lankan mobile or landline number in local or +94 form. */
const PHONE_PATTERN = /^(?:\+?94|0)[0-9]{9}$/

const trimTo = (value, maximum) => String(value ?? '').trim().slice(0, maximum)

const asNumber = (value) => {
  if (value === null || value === undefined || value === '') return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

const asTextArray = (value) => {
  if (Array.isArray(value)) return value.map((item) => String(item)).filter(Boolean)
  return []
}

/** Database row (or fixture record) -> the public ServicePackage shape. */
export function mapServiceRow(row) {
  return {
    id: row.id ?? row.slug,
    type: 'service',
    slug: row.slug,
    name: row.name,
    nameSi: row.name_si ?? row.nameSi ?? '',
    category: row.category,
    summary: row.summary ?? '',
    summarySi: row.summary_si ?? row.summarySi ?? '',
    description: row.description ?? '',
    priceType: row.price_type ?? row.priceType ?? 'range',
    priceFrom: asNumber(row.price_from_lkr ?? row.priceFrom) ?? 0,
    priceTo: asNumber(row.price_to_lkr ?? row.priceTo),
    priceNote: row.price_note ?? row.priceNote ?? '',
    features: asTextArray(row.features),
    suitableFor: row.suitable_for ?? row.suitableFor ?? '',
    suitableForSi: row.suitable_for_si ?? row.suitableForSi ?? '',
    deviceTypes: asTextArray(row.device_types ?? row.deviceTypes),
    warranty: row.warranty ?? '',
    badge: row.badge ?? null,
    icon: row.icon ?? 'wrench',
    isAddon: Boolean(row.is_addon ?? row.isAddon),
    isFeatured: Boolean(row.is_featured ?? row.isFeatured),
    isBookable: row.is_bookable === undefined ? row.isBookable !== false : Boolean(row.is_bookable),
    sortOrder: asNumber(row.sort_order ?? row.sortOrder) ?? 0,
    updatedAt: row.updated_at ?? row.updatedAt ?? null,
  }
}

export function mapPublicServices(rows) {
  return (rows || []).map(mapServiceRow)
}

const formatLkr = (value) =>
  new Intl.NumberFormat('en-LK', { maximumFractionDigits: 0 }).format(Number(value) || 0)

/** "Rs. 800 – 1,500", "Rs. 500", "Rs. 1,000 – 3,000 / month". */
export function servicePriceLabel(service) {
  const from = Number(service.priceFrom ?? service.price_from_lkr ?? 0)
  const to = asNumber(service.priceTo ?? service.price_to_lkr)
  const type = service.priceType ?? service.price_type ?? 'range'
  if (type === 'fixed' || to === null || to === from) return `Rs. ${formatLkr(from)}`
  const range = `Rs. ${formatLkr(from)} – ${formatLkr(to)}`
  return type === 'month' ? `${range} / month` : range
}

/**
 * Validate a public booking request. Returns the normalised payload or throws a
 * ServiceInputError with a customer-readable message.
 */
export function parseBookingInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ServiceInputError('Send the booking details as JSON.')
  }
  const slug = trimTo(body.service_slug ?? body.serviceSlug, 80).toLowerCase()
  if (!SLUG_PATTERN.test(slug)) throw new ServiceInputError('Choose the service you need.')

  const customerName = trimTo(body.customer_name ?? body.customerName, 120)
  if (customerName.length < 2) throw new ServiceInputError('Enter your name (2-120 characters).')

  const phone = trimTo(body.customer_phone ?? body.customerPhone, 24).replace(/[^0-9+]/g, '')
  if (!PHONE_PATTERN.test(phone)) {
    throw new ServiceInputError('Enter a valid Sri Lankan phone number, for example 0771234567.')
  }

  const location = trimTo(body.customer_location ?? body.customerLocation, 160)
  if (location.length < 2) throw new ServiceInputError('Enter your location (2-160 characters).')

  const deviceType = trimTo(body.device_type ?? body.deviceType, 16).toLowerCase() || 'laptop'
  if (!SERVICE_DEVICE_TYPES.includes(deviceType)) {
    throw new ServiceInputError('Choose laptop, desktop or other device.')
  }

  const problem = trimTo(body.problem, 2000)
  const preferredDateRaw = trimTo(body.preferred_date ?? body.preferredDate, 10)
  let preferredDate = null
  if (preferredDateRaw) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(preferredDateRaw)) {
      throw new ServiceInputError('Choose a valid preferred date.')
    }
    const parsed = new Date(`${preferredDateRaw}T00:00:00Z`)
    if (Number.isNaN(parsed.getTime())) throw new ServiceInputError('Choose a valid preferred date.')
    const today = new Date()
    const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
    if (parsed.getTime() < todayUtc) throw new ServiceInputError('The preferred date cannot be in the past.')
    preferredDate = preferredDateRaw
  }

  const visitType = trimTo(body.visit_type ?? body.visitType, 16).toLowerCase() === 'home' ? 'home' : 'workshop'

  return {
    service_slug: slug,
    customer_name: customerName,
    customer_phone: phone,
    customer_location: location,
    device_type: deviceType,
    preferred_date: preferredDate,
    problem,
    visit_type: visitType,
  }
}

/** Server-side validation for staff edits of a service package. */
export function parseServicePackagePatch(body, existing = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ServiceInputError('Send the service details as JSON.')
  }
  const patch = {}
  const pick = (key) => (body[key] !== undefined ? body[key] : existing[key])

  if (body.slug !== undefined) {
    const slug = trimTo(body.slug, 80).toLowerCase()
    if (!SLUG_PATTERN.test(slug)) throw new ServiceInputError('Use a lowercase slug such as "pc-full-maintenance".')
    patch.slug = slug
  }
  if (body.name !== undefined) {
    const name = trimTo(body.name, 160)
    if (name.length < 2) throw new ServiceInputError('Enter the service name.')
    patch.name = name
  }
  if (body.category !== undefined) {
    const category = trimTo(body.category, 16).toLowerCase()
    if (!SERVICE_CATEGORIES.includes(category)) {
      throw new ServiceInputError(`Choose a category: ${SERVICE_CATEGORIES.join(', ')}.`)
    }
    patch.category = category
  }
  for (const [input, column, max] of [
    ['nameSi', 'name_si', 160], ['summary', 'summary', 400], ['summarySi', 'summary_si', 400],
    ['description', 'description', 4000], ['priceNote', 'price_note', 240],
    ['suitableFor', 'suitable_for', 300], ['suitableForSi', 'suitable_for_si', 300], ['warranty', 'warranty', 160],
  ]) {
    if (body[input] !== undefined) patch[column] = trimTo(body[input], max)
  }
  if (body.priceType !== undefined) {
    const priceType = trimTo(body.priceType, 10).toLowerCase()
    if (!['fixed', 'range', 'month'].includes(priceType)) {
      throw new ServiceInputError('Price type must be fixed, range or month.')
    }
    patch.price_type = priceType
  }
  const priceFrom = body.priceFrom !== undefined ? asNumber(body.priceFrom) : asNumber(existing.price_from_lkr ?? existing.priceFrom)
  if (body.priceFrom !== undefined) {
    if (priceFrom === null || priceFrom < 0) throw new ServiceInputError('Enter a valid starting price in LKR.')
    patch.price_from_lkr = Math.round(priceFrom)
  }
  if (body.priceTo !== undefined) {
    const priceTo = asNumber(body.priceTo)
    if (priceTo !== null && (priceTo < 0 || (priceFrom !== null && priceTo < priceFrom))) {
      throw new ServiceInputError('The upper price must be greater than the starting price.')
    }
    patch.price_to_lkr = priceTo === null ? null : Math.round(priceTo)
  }
  if (body.features !== undefined) patch.features = asTextArray(body.features).slice(0, 40)
  if (body.deviceTypes !== undefined) {
    const deviceTypes = asTextArray(body.deviceTypes).filter((value) => SERVICE_DEVICE_TYPES.includes(value))
    if (!deviceTypes.length) throw new ServiceInputError('Choose at least one device type.')
    patch.device_types = deviceTypes
  }
  if (body.icon !== undefined) {
    const icon = trimTo(body.icon, 32)
    if (!SERVICE_ICONS.includes(icon)) throw new ServiceInputError('Choose a supported icon.')
    patch.icon = icon
  }
  if (body.badge !== undefined) {
    const badge = trimTo(body.badge, 20) || null
    if (badge !== null && !['most_popular', 'best_seller'].includes(badge)) {
      throw new ServiceInputError('Badge must be most_popular, best_seller or empty.')
    }
    patch.badge = badge
  }
  for (const [input, column] of [
    ['isAddon', 'is_addon'], ['isFeatured', 'is_featured'], ['isBookable', 'is_bookable'],
    ['isPublished', 'is_published'], ['isArchived', 'is_archived'],
  ]) {
    if (body[input] !== undefined) patch[column] = Boolean(body[input])
  }
  if (body.sortOrder !== undefined) {
    const sortOrder = asNumber(body.sortOrder)
    if (sortOrder === null) throw new ServiceInputError('Sort order must be a number.')
    patch.sort_order = Math.round(sortOrder)
  }
  void pick
  return patch
}

/** Pre-filled WhatsApp message for a service or a booking enquiry. */
export function serviceWhatsAppMessage(service, options = {}) {
  const { deviceType, note } = options
  const lines = [`Hi Bishop Technologies, I would like to book: ${service.name}`]
  lines.push(`Price: ${servicePriceLabel(service)}`)
  if (service.warranty) lines.push(`Warranty: ${service.warranty}`)
  if (deviceType) lines.push(`Device: ${deviceType}`)
  if (note) lines.push(`Details: ${note}`)
  return lines.join('\n')
}
