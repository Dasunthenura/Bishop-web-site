import { Check, Gamepad2, Heart, Monitor, Plus } from 'lucide-react'
import type { CatalogGame } from '../../lib/supabase'
import { gameAvailabilityLabel } from '../../lib/game-logic'
import { gamePriceLabel as gamePriceLabelSafe } from '../../lib/game-catalog'
import { useGamePack } from '../../lib/game-pack'
import { useApp } from '../../lib/store'

/**
 * Portrait game card used across the Store and PC Games grid.
 * 2 columns on mobile, 3 on tablet, 4 on laptop, 5 on wide desktop.
 */
export function GameCard({ game, compact = false }: { game: CatalogGame; compact?: boolean }) {
  const { navigate, lang } = useApp()
  const L = (en: string, si: string) => lang === 'si' ? si : en
  const { isInPack, isWished, toggle, toggleWishlist } = useGamePack()
  const inPack = isInPack(game.slug)
  const wished = isWished(game.slug)
  const cover = game.cover_url

  return (
    <article className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-sm transition duration-300 hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-[0_18px_36px_-24px_rgba(19,34,31,0.45)]">
      <div className="relative">
        <button
          type="button"
          onClick={() => navigate(`/store/games/${game.slug}`)}
          aria-label={L(`View ${game.title} details`, `${game.title} විස්තර බලන්න`)}
          className="relative block aspect-[3/4] w-full overflow-hidden bg-[#111d28] text-left"
        >
          {cover ? (
            <img
              src={cover}
              alt={`${game.title} PC game cover`}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.06]"
            />
          ) : (
            <span className="grid h-full place-items-center gap-2 p-4 text-center text-[11px] leading-4 text-white/60">
              <Gamepad2 size={28} className="mx-auto text-emerald-300/80" />
              {L('Cover coming soon', 'කවර රූපය ළඟදීම')}
            </span>
          )}
          <span className="absolute left-2 top-2 rounded-full bg-black/65 px-2 py-[3px] text-[10px] font-semibold text-white backdrop-blur-sm">
            {game.release_year || 'PC'} · PC
          </span>
          {game.price_tier === 'modern' && (
            <span className="absolute right-2 top-2 rounded-full bg-emerald-600/90 px-2 py-[3px] text-[10px] font-bold text-white">{L('Modern', 'නවීන')}</span>
          )}
          {game.price_tier === 'classic' && (
            <span className="absolute right-2 top-2 rounded-full bg-white/85 px-2 py-[3px] text-[10px] font-bold text-slate-800">{L('Classic', 'පැරණි')}</span>
          )}
        </button>
        <button
          type="button"
          onClick={() => toggleWishlist(game.slug)}
          aria-label={wished ? L(`Remove ${game.title} from wishlist`, `${game.title} කැමති ලැයිස්තුවෙන් ඉවත් කරන්න`) : L(`Add ${game.title} to wishlist`, `${game.title} කැමති ලැයිස්තුවට එක් කරන්න`)}
          aria-pressed={wished}
          className={`absolute bottom-2 right-2 grid h-8 w-8 place-items-center rounded-full shadow-md transition ${wished ? 'bg-rose-500 text-white' : 'bg-white/90 text-slate-500 hover:text-rose-500'}`}
        >
          <Heart size={15} fill={wished ? 'currentColor' : 'none'} />
        </button>
      </div>

      <div className={`flex flex-1 flex-col ${compact ? 'p-2.5' : 'p-3.5'}`}>
        <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-muted">
          <Monitor size={11} className="text-emerald-deep" />
          {(game.categories && game.categories[0]) || L('PC Game', 'PC ක්‍රීඩාව')} · {gameAvailabilityLabel(game, lang)}
        </p>
        <button
          type="button"
          onClick={() => navigate(`/store/games/${game.slug}`)}
          className={`mt-1.5 text-left font-bold leading-5 hover:text-emerald-deep ${compact ? 'text-[12.5px]' : 'text-sm'}`}
        >
          {game.title}
        </button>
        <p className="mt-1 text-[11px] text-muted">{game.release_year ? `${game.release_year} · ` : ''}{game.series || 'PC'}</p>
        <p className="mt-2 font-tabular text-base font-extrabold text-emerald-deep">{gamePriceLabelSafe(game.selling_price_lkr)}</p>
        <div className="mt-auto grid grid-cols-[minmax(0,1fr)_auto] gap-2 pt-3">
          <button type="button" className="btn btn-quiet btn-sm min-w-0 justify-center px-2" onClick={() => navigate(`/store/games/${game.slug}`)}>
            {L('Details', 'විස්තර')}
          </button>
          <button
            type="button"
            onClick={() => toggle(game)}
            aria-pressed={inPack}
            aria-label={inPack ? L(`Remove ${game.title} from game pack`, `${game.title} ක්‍රීඩා පැකේජයෙන් ඉවත් කරන්න`) : L(`Add ${game.title} to game pack`, `${game.title} ක්‍රීඩා පැකේජයට එක් කරන්න`)}
            className={`btn btn-sm ${inPack ? 'btn-primary' : 'btn-ghost'}`}
            title={inPack ? L('In your game pack', 'ඔබේ ක්‍රීඩා පැකේජයේ ඇත') : L('Add to game pack', 'ක්‍රීඩා පැකේජයට එක් කරන්න')}
          >
            {inPack ? <Check size={15} /> : <Plus size={15} />}
          </button>
        </div>
      </div>
    </article>
  )
}

/** Skeleton placeholder while the catalog loads. */
export function GameCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-white">
      <div className="aspect-[3/4] animate-pulse bg-mist" />
      <div className="space-y-2 p-3.5">
        <div className="h-2.5 w-2/3 animate-pulse rounded bg-mist" />
        <div className="h-3.5 w-full animate-pulse rounded bg-mist" />
        <div className="h-5 w-1/2 animate-pulse rounded bg-mist" />
      </div>
    </div>
  )
}
