import { readFile } from 'node:fs/promises'

// The existing isolated SQLite review harness sets BISHOP_DB_PATH explicitly.
// Keep that dev-only workflow working without using its unrelated fixture as the curated Supabase inventory.
if (process.env.BISHOP_DB_PATH) {
  await import('./import-games-legacy-review.mjs')
} else {
const inventory = JSON.parse(await readFile(new URL('./fixtures/bishop-pc-games.json', import.meta.url), 'utf8'))
const assertInventory = () => {
  if (inventory.length !== 19 || new Set(inventory.map(game => game.slug)).size !== 19) throw new Error('Expected exactly 19 unique approved games.')
  if (inventory.filter(game => game.series === 'Call of Duty').length !== 10 || inventory.filter(game => game.series === 'Need for Speed').length !== 8 || inventory.filter(game => game.series === 'Far Cry').length !== 1) throw new Error('Series totals do not match the approved inventory.')
  if (inventory.filter(game => game.selling_price_lkr === 100).length !== 15 || inventory.filter(game => game.selling_price_lkr === 250).length !== 4) throw new Error('Price totals do not match the approved inventory.')
  if (inventory.some(game => game.is_published || game.verification_status !== 'pending_verification')) throw new Error('The initial import must remain unpublished and pending verification.')
  if (inventory.some(game => /modern warfare\s*4|\bmw4\b/i.test(game.title))) throw new Error('Unapproved MW4 title found.')
  if (inventory.find(game => game.slug === 'need-for-speed-unbound-2022')?.is_published !== false) throw new Error('NFS Unbound must remain unpublished.')
}
assertInventory()

const base = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/$/, '')
const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
const dryRun = process.argv.includes('--dry-run')
if (dryRun) {
  console.log('Dry run OK: 19 exact inventory rows; 10 Call of Duty, 8 Need for Speed, 1 Far Cry 6; 15 × Rs.100, 4 × Rs.250; all unpublished.')
} else {
  if (!base || !key) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in a trusted server-side environment. Do not use VITE_* service-role secrets.')
  const response = await fetch(`${base}/rest/v1/games?on_conflict=slug`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates,return=minimal' },
    body: JSON.stringify(inventory),
  })
  if (!response.ok) throw new Error(`Supabase import failed (${response.status}): ${(await response.text()).slice(0, 800)}`)
  console.log('Submitted 19 inventory rows. Existing slug conflicts were left unchanged; all seed rows are unpublished pending manual review.')
}

}
