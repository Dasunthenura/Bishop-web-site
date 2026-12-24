/**
 * Service centre: catalog integrity, booking validation, storage and the public API.
 *
 * The Supabase path is exercised against an in-process Postgres (PGlite) with the real
 * migrations, and against a fake Supabase REST endpoint for the Pages Function routes.
 * Nothing here contacts a live project.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'

import {
  mapServiceRow,
  parseBookingInput,
  parseServicePackagePatch,
  servicePriceLabel,
  ServiceInputError,
} from '../functions/_lib/services.js'
import { createServiceStore } from '../server/services.mjs'
import { buildSeedBlock, currentSeedBlock } from './sync-service-seed.mjs'
import { createWebsiteApiHandler } from '../functions/_lib/website-api.js'

const FIXTURE_URL = new URL('./fixtures/service-packages.json', import.meta.url)
const fixture = JSON.parse(await readFile(FIXTURE_URL, 'utf8'))
const bySlug = new Map(fixture.map((service) => [service.slug, service]))

test('service catalogue fixture matches the approved price list', () => {
  assert.equal(fixture.length, 27)
  const count = (category) => fixture.filter((service) => service.category === category).length
  assert.deepEqual(
    { pc: count('pc'), laptop: count('laptop'), addon: count('addon'), care: count('care'), windows: count('windows'), home: count('home') },
    { pc: 5, laptop: 5, addon: 7, care: 4, windows: 3, home: 3 },
  )

  const price = (slug) => {
    const service = bySlug.get(slug)
    assert.ok(service, `${slug} is missing`)
    return [service.priceFrom, service.priceTo]
  }

  assert.deepEqual(price('pc-basic-clean'), [800, 1500])
  assert.deepEqual(price('pc-full-maintenance'), [1500, 3000])
  assert.deepEqual(price('pc-gaming-care'), [3000, 6000])
  assert.deepEqual(price('pc-performance-boost'), [1500, 4000])
  assert.deepEqual(price('pc-game-ready'), [2000, 5000])
  assert.deepEqual(price('laptop-basic-clean'), [1000, 2000])
  assert.deepEqual(price('laptop-full-maintenance'), [2000, 4000])
  assert.deepEqual(price('laptop-gaming-care'), [3000, 6000])
  assert.deepEqual(price('laptop-software-setup'), [1500, 3000])
  assert.deepEqual(price('laptop-advanced-troubleshooting'), [2500, 8000])
  assert.deepEqual(price('care-health-report'), [500, 1000])
  assert.deepEqual(price('care-monthly-plan'), [1000, 3000])
  assert.deepEqual(price('care-express-priority'), [1000, null])
  assert.deepEqual(price('care-fps-boost'), [2000, 4000])
  assert.deepEqual(price('windows-basic'), [500, null])
  assert.deepEqual(price('windows-standard'), [1500, null])
  assert.deepEqual(price('windows-premium'), [3000, null])
  assert.deepEqual(price('home-visit-diagnosis'), [1000, null])
  assert.deepEqual(price('home-visit-software-fix'), [1500, null])
  assert.deepEqual(price('home-visit-full-service'), [2500, null])

  // Add-ons are priced as a list, not as standalone package cards.
  for (const slug of ['addon-windows-installation', 'addon-data-backup', 'addon-ssd-installation', 'addon-ram-installation', 'addon-thermal-paste', 'addon-express-service', 'addon-pickup-delivery']) {
    assert.equal(bySlug.get(slug)?.isAddon, true, `${slug} must be an add-on`)
  }
  assert.equal(bySlug.get('windows-standard')?.warranty, '1 month service warranty')
  assert.equal(bySlug.get('windows-premium')?.warranty, '3 months service warranty')
  assert.equal(bySlug.get('pc-full-maintenance')?.badge, 'most_popular')
  assert.equal(bySlug.get('laptop-full-maintenance')?.badge, 'best_seller')

  // No FPS figure is ever promised.
  assert.match(bySlug.get('care-fps-boost').description, /no fixed number is guaranteed/i)
  assert.doesNotMatch(JSON.stringify(fixture), /\b\d+\s*fps (increase|boost guarantee)\b/i)
})

test('the migration seed stays in sync with the fixture', async () => {
  const { block } = await currentSeedBlock()
  assert.equal(block, buildSeedBlock(fixture), 'run: node scripts/sync-service-seed.mjs')
})

test('service prices render in Rs. consistently', () => {
  const label = (slug) => servicePriceLabel(mapServiceRow({ ...bySlug.get(slug), price_from_lkr: bySlug.get(slug).priceFrom, price_to_lkr: bySlug.get(slug).priceTo, price_type: bySlug.get(slug).priceType }))
  assert.equal(label('pc-basic-clean'), 'Rs. 800 – 1,500')
  assert.equal(label('windows-basic'), 'Rs. 500')
  assert.equal(label('care-monthly-plan'), 'Rs. 1,000 – 3,000 / month')
  assert.equal(label('care-express-priority'), 'Rs. 1,000')
})

test('booking input is validated before it reaches storage', () => {
  const base = {
    service_slug: 'pc-full-maintenance',
    customer_name: 'Nimal Perera',
    customer_phone: '0771234567',
    customer_location: 'Padukka',
    device_type: 'desktop',
    preferred_date: '2030-01-05',
    problem: 'Fan noise',
  }
  assert.deepEqual(parseBookingInput(base), {
    service_slug: 'pc-full-maintenance',
    customer_name: 'Nimal Perera',
    customer_phone: '0771234567',
    customer_location: 'Padukka',
    device_type: 'desktop',
    preferred_date: '2030-01-05',
    problem: 'Fan noise',
    visit_type: 'workshop',
  })
  // Spaces and +94 form are normalised.
  assert.equal(parseBookingInput({ ...base, customer_phone: '+94 77 123 4567' }).customer_phone, '+94771234567')

  for (const [change, message] of [
    [{ customer_name: 'A' }, /Enter your name/],
    [{ customer_phone: '12345' }, /valid Sri Lankan phone/],
    [{ customer_location: '' }, /Enter your location/],
    [{ device_type: 'toaster' }, /laptop, desktop or other/],
    [{ preferred_date: '2020-01-01' }, /cannot be in the past/],
    [{ preferred_date: '05/01/2030' }, /valid preferred date/],
    [{ service_slug: '' }, /Choose the service/],
  ]) {
    assert.throws(() => parseBookingInput({ ...base, ...change }), (error) => error instanceof ServiceInputError && message.test(error.message))
  }
})

test('staff package edits are validated', () => {
  assert.deepEqual(parseServicePackagePatch({ priceFrom: 900, priceType: 'fixed' }), { price_type: 'fixed', price_from_lkr: 900 })
  for (const [body, message] of [
    [{ priceFrom: -1 }, /valid starting price/],
    [{ priceFrom: 500, priceTo: 100 }, /upper price/],
    [{ category: 'printer' }, /Choose a category/],
    [{ slug: 'Bad Slug' }, /lowercase slug/],
    [{ icon: 'skull' }, /supported icon/],
    [{ badge: 'gold' }, /Badge must be/],
    [{ deviceTypes: [] }, /at least one device type/],
  ]) {
    assert.throws(() => parseServicePackagePatch(body), (error) => error instanceof ServiceInputError && message.test(error.message))
  }
})

test('local service store books without touching physical product stock', () => {
  const db = new DatabaseSync(':memory:')
  const store = createServiceStore(db)

  assert.equal(store.public().length, 27, 'the fixture seeds the local price list')

  const booking = store.book({
    service_slug: 'home-visit-diagnosis',
    customer_name: 'Kamal Silva',
    customer_phone: '0771234567',
    customer_location: 'Bope',
    device_type: 'laptop',
    preferred_date: '',
    problem: 'Will not power on',
  })
  assert.match(booking.reference, /^SVC-[0-9A-F]{8}$/)
  assert.equal(booking.status, 'pending')
  assert.equal(booking.visitType, 'home', 'home services are home visits')
  assert.equal(booking.quotedPrice, 'Rs. 1,000')

  assert.throws(() => store.book({
    service_slug: 'pc-basic-clean',
    customer_name: 'X Y',
    customer_phone: '000',
    customer_location: 'Padukka',
  }), /valid Sri Lankan phone/)

  const updated = store.updateBooking(booking.id, { status: 'confirmed', internalNotes: 'Bring the charger' })
  assert.equal(updated.status, 'confirmed')
  assert.equal(updated.internalNotes, 'Bring the charger')

  const draft = store.save({
    slug: 'pc-custom-check',
    name: 'Custom PC Check',
    category: 'pc',
    priceFrom: 750,
    priceType: 'fixed',
    isPublished: true,
  })
  assert.equal(store.public().length, 28)
  assert.equal(store.public().find((service) => service.slug === 'pc-custom-check')?.priceFrom, 750)

  store.save({ priceFrom: 800 }, draft.id)
  assert.equal(store.public().find((service) => service.slug === 'pc-custom-check')?.priceFrom, 800)

  store.archive(draft.id)
  assert.equal(store.public().length, 27, 'archived services leave the public list')

  // Service storage is separate: no product table, no stock column is created.
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((row) => row.name)
  assert.deepEqual(tables.sort(), ['service_bookings', 'service_meta', 'service_packages'])
  db.close()
})

/* --------------------------- Supabase (PGlite) ---------------------------- */

const SUPABASE_STUBS = `
  create role anon nologin noinherit;
  create role authenticated nologin noinherit;
  create role service_role nologin noinherit bypassrls;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  create schema extensions; grant usage on schema extensions to anon, authenticated, service_role;
  create schema auth; grant usage on schema auth to anon, authenticated, service_role;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create schema storage; grant usage on schema storage to anon, authenticated, service_role;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
  alter table storage.objects enable row level security;
`

test('Supabase migration publishes the price list and keeps bookings private', async () => {
  const db = await PGlite.create({ extensions: { pgcrypto } })
  try {
    await db.exec(SUPABASE_STUBS)
    const directory = new URL('../supabase/migrations/', import.meta.url)
    for (const file of (await readdir(directory)).filter((name) => name.endsWith('.sql')).sort()) {
      await db.exec(await readFile(new URL(file, directory), 'utf8'))
    }

    const anon = async (sql, params) => {
      await db.exec('begin; set local role anon')
      try {
        return await db.query(sql, params)
      } finally {
        await db.exec('rollback')
      }
    }

    const list = await anon('select slug, price_from_lkr, price_to_lkr, category from public.public_services order by sort_order')
    assert.equal(list.rows.length, 27)
    assert.equal(list.rows[0].slug, 'pc-basic-clean')

    // Anonymous visitors can create a booking request through the function only.
    const created = await anon('select public.create_service_booking($1::jsonb) as booking', [JSON.stringify({
      service_slug: 'windows-standard',
      customer_name: 'Test Customer',
      customer_phone: '0771234567',
      customer_location: 'Padukka',
      device_type: 'laptop',
      preferred_date: '2030-02-01',
    })])
    assert.match(created.rows[0].booking.reference, /^SVC-[0-9A-F]{8}$/)
    assert.equal(created.rows[0].booking.status, 'pending')

    await assert.rejects(anon('select * from public.service_bookings'), /permission denied/)
    await assert.rejects(
      anon('insert into public.service_bookings(reference, service_name, customer_name, customer_phone, customer_location) values (\'SVC-X\',\'x\',\'Tester\',\'0771234567\',\'Padukka\')'),
      /permission denied/,
    )
    // Unpublished services are never public.
    await db.exec("update public.service_packages set is_published = false where slug = 'pc-gaming-care'")
    const after = await anon('select count(*)::int as total from public.public_services')
    assert.equal(after.rows[0].total, 26)
  } finally {
    await db.close()
  }
})

/* ------------------------- public API (fake Supabase) --------------------- */

async function startFakeSupabase() {
  const state = { bookings: [], rpcCalls: [], failBookings: false }
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1')
    const send = (status, payload) => {
      response.writeHead(status, { 'Content-Type': 'application/json' })
      response.end(payload === undefined ? '' : JSON.stringify(payload))
    }
    if (url.pathname === '/rest/v1/public_catalog') return send(200, [])
    if (url.pathname === '/rest/v1/public_product_images') return send(200, [])
    if (url.pathname === '/rest/v1/public_games') return send(200, [])
    if (url.pathname === '/rest/v1/public_game_images') return send(200, [])
    if (url.pathname === '/rest/v1/public_portfolio') return send(200, [])
    if (url.pathname === '/rest/v1/public_services') {
      return send(200, fixture.map((service) => ({
        id: service.slug, slug: service.slug, name: service.name, name_si: service.nameSi, category: service.category,
        summary: service.summary, summary_si: service.summarySi, description: service.description,
        price_type: service.priceType, price_from_lkr: service.priceFrom, price_to_lkr: service.priceTo,
        price_note: service.priceNote, features: service.features, suitable_for: service.suitableFor,
        suitable_for_si: service.suitableForSi, device_types: service.deviceTypes, warranty: service.warranty,
        badge: service.badge, icon: service.icon, is_addon: service.isAddon, is_featured: service.isFeatured,
        is_bookable: service.isBookable, sort_order: service.sortOrder,
      })))
    }
    if (url.pathname === '/rest/v1/rpc/public_service_stats') return send(200, { repairsOpen: 0, buildsOpen: 0, doneThisWeek: 0, updatedAt: null })
    if (url.pathname === '/rest/v1/rpc/create_service_booking') {
      const chunks = []
      for await (const chunk of request) chunks.push(chunk)
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
      state.rpcCalls.push(body)
      if (state.failBookings) return send(400, { code: '22023', message: 'Several requests were already sent from this number today.' })
      const booking = {
        reference: 'SVC-ABCD1234',
        status: 'pending',
        service: 'Full Maintenance Service',
        service_slug: body.payload?.service_slug,
        visit_type: 'workshop',
        preferred_date: body.payload?.preferred_date ?? null,
      }
      state.bookings.push(booking)
      return send(200, booking)
    }
    return send(404, { message: 'not found' })
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return { server, state, url: `http://127.0.0.1:${server.address().port}` }
}

test('the website API serves the price list and accepts booking requests', async () => {
  const fake = await startFakeSupabase()
  try {
    const handler = createWebsiteApiHandler({ SUPABASE_URL: fake.url, SUPABASE_ANON_KEY: 'test-anon-key' })
    const siteResponse = await handler(new Request('https://bishop.test/api/site'))
    assert.equal(siteResponse.status, 200)
    const site = await siteResponse.json()
    assert.equal(site.services.length, 27)
    assert.equal(site.servicesError, null)
    assert.equal(site.services[0].priceFrom, 800)

    const valid = await handler(new Request('https://bishop.test/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://bishop.test' },
      body: JSON.stringify({
        service_slug: 'pc-full-maintenance',
        customer_name: 'Nimal Perera',
        customer_phone: '0771234567',
        customer_location: 'Padukka',
        device_type: 'desktop',
        preferred_date: '2030-01-05',
        problem: 'Fan noise',
      }),
    }))
    assert.equal(valid.status, 201)
    const booking = await valid.json()
    assert.equal(booking.reference, 'SVC-ABCD1234')
    assert.equal(booking.status, 'pending')
    assert.equal(fake.state.rpcCalls.length, 1)

    const invalid = await handler(new Request('https://bishop.test/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://bishop.test' },
      body: JSON.stringify({ service_slug: 'pc-full-maintenance', customer_name: 'N', customer_phone: '123', customer_location: 'Padukka' }),
    }))
    assert.equal(invalid.status, 400)
    assert.equal(fake.state.rpcCalls.length, 1, 'invalid input never reaches the database')

    fake.state.failBookings = true
    const rejected = await handler(new Request('https://bishop.test/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://bishop.test' },
      body: JSON.stringify({
        service_slug: 'pc-full-maintenance',
        customer_name: 'Nimal Perera',
        customer_phone: '0771234567',
        customer_location: 'Padukka',
        device_type: 'desktop',
      }),
    }))
    assert.equal(rejected.status, 400)
    assert.match((await rejected.json()).error, /already sent from this number/)

    // Cross-site form posts are refused before any work happens.
    const crossSite = await handler(new Request('https://bishop.test/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: 'https://evil.test', 'Sec-Fetch-Site': 'cross-site' },
      body: JSON.stringify({}),
    }))
    assert.equal(crossSite.status, 403)
  } finally {
    fake.server.close()
  }
})
