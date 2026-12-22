import { DatabaseSync } from 'node:sqlite'
import { existsSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

const file = resolve(process.env.BISHOP_DB_PATH || 'data/bishop.sqlite')
const seed = (await import('./fixtures/game-catalog-seed.json', { with: { type: 'json' } })).default
if (seed.length !== 20 || new Set(seed.map(item => item.sku)).size !== seed.length) throw new Error('Expected 20 unique initial game SKUs.')
if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
const existed = file !== ':memory:' && existsSync(file)
const db = new DatabaseSync(file)
if (existed) {
  db.exec('PRAGMA wal_checkpoint(FULL)')
  const backup = file + '.before-games-' + new Date().toISOString().replaceAll(':', '-') + '.bak'
  db.exec(`VACUUM INTO '${backup.replaceAll("'", "''")}'`)
  console.log('Database backup: ' + backup)
}
try {
  db.exec('CREATE TABLE IF NOT EXISTS catalog (kind TEXT NOT NULL, id TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY (kind,id))')
  const rows = db.prepare("SELECT id,payload FROM catalog WHERE kind='product'").all().map(row => ({ id: row.id, data: JSON.parse(row.payload) }))
  const insert = db.prepare('INSERT INTO catalog (kind,id,payload) VALUES (?,?,?)')
  const update = db.prepare("UPDATE catalog SET payload=? WHERE kind='product' AND id=?")
  const removeGame = db.prepare("DELETE FROM catalog WHERE kind='game' AND id=?")
  let added = 0, preserved = 0, migrated = 0
  db.exec('BEGIN IMMEDIATE')
  try {
    for (const item of seed) {
      const existing = rows.find(row => row.data.sku?.toLowerCase() === item.sku.toLowerCase() || row.data.name?.toLowerCase() === item.name.toLowerCase())
      if (existing) { preserved++; continue }
      const id = 'catalog-' + item.sku.toLowerCase()
      const product = {
        id, sku: item.sku, name: item.name, name_si: '', category: 'Games', department: 'Computer & Laptop Accessories',
        brand: 'PC Game', detail: `${item.description}\n\n${item.system}`,
        price: 0, priceLKR: null, priceStatus: 'on_request', stock: 0,
        image_url: '/catalog/games/' + item.image, imageAlt: item.name + ' official game cover',
        warranty: '', featured: false,
        // Pending owner verification of license/edition, source-art permissions and requirements.
        // Admin can review, update stock/price/details, then publish through the standard product form.
        published: false, updated_at: new Date().toISOString(),
      }
      insert.run('product', id, JSON.stringify(product)); added++
    }
    for (const row of db.prepare("SELECT id,payload FROM catalog WHERE kind='game'").all()) {
      const game = JSON.parse(row.payload)
      const sku = 'GAME-' + String(game.name || row.id).toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70)
      const existing = db.prepare("SELECT id,payload FROM catalog WHERE kind='product'").all().find(item => {
        const product = JSON.parse(item.payload)
        return product.sku?.toLowerCase() === sku.toLowerCase() || product.name?.toLowerCase() === game.name?.toLowerCase()
      })
      if (!existing) {
        const product = {
          id: 'catalog-' + sku.toLowerCase(), sku, name: game.name, name_si: '', category: 'Games',
          department: 'Computer & Laptop Accessories', brand: 'PC Game',
          detail: [game.description, game.minimumRequirements && 'Minimum PC requirements: ' + game.minimumRequirements, game.recommendedRequirements && 'Recommended PC requirements: ' + game.recommendedRequirements, game.installationInfo].filter(Boolean).join('\n\n').slice(0, 4000),
          price: game.priceLKR ?? 0, priceLKR: game.priceLKR ?? null,
          priceStatus: game.priceLKR == null ? 'on_request' : 'draft', stock: 0,
          image_url: game.image_url || null, imageAlt: game.imageAlt || game.name,
          warranty: '', featured: false, published: game.published === true, updated_at: new Date().toISOString(),
        }
        insert.run('product', product.id, JSON.stringify(product)); migrated++
      }
      removeGame.run(row.id)
    }
    db.exec('COMMIT')
  } catch (error) { db.exec('ROLLBACK'); throw error }
  console.log(`Games import complete: ${added} new products, ${preserved} matching products left unchanged, ${migrated} legacy game records folded into products.`)
  console.log('Initial seed records remain unpublished pending verification of licensed availability, cover-image permissions and edition-specific system requirements.')
} finally { db.close() }
