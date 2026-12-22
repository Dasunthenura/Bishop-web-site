import { useMemo, useState } from 'react'
import { PiggyBank, RefreshCw, Sparkles, Trash2 } from 'lucide-react'
import type { CatalogGame } from '../../lib/supabase'
import { useApp } from '../../lib/store'
import { gamePackTotals, gameStorageGb, moneyLkr, recommendForBudget, type BudgetRecommendation } from '../../lib/game-logic'
import { gamePriceLabel } from '../../lib/game-catalog'
import { GAME_CATEGORIES } from '../../lib/game-catalog'
import { useGamePack } from '../../lib/game-pack'

const BUDGET_STEPS = [100, 250, 500, 1000, 1500]

/**
 * "What's Your Gaming Budget?" — recommends real, eligible combinations at
 * published installation prices. No discounts are invented; totals are the
 * sum of the listed service charges.
 */
export function BudgetFinder({ games, onOpenGame }: { games: CatalogGame[]; onOpenGame?: (slug: string) => void }) {
  const { t, lang } = useApp()
  const L = (en: string, si: string) => lang === 'si' ? si : en
  const { toggle, isInPack } = useGamePack()
  const [budget, setBudget] = useState<number>(500)
  const [custom, setCustom] = useState('')
  const [genres, setGenres] = useState<string[]>([])
  const [storage, setStorage] = useState('')
  const [result, setResult] = useState<BudgetRecommendation | null>(null)
  const [excluded, setExcluded] = useState<string[]>([])

  const genresPresent = useMemo(
    () => GAME_CATEGORIES.filter(category => games.some(game => (game.categories || []).includes(category))),
    [games],
  )

  const run = () => {
    // A fresh request starts over, so titles swapped or removed earlier can come back.
    setExcluded([])
    const filtered = storage.trim()
      ? games.filter((game) => {
        const required = gameStorageGb(game)
        return required == null || required <= Number(storage)
      })
      : games
    setResult(recommendForBudget(filtered, budget, genres))
  }

  const removeOne = (slug: string) => {
    const removed = result?.selected.find(game => game.slug === slug)
    if (!result || !removed) return
    setExcluded([...excluded, slug])
    const selected = result.selected.filter(game => game.slug !== slug)
    const totals = gamePackTotals(selected)
    setResult({
      ...result, selected, total: totals.totalPrice, remaining: result.remaining + Number(removed.selling_price_lkr || 0),
      knownStorageGb: totals.knownStorageGb, unknownStorage: totals.unknownStorage, fitsFully: selected.length > 0,
    })
  }

  const replaceOne = (slug: string) => {
    if (!result) return
    const nextExcluded = [...excluded, slug]
    setExcluded(nextExcluded)
    const pool = games.filter(game => !nextExcluded.includes(game.slug))
    const filtered = storage.trim()
      ? pool.filter((game) => {
        const required = gameStorageGb(game)
        return required == null || required <= Number(storage)
      })
      : pool
    setResult(recommendForBudget(filtered, budget, genres))
  }

  const applyBudget = (value: number | null) => {
    if (value && Number.isFinite(value) && value > 0) {
      setBudget(value)
      setCustom(String(value))
    }
  }

  return (
    <section id="budget-finder" className="scroll-mt-24 rounded-[24px] border border-line bg-white p-5 shadow-sm sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow"><PiggyBank size={13} /> {t('games.budgetTitle')}</p>
          <h2 className="mt-1.5 text-xl font-black sm:text-2xl">{t('games.budgetQuestion')}</h2>
          <p className="mt-1.5 max-w-xl text-sm leading-6 text-slate-body">
            {L('Pick a budget and we will suggest combinations of installation services that fit inside it — at the real published prices.', 'අයවැයක් තෝරන්න. ප්‍රකාශිත සත්‍ය මිල ගණන් අනුව ගැළපෙන ස්ථාපන සේවා එකතුවක් අපි යෝජනා කරන්නෙමු.')}
          </p>
        </div>
        <span className="pill pill-mint whitespace-normal">{L('No hidden discounts · final price confirmed on WhatsApp', 'සැඟවුණු වට්ටම් නැත · අවසන් මිල WhatsApp හරහා තහවුරු කරයි')}</span>
      </div>

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="space-y-4">
          <div>
            <p className="label">{L('Quick budget', 'ඉක්මන් අයවැය')}</p>
            <div className="flex flex-wrap gap-1.5">
              {BUDGET_STEPS.map((step) => (
                <button
                  key={step}
                  type="button"
                  aria-pressed={budget === step}
                  onClick={() => { setBudget(step); setCustom(String(step)); setExcluded([]) }}
                  className={`chip ${budget === step ? 'chip-active' : ''}`}
                >
                  {moneyLkr(step)}
                </button>
              ))}
              <button
                type="button"
                aria-pressed={Boolean(custom) && !BUDGET_STEPS.includes(budget)}
                onClick={() => document.getElementById('custom-budget')?.focus()}
                className={`chip ${custom && !BUDGET_STEPS.includes(budget) ? 'chip-active' : ''}`}
              >
                {L('Custom budget', 'වෙනත් අයවැයක්')}
              </button>
            </div>
            <label className="sr-only" htmlFor="custom-budget">{L('Custom budget in rupees', 'රුපියල්වලින් අභිරුචි අයවැය')}</label>
            <input
              id="custom-budget"
              type="number"
              min={100}
              inputMode="numeric"
              className="field mt-2"
              placeholder={L('Enter your budget in LKR', 'ඔබේ අයවැය රුපියල්වලින් ඇතුළත් කරන්න')}
              value={custom}
              onChange={(event) => setCustom(event.target.value)}
              onBlur={() => applyBudget(custom.trim() ? Number(custom) : null)}
            />
          </div>

          <div>
            <p className="label">{L('Preferred genres (optional)', 'කැමති ප්‍රභේද (විකල්පයි)')}</p>
            <div className="flex flex-wrap gap-1.5">
              {genresPresent.map((genre) => {
                const active = genres.includes(genre)
                return (
                  <button
                    key={genre}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setGenres(current => active ? current.filter(item => item !== genre) : [...current, genre])}
                    className={`chip ${active ? 'chip-active' : ''}`}
                  >
                    {genre}
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <label className="label" htmlFor="budget-storage">{L('Available storage (GB, optional)', 'ලබාගත හැකි ගබඩා ඉඩ (GB, විකල්පයි)')}</label>
            <input
              id="budget-storage"
              type="number"
              min={0}
              className="field"
              placeholder={L('e.g. 40', 'උදා: 40')}
              value={storage}
              onChange={(event) => setStorage(event.target.value)}
            />
            <p className="mt-1 text-[11px] text-muted">{L('Titles without verified storage figures are still shown and flagged.', 'ගබඩා අගයන් තහවුරු නොකළ ක්‍රීඩා තවදුරටත් පෙන්වා සලකුණු කරයි.')}</p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" onClick={run}>
              <Sparkles size={16} /> {t('games.recommend')}
            </button>
            {excluded.length > 0 && (
              <button type="button" className="btn btn-ghost" onClick={() => { setExcluded([]); run() }}>
                <RefreshCw size={15} /> {L('Reset swaps', 'මාරු කිරීම් යළි සකසන්න')}
              </button>
            )}
          </div>
        </div>

        <div className="rounded-2xl bg-mist/70 p-4">
          {!result ? (
            <div className="grid h-full min-h-[220px] place-items-center px-4 text-center">
              <div>
                <PiggyBank size={30} className="mx-auto text-emerald-deep" />
                <p className="mt-3 text-sm font-semibold">{L('Choose a budget to see combinations', 'එකතු බැලීමට අයවැයක් තෝරන්න')}</p>
                <p className="mt-1 text-[12.5px] text-slate-body">{L('Examples:', 'උදාහරණ:')} {moneyLkr(500)} {L('fits five classic installs,', 'පැරණි ක්‍රීඩා පහක ස්ථාපනයට ප්‍රමාණවත්,')} {moneyLkr(1000)} {L('fits a mixed pack.', 'මිශ්‍ර පැකේජයකට ප්‍රමාණවත්.')}</p>
              </div>
            </div>
          ) : result.selected.length === 0 ? (
            <div className="grid h-full min-h-[220px] place-items-center px-4 text-center">
              <div>
                <p className="text-sm font-semibold">{excluded.length ? L('Every suggestion was removed.', 'සියලු යෝජනා ඉවත් කර ඇත.') : <>{L('Nothing fits', 'ගැළපෙන දෙයක් නැත')} {moneyLkr(budget)} {L('yet.', 'තවම.')}</>}</p>
                <p className="mt-1 text-[12.5px] text-slate-body">{excluded.length ? L('Press Recommend games to start again.', 'නැවත ආරම්භ කිරීමට “ක්‍රීඩා යෝජනා කරන්න” ඔබන්න.') : <>{L('The cheapest installation service is', 'අඩුම ස්ථාපන සේවා ගාස්තුව')} {moneyLkr(100)}. {L('Raise the budget or clear genre filters.', 'අයවැය වැඩි කරන්න හෝ ප්‍රභේද පෙරහන් ඉවත් කරන්න.')}</>}</p>
              </div>
            </div>
          ) : (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-bold">{L('Recommended for', 'නිර්දේශිත අයවැය')} {moneyLkr(budget)}</p>
                <span className="pill pill-ink">{result.selected.length} {L('games', 'ක්‍රීඩා')}</span>
              </div>
              <ul className="mt-3 space-y-2">
                {result.selected.map((game) => (
                  <li key={game.slug} className="flex items-center gap-2.5 rounded-xl bg-white p-2.5 text-sm shadow-sm">
                    {game.cover_url
                      ? <img src={game.cover_url} alt="" className="h-10 w-8 rounded object-cover" loading="lazy" />
                      : <span className="grid h-10 w-8 place-items-center rounded bg-mist text-[9px] text-muted">n/a</span>}
                    <div className="min-w-0 flex-1">
                      <button type="button" className="block break-words text-left font-semibold leading-5 hover:text-emerald-deep" onClick={() => onOpenGame?.(game.slug)}>
                        {game.title}
                      </button>
                      <span className="font-tabular text-[13px] font-bold">{gamePriceLabel(game.selling_price_lkr)}</span>
                    </div>
                    <button type="button" className="chip h-7 shrink-0 px-2 text-[11px]" onClick={() => replaceOne(game.slug)} title={L('Swap for another title', 'වෙනත් ක්‍රීඩාවකින් මාරු කරන්න')} aria-label={L(`Swap ${game.title} for another title`, `${game.title} වෙනුවට වෙනත් ක්‍රීඩාවක් යොදන්න`)}>
                      <RefreshCw size={12} /> <span className="hidden sm:inline">{L('Swap', 'මාරු කරන්න')}</span>
                    </button>
                    <button type="button" className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-mist text-muted hover:text-red-600" aria-label={`${L('Remove', 'ඉවත් කරන්න')} ${game.title} ${L('from recommendation', 'නිර්දේශයෙන්')}`} onClick={() => removeOne(game.slug)}>
                      <Trash2 size={13} />
                    </button>
                  </li>
                ))}
              </ul>
              <div className="mt-3 space-y-1.5 rounded-xl bg-white p-3 text-[13px] shadow-sm">
                <div className="flex justify-between"><span className="text-slate-body">{L('Total service charge', 'මුළු සේවා ගාස්තුව')}</span><b className="font-tabular text-emerald-deep">{moneyLkr(result.total)}</b></div>
                <div className="flex justify-between"><span className="text-slate-body">{L('Remaining budget', 'ඉතිරි අයවැය')}</span><b className="font-tabular">{moneyLkr(result.remaining)}</b></div>
                <div className="flex justify-between"><span className="text-slate-body">{L('Known storage', 'තහවුරු කළ ගබඩා ඉඩ')}</span><b className="font-tabular">
                  {result.knownStorageGb > 0 ? `${result.knownStorageGb} GB` : L('not verified yet', 'තවම තහවුරු කර නැත')}
                </b></div>
                {result.unknownStorage > 0 && (
                  <p className="text-[11.5px] text-muted">{result.unknownStorage} {L('recommended title(s) have no verified storage figure yet.', 'නිර්දේශිත ක්‍රීඩා සඳහා ගබඩා අගය තහවුරු කර නැත.')}</p>
                )}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="btn btn-accent btn-sm flex-1 whitespace-normal text-center" onClick={() => result.selected.forEach(game => { if (!isInPack(game.slug)) toggle(game) })}>
                  {L('Add all to Game Pack', 'සියල්ල ක්‍රීඩා පැකේජයට එක් කරන්න')}
                </button>
                <button type="button" className="btn btn-quiet btn-sm" onClick={run}>
                  <RefreshCw size={14} /> {L('Recalculate', 'නැවත ගණනය')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
