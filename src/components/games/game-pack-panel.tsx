import { useEffect, useMemo, useState } from 'react'
import { Backpack, Minus, Trash2, Wallet, X } from 'lucide-react'
import { useGamePack } from '../../lib/game-pack'
import { buildGamePackMessage, moneyLkr, waGameLink } from '../../lib/game-logic'
import { gamePriceLabel } from '../../lib/game-catalog'
import { useApp } from '../../lib/store'

/**
 * Floating Game Pack control: selection count, running total, verified-storage
 * subtotal (with an explicit unknown count), optional budget and the
 * WhatsApp hand-off. Selection persists in localStorage.
 */
export function GamePackDock({ onBrowse }: { onBrowse?: () => void }) {
  const { totals, games, clear, remove, budget, setBudget, slugs } = useGamePack()
  const { lang } = useApp()
  const L = (en: string, si: string) => lang === 'si' ? si : en
  const [open, setOpen] = useState(false)
  const [budgetDraft, setBudgetDraft] = useState(budget ? String(budget) : '')

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [open])

  const remaining = budget != null ? Math.max(0, budget - totals.totalPrice) : null
  const storageLine = useMemo(() => {
    if (totals.count === 0) return null
    if (totals.unknownStorage === 0) return L(`Known storage requirement: ${totals.knownStorageGb} GB`, `තහවුරු කළ ගබඩා අවශ්‍යතාව: ${totals.knownStorageGb} GB`)
    if (totals.knownStorageGb === 0) return L(`Storage not verified for all ${totals.unknownStorage} selected game(s)`, `තෝරාගත් ක්‍රීඩා ${totals.unknownStorage} සඳහා ගබඩා ඉඩ තහවුරු කර නැත`)
    return L(`Known storage: ${totals.knownStorageGb} GB · ${totals.unknownStorage} game(s) not verified yet`, `තහවුරු කළ ගබඩාව: ${totals.knownStorageGb} GB · ක්‍රීඩා ${totals.unknownStorage} තවම තහවුරු කර නැත`)
  }, [totals, lang])

  return (
    <>
      {slugs.length > 0 && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="fixed bottom-[76px] right-3 z-40 flex items-center gap-2 rounded-full bg-emerald-700 px-4 py-3 text-[13px] font-bold text-white shadow-[0_16px_34px_-14px_rgba(16,89,70,0.9)] transition hover:bg-emerald-800 active:scale-95 md:bottom-6 md:right-6"
          aria-haspopup="dialog"
        >
          <Backpack size={16} />
          {L('Game Pack', 'ක්‍රීඩා පැකේජය')} · {totals.count} · {moneyLkr(totals.totalPrice)}
        </button>
      )}

      {open && (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-black/55 p-3" role="dialog" aria-modal="true" aria-labelledby="game-pack-title">
          <div className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-line px-5 py-4">
              <div>
                <p className="eyebrow">{L('Your selection', 'ඔබේ තේරීම')}</p>
                <h2 id="game-pack-title" className="mt-1 text-xl font-black">{L('Build My Game Pack', 'මගේ ක්‍රීඩා පැකේජය සකසන්න')}</h2>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label={L('Close game pack', 'ක්‍රීඩා පැකේජය වසන්න')} className="grid h-9 w-9 place-items-center rounded-full bg-mist">
                <X size={16} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4">
              {games.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-body">
                  {L('Your pack is empty. Add games from the catalog to build an installation package.', 'ඔබේ පැකේජය හිස්ය. ස්ථාපන පැකේජයක් සෑදීමට නාමාවලියෙන් ක්‍රීඩා එක් කරන්න.')}
                </p>
              ) : (
                <ol className="space-y-2">
                  {games.map((game, index) => (
                    <li key={game.slug} className="flex items-center gap-3 rounded-xl bg-mist p-2.5 text-sm">
                      <span className="font-tabular text-[11px] text-muted">{String(index + 1).padStart(2, '0')}</span>
                      {game.cover_url
                        ? <img src={game.cover_url} alt="" className="h-11 w-9 rounded object-cover" loading="lazy" />
                        : <span className="grid h-11 w-9 place-items-center rounded bg-white text-[10px] text-muted">n/a</span>}
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 font-semibold leading-5">{game.title}</span>
                        <span className="block text-[11px] text-muted">{game.release_year || 'PC'} · {game.price_tier === 'modern' ? L('Modern', 'නවීන') : L('Classic', 'පැරණි')}</span>
                        <span className="block font-tabular text-[13px] font-bold">{gamePriceLabel(game.selling_price_lkr)}</span>
                      </span>
                      <button type="button" onClick={() => remove(game.slug)} aria-label={L(`Remove ${game.title}`, `${game.title} ඉවත් කරන්න`)} className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-muted hover:text-red-600">
                        <Minus size={14} />
                      </button>
                    </li>
                  ))}
                </ol>
              )}

              {games.length > 0 && (
                <div className="mt-4 space-y-2 rounded-2xl border border-line p-4 text-sm">
                  <div className="flex justify-between"><span className="text-slate-body">{L('Total games', 'මුළු ක්‍රීඩා ගණන')}</span><b className="font-tabular">{totals.count}</b></div>
                  <div className="flex justify-between"><span className="text-slate-body">{L('Total installation', 'මුළු ස්ථාපන ගාස්තුව')}</span><b className="font-tabular text-emerald-deep">{moneyLkr(totals.totalPrice)}</b></div>
                  {storageLine && <p className="rounded-lg bg-mist px-3 py-2 text-[12px] text-slate-body">{storageLine}</p>}

                  <div className="border-t border-line pt-3">
                    <label className="label" htmlFor="pack-budget">{L('Your budget (optional)', 'ඔබේ අයවැය (විකල්පයි)')}</label>
                    <div className="flex gap-2">
                      <input
                        id="pack-budget"
                        type="number"
                        min={0}
                        inputMode="numeric"
                        className="field min-h-10 py-1.5 text-sm"
                        placeholder={L('e.g. 500', 'උදා: 500')}
                        value={budgetDraft}
                        onChange={(event) => setBudgetDraft(event.target.value)}
                      />
                      <button type="button" className="btn btn-quiet btn-sm" onClick={() => {
                        const value = budgetDraft.trim() ? Number(budgetDraft) : null
                        setBudget(value && Number.isFinite(value) && value > 0 ? value : null)
                      }}>
                        <Wallet size={14} /> {L('Set', 'සකසන්න')}
                      </button>
                    </div>
                    {budget != null && (
                      <p className="mt-2 text-[12px]">
                        {L('Budget', 'අයවැය')} {moneyLkr(budget)} ·{' '}
                        <b className={remaining === 0 ? 'text-emerald-deep' : 'text-ink'}>
                          {remaining === 0 ? L('fully used', 'සම්පූර්ණයෙන් භාවිතයි') : `${moneyLkr(remaining ?? 0)} ${L('remaining', 'ඉතිරි')}`}
                        </b>
                        {totals.totalPrice > budget && <span className="ml-1 font-semibold text-rose-600">· {L('over budget by', 'අයවැය ඉක්මවා')} {moneyLkr(totals.totalPrice - budget)}</span>}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2 border-t border-line px-5 py-4">
              <a
                className="btn btn-whatsapp flex-1 basis-full whitespace-normal text-center sm:basis-0"
                href={waGameLink(buildGamePackMessage(games))}
                target="_blank"
                rel="noreferrer"
                aria-disabled={games.length === 0}
                onClick={(event) => { if (!games.length) event.preventDefault() }}
              >
                {L('Send My Game Pack via WhatsApp', 'මගේ ක්‍රීඩා පැකේජය WhatsApp වෙත යවන්න')}
              </a>
              <button type="button" className="btn btn-ghost" onClick={() => { clear(); setOpen(false) }} disabled={!games.length}>
                <Trash2 size={15} /> {L('Clear', 'හිස් කරන්න')}
              </button>
            </div>
            <p className="px-5 pb-4 text-[11px] text-muted">
              {L('WhatsApp opens with a prepared draft — please review it and press Send. Availability is confirmed by our team.', 'WhatsApp හි සකස් කළ කෙටුම්පතක් විවෘත වේ — එය පරීක්ෂා කර ඔබම යවන්න. ලබාගත හැකි බව අපේ කණ්ඩායම තහවුරු කරයි.')}
            </p>
          </div>
        </div>
      )}
    </>
  )
}
