import { useMemo, useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Clock3,
  Cpu,
  HardDrive,
  Keyboard,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Thermometer,
  Upload,
  Wrench,
} from 'lucide-react'
import { useApp } from '../lib/store'
import { site } from '../lib/i18n'
import { Reveal, SectionHead } from '../components/layout'
import { WhatsAppIcon, waLink } from '../components/brand'
import { TrackSearch } from '../components/track-search'
import { WorkShowcase } from '../components/work-showcase'
import { mergeWorks } from '../data/works'

const faultOptions = [
  { key: 'services.repairTitle', label: 'No power / won\'t turn on', si: 'පණ නොගැන්වේ', body: 'repair.f1', icon: Cpu },
  { key: 'repair.f2', label: 'Overheating / shutting down', si: 'අධික ලෙස රත් වීම / නිතර නිවී යාම', body: 'repair.f2', icon: Thermometer },
  { key: 'repair.f3', label: 'Slow / needs an upgrade', si: 'වේගය අඩුයි / upgrade කිරීමක් අවශ්‍යයි', body: 'repair.f3', icon: HardDrive },
  { key: 'repair.f4', label: 'Screen or keyboard damage', si: 'තිරය හෝ යතුරුපුවරුව හානි වී ඇත', body: 'repair.f4', icon: Keyboard },
  { key: 'repair.f5', label: 'Liquid damage', si: 'දියර හානි', body: 'repair.f5', icon: Sparkles },
  { key: 'repair.f6', label: 'Data recovery', si: 'දත්ත නැවත ලබා ගැනීම', body: 'repair.f6', icon: ShieldCheck },
]

const deviceTypes = [
  { id: 'Laptop', si: 'ලැප්ටොප්' },
  { id: 'Desktop', si: 'ඩෙස්ක්ටොප්' },
  { id: 'Mac / MacBook', si: 'Mac / MacBook' },
  { id: 'All-in-one', si: 'All-in-one' },
  { id: 'Console / other', si: 'Console / වෙනත්' },
]

export default function RepairPage() {
  const { t, lang, navigate, projects } = useApp()
  const repairShowcaseWorks = mergeWorks(projects).filter((w) => w.kind === 'repair')
  const [fault, setFault] = useState('No power / won\'t turn on')
  const [device, setDevice] = useState('Laptop')
  const [brand, setBrand] = useState('')
  const [issue, setIssue] = useState('')
  const [name, setName] = useState('')
  const [openPrice, setOpenPrice] = useState<number | null>(null)
  const [sent, setSent] = useState(false)

  const message = useMemo(() => {
    const deviceSi = deviceTypes.find((type) => type.id === device)?.si ?? device
    const faultSi = faultOptions.find((option) => option.label === fault)?.si ?? fault
    const lines =
      lang === 'si'
        ? [
            'ආයුබෝවන් Bishop Technologies, මට අලුත්වැඩියාවක් අවශ්‍යයි.',
            `උපාංගය: ${deviceSi}${brand ? ` — ${brand}` : ''}`,
            `ගැටලුව: ${faultSi}`,
            issue ? `විස්තරය: ${issue}` : '',
            name ? `නම: ${name}` : '',
          ]
        : [
            'Hi Bishop Technologies, I need a repair.',
            `Device: ${device}${brand ? ` — ${brand}` : ''}`,
            `Issue: ${fault}`,
            issue ? `Details: ${issue}` : '',
            name ? `Name: ${name}` : '',
          ]
    return lines.filter(Boolean).join('\n')
  }, [device, brand, fault, issue, name, lang])

  const send = () => {
    window.open(waLink(message), '_blank', 'noopener,noreferrer')
    setSent(true)
  }

  const prices = [
    { label: t('repair.p1'), value: t('repair.p1Price') },
    { label: t('repair.p2'), value: t('repair.p2Price') },
    { label: t('repair.p3'), value: t('repair.p3Price') },
    { label: t('repair.p4'), value: t('repair.p4Price') },
    { label: t('repair.p5'), value: t('repair.p5Price') },
    { label: t('repair.p6'), value: t('repair.p6Price') },
  ]

  const fixes = [
    { icon: Cpu, title: t('repair.f1'), body: t('repair.f1Body') },
    { icon: Thermometer, title: t('repair.f2'), body: t('repair.f2Body') },
    { icon: HardDrive, title: t('repair.f3'), body: t('repair.f3Body') },
    { icon: Keyboard, title: t('repair.f4'), body: t('repair.f4Body') },
    { icon: Sparkles, title: t('repair.f5'), body: t('repair.f5Body') },
    { icon: ShieldCheck, title: t('repair.f6'), body: t('repair.f6Body') },
  ]

  return (
    <div className="page-enter">
      {/* hero */}
      <section className="relative overflow-hidden border-b border-line bg-white">
        <div className="pointer-events-none absolute inset-0 circuit circuit-fade opacity-70" aria-hidden="true" />
        <div className="wrap relative pb-8 pt-7 sm:pb-12 sm:pt-14">
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[1.05fr_.95fr] lg:gap-12">
            <div className="min-w-0">
              <p className="eyebrow">
                <Wrench size={13} />
                {t('services.repairBody')}
              </p>
              <h1 className="mt-3 text-[30px] leading-[1.06] sm:text-[42px]">{t('repair.pageTitle')}</h1>
              <p className="mt-3 max-w-[520px] text-[15.5px] leading-relaxed text-slate-body">
                {t('repair.pageLead')}
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
                {[t('repair.trust1'), t('repair.trust2')].map((item) => (
                  <span key={item} className="inline-flex items-center gap-1.5 text-[11.5px] text-slate-body" style={{ fontWeight: 550 }}>
                    <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-mint text-emerald-deep">
                      <Check size={10} strokeWidth={3.4} />
                    </span>
                    {item}
                  </span>
                ))}
              </div>

              <div className="mt-6 order-2 hidden rounded-2xl border border-line bg-mist/50 p-3.5 lg:block">
                <p className="mb-2 flex items-center gap-1.5 text-[10px] uppercase tracking-[0.13em] text-muted" style={{ fontWeight: 650 }}>
                  <Clock3 size={11} />
                  {t('repair.trackTitle')}
                </p>
                <TrackSearch variant="page" />
                <p className="mt-2 text-[11px] leading-relaxed text-muted">{t('repair.trackBody')}</p>
              </div>
            </div>

            {/* booking card */}
            <div className="min-w-0 rounded-[22px] border border-line bg-white p-4 shadow-[0_24px_60px_-46px_rgba(19,34,31,.75)] sm:p-5">
              <div className="flex items-start gap-2.5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-ink text-white">
                  <Upload size={16} />
                </span>
                <div>
                  <h2 className="text-[18px] leading-snug sm:text-[15.5px]">{t('repair.bookTitle')}</h2>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-slate-body">{t('repair.bookBody')}</p>
                </div>
              </div>

              <div className="mt-4 space-y-3">
                <div>
                  <p className="label">{lang === 'si' ? 'උපාංගය' : 'Device'}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {deviceTypes.map((type) => (
                      <button
                        key={type.id}
                        type="button"
                        onClick={() => setDevice(type.id)}
                        aria-pressed={device === type.id}
                        className="chip h-8 text-[11.5px] sm:h-8"
                      >
                        {lang === 'si' ? type.si : type.id}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
                  <div>
                    <label className="label" htmlFor="r-brand">{lang === 'si' ? 'වෙළඳ නාමය' : 'Brand / model'}</label>
                    <input
                      id="r-brand"
                      className="field text-[13px]"
                      placeholder="Dell Inspiron 15"
                      value={brand}
                      onChange={(e) => setBrand(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="r-name">{lang === 'si' ? 'ඔබේ නම' : 'Your name'}</label>
                    <input
                      id="r-name"
                      className="field text-[13px]"
                      placeholder={lang === 'si' ? 'නම' : 'Name'}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </div>
                </div>

                <div>
                  <label className="label" htmlFor="r-fault">{lang === 'si' ? 'ගැටලුව' : 'What is wrong?'}</label>
                  <select
                    id="r-fault"
                    className="field text-[13px]"
                    value={fault}
                    onChange={(e) => setFault(e.target.value)}
                  >
                    {faultOptions.map((option) => (
                      <option key={option.label} value={option.label}>{lang === 'si' ? option.si : option.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="label" htmlFor="r-issue">
                    {lang === 'si' ? 'කෙටි විස්තරය' : 'Short description'} <span className="normal-case text-muted/70">({t('common.optional')})</span>
                  </label>
                  <textarea
                    id="r-issue"
                    className="field text-[13px]"
                    style={{ minHeight: 74 }}
                    placeholder={lang === 'si' ? 'උදා. LED ද නැත' : 'e.g. No LED when plugged in'}
                    value={issue}
                    onChange={(e) => setIssue(e.target.value)}
                  />
                </div>

                <button type="button" onClick={send} className="btn btn-whatsapp w-full">
                  <WhatsAppIcon size={17} />
                  {t('repair.bookButton')}
                </button>
                {sent && (
                  <p className="rounded-lg bg-mint px-3 py-2 text-[11.5px] text-emerald-deep">
                    {lang === 'si'
                      ? 'WhatsApp විවෘත විය — එහි පණිවිඩය යවන්න. අපි වහාම පිළිතුරු දෙමු.'
                      : 'WhatsApp should have opened — press send there and we will reply shortly.'}
                  </p>
                )}
                <p className="flex items-center justify-center gap-1.5 text-[10.5px] text-muted">
                  <ShieldCheck size={11} />
                  {lang === 'si' ? 'ගිණුමක් අවශ්‍ය නැත' : 'No account needed'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* phones: tracking sits after the booking card, still one tap away */}
        <div className="mt-3 rounded-2xl border border-line bg-mist/50 p-3.5 lg:hidden">
          <p className="mb-2 flex items-center gap-1.5 text-[10px] uppercase tracking-[0.13em] text-muted" style={{ fontWeight: 650 }}>
            <Clock3 size={11} />
            {t('repair.trackTitle')}
          </p>
          <TrackSearch variant="page" />
          <p className="mt-2 text-[11px] leading-relaxed text-muted">{t('repair.trackBody')}</p>
        </div>
      </section>

      {/* what we fix */}
      <section className="bg-white py-14 sm:py-20">
        <div className="wrap">
          <SectionHead eyebrow={t('services.repairTitle')} title={t('repair.whatTitle')} lead={t('repair.whatLead')} />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {fixes.map((fix, i) => (
              <Reveal key={fix.title} delay={i * 60}>
                <div className="h-full rounded-[18px] border border-line bg-white p-4 transition-all duration-500 hover:-translate-y-1 hover:border-line-strong hover:shadow-[0_22px_46px_-32px_rgba(19,34,31,.6)]">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-mint text-emerald-deep">
                    <fix.icon size={16} strokeWidth={2} />
                  </span>
                  <h3 className="mt-3 text-[18px] leading-snug sm:text-[14px]">{fix.title}</h3>
                  <p className="mt-1 text-[14px] leading-relaxed text-slate-body sm:text-[12px]">{fix.body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* prices + process */}
      <section className="relative overflow-hidden bg-mist py-14 sm:py-20">
        <div className="pointer-events-none absolute inset-0 circuit opacity-50" aria-hidden="true" />
        <div className="wrap relative grid gap-8 lg:grid-cols-[1.1fr_.9fr]">
          <div>
            <SectionHead title={t('repair.pricesTitle')} lead={t('repair.pricesLead')} />
            <div className="overflow-hidden rounded-[18px] border border-line bg-white">
              {prices.map((row, i) => (
                <div
                  key={row.label}
                  className={`flex items-center justify-between gap-3 px-4 py-3 ${i < prices.length - 1 ? 'border-b border-line/70' : ''}`}
                >
                  <span className="text-[14px] text-ink sm:text-[13px]">{row.label}</span>
                  <span className="shrink-0 font-tabular text-[12.5px] text-emerald-deep" style={{ fontWeight: 650 }}>{row.value}</span>
                </div>
              ))}
            </div>
            <p className="mt-2.5 text-[11px] leading-relaxed text-muted">{t('repair.pricesNote')}</p>
          </div>

          <div>
            <SectionHead title={t('repair.stepsTitle')} />
            <div className="space-y-2">
              {[
                { t: t('home.step1Title'), b: t('home.step1Body') },
                { t: t('home.step2Title'), b: t('home.step2Body') },
                { t: t('home.step3Title'), b: t('home.step3Body') },
                { t: t('home.step4Title'), b: t('home.step4Body') },
                { t: t('home.step5Title'), b: t('home.step5Body') },
              ].map((step, i) => (
                <div key={step.t} className="flex gap-3 rounded-[16px] border border-line bg-white p-3">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink font-tabular text-[11px] text-white" style={{ fontWeight: 700 }}>
                    {i + 1}
                  </span>
                  <div>
                    <p className="text-[12.5px] text-ink" style={{ fontWeight: 620 }}>{step.t}</p>
                    <p className="mt-0.5 text-[11.5px] leading-relaxed text-slate-body">{step.b}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* our repair work */}
      <WorkShowcase
        id="our-work"
        titleKey="works.repairTitle"
        leadKey="works.repairLead"
        items={repairShowcaseWorks}
        filters={[
          { value: 'all', label: 'software.filterAll' },
          { value: 'hardware', label: 'works.catHardware' },
          { value: 'diagnostics', label: 'works.catDiagnostics' },
          { value: 'upgrades', label: 'works.catUpgrades' },
        ]}
      />

      {/* trust + hours */}
      <section className="bg-white py-14 sm:py-20">
        <div className="wrap grid gap-6 lg:grid-cols-2">
          <div className="rounded-[20px] border border-[#cbe8db] bg-[linear-gradient(150deg,#f1fbf6,#ffffff)] p-5 sm:p-6">
            <h2 className="text-[20px] sm:text-[17px]">{t('repair.trustTitle')}</h2>
            <ul className="mt-4 space-y-2.5">
              {[t('repair.trust1'), t('repair.trust2'), t('repair.trust3'), t('repair.trust4')].map((item) => (
                <li key={item} className="flex items-start gap-2 text-[12.5px] leading-relaxed text-slate-body">
                  <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-[#0f7c52] text-white">
                    <Check size={10} strokeWidth={3.4} />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-[20px] border border-line bg-white p-5 sm:p-6">
            <h2 className="text-[20px] sm:text-[17px]">{t('repair.hoursTitle')}</h2>
            <p className="mt-2 text-[13px] text-slate-body">{lang === 'si' ? site.hoursSi : site.hoursEn}</p>
            <p className="mt-1 text-[12px] text-muted">{t('repair.walkIn')}</p>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <a href={waLink(message)} target="_blank" rel="noopener noreferrer" className="btn btn-whatsapp btn-sm flex-1">
                <WhatsAppIcon size={15} />
                {lang === 'si' ? 'WhatsApp කරන්න' : 'Message on WhatsApp'}
              </a>
              <a href={`tel:${site.hotline.number}`} className="btn btn-ghost btn-sm flex-1">
                <Smartphone size={14} />
                {site.hotline.display}
              </a>
            </div>
            <button
              type="button"
              onClick={() => navigate('/store')}
              className="mt-2 inline-flex items-center gap-1 text-[11.5px] text-emerald-deep"
              style={{ fontWeight: 620 }}
            >
              {t('services.storeCta')}
              <ArrowRight size={12} />
            </button>
          </div>
        </div>

        {/* compact FAQ */}
        <div className="wrap mt-8">
          <h2 className="mb-3 text-[20px] sm:text-[17px]">{lang === 'si' ? 'නිතර අසන ප්‍රශ්න' : 'Common questions'}</h2>
          <div className="divide-y divide-line overflow-hidden rounded-[18px] border border-line bg-white">
            {(lang === 'si'
              ? [
                  ['මිල මොකක්ද?', 'රෝග විනිශ්චයෙන් පසු ස්ථිර මිලක් යවමු. ඔබ අනුමත කරන තෙක් කිසිවක් අය නොකෙරේ.'],
                  ['මගේ දත්ත ආරක්ෂිතද?', 'ඔබ ඉල්ලා නොසිටියොත් ගොනු වලට අත තබන්නේ නැත. ඕනෑම අලුත්වැඩියාවකට පෙර උපස්ථ කරගැනීම අප යෝජනා කරමු.'],
                  ['වගකීමක් තිබේද?', 'මාරු කළ සෑම කොටසකටම වගකීමක් ලැබේ — ඉන්වොයිසයේ සඳහන් වේ.'],
                ]
              : [
                  ['What will it cost?', 'We diagnose first, then send a fixed quote. Nothing is charged until you approve it.'],
                  ['Is my data safe?', 'We do not touch your files unless you ask. We still recommend backing up anything important first.'],
                  ['Is there a warranty?', 'Every replaced part carries a warranty, printed on your invoice.'],
                ]
            ).map(([q, a], i) => (
              <button
                key={q}
                type="button"
                onClick={() => setOpenPrice(openPrice === i ? null : i)}
                aria-expanded={openPrice === i}
                className="flex w-full items-start justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-mist/60"
              >
                <span className="min-w-0">
                  <span className="block text-[14.5px] text-ink" style={{ fontWeight: 620 }}>{q}</span>
                  <span
                    className="grid overflow-hidden text-[12px] leading-relaxed text-slate-body transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{ gridTemplateRows: openPrice === i ? '1fr' : '0fr', opacity: openPrice === i ? 1 : 0 }}
                  >
                    <span className="min-h-0 pt-1">{a}</span>
                  </span>
                </span>
                {openPrice === i ? <ChevronUp size={15} className="mt-0.5 shrink-0 text-muted" /> : <ChevronDown size={15} className="mt-0.5 shrink-0 text-muted" />}
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
