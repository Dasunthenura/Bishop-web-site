import { ArrowRight } from 'lucide-react'
import type { CatalogGame } from '../../lib/supabase'
import { moneyLkr } from '../../lib/game-logic'
import { useApp } from '../../lib/store'

const ARTWORK: Record<string, string> = {
  'Call of Duty': '/collections/call-of-duty.jpg',
  'Need for Speed': '/collections/need-for-speed.jpg',
  'Far Cry': '/collections/far-cry.jpg',
}

const BLURB: Record<string, string> = {
  'Call of Duty': 'Legendary military shooters, campaign and multiplayer.',
  'Need for Speed': 'Street racing, tuning and pursuit action.',
  'Far Cry': 'Open-world first-person adventures.',
  'Assassin’s Creed': 'Historical stealth and open-world action.',
  'GTA': 'Open-world crime stories.',
  'Battlefield': 'Large-scale multiplayer warfare.',
  'Forza Horizon': 'Open-world racing festivals.',
  'Resident Evil': 'Survival horror campaigns.',
  'Tomb Raider': 'Adventure and exploration.',
  'Hitman': 'Stealth sandbox missions.',
  'Watch Dogs': 'Hacking-driven open world.',
  'Sniper Elite': 'Tactical long-range shooting.',
}

type Props = {
  games: CatalogGame[]
  active: string
  onExplore: (series: string) => void
}

/**
 * "Browse by collection" — landscape cards derived from what is actually
 * published. Empty series never render, and future series appear automatically
 * as soon as a listing carries them.
 */
export function CollectionCards({ games, active, onExplore }: Props) {
  const { lang } = useApp()
  const L = (en: string, si: string) => lang === 'si' ? si : en
  const bySeries = new Map<string, CatalogGame[]>()
  for (const game of games) {
    const key = game.series?.trim()
    if (!key) continue
    bySeries.set(key, [...(bySeries.get(key) || []), game])
  }
  const collections = [...bySeries.entries()]
    .map(([name, items]) => {
      const prices = items.map(item => Number(item.selling_price_lkr || 0)).filter(price => price > 0)
      return {
        name,
        count: items.length,
        from: prices.length ? Math.min(...prices) : null,
        artwork: ARTWORK[name] || null,
        blurb: BLURB[name] || 'Explore every published title in this series.',
      }
    })
    .sort((a, b) => b.count - a.count)

  if (!collections.length) return null

  return (
    <section aria-labelledby="collections-heading" className="scroll-mt-24">
      <div className="mb-3.5 flex items-end justify-between gap-3">
        <div>
          <p className="eyebrow">{L('Browse by collection', 'එකතුව අනුව බලන්න')}</p>
          <h2 id="collections-heading" className="mt-1 text-xl font-bold sm:text-2xl">{L('Game series', 'ක්‍රීඩා මාලා')}</h2>
        </div>
        <span className="text-xs text-muted">{L('Published titles only', 'ප්‍රකාශිත ක්‍රීඩා පමණි')}</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {collections.map((collection) => {
          const selected = active === collection.name
          return (
            <button
              key={collection.name}
              type="button"
              onClick={() => onExplore(collection.name)}
              aria-pressed={selected}
              className={`group relative isolate flex min-h-[152px] flex-col justify-end overflow-hidden rounded-[20px] p-4 text-left text-white transition duration-300 hover:-translate-y-0.5 ${
                selected ? 'ring-2 ring-emerald-500' : 'ring-1 ring-black/10'
              }`}
              style={!collection.artwork ? { background: 'linear-gradient(135deg,#13221f,#1b5e4b 65%,#10b981)' } : undefined}
            >
              {collection.artwork && (
                <>
                  <img
                    src={collection.artwork}
                    alt=""
                    aria-hidden="true"
                    loading="lazy"
                    decoding="async"
                    className="absolute inset-0 -z-10 h-full w-full object-cover transition duration-500 group-hover:scale-[1.05]"
                  />
                  <span className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgba(8,14,20,0.15)_0%,rgba(8,14,20,0.55)_52%,rgba(8,14,20,0.9)_100%)]" />
                </>
              )}
              <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-300">{L('Collection', 'එකතුව')}</span>
              <span className="mt-1 text-lg font-black tracking-tight sm:text-xl">{collection.name}</span>
              <span className="mt-1 line-clamp-2 text-[12px] leading-5 text-white/70">{L(collection.blurb, collection.name === 'Call of Duty' ? 'ප්‍රසිද්ධ හමුදා වෙඩි තැබීමේ ක්‍රීඩා, කතාමාලා සහ බහු ක්‍රීඩක ක්‍රියාදාම.' : collection.name === 'Need for Speed' ? 'වීදි රේසිං, වාහන අභිරුචිකරණය සහ හඹා යාමේ ක්‍රියාදාම.' : collection.name === 'Far Cry' ? 'විවෘත ලෝක පළමු-පුද්ගල වික්‍රමාන්විත.' : 'මෙම මාලාවේ ප්‍රකාශිත ක්‍රීඩා බලන්න.')}</span>
              <span className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] font-semibold">
                <span>{collection.count} {L(collection.count === 1 ? 'game' : 'games', 'ක්‍රීඩා')}</span>
                {collection.from != null && (
                  <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] backdrop-blur-sm">
                    {L('From', 'සිට')} {moneyLkr(collection.from)}
                  </span>
                )}
                <span className="ml-auto inline-flex items-center gap-1 text-emerald-300 transition group-hover:gap-1.5">
                  {L('Explore', 'ගවේෂණය')} <ArrowRight size={13} />
                </span>
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
