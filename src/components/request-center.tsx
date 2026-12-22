import { useEffect, useState } from 'react'
import { Gamepad2, Laptop, Plus, Send, Smartphone, Trash2, X } from 'lucide-react'
import { buildGameRequestMessage, buildProductRequestMessage, waGameLink } from '../lib/game-logic'
import { useApp } from '../lib/store'

export type RequestKind = 'game' | 'accessory' | 'part' | 'build'

const KINDS: { id: RequestKind; title: string; description: string; Icon: typeof Gamepad2 }[] = [
  { id: 'game', title: 'Request a Game', description: 'Tell us the title, version and your PC specs.', Icon: Gamepad2 },
  { id: 'accessory', title: 'Request a Mobile Accessory', description: 'Chargers, cables, earbuds, power banks and more.', Icon: Smartphone },
  { id: 'part', title: 'Request a Computer Part', description: 'SSD, RAM, keyboards, mice, monitors and spares.', Icon: Laptop },
  { id: 'build', title: 'Request a Custom PC Build', description: 'Share your budget and intended use — we will spec it.', Icon: Laptop },
]

type Props = {
  initialKind?: RequestKind
  initialTitle?: string
  compact?: boolean
}

/**
 * One professional customer request centre. No registration — every request is
 * handed to WhatsApp as a reviewable draft that the customer sends themselves.
 */
export function RequestCenter({ initialKind = 'game', initialTitle = '', compact = false }: Props) {
  const { t, lang } = useApp()
  const L = (en: string, si: string) => lang === 'si' ? si : en
  const [kind, setKind] = useState<RequestKind>(initialKind)
  const [titles, setTitles] = useState<string[]>(initialTitle ? [initialTitle] : [''])
  const [gameFields, setGameFields] = useState({ version: '', device: 'PC', processor: '', ram: '', graphics: '', message: '' })
  const [productFields, setProductFields] = useState({ name: '', brand: '', model: '', budget: '', message: '', pc: '' })
  const [buildFields, setBuildFields] = useState({
    budget: '', purpose: 'Gaming', cpu: 'No preference', software: '', monitor: 'No', accessories: 'No', condition: 'New', message: '',
  })
  const [error, setError] = useState('')

  useEffect(() => {
    if (initialTitle) setTitles(current => current[0]?.trim() ? current : [initialTitle])
  }, [initialTitle])

  const patchTitle = (index: number, value: string) => setTitles(current => current.map((item, i) => (i === index ? value : item)))
  const addTitle = () => setTitles(current => [...current, ''])
  const removeTitle = (index: number) => setTitles(current => current.length === 1 ? [''] : current.filter((_, i) => i !== index))

  const buildMessage = (): string | null => {
    if (kind === 'game') {
      const cleaned = titles.map(item => item.trim()).filter(Boolean)
      if (!cleaned.length) { setError(L('Add at least one game title.', 'අවම වශයෙන් එක් ක්‍රීඩා නාමයක් ඇතුළත් කරන්න.')); return null }
      return buildGameRequestMessage({
        titles: cleaned, version: gameFields.version, device: gameFields.device,
        processor: gameFields.processor, ram: gameFields.ram, graphics: gameFields.graphics,
        storage: '', message: gameFields.message,
      })
    }
    if (kind === 'accessory' || kind === 'part') {
      if (!productFields.name.trim()) { setError(kind === 'accessory' ? L('Enter the accessory you need.', 'ඔබට අවශ්‍ය උපාංගය සඳහන් කරන්න.') : L('Enter the component you need.', 'ඔබට අවශ්‍ය කොටස සඳහන් කරන්න.')); return null }
      const label = kind === 'accessory' ? 'Mobile accessory request' : 'Computer part request'
      return buildProductRequestMessage(kind === 'accessory' ? 'accessory' : 'part', {
        'Request': label,
        'Product / component': productFields.name,
        'Brand': productFields.brand,
        'Model / device model': productFields.model,
        ...(kind === 'part' ? { 'Existing PC': productFields.pc } : {}),
        'Budget (LKR)': productFields.budget,
        'Message': productFields.message,
      })
    }
    if (!buildFields.budget.trim() && !buildFields.software.trim()) {
      setError(L('Add at least a budget or the software/games you need.', 'අවම වශයෙන් අයවැයක් හෝ අවශ්‍ය මෘදුකාංග/ක්‍රීඩා සඳහන් කරන්න.'))
      return null
    }
    return buildProductRequestMessage('build', {
      'Budget (LKR)': buildFields.budget,
      'Intended use': buildFields.purpose,
      'Processor preference': buildFields.cpu,
      'Preferred games or software': buildFields.software,
      'Monitor required': buildFields.monitor,
      'Accessories required': buildFields.accessories,
      'New or used components': buildFields.condition,
      'Additional requirements': buildFields.message,
    })
  }

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    const message = buildMessage()
    if (!message) return
    window.open(waGameLink(message), '_blank', 'noopener,noreferrer')
  }

  const field = 'field min-h-11 py-2 text-sm'
  const label = 'block text-[12px] font-semibold text-slate-body'

  return (
    <section id="request-center" className={`scroll-mt-24 rounded-[24px] border border-line bg-white ${compact ? 'p-4' : 'p-5 sm:p-7'} shadow-sm`}>
      <div className="max-w-2xl">
        <p className="eyebrow">{t('games.requestLabel')}</p>
        <h2 className="mt-1.5 text-xl font-black sm:text-2xl">{t('games.requestCenter')}</h2>
        <p className="mt-1.5 text-sm leading-6 text-slate-body">
          {t('games.requestLead')}
        </p>
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {KINDS.map(({ id, Icon }) => {
          const title = t(id === 'game' ? 'games.requestGameType' : id === 'accessory' ? 'games.requestAccessory' : id === 'part' ? 'games.requestPart' : 'games.requestBuild')
          const description = t(id === 'game' ? 'games.requestGameLead' : id === 'accessory' ? 'games.requestAccessoryLead' : id === 'part' ? 'games.requestPartLead' : 'games.requestBuildLead')
          return (
          <button
            key={id}
            type="button"
            aria-pressed={kind === id}
            onClick={() => { setKind(id); setError('') }}
            className={`rounded-2xl border p-3.5 text-left transition ${kind === id ? 'border-emerald-600 bg-emerald-50 shadow-sm' : 'border-line bg-white hover:border-emerald-300 hover:bg-mist/60'}`}
          >
            <span className={`grid h-9 w-9 place-items-center rounded-xl ${kind === id ? 'bg-emerald-600 text-white' : 'bg-mist text-emerald-deep'}`}>
              <Icon size={17} />
            </span>
            <span className="mt-2.5 block text-[13.5px] font-bold leading-5">{title}</span>
            <span className="mt-1 block text-[11.5px] leading-4 text-muted">{description}</span>
          </button>
          )
        })}
      </div>

      <form onSubmit={submit} className="mt-5 rounded-2xl bg-mist/60 p-4">
        {kind === 'game' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <span className={label}>{L('Game title(s) *', 'ක්‍රීඩා නාමය *')}</span>
              <div className="mt-1 space-y-2">
                {titles.map((title, index) => (
                  <div key={index} className="flex gap-2">
                    <input className={field} value={title} onChange={(event) => patchTitle(index, event.target.value)} placeholder={index === 0 ? L('e.g. Grand Theft Auto V', 'උදා: Grand Theft Auto V') : L('Another title', 'තවත් නමක්')} />
                    {titles.length > 1 && (
                      <button type="button" aria-label={L('Remove title', 'නම ඉවත් කරන්න')} onClick={() => removeTitle(index)} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white text-muted hover:text-red-600">
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <button type="button" className="chip mt-2" onClick={addTitle}><Plus size={13} /> {L('Add another game', 'තවත් ක්‍රීඩාවක් එක් කරන්න')}</button>
            </div>
            <label className={label}>{L('Version / release year', 'සංස්කරණය / නිකුත් කළ වසර')}
              <input className={`${field} mt-1`} value={gameFields.version} onChange={(event) => setGameFields({ ...gameFields, version: event.target.value })} placeholder={L('Optional', 'විකල්පයි')} />
            </label>
            <label className={label}>{L('Device', 'උපාංගය')}
              <select className={`${field} mt-1`} value={gameFields.device} onChange={(event) => setGameFields({ ...gameFields, device: event.target.value })}>
                <option value="PC">PC</option><option value="Laptop">{L('Laptop', 'ලැප්ටොප්')}</option>
              </select>
            </label>
            <label className={label}>{L('Processor', 'ප්‍රොසෙසරය')}
              <input className={`${field} mt-1`} value={gameFields.processor} onChange={(event) => setGameFields({ ...gameFields, processor: event.target.value })} placeholder={L('Optional', 'විකල්පයි')} />
            </label>
            <label className={label}>{L('RAM', 'RAM මතකය')}
              <input className={`${field} mt-1`} value={gameFields.ram} onChange={(event) => setGameFields({ ...gameFields, ram: event.target.value })} placeholder={L('Optional', 'විකල්පයි')} />
            </label>
            <label className={`${label} sm:col-span-2`}>{L('Graphics card', 'ග්‍රැෆික් කාඩ්පත')}
              <input className={`${field} mt-1`} value={gameFields.graphics} onChange={(event) => setGameFields({ ...gameFields, graphics: event.target.value })} placeholder={L('Optional', 'විකල්පයි')} />
            </label>
            <label className={`${label} sm:col-span-2`}>{L('Additional message', 'අමතර පණිවිඩය')}
              <textarea className="field mt-1 min-h-[80px] text-sm" rows={2} value={gameFields.message} onChange={(event) => setGameFields({ ...gameFields, message: event.target.value })} placeholder={L('Optional', 'විකල්පයි')} />
            </label>
          </div>
        )}

        {(kind === 'accessory' || kind === 'part') && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={label}>{kind === 'accessory' ? L('Product name', 'නිෂ්පාදන නාමය') : L('Component name', 'කොටසේ නම')} *
              <input className={`${field} mt-1`} required value={productFields.name} onChange={(event) => setProductFields({ ...productFields, name: event.target.value })} placeholder={kind === 'accessory' ? L('e.g. 20,000 mAh power bank', 'උදා: 20,000 mAh power bank') : L('e.g. 1TB NVMe SSD', 'උදා: 1TB NVMe SSD')} />
            </label>
            <label className={label}>{L('Brand', 'වෙළඳ නාමය')}
              <input className={`${field} mt-1`} value={productFields.brand} onChange={(event) => setProductFields({ ...productFields, brand: event.target.value })} placeholder={L('Optional', 'විකල්පයි')} />
            </label>
            <label className={label}>{kind === 'accessory' ? L('Device model', 'උපාංග මාදිලිය') : L('Model', 'මාදිලිය')}
              <input className={`${field} mt-1`} value={productFields.model} onChange={(event) => setProductFields({ ...productFields, model: event.target.value })} placeholder={L('Optional', 'විකල්පයි')} />
            </label>
            {kind === 'part' ? (
              <label className={label}>{L('Existing PC details', 'දැනට ඇති පරිගණක විස්තර')}
                <input className={`${field} mt-1`} value={productFields.pc} onChange={(event) => setProductFields({ ...productFields, pc: event.target.value })} placeholder={L('Optional', 'විකල්පයි')} />
              </label>
            ) : (
              <label className={label}>{L('Budget (LKR)', 'අයවැය (රු.)')}
                <input className={`${field} mt-1`} inputMode="numeric" value={productFields.budget} onChange={(event) => setProductFields({ ...productFields, budget: event.target.value })} placeholder={L('Optional', 'විකල්පයි')} />
              </label>
            )}
            {kind === 'part' && (
              <label className={label}>{L('Budget (LKR)', 'අයවැය (රු.)')}
                <input className={`${field} mt-1`} inputMode="numeric" value={productFields.budget} onChange={(event) => setProductFields({ ...productFields, budget: event.target.value })} placeholder={L('Optional', 'විකල්පයි')} />
              </label>
            )}
            <label className={`${label} sm:col-span-2`}>{L('Message', 'පණිවිඩය')}
              <textarea className="field mt-1 min-h-[80px] text-sm" rows={2} value={productFields.message} onChange={(event) => setProductFields({ ...productFields, message: event.target.value })} placeholder={L('Optional', 'විකල්පයි')} />
            </label>
          </div>
        )}

        {kind === 'build' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={label}>{L('Budget (LKR)', 'අයවැය (රු.)')}
              <input className={`${field} mt-1`} inputMode="numeric" value={buildFields.budget} onChange={(event) => setBuildFields({ ...buildFields, budget: event.target.value })} placeholder={L('e.g. 150,000', 'උදා: 150,000')} />
            </label>
            <label className={label}>{L('Intended use', 'අපේක්ෂිත භාවිතය')}
              <select className={`${field} mt-1`} value={buildFields.purpose} onChange={(event) => setBuildFields({ ...buildFields, purpose: event.target.value })}>
                {[['Gaming','ක්‍රීඩා'],['Office','කාර්යාල'],['Editing','සංස්කරණය'],['Study','අධ්‍යයනය']].map(([value, text]) => <option key={value} value={value}>{lang === 'si' ? text : value}</option>)}
              </select>
            </label>
            <label className={label}>{L('Processor preference', 'ප්‍රොසෙසර් කැමැත්ත')}
              <select className={`${field} mt-1`} value={buildFields.cpu} onChange={(event) => setBuildFields({ ...buildFields, cpu: event.target.value })}>
                {[['No preference','කැමැත්තක් නැත'],['Intel','Intel'],['AMD','AMD']].map(([value, text]) => <option key={value} value={value}>{lang === 'si' ? text : value}</option>)}
              </select>
            </label>
            <label className={label}>{L('New or used components', 'අලුත් හෝ භාවිත කළ කොටස්')}
              <select className={`${field} mt-1`} value={buildFields.condition} onChange={(event) => setBuildFields({ ...buildFields, condition: event.target.value })}>
                {[['New','අලුත්'],['Used','භාවිත කළ'],['Mixed','මිශ්‍ර']].map(([value, text]) => <option key={value} value={value}>{lang === 'si' ? text : value}</option>)}
              </select>
            </label>
            <label className={`${label} sm:col-span-2`}>{L('Preferred games or software', 'කැමති ක්‍රීඩා හෝ මෘදුකාංග')}
              <input className={`${field} mt-1`} value={buildFields.software} onChange={(event) => setBuildFields({ ...buildFields, software: event.target.value })} placeholder={L('e.g. Far Cry 6, Premiere Pro', 'උදා: Far Cry 6, Premiere Pro')} />
            </label>
            <label className={label}>{L('Monitor required', 'මොනිටරයක් අවශ්‍යද?')}
              <select className={`${field} mt-1`} value={buildFields.monitor} onChange={(event) => setBuildFields({ ...buildFields, monitor: event.target.value })}>
                <option value="No">{L('No', 'නැත')}</option><option value="Yes">{L('Yes', 'ඔව්')}</option>
              </select>
            </label>
            <label className={label}>{L('Accessories required', 'උපාංග අවශ්‍යද?')}
              <select className={`${field} mt-1`} value={buildFields.accessories} onChange={(event) => setBuildFields({ ...buildFields, accessories: event.target.value })}>
                <option value="No">{L('No', 'නැත')}</option><option value="Yes — keyboard/mouse">{L('Yes — keyboard/mouse', 'ඔව් — යතුරු පුවරුව/මවුස්')}</option><option value="Yes — full set">{L('Yes — full set', 'ඔව් — සම්පූර්ණ කට්ටලය')}</option>
              </select>
            </label>
            <label className={`${label} sm:col-span-2`}>{L('Additional requirements', 'අමතර අවශ්‍යතා')}
              <textarea className="field mt-1 min-h-[80px] text-sm" rows={2} value={buildFields.message} onChange={(event) => setBuildFields({ ...buildFields, message: event.target.value })} placeholder={L('Optional', 'විකල්පයි')} />
            </label>
          </div>
        )}

        {error && <p role="alert" className="mt-3 text-[12.5px] font-semibold text-red-700">{error}</p>}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="submit" className="btn btn-whatsapp">
            <Send size={15} /> {t('games.sendWhatsApp')}
          </button>
          <p className="text-[11.5px] text-muted">{t('games.whatsappDraft')}</p>
        </div>
      </form>
    </section>
  )
}
