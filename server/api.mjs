import { randomBytes, scrypt as derive, scryptSync, timingSafeEqual } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { promisify } from 'node:util'
import { demoProducts, demoProjects } from '../src/lib/demo-data.ts'
import { createTrackingStore, digest, HttpError, textField } from './tracking.mjs'
import { createServiceStore } from './services.mjs'

const scrypt = promisify(derive)
const sessionDuration = 8 * 60 * 60 * 1000
const cookieName = 'bishop_staff'
const jsonHeaders = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }

function json(response, data, status = 200, additionalHeaders = {}) {
  response.writeHead(status, { ...jsonHeaders, ...additionalHeaders })
  response.end(JSON.stringify(data))
}

async function readBody(request, maximum = 96_000) {
  if (request.headers['content-type']?.split(';')[0] !== 'application/json') {
    throw new HttpError(415, 'Send JSON data.')
  }
  let length = 0
  const chunks = []
  for await (const chunk of request) {
    length += chunk.length
    if (length <= maximum) chunks.push(chunk)
  }
  if (length > maximum) throw new HttpError(413, 'The request is too large.')
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (value && typeof value === 'object' && !Array.isArray(value)) return value
  } catch { /* handled below */ }
  throw new HttpError(400, 'The request contains invalid data.')
}

function createRateLimiter() {
  const attempts = new Map()
  let sweepAt = 0
  return (request, action, maximum) => {
    const now = Date.now()
    if (now > sweepAt) {
      for (const [key, entry] of attempts) {
        if (entry.expires <= now) attempts.delete(key)
      }
      sweepAt = now + 60_000
    }
    const key = action + ':' + request.socket.remoteAddress
    let entry = attempts.get(key)
    if (!entry || entry.expires <= now) {
      entry = { count: 0, expires: now + 10 * 60_000 }
      attempts.set(key, entry)
    }
    if (++entry.count > maximum) throw new HttpError(429, 'Too many attempts. Try again in a few minutes.')
  }
}

function createCatalog(db, demo) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS catalog (kind TEXT NOT NULL, id TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (kind, id));' +
    'CREATE TABLE IF NOT EXISTS catalog_meta (id INTEGER PRIMARY KEY);'
  )
  const upsert = db.prepare('INSERT INTO catalog (kind, id, payload) VALUES (?, ?, ?) ON CONFLICT(kind, id) DO UPDATE SET payload = excluded.payload')
  db.exec('BEGIN IMMEDIATE')
  try {
    if (!db.prepare('SELECT id FROM catalog_meta WHERE id = 1').get()) {
      // Sample catalog content is strictly opt-in; live installations start empty.
      if (demo) {
        for (const product of demoProducts) upsert.run('product', product.id, JSON.stringify(product))
        for (const project of demoProjects) upsert.run('project', project.id, JSON.stringify(project))
      }
      db.exec('INSERT INTO catalog_meta (id) VALUES (1)')
    }
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
  const list = db.prepare('SELECT payload FROM catalog WHERE kind = ?')
  const remove = db.prepare("DELETE FROM catalog WHERE kind = 'product' AND id = ?")
  return {
    products: () => list.all('product').map(row => JSON.parse(row.payload)),
    portfolio: () => list.all('project').map(row => JSON.parse(row.payload)).filter(item => item.published).sort((a, b) => a.sort - b.sort),
    removeProduct: id => remove.run(id),
    saveProduct: (draft, id) => {
      const rawUrl = textField(draft.image_url ?? '', 2000, 'image link')
      if (rawUrl && !/^https?:\/\//i.test(rawUrl) && !/^\/(?!\/)/.test(rawUrl)) throw new HttpError(400, 'Enter a valid image link.')
      if (!Number.isFinite(draft.price) || !Number.isFinite(draft.stock) || !Number.isInteger(draft.stock) || draft.stock < 0) throw new HttpError(400, 'Enter a valid price and whole-number stock count.')
      const sku = textField(draft.sku, 80, 'SKU', true)
      const duplicate = db.prepare("SELECT id, payload FROM catalog WHERE kind = 'product' AND id <> ?").all(id)
        .some(row => JSON.parse(row.payload).sku?.toLowerCase() === sku.toLowerCase())
      if (duplicate) throw new HttpError(409, 'That SKU is already assigned to another product.')
      if (draft.priceLKR !== null && draft.priceLKR !== undefined && (!Number.isFinite(draft.priceLKR) || draft.priceLKR < 0)) throw new HttpError(400, 'Enter a valid LKR price.')
      const product = {
        id,
        name: textField(draft.name, 160, 'product name', true),
        name_si: textField(draft.name_si ?? '', 160, 'product name'),
        sku: textField(draft.sku, 80, 'SKU'),
        department: textField(draft.department ?? '', 120, 'department'),
        detail: textField(draft.detail ?? '', 4000, 'product details'),
        imageAlt: textField(draft.imageAlt ?? '', 240, 'image description'),
        priceLKR: draft.priceLKR === null ? null : Math.max(0, Math.round(draft.priceLKR ?? draft.price)),
        priceStatus: ['draft', 'on_request', 'approved'].includes(draft.priceStatus) ? draft.priceStatus : 'approved',
        category: textField(draft.category, 120, 'category'),
        brand: textField(draft.brand, 120, 'brand'),
        warranty: textField(draft.warranty, 160, 'warranty'),
        price: Math.max(0, Math.round(draft.price)),
        stock: Math.max(0, Math.round(draft.stock)),
        availability: ['in_stock', 'out_of_stock', 'check_availability'].includes(draft.availability) ? draft.availability : (draft.stock > 0 ? 'in_stock' : 'out_of_stock'),
        image_url: rawUrl || null,
        featured: draft.featured === true,
        published: draft.published === true,
        updated_at: new Date().toISOString(),
      }
      upsert.run('product', id, JSON.stringify(product))
      return product
    },
  }
}

export function createWebsiteApi(env = process.env) {
  const demo = env.BISHOP_DEMO === '1'
  const catalogReviewPreview = env.BISHOP_CATALOG_REVIEW_PREVIEW === '1'
  const filename = env.BISHOP_DB_PATH || resolve('data', demo ? 'bishop-demo.sqlite' : 'bishop.sqlite')
  const uploadDirectory = resolve(env.BISHOP_UPLOAD_DIR || 'data/uploads')
  if (filename !== ':memory:') mkdirSync(dirname(filename), { recursive: true, mode: 0o700 })
  mkdirSync(uploadDirectory, { recursive: true, mode: 0o700 })
  const db = new DatabaseSync(filename)
  db.exec("PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; CREATE TABLE IF NOT EXISTS website_settings (name TEXT PRIMARY KEY, value TEXT NOT NULL);")
  const mode = demo ? 'demo' : 'live'
  db.prepare("INSERT OR IGNORE INTO website_settings (name, value) VALUES ('mode', ?)").run(mode)
  if (db.prepare("SELECT value FROM website_settings WHERE name = 'mode'").get().value !== mode) {
    db.close()
    throw new Error('Use separate SQLite files for demo and live records.')
  }
  const tickets = createTrackingStore(db, demo)
  const catalog = createCatalog(db, demo)
  const services = createServiceStore(db)

  const username = (env.ADMIN_USERNAME || 'bishop').trim().toLowerCase()
  const email = env.BISHOP_ADMIN_EMAIL?.trim().toLowerCase() || username
  const password = env.ADMIN_INITIAL_PASSWORD || env.BISHOP_ADMIN_PASSWORD
  if ((env.ADMIN_INITIAL_PASSWORD || env.BISHOP_ADMIN_EMAIL || env.BISHOP_ADMIN_PASSWORD) && (!email || !password || password.length < 14)) {
    throw new Error('Configure ADMIN_INITIAL_PASSWORD with at least 14 characters (or the legacy BISHOP_ADMIN_* variables).')
  }
  const expectedOrigin = env.BISHOP_ORIGIN ? new URL(env.BISHOP_ORIGIN).origin : null
  const secureCookie = expectedOrigin?.startsWith('https://') ? '; Secure' : ''
  const salt = randomBytes(16)
  const verifier = password ? scryptSync(password, salt, 64) : null
  const credentialEpoch = digest((email ?? '') + '\0' + (password ?? ''))
  const sessionDigest = token => digest(token + ':' + credentialEpoch)
  const limit = createRateLimiter()

  db.exec('CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, email TEXT NOT NULL, expires INTEGER NOT NULL)')
  const storeSession = db.prepare('INSERT INTO sessions (hash, email, expires) VALUES (?, ?, ?)')
  const activeSession = db.prepare('SELECT email FROM sessions WHERE hash = ? AND expires > ?')
  const clearSession = db.prepare('DELETE FROM sessions WHERE hash = ?')
  const clearExpiredSessions = db.prepare('DELETE FROM sessions WHERE expires <= ?')

  const cookie = (value, maxAge) => cookieName + '=' + value + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + maxAge + secureCookie
  const sessionHash = request => {
    const match = request.headers.cookie?.match(/(?:^|;\s*)bishop_staff=([A-Za-z0-9_-]{43})(?:;|$)/)
    return match ? sessionDigest(match[1]) : ''
  }
  const signedIn = request => {
    if (!verifier) return null
    const session = activeSession.get(sessionHash(request), Date.now())
    return session?.email === email ? email : null
  }

  async function dispatch(request, response, url) {
    const method = request.method
    const pathname = url.pathname
    if (method !== 'GET') {
      const origin = request.headers.origin
      if (origin) {
        let requestingOrigin
        try { requestingOrigin = new URL(origin) } catch { throw new HttpError(403, 'Open the website directly before submitting this request.') }
        if (expectedOrigin ? requestingOrigin.origin !== expectedOrigin : requestingOrigin.host !== request.headers.host) {
          throw new HttpError(403, 'Open the website directly before submitting this request.')
        }
      }
      if (request.headers['sec-fetch-site'] === 'cross-site') throw new HttpError(403, 'Cross-site requests are unavailable.')
    }
    if (method === 'GET' && pathname === '/api/site') {
      const publicProducts = catalog.products()
        .filter(item => item.published && (catalogReviewPreview || (item.priceStatus !== 'draft' && (item.priceStatus !== 'approved' || item.priceLKR !== null))))
        .map(({ id, name, name_si, sku, category, brand, price, priceLKR, stock, availability: storedAvailability, image_url, imageAlt, featured, published, updated_at, department, detail, priceStatus }) => {
          const availability = storedAvailability || (stock > 0 ? 'in_stock' : 'out_of_stock')
          return { id, name, name_si, sku, category, brand, price, priceLKR, availability, image_url, imageAlt, featured, published, updated_at, department, detail, priceStatus }
        })
      return json(response, {
        tickets: tickets.board(),
        products: publicProducts,
        projects: catalog.portfolio(),
        services: services.public(),
        servicesError: null,
        demo,
      })
    }
    if (method === 'GET' && pathname === '/api/tracking') {
      return json(response, tickets.lookup(url.searchParams.get('ref') ?? ''))
    }
    if (method === 'POST' && pathname === '/api/tracking/access') {
      limit(request, 'tracking-access', 90)
      const { ref, key } = await readBody(request)
      return json(response, tickets.lookup(ref, textField(key, 160, 'private access key', true)))
    }
    if (method === 'GET' && pathname === '/api/session') {
      return json(response, { email: signedIn(request) })
    }
    if (method === 'POST' && pathname === '/api/session') {
      if (!verifier) throw new HttpError(503, 'Staff sign-in has not been configured.')
      limit(request, 'staff-login', 18)
      const submitted = await readBody(request)
      const login = textField(submitted.username ?? submitted.email, 254, 'username', true).toLowerCase()
      textField(submitted.password, 512, 'password', true)
      const candidate = await scrypt(submitted.password, salt, 64)
      if (!timingSafeEqual(candidate, verifier) || login !== email) throw new HttpError(401, 'Username or password is incorrect.')
      clearExpiredSessions.run(Date.now())
      clearSession.run(sessionHash(request))
      const token = randomBytes(32).toString('base64url')
      storeSession.run(sessionDigest(token), email, Date.now() + sessionDuration)
      return json(response, { email }, 200, { 'Set-Cookie': cookie(token, sessionDuration / 1000) })
    }
    if (method === 'DELETE' && pathname === '/api/session') {
      clearSession.run(sessionHash(request))
      return json(response, {}, 200, { 'Set-Cookie': cookie('', 0) })
    }
    if (method === 'POST' && pathname === '/api/bookings') {
      limit(request, 'service-booking', 12)
      return json(response, services.book(await readBody(request)), 201)
    }
    if (pathname.startsWith('/api/admin/')) {
      if (!signedIn(request)) throw new HttpError(401, 'Sign in to access staff records.')
      if (method === 'GET' && pathname === '/api/admin/tickets') return json(response, tickets.all())
      if (method === 'GET' && pathname === '/api/admin/products') return json(response, catalog.products())
      if (method === 'POST' && pathname === '/api/admin/uploads') {
        const upload = await readBody(request, 7_000_000)
        const formats = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' }
        const extension = formats[upload.type]
        if (!extension || typeof upload.data !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(upload.data)) throw new HttpError(400, 'Choose a JPG, PNG or WebP product image.')
        const bytes = Buffer.from(upload.data, 'base64')
        if (!bytes.length || bytes.length > 5_000_000) throw new HttpError(413, 'Product images must be 5 MB or smaller.')
        const signatures = { 'image/jpeg': [0xff, 0xd8, 0xff], 'image/png': [0x89, 0x50, 0x4e, 0x47], 'image/webp': [0x52, 0x49, 0x46, 0x46] }
        const matchesSignature = signatures[upload.type].every((byte, index) => bytes[index] === byte)
        const validWebp = upload.type !== 'image/webp' || bytes.subarray(8, 12).toString('ascii') === 'WEBP'
        if (!matchesSignature || !validWebp) throw new HttpError(400, 'The uploaded file does not match its declared image format.')
        const name = randomBytes(18).toString('hex') + extension
        writeFileSync(resolve(uploadDirectory, name), bytes, { flag: 'wx', mode: 0o600 })
        return json(response, { image_url: '/uploads/' + name })
      }
      if (method === 'POST' && pathname === '/api/admin/tickets') return json(response, tickets.save(await readBody(request)), 201)
      const ticket = pathname.match(/^\/api\/admin\/tickets\/([a-z0-9-]{1,80})$/i)
      if (method === 'PUT' && ticket) return json(response, tickets.save(await readBody(request), ticket[1]))
      const product = pathname.match(/^\/api\/admin\/products\/([a-z0-9-]{1,80})$/i)
      if (method === 'PUT' && product) return json(response, catalog.saveProduct(await readBody(request), product[1]))
      if (method === 'DELETE' && product) {
        catalog.removeProduct(product[1])
        return json(response, {})
      }
      if (method === 'GET' && pathname === '/api/admin/services') return json(response, services.all())
      if (method === 'POST' && pathname === '/api/admin/services') return json(response, services.save(await readBody(request)), 201)
      const service = pathname.match(/^\/api\/admin\/services\/([A-Za-z0-9-]{1,80})$/)
      if (method === 'PUT' && service) return json(response, services.save(await readBody(request), service[1]))
      if (method === 'DELETE' && service) return json(response, services.archive(service[1]))
      if (method === 'GET' && pathname === '/api/admin/bookings') return json(response, services.bookings())
      const booking = pathname.match(/^\/api\/admin\/bookings\/([A-Za-z0-9-]{1,80})$/)
      if (method === 'PATCH' && booking) return json(response, services.updateBooking(booking[1], await readBody(request)))
    }
    throw new HttpError(404, 'The requested resource is unavailable.')
  }

  const middleware = (request, response, next) => {
    if (!request.url?.startsWith('/api/')) return next()
    const url = new URL(request.url, 'http://localhost')
    dispatch(request, response, url).catch(error => {
      if (response.headersSent || response.destroyed) return
      if (error instanceof HttpError) json(response, { error: error.message }, error.status)
      else {
        console.error('Website API error:', error)
        json(response, { error: 'The server could not complete your request.' }, 500)
      }
    })
  }
  return { middleware, close: () => db.close() }
}
