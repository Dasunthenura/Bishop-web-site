#!/usr/bin/env node
/**
 * Keeps the service catalogue in the migration in sync with the reviewable fixture
 * `scripts/fixtures/service-packages.json`.
 *
 *   node scripts/sync-service-seed.mjs           # rewrite the seed block in the migration
 *   node scripts/sync-service-seed.mjs --check   # exit 1 when the migration is out of date
 *
 * The migration is the only place production rows come from; the fixture stays the
 * human-reviewable source of truth for prices and inclusions.
 */
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

export const FIXTURE_PATH = fileURLToPath(new URL('./fixtures/service-packages.json', import.meta.url))
export const MIGRATION_PATH = fileURLToPath(new URL('../supabase/migrations/20261224000100_service_center.sql', import.meta.url))
export const START_MARKER = '-- >>> service seed (generated from scripts/fixtures/service-packages.json) >>>'
export const END_MARKER = '-- <<< service seed <<<'

const SQL_APOSTROPHE = /'/g

/** Single-quoted SQL literal. */
const text = (value) => `'${String(value ?? '').replace(SQL_APOSTROPHE, "''")}'`

/** PostgreSQL array literal for a text[] column. */
const textArray = (values) => {
  const list = Array.isArray(values) ? values : []
  if (!list.length) return `'{}'::text[]`
  return `array[${list.map(text).join(', ')}]::text[]`
}

const number = (value) => (value === null || value === undefined ? 'null' : String(Number(value)))

const COLUMNS = [
  'slug', 'name', 'name_si', 'category', 'summary', 'summary_si', 'description',
  'price_type', 'price_from_lkr', 'price_to_lkr', 'price_note', 'features',
  'suitable_for', 'suitable_for_si', 'device_types', 'warranty', 'badge', 'icon',
  'is_addon', 'is_featured', 'is_bookable', 'is_published', 'is_archived', 'sort_order',
]

/** Map one fixture record onto the column order above. */
export function serviceRow(record) {
  return [
    text(record.slug), text(record.name), text(record.nameSi ?? ''), text(record.category),
    text(record.summary ?? ''), text(record.summarySi ?? ''), text(record.description ?? ''),
    text(record.priceType ?? 'range'), number(record.priceFrom), number(record.priceTo),
    text(record.priceNote ?? ''), textArray(record.features),
    text(record.suitableFor ?? ''), text(record.suitableForSi ?? ''),
    textArray(record.deviceTypes?.length ? record.deviceTypes : ['desktop', 'laptop']),
    text(record.warranty ?? ''), record.badge ? text(record.badge) : 'null',
    text(record.icon ?? 'wrench'),
    record.isAddon ? 'true' : 'false', record.isFeatured ? 'true' : 'false',
    record.isBookable === false ? 'false' : 'true',
    record.isPublished === false ? 'false' : 'true',
    record.isArchived ? 'true' : 'false', number(record.sortOrder ?? 0),
  ].join(', ')
}

/** The full insert statement, or an empty string when the fixture has no rows. */
export function buildSeedBlock(records) {
  if (!records.length) return '\n'
  const rows = records.map((record) => `  (${serviceRow(record)})`).join(',\n')
  return [
    '',
    '-- Service packages are the approved service-centre price list. They are separate from',
    '-- physical products and hold no stock. Re-running preserves staff edits (slug conflict).',
    'insert into public.service_packages',
    `  (${COLUMNS.join(', ')})`,
    'values',
    rows,
    'on conflict (slug) do nothing;',
    '',
  ].join('\n')
}

export async function currentSeedBlock() {
  const sql = await readFile(MIGRATION_PATH, 'utf8')
  const start = sql.indexOf(START_MARKER)
  const end = sql.indexOf(END_MARKER)
  if (start < 0 || end < 0 || end < start) throw new Error('Seed markers are missing from the migration.')
  return { sql, start, end, block: sql.slice(start + START_MARKER.length, end) }
}

async function main() {
  const check = process.argv.includes('--check')
  const records = JSON.parse(await readFile(FIXTURE_PATH, 'utf8'))
  const expected = buildSeedBlock(records)
  const { sql, start, end, block } = await currentSeedBlock()
  if (check) {
    if (block !== expected) {
      console.error('The service seed in the migration does not match scripts/fixtures/service-packages.json.')
      console.error('Run: node scripts/sync-service-seed.mjs')
      process.exit(1)
    }
    console.log(`Service seed is in sync (${records.length} packages).`)
    return
  }
  if (block === expected) {
    console.log(`Service seed already up to date (${records.length} packages).`)
    return
  }
  const next = sql.slice(0, start + START_MARKER.length) + expected + sql.slice(end)
  await writeFile(MIGRATION_PATH, next)
  console.log(`Wrote ${records.length} service packages into the migration.`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await main()
}
