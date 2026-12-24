/**
 * Service-centre storage for the legacy/local SQLite adapter.
 *
 * Production runs on Supabase (see supabase/migrations/20261224000100_service_center.sql).
 * This module keeps `npm run dev` without cloud credentials fully functional: the same
 * price list, the same booking validation and the same reference format.
 */
import { randomUUID, randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { HttpError } from './tracking.mjs'
import {
  mapServiceRow,
  parseBookingInput,
  parseServicePackagePatch,
  SERVICE_BOOKING_STATUSES,
  ServiceInputError,
} from '../functions/_lib/services.js'

const FIXTURE_URL = new URL('../scripts/fixtures/service-packages.json', import.meta.url)

const seedRecords = () => {
  try {
    const fixture = JSON.parse(readFileSync(FIXTURE_URL, 'utf8'))
    return fixture.map((record) => ({ ...mapServiceRow(record), id: randomUUID(), isPublished: true, isArchived: false }))
  } catch (error) {
    console.warn('Service catalogue fixture could not be read:', error instanceof Error ? error.message : error)
    return []
  }
}

const money = (value) => `Rs. ${new Intl.NumberFormat('en-LK', { maximumFractionDigits: 0 }).format(Number(value) || 0)}`

const quotedPrice = (service) => {
  const from = money(service.priceFrom)
  if (service.priceType === 'fixed' || service.priceTo === null || service.priceTo === service.priceFrom) return from
  const range = `${from} – ${new Intl.NumberFormat("en-LK", { maximumFractionDigits: 0 }).format(Number(service.priceTo) || 0)}`
  return service.priceType === 'month' ? `${range} / month` : range
}

const toPublicBooking = (record) => ({
  id: record.id,
  reference: record.reference,
  serviceId: record.serviceId ?? null,
  serviceSlug: record.serviceSlug,
  serviceName: record.serviceName,
  serviceCategory: record.serviceCategory ?? '',
  quotedPrice: record.quotedPrice ?? '',
  deviceType: record.deviceType,
  customerName: record.customerName,
  customerPhone: record.customerPhone,
  customerLocation: record.customerLocation,
  preferredDate: record.preferredDate ?? null,
  problem: record.problem ?? '',
  visitType: record.visitType,
  status: record.status,
  internalNotes: record.internalNotes ?? '',
  createdAt: record.createdAt,
  updatedAt: record.updatedAt,
})

export function createServiceStore(db) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS service_packages (id TEXT PRIMARY KEY, payload TEXT NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL);' +
    'CREATE TABLE IF NOT EXISTS service_bookings (id TEXT PRIMARY KEY, reference TEXT NOT NULL UNIQUE, payload TEXT NOT NULL, created_at TEXT NOT NULL);' +
    'CREATE TABLE IF NOT EXISTS service_meta (id INTEGER PRIMARY KEY);'
  )

  const listAll = db.prepare('SELECT payload FROM service_packages')
  const listPublic = db.prepare('SELECT payload FROM service_packages WHERE sort_order >= 0')
  const insertPackage = db.prepare('INSERT INTO service_packages (id, payload, sort_order, updated_at) VALUES (?, ?, ?, ?)')
  const updatePackage = db.prepare('UPDATE service_packages SET payload = ?, sort_order = ?, updated_at = ? WHERE id = ?')
  const findPackage = db.prepare('SELECT payload FROM service_packages WHERE id = ?')
  const findPackageBySlug = db.prepare("SELECT payload FROM service_packages WHERE json_extract(payload, '$.slug') = ?")
  const insertBooking = db.prepare('INSERT INTO service_bookings (id, reference, payload, created_at) VALUES (?, ?, ?, ?)')
  const listBookings = db.prepare('SELECT payload FROM service_bookings ORDER BY created_at DESC LIMIT 500')
  const findBooking = db.prepare('SELECT payload FROM service_bookings WHERE id = ?')
  const updateBookingRow = db.prepare('UPDATE service_bookings SET payload = ? WHERE id = ?')
  const countRecentBookings = db.prepare("SELECT COUNT(*) AS total FROM service_bookings WHERE json_extract(payload, '$.customerPhone') = ? AND created_at > ?")

  if (!db.prepare('SELECT id FROM service_meta WHERE id = 1').get()) {
    db.exec('BEGIN IMMEDIATE')
    try {
      for (const record of seedRecords()) {
        insertPackage.run(record.id, JSON.stringify(record), record.sortOrder ?? 0, new Date().toISOString())
      }
      db.exec('INSERT INTO service_meta (id) VALUES (1)')
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }

  const asError = (error) => {
    if (error instanceof ServiceInputError) return new HttpError(400, error.message)
    return error
  }

  const nextReference = () => `SVC-${randomBytes(4).toString('hex').toUpperCase()}`

  return {
    /** Published packages, as the public page expects them. */
    public: () => listPublic.all()
      .map((row) => JSON.parse(row.payload))
      .filter((record) => record.isPublished !== false && !record.isArchived)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || String(a.name).localeCompare(String(b.name)))
      .map((record) => mapServiceRow(record)),

    /** Every package, including drafts and archived rows (staff view). */
    all: () => listAll.all().map((row) => JSON.parse(row.payload)).sort((a, b) => a.sortOrder - b.sortOrder),

    save: (draft, id) => {
      try {
        const payload = id ? JSON.parse(findPackage.get(id)?.payload ?? 'null') : null
        if (id && !payload) throw new HttpError(404, 'This service no longer exists.')
        const patch = parseServicePackagePatch(draft, payload ?? {})
        const next = {
          ...(payload ?? {
            id: randomUUID(), slug: '', name: '', nameSi: '', category: 'pc', summary: '', summarySi: '',
            description: '', priceType: 'range', priceFrom: 0, priceTo: null, priceNote: '', features: [],
            suitableFor: '', suitableForSi: '', deviceTypes: ['desktop'], warranty: '', badge: null, icon: 'wrench',
            isAddon: false, isFeatured: false, isBookable: true, isPublished: false, isArchived: false, sortOrder: 0,
          }),
        }
        // Patch keys arrive as database column names; normalise them onto the public shape.
        if (patch.slug !== undefined) next.slug = patch.slug
        if (patch.name !== undefined) next.name = patch.name
        if (patch.name_si !== undefined) next.nameSi = patch.name_si
        if (patch.category !== undefined) next.category = patch.category
        if (patch.summary !== undefined) next.summary = patch.summary
        if (patch.summary_si !== undefined) next.summarySi = patch.summary_si
        if (patch.description !== undefined) next.description = patch.description
        if (patch.price_type !== undefined) next.priceType = patch.price_type
        if (patch.price_from_lkr !== undefined) next.priceFrom = patch.price_from_lkr
        if (patch.price_to_lkr !== undefined) next.priceTo = patch.price_to_lkr
        if (patch.price_note !== undefined) next.priceNote = patch.price_note
        if (patch.features !== undefined) next.features = patch.features
        if (patch.suitable_for !== undefined) next.suitableFor = patch.suitable_for
        if (patch.suitable_for_si !== undefined) next.suitableForSi = patch.suitable_for_si
        if (patch.device_types !== undefined) next.deviceTypes = patch.device_types
        if (patch.warranty !== undefined) next.warranty = patch.warranty
        if (patch.badge !== undefined) next.badge = patch.badge
        if (patch.icon !== undefined) next.icon = patch.icon
        if (patch.is_addon !== undefined) next.isAddon = patch.is_addon
        if (patch.is_featured !== undefined) next.isFeatured = patch.is_featured
        if (patch.is_bookable !== undefined) next.isBookable = patch.is_bookable
        if (patch.is_published !== undefined) next.isPublished = patch.is_published
        if (patch.is_archived !== undefined) next.isArchived = patch.is_archived
        if (patch.sort_order !== undefined) next.sortOrder = patch.sort_order

        if (!next.slug || !next.name) throw new HttpError(400, 'Enter a slug and name for the service.')
        const clash = findPackageBySlug.get(next.slug)
        if (clash && JSON.parse(clash.payload).id !== next.id) throw new HttpError(409, 'That slug is already used by another service.')

        const timestamp = new Date().toISOString()
        if (payload) updatePackage.run(JSON.stringify(next), next.sortOrder, timestamp, payload.id)
        else insertPackage.run(next.id, JSON.stringify(next), next.sortOrder, timestamp)
        return { ...next, updatedAt: timestamp }
      } catch (error) {
        throw asError(error)
      }
    },

    archive: (id) => {
      const row = findPackage.get(id)
      if (!row) throw new HttpError(404, 'This service no longer exists.')
      const record = { ...JSON.parse(row.payload), isArchived: true, isPublished: false }
      updatePackage.run(JSON.stringify(record), record.sortOrder ?? 0, new Date().toISOString(), id)
      return record
    },

    bookings: () => listBookings.all().map((row) => toPublicBooking(JSON.parse(row.payload))),

    book: (body) => {
      let input
      try {
        input = parseBookingInput(body)
      } catch (error) {
        throw asError(error)
      }
      const serviceRow = findPackageBySlug.get(input.service_slug)
      const service = serviceRow ? JSON.parse(serviceRow.payload) : null
      if (!service || service.isPublished === false || service.isArchived || service.isBookable === false) {
        throw new HttpError(400, 'That service is not available for booking right now.')
      }
      const since = new Date(Date.now() - 86_400_000).toISOString()
      const recent = countRecentBookings.get(input.customer_phone, since)?.total ?? 0
      if (recent >= 5) {
        throw new HttpError(429, 'Several requests were already sent from this number today. Please contact us on WhatsApp.')
      }
      const now = new Date().toISOString()
      const record = {
        id: randomUUID(),
        reference: nextReference(),
        serviceId: service.id ?? null,
        serviceSlug: service.slug,
        serviceName: service.name,
        serviceCategory: service.category,
        quotedPrice: quotedPrice(service),
        deviceType: input.device_type,
        customerName: input.customer_name,
        customerPhone: input.customer_phone,
        customerLocation: input.customer_location,
        preferredDate: input.preferred_date,
        problem: input.problem,
        visitType: service.category === 'home' ? 'home' : input.visit_type,
        status: 'pending',
        internalNotes: '',
        createdAt: now,
        updatedAt: now,
      }
      insertBooking.run(record.id, record.reference, JSON.stringify(record), now)
      return toPublicBooking(record)
    },

    updateBooking: (id, body) => {
      const row = findBooking.get(id)
      if (!row) throw new HttpError(404, 'This booking no longer exists.')
      const record = JSON.parse(row.payload)
      if (body?.status !== undefined) {
        const status = String(body.status).toLowerCase()
        if (!SERVICE_BOOKING_STATUSES.includes(status)) throw new HttpError(400, 'Unsupported booking status.')
        record.status = status
      }
      if (body?.internalNotes !== undefined || body?.internal_notes !== undefined) {
        record.internalNotes = String(body.internalNotes ?? body.internal_notes ?? '').slice(0, 2000)
      }
      record.updatedAt = new Date().toISOString()
      updateBookingRow.run(JSON.stringify(record), id)
      return toPublicBooking(record)
    },
  }
}
