import test from 'node:test'
import assert from 'node:assert/strict'
import { createGamePayload, hasRightsCover, InputError, publishBlockers } from '../functions/_lib/game-admin.js'

const pending = {
  slug: 'far-cry-6-2021', title: 'Far Cry 6', release_year: '2021', platform: 'PC',
  series: 'Far Cry', categories: ['Action & Adventure', 'Open World'],
  selling_price_lkr: '250', price_tier: 'modern', availability: 'check_availability',
  verification_status: 'pending_verification', is_published: false,
}

test('admin game payload accepts schema fields and ignores guessed/nonexistent database columns', () => {
  const payload = createGamePayload({ ...pending, cover_url: 'https://example.invalid/cover.webp', screenshot_urls: ['x'], original_price_lkr: 999 })
  assert.equal(payload.slug, 'far-cry-6-2021')
  assert.equal(payload.selling_price_lkr, 250)
  assert.equal(payload.verification_status, 'pending_verification')
  assert.equal('cover_url' in payload, false)
  assert.equal('screenshot_urls' in payload, false)
  assert.equal('original_price_lkr' in payload, false)
})

test('publish attempts must pass verification, requirements and licensing checks', () => {
  assert.deepEqual(publishBlockers({ verification_status: 'pending_verification', requirements_verified: false, license_verified: false }), [
    'admin verification is not complete', 'system requirements are not verified', 'game licence status is not confirmed',
  ])
  assert.throws(() => createGamePayload({ ...pending, is_published: true }), InputError)
  const publishable = createGamePayload({ ...pending, verification_status: 'verified', requirements_verified: true, license_verified: true, is_published: true })
  assert.equal(publishable.is_published, true)
})

test('admin payload validates slugs, requirements, year, price, categories and supported availability', () => {
  assert.throws(() => createGamePayload({ ...pending, slug: 'Bad Slug' }), InputError)
  assert.throws(() => createGamePayload({ ...pending, minimum_requirements: '[1,2]' }), InputError)
  assert.throws(() => createGamePayload({ ...pending, release_year: 2101 }), InputError)
  assert.throws(() => createGamePayload({ ...pending, selling_price_lkr: 10000001 }), InputError)
  assert.throws(() => createGamePayload({ ...pending, categories: Array.from({ length: 9 }, (_, i) => String(i)) }), InputError)
  assert.equal(createGamePayload({ ...pending, availability: 'unknown' }).availability, 'check_availability')
})

test('rights-cleared cover lookup uses game_images cover metadata and fails closed', async () => {
  let querySeen = ''
  const sb = { selectAs: async (table, query) => { assert.equal(table, 'game_images'); querySeen = query; return [{ id: 'image-1' }] } }
  assert.equal(await hasRightsCover(sb, 'staff-token', 'game-uuid'), true)
  assert.match(querySeen, /image_kind=eq\.cover/)
  assert.match(querySeen, /rights_verified=eq\.true/)
  assert.equal(await hasRightsCover({ selectAs: async () => [] }, 'staff-token', 'game-uuid'), false)
  assert.equal(await hasRightsCover({ selectAs: async () => { throw new Error('offline') } }, 'staff-token', 'game-uuid'), false)
})
