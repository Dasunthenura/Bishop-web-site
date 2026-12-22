import { useMemo, useState } from 'react'
import { Cpu, Gauge, Info, Laptop, Monitor, MessageCircle, ThumbsDown, ThumbsUp, TriangleAlert } from 'lucide-react'
import type { CatalogGame } from '../../lib/supabase'
import { evaluateCompatibility, waGameLink, type CompatibilityResult, type PcSpecification } from '../../lib/game-logic'
import { useGamePack } from '../../lib/game-pack'
import { useApp } from '../../lib/store'

const CPU_SUGGESTIONS = [
  'Intel Core i5-2500K', 'Intel Core i5-6500', 'Intel Core i5-10400', 'Intel Core i7-8700', 'Intel Core i7-12700',
  'AMD Ryzen 5 1600', 'AMD Ryzen 5 3600', 'AMD Ryzen 5 5600G', 'AMD Ryzen 7 5700G', 'AMD Ryzen 7 7700',
  'Intel Core 2 Duo E8400', 'Intel Pentium G4560', 'AMD FX-8350',
]

const GPU_SUGGESTIONS = [
  'Intel UHD Graphics 630', 'Intel Iris Xe Graphics', 'NVIDIA GeForce GTX 750 Ti', 'NVIDIA GeForce GTX 1050 Ti',
  'NVIDIA GeForce GTX 1060', 'NVIDIA GeForce GTX 1650', 'NVIDIA GeForce RTX 3060', 'NVIDIA GeForce RTX 4060',
  'AMD Radeon RX 580', 'AMD Radeon RX 6600', 'AMD Radeon RX 7600', 'AMD Radeon Vega 8',
]

const STATUS_META = {
  recommended: { en: 'Meets recommended', si: 'නිර්දේශිත මට්ටමට ගැළපේ', className: 'bg-emerald-100 text-emerald-800 border-emerald-200', icon: ThumbsUp },
  minimum: { en: 'Meets minimum', si: 'අවම මට්ටමට ගැළපේ', className: 'bg-amber-100 text-amber-900 border-amber-200', icon: Gauge },
  below: { en: 'Below minimum', si: 'අවම මට්ටමට වඩා අඩුයි', className: 'bg-red-100 text-red-800 border-red-200', icon: ThumbsDown },
  unknown: { en: 'Insufficient information', si: 'තොරතුරු ප්‍රමාණවත් නැත', className: 'bg-slate-100 text-slate-600 border-slate-200', icon: Info },
} as const

/**
 * "Can My PC Run It?" — compares a specification against verified requirements
 * using maintained hardware tier data. Never compares on model numbers or
 * VRAM alone, and never promises a frame rate.
 */
export function PcCheck({ games, onOpenGame }: { games: CatalogGame[]; onOpenGame?: (slug: string) => void }) {
  const { toggle, isInPack } = useGamePack()
  const { t, lang } = useApp()
  const L = (en: string, si: string) => lang === 'si' ? si : en
  const [checked, setChecked] = useState(false)
  const [spec, setSpec] = useState<PcSpecification>({
    form: 'desktop',
    cpuBrand: 'intel',
    cpuModel: '',
    ramGb: null,
    gpuModel: '',
    graphicsType: 'dedicated',
    vramGb: null,
    storageGb: null,
    os: 'Windows 10',
  })

  const patch = (partial: Partial<PcSpecification>) => setSpec(current => ({ ...current, ...partial }))

  const results = useMemo<CompatibilityResult[]>(
    () => (checked ? games.map(game => evaluateCompatibility(game, spec, lang)) : []),
    [checked, games, spec, lang],
  )

  const grouped = useMemo(() => ({
    recommended: results.filter(item => item.status === 'recommended'),
    minimum: results.filter(item => item.status === 'minimum'),
    below: results.filter(item => item.status === 'below'),
    unknown: results.filter(item => item.status === 'unknown'),
  }), [results])

  const upgradeMessage = () => {
    const lines = [
      'Hello Bishop Technologies!',
      '',
      'I would like to ask about a PC upgrade for gaming.',
      '',
      `Device: ${spec.form === 'laptop' ? 'Laptop' : 'Desktop'}`,
      `Processor: ${spec.cpuBrand === 'intel' ? 'Intel' : spec.cpuBrand === 'amd' ? 'AMD' : 'Other'} ${spec.cpuModel || '-'}`,
      `RAM: ${spec.ramGb ?? '-'} GB`,
      `Graphics: ${spec.graphicsType === 'integrated' ? 'Integrated' : 'Dedicated'} ${spec.gpuModel || '-'}${spec.vramGb ? ` (${spec.vramGb} GB)` : ''}`,
      `Free storage: ${spec.storageGb ?? '-'} GB`,
      `Operating system: ${spec.os || '-'}`,
      '',
    ]
    const below = grouped.below.map(item => `- ${item.game.title}`)
    if (below.length) lines.push('Games I could not run:', ...below, '')
    lines.push('Please advise what upgrade I need. Thank you!')
    return lines.join('\n')
  }

  const inputClass = 'field min-h-11 py-2 text-sm'

  return (
    <section id="pc-check" className="scroll-mt-24 rounded-[24px] border border-line bg-white p-5 shadow-sm sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow"><Cpu size={13} /> {t('games.compatibility')}</p>
          <h2 className="mt-1.5 text-xl font-black sm:text-2xl">{t('games.pcTitle')}</h2>
          <p className="mt-1.5 max-w-xl text-sm leading-6 text-slate-body">
            {t('games.compatibilityLead')}
          </p>
        </div>
      </div>

      <form
        className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
        onSubmit={(event) => { event.preventDefault(); setChecked(true) }}
      >
        <fieldset className="sm:col-span-1">
          <legend className="label">{t('games.pcDeviceType')}</legend>
          <div className="flex gap-1.5">
            {([['desktop', L('Desktop', 'ඩෙස්ක්ටොප්'), Monitor], ['laptop', L('Laptop', 'ලැප්ටොප්'), Laptop]] as const).map(([value, label, Icon]) => (
              <button
                key={value}
                type="button"
                aria-pressed={spec.form === value}
                onClick={() => patch({ form: value })}
                className={`chip flex-1 justify-center ${spec.form === value ? 'chip-active' : ''}`}
              >
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>
        </fieldset>

        <div>
          <label className="label" htmlFor="pc-brand">{t('games.pcProcessor')}</label>
          <select id="pc-brand" className={inputClass} value={spec.cpuBrand} onChange={(event) => patch({ cpuBrand: event.target.value as PcSpecification['cpuBrand'] })}>
            <option value="intel">Intel</option>
            <option value="amd">AMD</option>
            <option value="other">{L('Other', 'වෙනත්')}</option>
          </select>
        </div>

        <div>
          <label className="label" htmlFor="pc-cpu">{t('games.pcCpuModel')}</label>
          <input id="pc-cpu" list="cpu-suggestions" className={inputClass} required placeholder={L('e.g. Ryzen 5 3600', 'උදා: Ryzen 5 3600')} value={spec.cpuModel} onChange={(event) => patch({ cpuModel: event.target.value })} />
          <datalist id="cpu-suggestions">{CPU_SUGGESTIONS.map(model => <option key={model} value={model} />)}</datalist>
        </div>

        <div>
          <label className="label" htmlFor="pc-ram">{t('games.pcRam')}</label>
          <input id="pc-ram" type="number" min={1} max={512} className={inputClass} required placeholder="e.g. 8" value={spec.ramGb ?? ''} onChange={(event) => patch({ ramGb: event.target.value ? Number(event.target.value) : null })} />
        </div>

        <div>
          <label className="label" htmlFor="pc-gpu">{t('games.pcGraphicsCard')}</label>
          <input id="pc-gpu" list="gpu-suggestions" className={inputClass} required placeholder={L('e.g. GTX 1060', 'උදා: GTX 1060')} value={spec.gpuModel} onChange={(event) => patch({ gpuModel: event.target.value })} />
          <datalist id="gpu-suggestions">{GPU_SUGGESTIONS.map(model => <option key={model} value={model} />)}</datalist>
        </div>

        <div>
          <label className="label" htmlFor="pc-vram">{t('games.pcGraphicsMemory')}</label>
          <input id="pc-vram" type="number" min={0} max={64} className={inputClass} placeholder="e.g. 6" value={spec.vramGb ?? ''} onChange={(event) => patch({ vramGb: event.target.value ? Number(event.target.value) : null })} />
        </div>

        <fieldset>
          <legend className="label">{L('Graphics type', 'ග්‍රැෆික්ස් වර්ගය')}</legend>
          <div className="flex gap-1.5">
            {(['integrated', 'dedicated'] as const).map(value => (
              <button key={value} type="button" aria-pressed={spec.graphicsType === value} onClick={() => patch({ graphicsType: value })} className={`chip flex-1 justify-center capitalize ${spec.graphicsType === value ? 'chip-active' : ''}`}>
                {value === 'integrated' ? L('Integrated', 'අන්තර්ගත') : L('Dedicated', 'වෙනම කාඩ්පත')}
              </button>
            ))}
          </div>
        </fieldset>

        <div>
          <label className="label" htmlFor="pc-storage">{L('Available storage (GB)', 'හිස් ගබඩා ඉඩ (GB)')}</label>
          <input id="pc-storage" type="number" min={0} className={inputClass} placeholder="e.g. 60" value={spec.storageGb ?? ''} onChange={(event) => patch({ storageGb: event.target.value ? Number(event.target.value) : null })} />
        </div>

        <div>
          <label className="label" htmlFor="pc-os">{L('Operating system', 'මෙහෙයුම් පද්ධතිය')}</label>
          <select id="pc-os" className={inputClass} value={spec.os} onChange={(event) => patch({ os: event.target.value })}>
            {['Windows 7', 'Windows 8.1', 'Windows 10', 'Windows 11', 'macOS', 'Linux'].map(os => <option key={os}>{os}</option>)}
          </select>
        </div>

        <div className="flex flex-wrap items-end gap-2 sm:col-span-2 lg:col-span-3">
          <button type="submit" className="btn btn-primary whitespace-normal text-center"><Gauge size={16} /> {L('Find compatible games', 'ගැළපෙන ක්‍රීඩා සොයන්න')}</button>
          {checked && <button type="button" className="btn btn-ghost" onClick={() => setChecked(false)}>{L('Clear results', 'ප්‍රතිඵල මකන්න')}</button>}
        </div>
      </form>

      {checked && (
        <div className="mt-6">
          <div className="flex flex-wrap gap-2">
            {(['recommended', 'minimum', 'below', 'unknown'] as const).map(status => (
              <span key={status} className={`pill border ${STATUS_META[status].className}`}>
                {STATUS_META[status][lang]}: {grouped[status].length}
              </span>
            ))}
          </div>

          <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2">
            {(['recommended', 'minimum', 'below', 'unknown'] as const).map(status => (
              <div key={status} className={`rounded-2xl border p-4 ${STATUS_META[status].className}`}>
                <h3 className="flex items-center gap-2 text-sm font-bold">
                  {(() => { const Icon = STATUS_META[status].icon; return <Icon size={15} /> })()}
                  {STATUS_META[status][lang]} ({grouped[status].length})
                </h3>
                {grouped[status].length === 0 ? (
                  <p className="mt-2 text-[12.5px] opacity-80">{L('No titles here.', 'මෙහි ක්‍රීඩා නැත.')}</p>
                ) : (
                  <ul className="mt-2 space-y-1.5">
                    {grouped[status].slice(0, 8).map(({ game, reasons }) => (
                      <li key={game.slug} className="rounded-lg bg-white/70 p-2">
                        <div className="flex items-center justify-between gap-2">
                          <button type="button" className="min-w-0 truncate text-left text-[13px] font-semibold hover:underline" onClick={() => onOpenGame?.(game.slug)}>{game.title}</button>
                          <button type="button" className="chip h-7 shrink-0 px-2 text-[11px]" onClick={() => { if (!isInPack(game.slug)) toggle(game) }}>
                            {isInPack(game.slug) ? L('Added', 'එක් කළා') : L('Add', 'එක් කරන්න')}
                          </button>
                        </div>
                        <p className="mt-1 line-clamp-2 text-[11.5px] leading-4 opacity-80">{reasons[0]}</p>
                      </li>
                    ))}
                    {grouped[status].length > 8 && <li className="text-[11.5px] opacity-70">{L(`+ ${grouped[status].length - 8} more`, `+ තවත් ${grouped[status].length - 8}ක්`)}</li>}
                  </ul>
                )}
              </div>
            ))}
          </div>

          {grouped.below.length > 0 && (
            <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
              <h3 className="flex items-center gap-2 text-sm font-bold text-amber-950"><TriangleAlert size={15} /> {L('Suggestions for your PC', 'ඔබේ PC එක සඳහා යෝජනා')}</h3>
              <ul className="mt-2 space-y-1 text-[13px] text-amber-950/85">
                {grouped.below.slice(0, 3).flatMap(item => item.suggestions).slice(0, 4).map((suggestion, index) => <li key={index}>• {suggestion}</li>)}
              </ul>
              <a className="btn btn-whatsapp btn-sm mt-3 whitespace-normal text-center" href={waGameLink(upgradeMessage())} target="_blank" rel="noreferrer">
                <MessageCircle size={15} /> {L('Ask Bishop Technologies about an upgrade', 'Upgrade එකක් ගැන Bishop Technologies වෙතින් විමසන්න')}
              </a>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
