/**
 * Service-centre catalog types and shared presentation helpers.
 *
 * Service packages are a distinct product type ("service"), never physical stock.
 * They are priced as a range or a fixed fee, carry no inventory and are booked, not shipped.
 */

export type ServiceCategory = 'pc' | 'laptop' | 'addon' | 'care' | 'windows' | 'home'
export type ServicePriceType = 'fixed' | 'range' | 'month'
export type ServiceBadge = 'most_popular' | 'best_seller' | null
export type ServiceDeviceType = 'laptop' | 'desktop' | 'other'
export type ServiceBookingStatus = 'pending' | 'confirmed' | 'in_progress' | 'completed' | 'cancelled'

export interface ServicePackage {
  id: string
  type: 'service'
  slug: string
  name: string
  nameSi: string
  category: ServiceCategory
  summary: string
  summarySi: string
  description: string
  priceType: ServicePriceType
  /** LKR, whole rupees. */
  priceFrom: number
  priceTo: number | null
  priceNote: string
  features: string[]
  suitableFor: string
  suitableForSi: string
  deviceTypes: ServiceDeviceType[]
  warranty: string
  badge: ServiceBadge
  icon: string
  isAddon: boolean
  isFeatured: boolean
  isBookable: boolean
  sortOrder: number
  updatedAt?: string | null
}

export interface ServiceBooking {
  id: string
  reference: string
  serviceId: string | null
  serviceSlug: string
  serviceName: string
  serviceCategory: string
  quotedPrice: string
  deviceType: ServiceDeviceType
  customerName: string
  customerPhone: string
  customerLocation: string
  preferredDate: string | null
  problem: string
  visitType: 'workshop' | 'home'
  status: ServiceBookingStatus
  internalNotes: string
  createdAt: string
  updatedAt: string
}

export interface BookingRequest {
  serviceSlug: string
  customerName: string
  customerPhone: string
  customerLocation: string
  deviceType: ServiceDeviceType
  preferredDate: string
  problem: string
  visitType: 'workshop' | 'home'
}

export const SERVICE_CATEGORY_ORDER: ServiceCategory[] = ['pc', 'laptop', 'care', 'windows', 'home', 'addon']

/** Icon keys the service cards understand (see components/services/service-icon.tsx). */
export const SERVICE_ICONS = [
  'sparkles', 'wrench', 'gamepad', 'zap', 'monitor', 'laptop', 'download', 'stethoscope',
  'hard-drive', 'cpu', 'thermometer', 'clock', 'truck', 'clipboard', 'calendar', 'rocket',
  'gauge', 'shield', 'home',
] as const

type CategoryMeta = {
  id: ServiceCategory
  number: string
  label: string
  labelSi: string
  blurb: string
  blurbSi: string
}

export const SERVICE_CATEGORY_META: Record<ServiceCategory, CategoryMeta> = {
  pc: {
    id: 'pc', number: '01', label: 'Desktop / PC Services', labelSi: 'ඩෙස්ක්ටොප් / PC සේවා',
    blurb: 'Cleaning, cooling, performance and game-ready setup for desktop PCs.',
    blurbSi: 'ඩෙස්ක්ටොප් PC සඳහා පිරිසිදු කිරීම, සිසිලනය, කාර්ය සාධනය සහ ගේම් සූදානම.',
  },
  laptop: {
    id: 'laptop', number: '02', label: 'Laptop Services', labelSi: 'ලැප්ටොප් සේවා',
    blurb: 'Fan and cooling service, thermal paste, software setup and fault diagnosis.',
    blurbSi: 'fan සහ සිසිලන සේවාව, thermal paste, මෘදුකාංග සැකසුම සහ දෝෂ විමර්ශනය.',
  },
  care: {
    id: 'care', number: '03', label: 'Additional Services & Premium Care', labelSi: 'අමතර සේවා සහ ප්‍රීමියම් රැකවරණය',
    blurb: 'Add-on work, health reports, monthly plans, priority service and FPS tuning.',
    blurbSi: 'අමතර සේවා, සෞඛ්‍ය වාර්තා, මාසික සැලස්ම, ප්‍රමුඛතා සේවා සහ FPS ටියුනින්.',
  },
  windows: {
    id: 'windows', number: '04', label: 'Windows Installation Packages', labelSi: 'Windows ස්ථාපන පැකේජ',
    blurb: 'Three clear packages: fresh install, full software setup, or the complete technician package.',
    blurbSi: 'පැකේජ තුනක්: අලුත් ස්ථාපනය, සම්පූර්ණ මෘදුකාංග සැකසුම, හෝ සම්පූර්ණ තාක්ෂණික පැකේජය.',
  },
  home: {
    id: 'home', number: '05', label: 'Home Visit Service', labelSi: 'ගෙන්වා සේවාව',
    blurb: 'A technician comes to you for repairs, Windows setup and maintenance.',
    blurbSi: 'අලුත්වැඩියා, Windows ස්ථාපනය සහ නඩත්තුව සඳහා තාක්ෂණික නිලධාරියෙක් ඔබ වෙත.',
  },
  addon: {
    id: 'addon', number: '06', label: 'Add-on Services', labelSi: 'අමතර සේවා',
    blurb: 'Individual tasks you can add to any service: installs, upgrades, backup and delivery.',
    blurbSi: 'ඕනෑම සේවාවකට එකතු කළ හැකි තනි කාර්යයන්: ස්ථාපන, උත්ශ්‍රේණි, උපස්ථ සහ බෙදාහැරීම.',
  },
}

export const BADGE_LABEL: Record<Exclude<ServiceBadge, null>, { en: string; si: string }> = {
  most_popular: { en: 'Most Popular', si: 'වඩාත් ජනප්‍රිය' },
  best_seller: { en: 'Best Seller', si: 'වැඩිපුරම අලෙවි වන' },
}

export const BOOKING_STATUS_META: Record<ServiceBookingStatus, { label: string; labelSi: string; tone: string }> = {
  pending: { label: 'Pending', labelSi: 'විමසමින්', tone: 'bg-[#fff4e0] text-[#8a5a00]' },
  confirmed: { label: 'Confirmed', labelSi: 'තහවුරු', tone: 'bg-mint text-emerald-deep' },
  in_progress: { label: 'In Progress', labelSi: 'ක්‍රියාත්මක', tone: 'bg-[#e8f0ff] text-[#1f4f9c]' },
  completed: { label: 'Completed', labelSi: 'අවසන්', tone: 'bg-[#e9f5ea] text-[#256b33]' },
  cancelled: { label: 'Cancelled', labelSi: 'අවලංගු', tone: 'bg-[#fdeceb] text-[#a63a2f]' },
}

export const DEVICE_TYPE_LABEL: Record<ServiceDeviceType, { en: string; si: string }> = {
  laptop: { en: 'Laptop', si: 'ලැප්ටොප්' },
  desktop: { en: 'Desktop PC', si: 'ඩෙස්ක්ටොප් PC' },
  other: { en: 'Other device', si: 'වෙනත් උපාංගයක්' },
}

const lkr = (value: number) => new Intl.NumberFormat('en-LK', { maximumFractionDigits: 0 }).format(Math.max(0, Math.round(value)))

/** "Rs. 800 – 1,500", "Rs. 500", "Rs. 1,000 – 3,000 / month". */
export function servicePriceLabel(service: Pick<ServicePackage, 'priceFrom' | 'priceTo' | 'priceType' | 'priceNote'>, _lang: 'en' | 'si' = 'en') {
  const from = `Rs. ${lkr(service.priceFrom)}`
  if (service.priceType === 'fixed' || service.priceTo === null || service.priceTo === service.priceFrom) return from
  const range = `${from} – ${lkr(service.priceTo)}`
  return service.priceType === 'month' ? `${range} / month` : range
}

/** Numeric value used for sorting and price-band filters (services never have "no price"). */
export const serviceSortPrice = (service: ServicePackage) => service.priceFrom

export function serviceMatchesSearch(service: ServicePackage, rawQuery: string) {
  const query = rawQuery.trim().toLowerCase()
  if (!query) return true
  return [
    service.name, service.nameSi, service.summary, service.summarySi, service.description,
    service.suitableFor, service.suitableForSi, service.warranty, service.category,
    SERVICE_CATEGORY_META[service.category]?.label ?? '',
    ...service.features,
  ].some((value) => String(value || '').toLowerCase().includes(query))
}

export function groupServicesByCategory(services: ServicePackage[]) {
  const groups = new Map<ServiceCategory, ServicePackage[]>()
  for (const service of services) {
    const list = groups.get(service.category) ?? []
    list.push(service)
    groups.set(service.category, list)
  }
  for (const list of groups.values()) list.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
  return SERVICE_CATEGORY_ORDER.filter((category) => groups.has(category)).map((category) => ({
    category,
    meta: SERVICE_CATEGORY_META[category],
    services: groups.get(category) ?? [],
  }))
}

/** Customer-facing WhatsApp text for a package enquiry. */
export function serviceEnquiryMessage(service: ServicePackage, options: { deviceType?: string; note?: string } = {}) {
  const lines = [`Hi Bishop Technologies, I would like to book: ${service.name}`, `Price: ${servicePriceLabel(service)}`]
  if (service.warranty) lines.push(`Warranty: ${service.warranty}`)
  if (options.deviceType) lines.push(`Device: ${options.deviceType}`)
  if (options.note) lines.push(`Details: ${options.note}`)
  return lines.join('\n')
}

/** Message used after a booking request is submitted. */
export function bookingFollowUpMessage(reference: string, service: ServicePackage | undefined, request: BookingRequest) {
  const lines = [
    `Hi Bishop Technologies, I sent a booking request.`,
    `Reference: ${reference}`,
    `Service: ${service?.name ?? request.serviceSlug}`,
  ]
  if (service) lines.push(`Price: ${servicePriceLabel(service)}`)
  lines.push(`Device: ${DEVICE_TYPE_LABEL[request.deviceType]?.en ?? request.deviceType}`)
  lines.push(`Name: ${request.customerName}`)
  lines.push(`Location: ${request.customerLocation}`)
  if (request.preferredDate) lines.push(`Preferred date: ${request.preferredDate}`)
  return lines.join('\n')
}

const PHONE_PATTERN = /^(?:\+?94|0)[0-9]{9}$/

export function normalisePhone(value: string) {
  return value.replace(/[^0-9+]/g, '')
}

/** Client-side field validation. The API and the database validate again. */
export function validateBooking(request: BookingRequest): Record<string, string> {
  const errors: Record<string, string> = {}
  if (!request.serviceSlug) errors.serviceSlug = 'Choose the service you need.'
  if (request.customerName.trim().length < 2) errors.customerName = 'Enter your name.'
  if (!PHONE_PATTERN.test(normalisePhone(request.customerPhone))) {
    errors.customerPhone = 'Enter a valid Sri Lankan number, for example 0771234567.'
  }
  if (request.customerLocation.trim().length < 2) errors.customerLocation = 'Enter your location or town.'
  if (request.problem.length > 2000) errors.problem = 'Keep this under 2000 characters.'
  if (request.preferredDate) {
    const today = new Date()
    const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    if (request.preferredDate < todayKey) errors.preferredDate = 'Choose today or a later date.'
  }
  return errors
}

export const todayInputValue = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export const SERVICE_STORE_CATEGORY = 'Services & Repairs'

/* ------------------------------ staff records ----------------------------- */

type Row = Record<string, unknown>

const rowText = (row: Row, ...keys: string[]) => {
  for (const key of keys) if (row[key] !== undefined && row[key] !== null) return String(row[key])
  return ''
}

const rowNumber = (row: Row, ...keys: string[]) => {
  for (const key of keys) {
    const value = row[key]
    if (value !== undefined && value !== null && value !== '') return Number(value)
  }
  return null
}

const rowBool = (row: Row, ...keys: string[]) => {
  for (const key of keys) if (row[key] !== undefined && row[key] !== null) return Boolean(row[key])
  return false
}

const rowList = (row: Row, ...keys: string[]): string[] => {
  for (const key of keys) {
    const value = row[key]
    if (Array.isArray(value)) return value.map(String)
  }
  return []
}

/** Accepts both a Postgres row (snake_case) and the SQLite/API record (camelCase). */
export function serviceFromRecord(row: Row): ServicePackage & { isPublished: boolean; isArchived: boolean; createdAt?: string } {
  return {
    id: String(row.id ?? ''),
    type: 'service',
    slug: rowText(row, 'slug'),
    name: rowText(row, 'name'),
    nameSi: rowText(row, 'name_si', 'nameSi'),
    category: (rowText(row, 'category') || 'pc') as ServiceCategory,
    summary: rowText(row, 'summary'),
    summarySi: rowText(row, 'summary_si', 'summarySi'),
    description: rowText(row, 'description'),
    priceType: (rowText(row, 'price_type', 'priceType') || 'range') as ServicePriceType,
    priceFrom: rowNumber(row, 'price_from_lkr', 'priceFrom') ?? 0,
    priceTo: rowNumber(row, 'price_to_lkr', 'priceTo'),
    priceNote: rowText(row, 'price_note', 'priceNote'),
    features: rowList(row, 'features'),
    suitableFor: rowText(row, 'suitable_for', 'suitableFor'),
    suitableForSi: rowText(row, 'suitable_for_si', 'suitableForSi'),
    deviceTypes: rowList(row, 'device_types', 'deviceTypes') as ServiceDeviceType[],
    warranty: rowText(row, 'warranty'),
    badge: (rowText(row, 'badge') || null) as ServiceBadge,
    icon: rowText(row, 'icon') || 'wrench',
    isAddon: rowBool(row, 'is_addon', 'isAddon'),
    isFeatured: rowBool(row, 'is_featured', 'isFeatured'),
    isBookable: row.is_bookable !== undefined || row.isBookable !== undefined ? rowBool(row, 'is_bookable', 'isBookable') : true,
    sortOrder: rowNumber(row, 'sort_order', 'sortOrder') ?? 0,
    updatedAt: (rowText(row, 'updated_at', 'updatedAt') || null) as string | null,
    isPublished: rowBool(row, 'is_published', 'isPublished'),
    isArchived: rowBool(row, 'is_archived', 'isArchived'),
    createdAt: rowText(row, 'created_at', 'createdAt') || undefined,
  }
}

/** Postgres column names for a staff save (Supabase adapter). */
export function serviceRowFromPackage(service: ServicePackage & { isPublished?: boolean; isArchived?: boolean }) {
  return {
    slug: service.slug,
    name: service.name,
    name_si: service.nameSi,
    category: service.category,
    summary: service.summary,
    summary_si: service.summarySi,
    description: service.description,
    price_type: service.priceType,
    price_from_lkr: service.priceFrom,
    price_to_lkr: service.priceType === 'fixed' ? null : service.priceTo,
    price_note: service.priceNote,
    features: service.features,
    suitable_for: service.suitableFor,
    suitable_for_si: service.suitableForSi,
    device_types: service.deviceTypes,
    warranty: service.warranty,
    badge: service.badge,
    icon: service.icon,
    is_addon: service.isAddon,
    is_featured: service.isFeatured,
    is_bookable: service.isBookable,
    is_published: service.isPublished ?? false,
    is_archived: service.isArchived ?? false,
    sort_order: service.sortOrder,
  }
}

export function bookingFromRecord(row: Row): ServiceBooking {
  return {
    id: String(row.id ?? ''),
    reference: rowText(row, 'reference'),
    serviceId: rowText(row, 'service_id', 'serviceId') || null,
    serviceSlug: rowText(row, 'service_slug', 'serviceSlug'),
    serviceName: rowText(row, 'service_name', 'serviceName'),
    serviceCategory: rowText(row, 'service_category', 'serviceCategory'),
    quotedPrice: rowText(row, 'quoted_price', 'quotedPrice'),
    deviceType: (rowText(row, 'device_type', 'deviceType') || 'laptop') as ServiceDeviceType,
    customerName: rowText(row, 'customer_name', 'customerName'),
    customerPhone: rowText(row, 'customer_phone', 'customerPhone'),
    customerLocation: rowText(row, 'customer_location', 'customerLocation'),
    preferredDate: rowText(row, 'preferred_date', 'preferredDate') || null,
    problem: rowText(row, 'problem'),
    visitType: (rowText(row, 'visit_type', 'visitType') || 'workshop') as 'workshop' | 'home',
    status: (rowText(row, 'status') || 'pending') as ServiceBookingStatus,
    internalNotes: rowText(row, 'internal_notes', 'internalNotes'),
    createdAt: rowText(row, 'created_at', 'createdAt'),
    updatedAt: rowText(row, 'updated_at', 'updatedAt'),
  }
}
