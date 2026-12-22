import { Clock, Mail, MapPin, MessageSquare, Navigation, Phone, Wrench } from 'lucide-react'
import { useApp } from '../lib/store'
import { site } from '../lib/i18n'
import { Reveal, SectionHead } from '../components/layout'
import { WhatsAppIcon, waLink } from '../components/brand'

export default function ContactPage() {
  const { t, lang } = useApp()

  const channels = [
    {
      icon: Phone,
      title: t('contact.hotline'),
      value: site.hotline.display,
      note: lang === 'si' ? site.hoursSi : site.hoursEn,
      href: `tel:${site.hotline.number}`,
    },
    {
      icon: MessageSquare,
      title: 'WhatsApp',
      note: lang === 'si' ? 'වේගවත්ම මාර්ගය — ඡායාරූප යැවිය හැක' : 'Fastest route — send photos of the fault',
      href: waLink(t('cta.message')),
      accent: true,
    },
    ...(site.email ? [{
      icon: Mail,
      title: lang === 'si' ? 'විද්‍යුත් තැපෑල' : 'Email',
      value: site.email,
      note: lang === 'si' ? 'ව්‍යාපාරික විමසුම් සහ ලේඛන' : 'Business enquiries and documents',
      href: `mailto:${site.email}`,
    }] : []),
  ]

  return (
    <div className="page-enter">
      <section className="relative overflow-hidden border-b border-line bg-white">
        <div className="pointer-events-none absolute inset-0 circuit circuit-fade opacity-70" aria-hidden="true" />
        <div className="wrap relative pb-9 pt-9 sm:pb-12 sm:pt-14">
          <p className="eyebrow">{t('nav.contact')}</p>
          <h1 className="mt-3 max-w-[640px] text-[30px] leading-[1.06] sm:text-[42px]">{t('cta.title')}</h1>
          <p className="mt-3 max-w-[560px] text-[15.5px] leading-relaxed text-slate-body">{t('cta.body')}</p>
        </div>
      </section>

      <div className="bg-mist/40 pb-14 pt-8 sm:pb-20 sm:pt-10">
        <div className="wrap">
          <div className={`grid grid-cols-1 gap-3.5 ${channels.length > 2 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
            {channels.map((channel, i) => {
              const inner = (
                <>
                  <span
                    className={`grid h-11 w-11 place-items-center rounded-[13px] ${
                      channel.accent ? 'bg-[#128c4a] text-white' : 'bg-ink text-white'
                    }`}
                  >
                    <channel.icon size={19} strokeWidth={1.9} />
                  </span>
                  <div className="mt-3.5">
                    <p className="text-[10.5px] uppercase tracking-[0.13em] text-muted" style={{ fontWeight: 650 }}>{channel.title}</p>
                    {channel.value && (
                      <p className="mt-1 break-words text-[15.5px] text-ink" style={{ fontWeight: 620 }}>{channel.value}</p>
                    )}
                    <p className="mt-1 text-[13.5px] leading-relaxed text-slate-body">{channel.note}</p>
                  </div>
                </>
              )
              const cls =
                'group flex h-full w-full flex-col rounded-[22px] border border-line bg-white p-5 text-left transition-all duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-1 hover:shadow-[0_26px_54px_-36px_rgba(19,34,31,.7)] active:scale-[0.99]'
              return (
                <Reveal key={channel.title} delay={i * 80}>
                  {channel.href.startsWith('http') ? (
                    <a href={channel.href} target="_blank" rel="noopener noreferrer" className={cls}>{inner}</a>
                  ) : (
                    <a href={channel.href} className={cls}>{inner}</a>
                  )}
                </Reveal>
              )
            })}
          </div>

          <Reveal className="mt-3.5">
            <section aria-labelledby="personal-contacts" className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-5 sm:px-5">
              <h2 id="personal-contacts" className="shrink-0 text-[16px]">{t('contact.personal')}</h2>
              <ul className="grid flex-1 gap-2 min-[480px]:grid-cols-2">
                {site.personalContacts.map((contact) => (
                  <li key={contact.name}>
                    <a
                      href={`tel:${contact.number}`}
                      className="flex items-center gap-2.5 rounded-xl bg-mist/70 px-3 py-2.5 text-[14px] text-ink transition-colors hover:bg-mint"
                    >
                      <Phone size={15} className="shrink-0 text-emerald-deep" aria-hidden="true" />
                      <span className="font-semibold">{contact.name}</span>
                      <span className="whitespace-nowrap text-slate-body">{contact.display}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          </Reveal>

          <div className="mt-3.5 grid grid-cols-1 gap-3.5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,.9fr)]">
            <Reveal>
              <div className="card overflow-hidden">
                <iframe
                  title={lang === 'si' ? 'Bishop Technologies සිතියම' : 'Map of Bishop Technologies'}
                  src={site.mapEmbedUrl}
                  className="block h-[240px] w-full border-0 bg-mist sm:h-[320px]"
                  loading="lazy"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                />
                <a href={site.mapUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 border-b border-line px-5 py-3.5 text-[13px] font-semibold text-ink hover:text-emerald-deep hover:underline">
                  <MapPin size={16} className="shrink-0 text-emerald-deep" aria-hidden="true" />
                  {lang === 'si' ? site.addressSi : site.addressEn}
                </a>
                <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-2.5">
                    <Clock size={15} className="mt-0.5 shrink-0 text-emerald-deep" />
                    <div>
                      <p className="text-[12.5px] text-ink" style={{ fontWeight: 620 }}>{t('common.open')}</p>
                      <p className="mt-0.5 text-[12px] text-slate-body">{lang === 'si' ? site.hoursSi : site.hoursEn}</p>
                    </div>
                  </div>
                  <a href={site.mapUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary self-start sm:self-auto">
                    <Navigation size={16} aria-hidden="true" />
                    {t('contact.directions')}
                  </a>
                </div>
              </div>
            </Reveal>

            <Reveal delay={80}>
              <div className="card flex h-full flex-col p-5">
                <SectionHead eyebrow={t('home.processTitle')} title={t('pillars.trackerTitle')} />
                <p className="-mt-4 flex-1 text-[14px] leading-relaxed text-slate-body">{t('pillars.trackerBody')}</p>
                <div className="mt-4 flex flex-col gap-2">
                  <a href={waLink(t('cta.message'))} target="_blank" rel="noopener noreferrer" className="btn btn-whatsapp whitespace-normal text-center">
                    <WhatsAppIcon size={17} />
                    {t('cta.button')}
                  </a>
                  <a href={site.mapUrl} target="_blank" rel="noopener noreferrer" className="btn btn-quiet">
                    <Wrench size={15} />
                    {t('home.step1Title')}
                  </a>
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </div>
    </div>
  )
}
