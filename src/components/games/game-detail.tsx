import { useEffect, useState } from 'react'
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Expand, Gamepad2, Heart, MonitorSmartphone, Share2, X, Plus } from 'lucide-react'
import type { CatalogGame } from '../../lib/supabase'
import { gameAvailabilityLabel, waGameLink, buildGamePackMessage, moneyLkr } from '../../lib/game-logic'
import { gamePriceLabel } from '../../lib/game-catalog'
import { useGamePack } from '../../lib/game-pack'
import { useApp } from '../../lib/store'
import { GameCard } from './game-card'
import { WhatsAppIcon } from '../brand'

const REQUIREMENT_ROWS: [string, string[]][] = [
  ['Operating System', ['operating_system', 'os']],
  ['Processor', ['processor', 'cpu']],
  ['Memory', ['memory', 'ram']],
  ['Graphics', ['graphics', 'gpu', 'video_card']],
  ['DirectX', ['directx']],
  ['Storage', ['storage', 'disk_space', 'hard_drive']],
]

function requirementValue(source: Record<string, string> | undefined, keys: string[]): string {
  if (!source) return ''
  for (const key of keys) {
    const value = source[key]
    if (value && String(value).trim()) return String(value).trim()
  }
  return ''
}

export function GameDetail({ game, related }: { game: CatalogGame; related: CatalogGame[] }) {
  const { navigate, t, lang } = useApp()
  const L = (en: string, si: string) => lang === 'si' ? si : en
  const { isInPack, isWished, toggle, toggleWishlist } = useGamePack()
  const images = [game.cover_url, ...(game.screenshot_urls || [])].filter((item): item is string => Boolean(item))
  const [active, setActive] = useState(0)
  const [fullscreen, setFullscreen] = useState(false)
  const [shareNote, setShareNote] = useState('')
  const inPack = isInPack(game.slug)
  const wished = isWished(game.slug)

  useEffect(() => { setActive(0) }, [game.slug])

  useEffect(() => {
    if (!fullscreen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFullscreen(false)
      if (event.key === 'ArrowRight') setActive(index => (index + 1) % Math.max(images.length, 1))
      if (event.key === 'ArrowLeft') setActive(index => (index - 1 + images.length) % Math.max(images.length, 1))
    }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [fullscreen, images.length])

  // Basic swipe support for the gallery on touch devices.
  const [touchX, setTouchX] = useState<number | null>(null)
  const onTouchStart = (event: React.TouchEvent) => setTouchX(event.changedTouches[0].clientX)
  const onTouchEnd = (event: React.TouchEvent) => {
    if (touchX == null) return
    const delta = event.changedTouches[0].clientX - touchX
    if (Math.abs(delta) > 42 && images.length > 1) {
      setActive(index => (delta < 0 ? index + 1 : index - 1 + images.length) % images.length)
    }
    setTouchX(null)
  }

  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: `${game.title} · Bishop Technologies`, url: location.href })
      else {
        await navigator.clipboard.writeText(location.href)
        setShareNote(L('Link copied', 'සබැඳිය පිටපත් විය'))
        window.setTimeout(() => setShareNote(''), 2000)
      }
    } catch { /* user dismissed the share sheet */ }
  }

  const inquire = waGameLink(
    `Hello Bishop Technologies, please confirm availability and PC compatibility for ${game.title}${game.release_year ? ` (${game.release_year})` : ''}. Installation service price: ${gamePriceLabel(game.selling_price_lkr)}.`,
  )

  const cover = images[active]

  return (
    <div className="pb-4">
      <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-2 text-xs text-muted">
        <button onClick={() => navigate('/')} className="hover:text-emerald-deep">{t('nav.home')}</button>
        <ChevronRight size={12} />
        <button onClick={() => navigate('/store')} className="hover:text-emerald-deep">{t('nav.store')}</button>
        <ChevronRight size={12} />
        <button onClick={() => navigate('/store/games')} className="hover:text-emerald-deep">{t('games.breadcrumb')}</button>
        <ChevronRight size={12} />
        <span className="font-semibold text-slate-900">{game.title}</span>
      </nav>

      <button type="button" onClick={() => navigate('/store/games')} className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-emerald-deep">
        <ArrowLeft size={16} /> {L('Back to PC Games', 'පරිගණක ක්‍රීඩා වෙත ආපසු')}
      </button>

      <div className="grid gap-7 lg:grid-cols-[1.05fr_1fr]">
        {/* Gallery */}
        <div>
          <div
            className="relative overflow-hidden rounded-[22px] bg-[#0f1a24] shadow-[0_24px_60px_-38px_rgba(15,26,36,0.9)]"
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
          >
            {cover ? (
              <img
                src={cover}
                alt={`${game.title} ${active === 0 ? 'cover artwork' : `screenshot ${active}`}`}
                className="aspect-[4/3] w-full object-cover"
                decoding="async"
              />
            ) : (
              <div className="grid aspect-[4/3] place-items-center gap-2 text-white/60">
                <Gamepad2 size={40} className="mx-auto" />
                <p className="text-xs">{L('Artwork coming soon', 'රූප ළඟදීම')}</p>
              </div>
            )}
            <span className="absolute left-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-[10.5px] font-semibold text-white backdrop-blur-sm">
              {active + 1} / {Math.max(images.length, 1)}
            </span>
            {images.length > 1 && (
              <>
                <button type="button" aria-label={L('Previous image', 'පෙර රූපය')} onClick={() => setActive(index => (index - 1 + images.length) % images.length)} className="absolute left-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-white backdrop-blur-sm hover:bg-black/65">
                  <ChevronLeft size={18} />
                </button>
                <button type="button" aria-label={L('Next image', 'මීළඟ රූපය')} onClick={() => setActive(index => (index + 1) % images.length)} className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-black/45 text-white backdrop-blur-sm hover:bg-black/65">
                  <ChevronRight size={18} />
                </button>
              </>
            )}
            {cover && (
              <button type="button" onClick={() => setFullscreen(true)} className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-black/45 text-white backdrop-blur-sm hover:bg-black/65" aria-label={L('View fullscreen', 'සම්පූර්ණ තිරයෙන් බලන්න')}>
                <Expand size={16} />
              </button>
            )}
          </div>

          {images.length > 1 && (
            <div className="mt-3 grid grid-cols-4 gap-2">
              {images.map((image, index) => (
                <button
                  key={image + index}
                  type="button"
                  onClick={() => setActive(index)}
                  aria-label={`${L('Show image', 'රූපය පෙන්වන්න')} ${index + 1}`}
                  aria-pressed={active === index}
                  className={`overflow-hidden rounded-xl border-2 transition ${active === index ? 'border-emerald-500' : 'border-transparent hover:border-line-strong'}`}
                >
                  <img src={image} alt={`${game.title} thumbnail ${index + 1}`} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                </button>
              ))}
            </div>
          )}
          <p className="mt-2 text-[11px] text-muted">
            {L(`${images.length} of 4 catalog images shown`, `නාමාවලි රූප 4 න් ${images.length} ක් පෙන්වයි`)}{images.length < 4 ? ` · ${L(`${4 - images.length} still to be added by the team`, `තවත් ${4 - images.length} ක් එක් කිරීමට ඇත`)}` : ''}
          </p>
        </div>

        {/* Facts */}
        <div className="min-w-0">
          <p className="eyebrow">{game.series || L('PC Game', 'පරිගණක ක්‍රීඩාව')} · {game.release_year || L('Release year unverified', 'නිකුත් කළ වසර තහවුරු කර නැත')}</p>
          <h1 className="mt-2 text-[27px] font-black leading-tight sm:text-4xl">{game.title}</h1>
          <p className="mt-2.5 text-sm text-slate-body">
            {(game.categories || []).join(' · ') || L('Category not verified', 'කාණ්ඩය තහවුරු කර නැත')} · {game.platform}
            {game.developer ? ` · ${game.developer}` : ''}
            {game.publisher ? ` · ${game.publisher}` : ''}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <p className="text-2xl font-black text-emerald-deep">{gamePriceLabel(game.selling_price_lkr)}</p>
            <span className="pill pill-mint">{L('Installation service only', 'ස්ථාපන සේවාව පමණි')}</span>
            <span className="pill pill-ink">{gameAvailabilityLabel(game, lang)}</span>
          </div>
          <p className="mt-1.5 text-[11.5px] text-muted">{L('Game licence is not included — you bring your own legitimate copy.', 'ක්‍රීඩා බලපත්‍රය ඇතුළත් නැත — ඔබේම නීත්‍යානුකූල පිටපත රැගෙන එන්න.')}</p>

          <p className="mt-4 text-sm leading-6 text-slate-body">
            {game.description?.trim() || L('Description is being verified by the Bishop Technologies team.', 'Bishop Technologies කණ්ඩායම විස්තර තහවුරු කරමින් සිටී.')}
          </p>

          <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" className={`btn ${inPack ? 'btn-primary' : 'btn-accent'}`} onClick={() => toggle(game)}>
              {inPack ? <Check size={16} /> : <Plus size={16} />} {inPack ? L('Added to Game Pack', 'ක්‍රීඩා පැකේජයට එක් කළා') : L('Add to Game Pack', 'ක්‍රීඩා පැකේජයට එක් කරන්න')}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => navigate('/store/games#pc-check')}>
              <MonitorSmartphone size={16} /> {L('Check My PC', 'මගේ පරිගණකය පරීක්ෂා කරන්න')}
            </button>
            <a className="btn btn-whatsapp" href={inquire} target="_blank" rel="noreferrer">
              <WhatsAppIcon size={16} /> {L('WhatsApp Inquiry', 'WhatsApp විමසීම')}
            </a>
            <button type="button" className="btn btn-ghost" onClick={() => void share()}>
              <Share2 size={15} /> {shareNote || L('Share', 'බෙදාගන්න')}
            </button>
            <button type="button" className={`btn btn-ghost ${wished ? 'border-rose-300 text-rose-600' : ''}`} onClick={() => toggleWishlist(game.slug)} aria-pressed={wished}>
              <Heart size={15} fill={wished ? 'currentColor' : 'none'} /> {wished ? L('Wishlisted', 'කැමති ලැයිස්තුවට එක් කළා') : L('Wishlist', 'කැමති ලැයිස්තුව')}
            </button>
          </div>

          <div className="mt-6 rounded-2xl border border-line bg-mist/60 p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[15px] font-bold">{L('Add to your installation pack', 'ස්ථාපන පැකේජයට එක් කරන්න')}</h2>
              <span className="pill pill-mint">{moneyLkr(Number(game.selling_price_lkr || 0))}</span>
            </div>
            <p className="mt-1.5 text-[12.5px] leading-5 text-slate-body">
              {L('Select several titles and send one WhatsApp message with the full list and the total service charge.', 'ක්‍රීඩා කිහිපයක් තෝරා සම්පූර්ණ ලැයිස්තුව සහ ගාස්තුව එක් WhatsApp පණිවිඩයකින් යවන්න.')}
            </p>
            <button type="button" className="btn btn-quiet btn-sm mt-3" onClick={() => navigate('/store/games')}>
              {t('games.browseAll')}
            </button>
          </div>

          <h2 className="mt-7 text-lg font-bold">{L('System requirements', 'පද්ධති අවශ්‍යතා')}</h2>
          <p className="mt-1 text-[11.5px] text-muted">
            {game.requirements_verified ? L('Verified against the official PC specification.', 'නිල පරිගණක පිරිවිතර සමඟ තහවුරු කර ඇත.') : L('Not verified yet — shown as “Not verified” until the team records the official figures.', 'තවම තහවුරු කර නැත — කණ්ඩායම නිල අගයන් සටහන් කරනතුරු “තහවුරු කර නැත” ලෙස පෙන්වයි.')}
          </p>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            {([[L('Minimum', 'අවම'), game.minimum_requirements], [L('Recommended', 'නිර්දේශිත'), game.recommended_requirements]] as const).map(([label, info]) => (
              <div key={label} className="rounded-2xl border border-line bg-white p-4">
                <h3 className="text-sm font-bold">{label}</h3>
                <dl className="mt-3 space-y-2 text-[12.5px]">
                  {REQUIREMENT_ROWS.map(([title, keys]) => {
                    const value = requirementValue(info as Record<string, string>, keys)
                    return (
                      <div key={title} className="flex justify-between gap-3">
                        <dt className="text-muted">{L(title, title === 'Operating System' ? 'මෙහෙයුම් පද්ධතිය' : title === 'Processor' ? 'ප්‍රොසෙසරය' : title === 'Memory' ? 'මතකය' : title === 'Graphics' ? 'ග්‍රැෆික්ස්' : title === 'DirectX' ? 'DirectX' : 'ගබඩා ඉඩ')}</dt>
                        <dd className={`text-right font-medium ${value ? '' : 'italic text-muted/70'}`}>{value || L('Not verified', 'තහවුරු කර නැත')}</dd>
                      </div>
                    )
                  })}
                </dl>
              </div>
            ))}
          </div>

          {/* the standard note repeats the localised licence line above */}
          {game.license_note && game.license_note !== 'Installation service charge only. Game license is not included.' && (
            <p className="mt-4 rounded-xl bg-white p-3 text-[11.5px] leading-5 text-muted border border-line">{game.license_note}</p>
          )}
        </div>
      </div>

      {related.length > 0 && (
        <section className="mt-10" aria-labelledby="related-heading">
          <div className="mb-3.5 flex items-end justify-between">
            <div>
              <p className="eyebrow">{L('Keep exploring', 'තවදුරටත් සොයන්න')}</p>
              <h2 id="related-heading" className="mt-1 text-xl font-bold">{L('Related games', 'සමාන ක්‍රීඩා')}</h2>
            </div>
            <button type="button" className="text-xs font-semibold text-emerald-deep hover:underline" onClick={() => navigate('/store/games')}>
              {t('common.viewAll')}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {related.map(item => <GameCard key={item.slug} game={item} compact />)}
          </div>
        </section>
      )}

      {fullscreen && cover && (
        <div className="fixed inset-0 z-[90] grid place-items-center bg-black/90 p-3" role="dialog" aria-modal="true" aria-label={`${game.title} image preview`} onClick={() => setFullscreen(false)}>
          <button type="button" aria-label={L('Close fullscreen', 'සම්පූර්ණ තිරය වසන්න')} className="absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20">
            <X size={20} />
          </button>
          <img
            src={cover}
            alt={`${game.title} fullscreen preview`}
            className="max-h-[86vh] max-w-full rounded-lg object-contain"
            onClick={(event) => event.stopPropagation()}
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
          />
          {images.length > 1 && (
            <div className="absolute bottom-5 flex gap-2" onClick={(event) => event.stopPropagation()}>
              <button type="button" aria-label={L('Previous image', 'පෙර රූපය')} onClick={() => setActive(index => (index - 1 + images.length) % images.length)} className="grid h-10 w-10 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25"><ChevronLeft size={18} /></button>
              <button type="button" aria-label={L('Next image', 'මීළඟ රූපය')} onClick={() => setActive(index => (index + 1) % images.length)} className="grid h-10 w-10 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25"><ChevronRight size={18} /></button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
