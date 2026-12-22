import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { resolve } from 'node:path'

// The customer tracking page in Supabase mode: only a real "no record" answer may read as
// "not found"; an outage must not tell the customer that their code is wrong.
const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
let rpc = () => reply(200, null)
const calls = []
globalThis.fetch = async (input, init) => {
  const url = String(input instanceof Request ? input.url : input)
  calls.push(url)
  return rpc(url, init)
}

const bundle = await build({
  entryPoints: [resolve('src/lib/api.ts')], bundle: true, platform: 'browser', format: 'esm', write: false,
  define: { 'import.meta.env': JSON.stringify({ VITE_SUPABASE_URL: 'http://supabase.test', VITE_SUPABASE_ANON_KEY: 'anon-test-key', DEV: false, PROD: false }) },
})
const api = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString('base64')}`)
const code = 'BT-' + 'A1'.repeat(20)
const status = expected => error => error instanceof api.ApiError && error.status === expected

test('an unknown or rate-limited code is reported as not found', async () => {
  rpc = () => reply(200, null)
  await assert.rejects(api.lookupTicket(code), status(404))
})

test('a database failure is reported as unavailable, not as a wrong code', async () => {
  rpc = () => reply(500, { message: 'database unavailable' })
  await assert.rejects(api.lookupTicket(code), status(503))
  rpc = () => { throw new TypeError('fetch failed') }
  await assert.rejects(api.lookupTicket(code), status(503))
})

test('a code that is not a repair or project code is not sent to the database', async () => {
  calls.length = 0
  await assert.rejects(api.lookupTicket('1042'), status(404))
  assert.equal(calls.length, 0)
})

test('a found repair keeps the public progress fields', async () => {
  rpc = () => reply(200, { ref: 'BT-••••••-A1A1A1', kind: 'repair', stage: 'repairing', status: 'repair_in_progress', progress: 60, title: 'Lenovo ThinkPad', updates: [] })
  const ticket = await api.lookupTicket(code)
  assert.equal(ticket.title, 'Lenovo ThinkPad')
  assert.equal(ticket.progress, 60)
})
