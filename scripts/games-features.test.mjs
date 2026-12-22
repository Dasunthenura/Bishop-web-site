import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { resolve } from 'node:path'

async function loadTs(entry) {
  const result = await build({ entryPoints: [resolve(entry)], bundle: true, platform: 'node', format: 'esm', write: false })
  return import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].contents).toString('base64')}`)
}
const logic = await loadTs('src/lib/game-logic.ts')
const compatibility = await loadTs('src/lib/pc-compat.ts')

const game = (overrides = {}) => ({
  slug: 'call-of-duty-modern-warfare-3-2011', title: 'Call of Duty: Modern Warfare 3', series: 'Call of Duty',
  categories: ['Shooting & War'], release_year: 2011, selling_price_lkr: 100, price_tier: 'classic',
  minimum_requirements: {}, recommended_requirements: {}, requirements_verified: false,
  created_at: '2020-01-01T00:00:00.000Z', ...overrides,
})

test('catalog aliases resolve COD, NFS, MW2, MW3, BO2 and FC6 but never infer MW4', () => {
  assert.equal(logic.gameMatchesSearch(game(), 'COD'), true)
  assert.equal(logic.gameMatchesSearch(game(), 'MW3'), true)
  assert.equal(logic.gameMatchesSearch(game({ title: 'Call of Duty: Modern Warfare 2', slug: 'mw2' }), 'MW2'), true)
  assert.equal(logic.gameMatchesSearch(game({ title: 'Call of Duty: Black Ops II' }), 'BO2'), true)
  assert.equal(logic.gameMatchesSearch(game({ title: 'Far Cry 6', slug: 'far-cry-6' }), 'FC6'), true)
  assert.equal(logic.gameMatchesSearch(game({ title: 'Need for Speed: Underground 2' }), 'NFS'), true)
  assert.equal(logic.gameMatchesSearch(game({ title: 'Call of Duty 4: Modern Warfare' }), 'MW4'), false)
})

test('storage and offline/low-end claims require verified requirements', () => {
  const pending = game({ minimum_requirements: { storage: '40 GB', ram: '8 GB', online: 'Not required' } })
  assert.equal(logic.gameStorageGb(pending), null)
  assert.equal(logic.isLowEndFriendly(pending), false)
  assert.equal(logic.isOfflineFriendly(pending), false)
  const verified = game({ requirements_verified: true, minimum_requirements: { storage: '40 GB', ram: '8 GB', online: 'Not required' } })
  assert.equal(logic.gameStorageGb(verified), 40)
  assert.equal(logic.isLowEndFriendly(verified), true)
  assert.equal(logic.isOfflineFriendly(verified), true)
  assert.deepEqual(logic.gamePackTotals([pending]).unknownStorage, 1)
})

test('compatibility assistant stays unknown until requirement verification', () => {
  const pending = game({ minimum_requirements: { memory: '8 GB', cpu: 'Intel Core i5', gpu: 'GTX 1050' } })
  const result = compatibility.evaluateCompatibility(pending, {
    form: 'desktop', cpuBrand: 'intel', cpuModel: 'Intel Core i7-12700', ramGb: 32,
    gpuModel: 'NVIDIA GeForce RTX 4060', graphicsType: 'dedicated', vramGb: 8, storageGb: 1000, os: 'Windows 11',
  })
  assert.equal(result.status, 'unknown')
})

test('WhatsApp draft links encode text and keep the business number', () => {
  const url = logic.waGameLink('Hello Bishop Technologies\nGame: Far Cry 6 & COD')
  assert.match(url, /^https:\/\/wa\.me\/94727484211\?text=/)
  assert.equal(new URL(url).searchParams.get('text'), 'Hello Bishop Technologies\nGame: Far Cry 6 & COD')
})
