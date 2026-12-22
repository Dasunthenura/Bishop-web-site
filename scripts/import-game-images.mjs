import { readFile } from 'node:fs/promises'

const manifest = JSON.parse(await readFile(new URL('./fixtures/game-image-manifest.json', import.meta.url), 'utf8'))
const inventory = JSON.parse(await readFile(new URL('./fixtures/bishop-pc-games.json', import.meta.url), 'utf8'))
const root = new URL('../public/', import.meta.url)
const base = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/$/, '')
const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
const dryRun = process.argv.includes('--dry-run')
const selected = new Set(process.argv.slice(2).filter(arg => !arg.startsWith('-')))
const games = inventory.filter(game => selected.size === 0 || selected.has(game.slug))
if (games.length === 0) throw new Error('No matching inventory slugs found.')
if (Object.keys(manifest).length !== 19) throw new Error('Expected the curated 19-game image manifest.')
if (!dryRun && (!base || !key)) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in a trusted server-side environment. Never expose this key in frontend variables.')

const headers = { apikey: key, Authorization: `Bearer ${key}` }
const rest = async (path, init = {}) => {
  const response = await fetch(`${base}/rest/v1/${path}`, { ...init, headers: { ...headers, ...(init.headers || {}) } })
  if (!response.ok) throw new Error(`Supabase request failed (${response.status}): ${(await response.text()).slice(0, 800)}`)
  return response.status === 204 ? null : response.json()
}
let uploaded = 0
let linked = 0
for (const game of games) {
  const rows = manifest[game.slug]
  if (!rows?.cover || !Array.isArray(rows.screenshots)) throw new Error(`Image manifest is incomplete for ${game.slug}.`)
  if (dryRun) {
    for (const local of [rows.cover, ...rows.screenshots]) await readFile(new URL(local, root))
    uploaded += 1 + rows.screenshots.length
    continue
  }
  const found = await rest(`games?select=id,slug&slug=eq.${encodeURIComponent(game.slug)}&limit=1`)
  if (!found?.length) throw new Error(`No games row for ${game.slug}; import the game inventory first.`)
  const gameId = found[0].id
  for (const [kind, local] of [['cover', rows.cover], ...rows.screenshots.map(path => ['screenshot', path])]) {
    const bytes = await readFile(new URL(local, root))
    const storagePath = `${game.slug}/${local.split('/').at(-1)}`
    const bucket = kind === 'cover' ? 'game-covers' : 'game-screenshots'
    const storageResponse = await fetch(`${base}/storage/v1/object/${bucket}/${storagePath.split('/').map(encodeURIComponent).join('/')}`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'image/webp', 'x-upsert': 'true' },
      body: bytes,
    })
    if (!storageResponse.ok) throw new Error(`Storage upload failed for ${storagePath} (${storageResponse.status}): ${(await storageResponse.text()).slice(0, 500)}`)
    uploaded++
    const existing = await rest(`game_images?select=id&id=not.is.null&game_id=eq.${encodeURIComponent(gameId)}&image_kind=eq.${kind}&storage_path=eq.${encodeURIComponent(storagePath)}&limit=1`)
    if (!existing?.length) {
      await rest('game_images', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ game_id: gameId, storage_path: storagePath, image_kind: kind, alt_text: `${game.title} PC ${kind === 'cover' ? 'cover' : 'screenshot'}`, sort_order: kind === 'cover' ? 0 : rows.screenshots.indexOf(local) + 1, rights_verified: false }),
      })
      linked++
    }
  }
}
console.log(dryRun
  ? `Dry run OK: ${games.length} games, ${uploaded} local WebP images readable. No network writes.`
  : `Image upload complete: ${uploaded} objects uploaded/updated; ${linked} metadata rows created. Every image remains rights_verified=false pending human rights review.`)
