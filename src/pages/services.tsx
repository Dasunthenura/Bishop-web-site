import { useCallback, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Check,
  ChevronRight,
  Clock3,
  HandCoins,
  Info,
  MapPin,
  MessageSquare,
  Phone,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Truck,
  Wrench,
} from 'lucide-react'
import { useApp } from '../lib/store'
import { site } from '../lib/i18n'
import { waLink, WhatsAppIcon, Section, SectionHead } from '../components/brand'
import { ServiceAddonRow, ServiceCard } from '../components/services/service-card'
import { BookingForm } from '../components/services/booking-form'
import { ServiceIcon } from '../components/services/service-icon'
import { usePageSeo } from '../lib/seo'
import {
  groupServicesByCategory,
  SERVICE_CATEGORY_META,
  servicePriceLabel,
  type ServicePackage,
} from '../lib/services'

const WHY_CHOOSE = [
  { title: 'Free consultation', titleSi: 'නොමිලේ උපදෙස්', body: 'Ask before you spend. We tell you what is worth repairing and what is not.', bodySi: 'වියදම් කිරීමට පෙර අසන්න. අලුත්වැඩියා කිරීම වටීද නැද්ද යන්න අපි කියන්නෙමු.' },
  { title: 'Smart upgrade recommendations', titleSi: 'නුවණැති උත්ශ්‍රේණි උපදෙස්', body: 'Upgrades are suggested only when they solve the problem you actually have.', bodySi: 'ඔබට ඇති ගැටලුව විසඳන විට පමණක් උත්ශ්‍රේණි යෝජනා කරමු.' },
  { title: 'Referral discounts', titleSi: 'යොමු වට්ටම්', body: 'Customers who send a friend get a discount on their next service.', bodySi: 'මිතුරෙකු යොමු කරන ගැනුම්කරුවන්ට ඊළඟ සේවාවට වට්ටමක්.' },
  { title: 'No Fix – No Fee (conditions apply)', titleSi: 'අලුත්වැඩියා නැත්නම් ගාස්තු නැත (කොන්දේසි යටතේ)', body: 'If we cannot fix the reported fault, the labour fee is waived. Parts and diagnosis fees are explained up front.', bodySi: 'වාර්තා කළ දෝෂය අලුත්වැඩියා කළ නොහැකි නම් කම්කරු ගාස්තුව අවලංගුය. කොටස් සහ පරීක්ෂණ ගාස්තු කලින් පැහැදිලි කරමු.' },
  { title: 'Professional repair advice', titleSi: 'වෘත්තීය අලුත්වැඩියා උපදෙස්', body: 'Clear explanations of the fault, the fix and the cost before work starts.', bodySi: 'වැඩ ආරම්භ කිරීමට පෙර දෝෂය, අලුත්වැඩියාව සහ මිල පැහැදිලිව.' },
  { title: 'Gaming and normal PC support', titleSi: 'ගේමිං සහ සාමාන්‍ය PC සහාය', body: 'From family laptops to gaming desktops and workstations.', bodySi: 'ගෘහස්ථ ලැප්ටොප් සිට ගේමිං ඩෙස්ක්ටොප් දක්වා.' },
  { title: 'Honest pricing', titleSi: 'අවංක මිල ගණන්', body: 'The price range is published before you book, and confirmed after diagnosis.', bodySi: 'මිල පරාසය වෙන්කිරීමට පෙර ප්‍රකාශිතය, පරීක්ෂාවෙන් පසු තහවුරු කරයි.' },
  { title: 'Trusted local service', titleSi: 'විශ්වාසනීය දේශීය සේවාව', body: 'A Padukka workshop you can visit, call or message directly.', bodySi: 'පාදුක්කේ වැඩපොළට පැමිණිය හැක, අමතන්න හෝ message කරන්න.' },
]

const POLICY = [
  'All prices are in Sri Lankan Rupees (LKR) and shown as Rs.',
  'Prices may vary depending on device condition and the complexity of the work.',
  'Hardware replacement parts are charged separately from the service fee.',
  'The final repair cost is confirmed after diagnosis, before any work is approved.',
  'Genuine software licences are charged separately where applicable.',
  'Warranty terms vary by service and are shown on each package.',
  'Warranty does not cover unrelated hardware failures or physical damage.',
  'Diagnostic fees may apply for devices that are not repaired.',
  'Please contact us before visiting so we can plan the work and parts.',
  'Data backup depends on storage condition and available capacity.',
  'Pickup and delivery charges depend on your location.',
]

const POLICY_SI = [
  'සියලු මිල ගණන් ශ්‍රී ලංකා රුපියල් (LKR) වන අතර Rs. ලෙස දක්වා ඇත.',
  'උපාංගයේ තත්ත්වය සහ වැඩේ සංකීර්ණත්වය අනුව මිල වෙනස් විය හැක.',
  'හාඩ්වෙයර් අමතර කොටස් සේවා ගාස්තුවෙන් වෙන්ව අය කෙරේ.',
  'අවසාන අලුත්වැඩියා මිල පරීක්ෂාවෙන් පසු, වැඩ අනුමත කිරීමට පෙර තහවුරු කෙරේ.',
  'අවශ්‍ය විට සැබෑ මෘදුකාංග බලපත්‍ර වෙන්ව අය කෙරේ.',
  'වගකීම් කොන්දේසි සේවාව අනුව වෙනස් වන අතර එය එක් එක් පැකේජයේ දක්වා ඇත.',
  'වගකීම අදාළ නොවන හාඩ්වෙයර් දෝෂ හෝ භෞතික හානි ආවරණය නොකරයි.',
  'අලුත්වැඩියා නොකරන උපාංග සඳහා පරීක්ෂණ ගාස්තු අදාළ විය හැක.',
  'වැඩ සහ කොටස් සැලසුම් කිරීමට පැමිණීමට පෙර අප හා සම්බන්ධ වන්න.',
  'දත්ත උපස්ථ කිරීම storage තත්ත්වය සහ ඉතිරි ධාරිතාව මත රඳා පවතී.',
  'ගෙනඑම සහ බෙදාහැරීමේ ගාස්තු ඔබේ ස්ථානය අනුව වෙනස් වේ.',
]

function ServiceSkeleton() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: 3 }).map((_, index) => (
        <div key={index} className="card overflow-hidden">
          <div className="h-[74px] animate-pulse bg-mist" />
          <div className="space-y-2 p-4">
            <div className="h-4 w-1/2 animate-pulse rounded bg-mist" />
            <div className="h-3 w-full animate-pulse rounded bg-mist" />
            <div className="h-3 w-2/3 animate-pulse rounded bg-mist" />
            <div className="h-9 w-full animate-pulse rounded-lg bg-mist" />
          </div>
        </div>
      ))}
    </div>
  )
}

/** Absolute page URL for structured data, without inventing a domain. */
function pageOrigin() {
  return typeof window === 'undefined' ? '' : window.location.origin
}

export default function ServicesPage() {
  const { services, servicesError, loading, refresh, lang } = useApp()
  const L = (en: string, si: string) => (lang === 'si' ? si : en)
  const [bookingSlug, setBookingSlug] = useState(() => {
    if (typeof window === 'undefined') return ''
    return new URLSearchParams(window.location.search).get('book') || ''
  })
  const bookingRef = useRef<HTMLDivElement | null>(null)

  const groups = useMemo(() => groupServicesByCategory(services), [services])
  const byCategory = useMemo(() => {
    const map = new Map<string, ServicePackage[]>()
    for (const group of groups) map.set(group.category, group.services)
    return map
  }, [groups])

  const addons = byCategory.get('addon') ?? []
  const carePackage = (byCategory.get('care') ?? []).filter((service) => !service.isAddon)
  const pcServices = byCategory.get('pc') ?? []
  const laptopServices = byCategory.get('laptop') ?? []
  const windowsPackages = byCategory.get('windows') ?? []
  const homePackages = byCategory.get('home') ?? []
  const featured = useMemo(() => services.filter((service) => service.isFeatured && !service.isAddon).slice(0, 3), [services])

  const book = useCallback((service: ServicePackage) => {
    setBookingSlug(service.slug)
    window.setTimeout(() => {
      bookingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }, 60)
  }, [])

  const jsonLd = useMemo(() => ({
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    '@id': `${pageOrigin()}/services`,
    name: 'Bishop Tech Service Center',
    alternateName: 'Bishop Technologies',
    description: 'Computer repair, laptop service, Windows installation and home visit IT support in Padukka and across Sri Lanka.',
    slogan: 'Sri Lanka local service you can trust',
    telephone: site.hotline.number,
    priceRange: 'Rs. 500 – Rs. 8,000',
    address: {
      '@type': 'PostalAddress',
      streetAddress: '298, Bope',
      addressLocality: 'Padukka',
      addressCountry: 'LK',
    },
    areaServed: { '@type': 'Country', name: 'Sri Lanka' },
    openingHoursSpecification: {
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
      opens: '09:00',
      closes: '19:00',
    },
    makesOffer: services.slice(0, 12).map((service) => ({
      '@type': 'Offer',
      itemOffered: { '@type': 'Service', name: service.name, description: service.summary },
      url: `${pageOrigin()}/services?book=${service.slug}`,
      priceCurrency: 'LKR',
      price: service.priceFrom,
      priceSpecification: {
        '@type': 'PriceSpecification',
        minPrice: service.priceFrom,
        maxPrice: service.priceTo ?? service.priceFrom,
        priceCurrency: 'LKR',
      },
    })),
  }), [services])

  usePageSeo({
    title: 'Computer Repair & Service Center in Sri Lanka · Bishop Technologies',
    description:
      'Laptop repair, PC service, gaming PC maintenance, Windows installation and home computer repair in Padukka, Sri Lanka. Transparent Rs. prices, published service packages and WhatsApp booking.',
    jsonLd,
  })

  return (
    <div className="page-enter">
      {/* ------------------------------- hero ------------------------------- */}
      <section className="relative overflow-hidden gradient-ink text-white">
        <div className="pointer-events-none absolute inset-0 circuit-light opacity-30" aria-hidden="true" />
        <div className="absolute inset-0">
          <img src="/hero/repair.webp" alt="" aria-hidden="true" className="h-full w-full object-cover opacity-25" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0c1a17] via-[#0c1a17]/92 to-[#0c1a17]/55" />
        </div>
        <div className="wrap relative py-12 sm:py-16 lg:py-20">
          <div className="max-w-[640px]">
            <p className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.07] px-3 py-1 text-[10px] uppercase tracking-[0.16em] text-white/80">
              <Wrench size={11} /> Bishop Tech Service Center
            </p>
            <h1 className="mt-4 text-[32px] leading-[1.05] sm:text-[46px] lg:text-[52px]">
              {L('Computer repair & service, done properly.', 'පරිගණක අලුත්වැඩියාව සහ සේවාව, නිවැරදිව.')}
            </h1>
            <p className="mt-3 text-[12px] uppercase tracking-[0.2em] text-emerald-bright" style={{ fontWeight: 650 }}>
              Sri Lanka local service you can trust
            </p>
            <p className="mt-3 max-w-[520px] text-[15px] leading-relaxed text-white/70 sm:text-[16px]">
              {L(
                'Published prices, clear inclusions and a workshop in Padukka. Laptop cleaning, cooling repairs, Windows installation, gaming PC care and home visits across Sri Lanka.',
                'ප්‍රකාශිත මිල, පැහැදිලි සේවා ලැයිස්තුවක් සහ පාදුක්කේ වැඩපොළක්. ලැප්ටොප් පිරිසිදු කිරීම, සිසිලන අලුත්වැඩියා, Windows ස්ථාපනය, ගේමිං PC රැකවරණය සහ ගෙන්වා සේවා.',
              )}
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <button type="button" className="btn btn-primary" onClick={() => { bookingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }}>
                <ArrowRight size={15} /> {L('Book a service', 'සේවාවක් වෙන්කරන්න')}
              </button>
              <a href={waLink(L('Hi Bishop Technologies, I need a computer repair. Can you help?', 'ආයුබෝවන් Bishop Technologies, මට පරිගණක අලුත්වැඩියාවක් අවශ්‍යයි.'))} target="_blank" rel="noopener noreferrer" className="btn btn-whatsapp">
                <WhatsAppIcon size={15} /> {L('WhatsApp us', 'WhatsApp කරන්න')}
              </a>
              <a href={`tel:${site.hotline.number}`} className="btn border border-white/25 bg-white/[0.06] text-white hover:bg-white/[0.12]">
                <Phone size={15} /> {site.hotline.display}
              </a>
            </div>

            <ul className="mt-7 grid gap-x-6 gap-y-2 text-[12px] text-white/70 sm:grid-cols-2">
              {[
                L('Prices published in Rs. before you book', 'වෙන්කිරීමට පෙර Rs. මිල ප්‍රකාශිතය'),
                L('Final cost confirmed after diagnosis', 'අවසාන මිල පරීක්ෂාවෙන් පසු තහවුරු කරයි'),
                L('Laptop, desktop and gaming PC service', 'ලැප්ටොප්, ඩෙස්ක්ටොප් සහ ගේමිං PC සේවා'),
                L('Home visits and workshop repairs', 'ගෙන්වා සේවා සහ වැඩපොළ අලුත්වැඩියා'),
              ].map((item) => (
                <li key={item} className="flex items-start gap-1.5">
                  <Check size={12} className="mt-[3px] shrink-0 text-emerald-bright" /> {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* quick category strip */}
      <nav aria-label="Service categories" className="border-b border-line bg-white">
        <div className="wrap flex gap-2 overflow-x-auto py-3">
          {groups.filter((group) => group.category !== 'addon').map((group) => (
            <a
              key={group.category}
              href={`#${group.category === 'home' ? 'home-visit' : group.category + '-services'}`}
              className="chip shrink-0 whitespace-nowrap text-[11.5px]"
            >
              <ServiceIcon name={group.services[0]?.icon ?? 'wrench'} size={13} />
              {lang === 'si' ? group.meta.labelSi : group.meta.label}
            </a>
          ))}
        </div>
      </nav>

      <div className="wrap">
        {servicesError && (
          <div className="mt-6 rounded-[18px] border border-amber-300 bg-amber-50 px-4 py-3.5 text-[13px] text-amber-950">
            <p className="flex items-start gap-2">
              <AlertTriangle size={15} className="mt-0.5 shrink-0" />
              <span>
                {L(
                  'The live service price list could not be loaded. Your booking form still works, and we can send the price list on WhatsApp.',
                  'සජීවී සේවා මිල ලැයිස්තුව පූරණය කළ නොහැකි විය. ඔබේ වෙන්කිරීම් පෝරමය තවමත් ක්‍රියා කරයි; මිල ලැයිස්තුව WhatsApp හරහා යැවිය හැක.',
                )}
              </span>
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => void refresh()}>
                <RefreshCw size={13} /> {L('Try again', 'නැවත උත්සාහ කරන්න')}
              </button>
              <a href={waLink('Hi Bishop Technologies, please send me the current service price list.')} target="_blank" rel="noopener noreferrer" className="btn btn-whatsapp btn-sm">
                <WhatsAppIcon size={13} /> {L('Ask on WhatsApp', 'WhatsApp හරහා අසන්න')}
              </a>
            </div>
          </div>
        )}

        {/* featured strip */}
        {featured.length > 0 && (
          <div className="mt-7 grid gap-3 sm:grid-cols-3">
            {featured.map((service) => (
              <button
                key={service.slug}
                type="button"
                onClick={() => book(service)}
                className="group flex items-center gap-3 rounded-2xl border border-line bg-white p-3.5 text-left transition hover:border-emerald/40 hover:shadow-card"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-mint text-emerald-deep">
                  <ServiceIcon name={service.icon} size={17} />
                </span>
                <span className="min-w-0">
                  <span className="block text-[9px] uppercase tracking-[0.12em] text-muted">{L('Popular pick', 'ජනප්‍රිය තේරීම')}</span>
                  <span className="block truncate text-[12.5px] text-ink" style={{ fontWeight: 620 }}>{lang === 'si' && service.nameSi ? service.nameSi : service.name}</span>
                  <span className="block font-tabular text-[11.5px] text-emerald-deep">{servicePriceLabel(service)}</span>
                </span>
                <ChevronRight size={14} className="ml-auto shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
              </button>
            ))}
          </div>
        )}

        {/* --------------------------- 01 desktop / pc --------------------------- */}
        <Section id="pc-services" className="!pb-8">
          <SectionHead
            eyebrow={`Category ${SERVICE_CATEGORY_META.pc.number}`}
            title={L('Desktop / PC services', 'ඩෙස්ක්ටොප් / PC සේවා')}
            lead={L('Cleaning, cooling, performance tuning and game-ready setup for desktop computers — from a basic dust clean to a full gaming care package.', 'ඩෙස්ක්ටොප් පරිගණක සඳහා පිරිසිදු කිරීම, සිසිලනය, කාර්ය සාධන ටියුනින් සහ ගේම් සූදානම — මූලික දූවිලි ඉවත් කිරීමේ සිට සම්පූර්ණ ගේමිං රැකවරණ පැකේජය දක්වා.')}
          />
          {loading && !services.length ? <ServiceSkeleton /> : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {pcServices.map((service) => <ServiceCard key={service.slug} service={service} onBook={book} />)}
            </div>
          )}
        </Section>

        {/* ------------------------------ 02 laptop ----------------------------- */}
        <Section id="laptop-services" className="!py-8">
          <SectionHead
            eyebrow={`Category ${SERVICE_CATEGORY_META.laptop.number}`}
            title={L('Laptop services', 'ලැප්ටොප් සේවා')}
            lead={L('Laptops overheat, slow down and stop charging. These packages cover the work we actually do on them, priced before you book.', 'ලැප්ටොප් අධික උණුසුම, මන්දගාමී වීම සහ චාජ් නොවීම සාමාන්‍යයි. මෙම පැකේජ අප ඇත්තටම කරන වැඩ ආවරණය කරයි, මිල වෙන්කිරීමට පෙර ප්‍රකාශිතය.')}
          />
          {loading && !services.length ? <ServiceSkeleton /> : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {laptopServices.map((service) => <ServiceCard key={service.slug} service={service} onBook={book} />)}
            </div>
          )}
        </Section>

        {/* --------------------------- 04 windows packages ---------------------- */}
        {windowsPackages.length > 0 && (
          <Section id="windows-services" className="!py-8">
            <div className="rounded-[26px] border border-line bg-mist/60 px-4 py-6 sm:px-7 sm:py-8">
              <SectionHead
                eyebrow={`Category ${SERVICE_CATEGORY_META.windows.number}`}
                title={L('Windows installation packages', 'Windows ස්ථාපන පැකේජ')}
                lead={L('One clean install, three levels of finish. Genuine Windows and Office licences are required and are charged separately.', 'එක් පිරිසිදු ස්ථාපනයක්, අවසන් කිරීමේ මට්ටම් තුනක්. සැබෑ Windows සහ Office බලපත්‍ර අවශ්‍ය වන අතර වෙන්ව අය කෙරේ.')}
              />
              <div className="grid gap-3 lg:grid-cols-3">
                {windowsPackages.map((service) => {
                  const highlight = service.badge === 'most_popular'
                  return (
                    <article
                      key={service.slug}
                      className={`card flex h-full flex-col p-5 ${highlight ? 'ring-2 ring-emerald-deep' : ''}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="grid h-10 w-10 place-items-center rounded-xl bg-ink text-white">
                          <ServiceIcon name={service.icon} size={17} />
                        </span>
                        {highlight && (
                          <span className="rounded-full bg-emerald-deep px-2 py-[3px] text-[9px] font-bold uppercase tracking-[0.06em] text-white">
                            {L('Most popular', 'වඩාත් ජනප්‍රිය')}
                          </span>
                        )}
                      </div>
                      <h3 className="mt-3 text-[17px] leading-snug">{lang === 'si' && service.nameSi ? service.nameSi : service.name}</h3>
                      <p className="mt-1 font-tabular text-[20px] text-ink" style={{ fontWeight: 720 }}>{servicePriceLabel(service)}</p>
                      <p className="mt-2 text-[12.5px] leading-relaxed text-slate-body">{lang === 'si' && service.summarySi ? service.summarySi : service.summary}</p>
                      <ul className="mt-3 space-y-1.5 text-[11.5px] text-slate-body">
                        {service.features.map((feature) => (
                          <li key={feature} className="flex gap-1.5">
                            <Check size={12} className="mt-[3px] shrink-0 text-emerald" /> {feature}
                          </li>
                        ))}
                      </ul>
                      {service.suitableFor && (
                        <p className="mt-3 rounded-lg bg-mist px-2.5 py-2 text-[11px] leading-relaxed text-slate-body">
                          <strong>{L('Suitable for', 'සුදුසුයි')}:</strong> {service.suitableFor}
                        </p>
                      )}
                      <p className="mt-2 text-[11px] text-muted">{service.priceNote}</p>
                      {service.warranty && (
                        <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-deep">
                          <ShieldCheck size={12} /> {service.warranty}
                        </p>
                      )}
                      <div className="mt-auto grid grid-cols-2 gap-2 pt-4">
                        <button type="button" className="btn btn-primary btn-sm" onClick={() => book(service)}>{L('Book', 'වෙන්කරන්න')}</button>
                        <a href={waLink(`Hi Bishop Technologies, I would like the ${service.name} package (${servicePriceLabel(service)}).`)} target="_blank" rel="noopener noreferrer" className="btn btn-whatsapp btn-sm">
                          <WhatsAppIcon size={13} /> WhatsApp
                        </a>
                      </div>
                    </article>
                  )
                })}
              </div>
              <p className="mt-4 flex items-start gap-2 text-[11.5px] leading-relaxed text-muted">
                <Info size={13} className="mt-0.5 shrink-0" />
                {L(
                  'Service warranty covers the installation work only. It does not cover unrelated hardware faults, physical damage, virus infections or software installed later by someone else. Genuine licences cost extra.',
                  'සේවා වගකීම ආවරණය කරන්නේ ස්ථාපන කටයුතු පමණි. අදාළ නොවන හාඩ්වෙයර් දෝෂ, භෞතික හානි, වයිරස් හෝ පසුව වෙනත් අයෙකු විසින් ස්ථාපනය කරන මෘදුකාංග ආවරණය නොවේ. සැබෑ බලපත්‍ර සඳහා අමතර මුදලක් අවශ්‍යයි.',
                )}
              </p>
            </div>
          </Section>
        )}

        {/* ----------------------- 03 additional & premium care ----------------- */}
        <Section id="care-services" className="!py-8">
          <SectionHead
            eyebrow={`Category ${SERVICE_CATEGORY_META.care.number}`}
            title={L('Additional services & premium care', 'අමතර සේවා සහ ප්‍රීමියම් රැකවරණය')}
            lead={L('Small jobs, health checks, monthly care and priority handling. Add any of these to a repair or book them on their own.', 'කුඩා කාර්යයන්, සෞඛ්‍ය පරීක්ෂා, මාසික රැකවරණ සහ ප්‍රමුඛතා සේවා. ඕනෑම අලුත්වැඩියාවකට එකතු කරන්න හෝ වෙනම වෙන්කරන්න.')}
          />

          {addons.length > 0 && (
            <div className="mb-4 rounded-[20px] border border-line bg-white px-4 py-2 sm:px-5">
              <h3 className="py-2 text-[13px] uppercase tracking-[0.1em] text-muted" style={{ fontWeight: 650 }}>{L('Add-on services', 'අමතර සේවා')}</h3>
              <ul>
                {addons.map((service) => <ServiceAddonRow key={service.slug} service={service} onBook={book} />)}
              </ul>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {carePackage.map((service) => <ServiceCard key={service.slug} service={service} onBook={book} />)}
          </div>
        </Section>

        {/* ---------------------------- home visits ---------------------------- */}
        <Section id="home-visit" className="!py-8">
          <div className="overflow-hidden rounded-[26px] gradient-ink text-white">
            <div className="relative grid gap-6 p-5 sm:p-8 lg:grid-cols-[1fr_1.05fr] lg:gap-10">
              <div className="pointer-events-none absolute inset-0 circuit-light opacity-25" aria-hidden="true" />
              <div className="relative">
                <p className="eyebrow !text-emerald-bright">{L('Home visit service', 'ගෙන්වා සේවාව')}</p>
                <h2 className="mt-2 text-[24px] leading-tight sm:text-[30px]">{L('Professional computer repair services at your doorstep.', 'වෘත්තීය පරිගණක අලුත්වැඩියා සේවා ඔබේ නිවසටම.')}</h2>
                <p className="mt-3 text-[13.5px] leading-relaxed text-white/70">
                  {L(
                    'A technician visits your home or office for laptop and desktop repairs, Windows installation, software troubleshooting, maintenance and basic diagnosis. Travel charges may vary with distance.',
                    'ලැප්ටොප් සහ ඩෙස්ක්ටොප් අලුත්වැඩියා, Windows ස්ථාපනය, මෘදුකාංග දෝෂ විසඳීම, නඩත්තුව සහ මූලික පරීක්ෂාව සඳහා තාක්ෂණික නිලධාරියෙක් ඔබේ නිවසට හෝ කාර්යාලයට පැමිණේ. ගමන් ගාස්තු දුරස්ථභාවය අනුව වෙනස් විය හැක.',
                  )}
                </p>
                <ul className="mt-4 grid gap-1.5 text-[12.5px] text-white/75 sm:grid-cols-2">
                  {[
                    L('Laptop repair at your location', 'ඔබේ ස්ථානයේදී ලැප්ටොප් අලුත්වැඩියා'),
                    L('Desktop repair at your location', 'ඔබේ ස්ථානයේදී ඩෙස්ක්ටොප් අලුත්වැඩියා'),
                    L('Windows installation & setup', 'Windows ස්ථාපනය සහ සැකසුම'),
                    L('Software troubleshooting', 'මෘදුකාංග දෝෂ විසඳීම'),
                    L('Computer maintenance', 'පරිගණක නඩත්තුව'),
                    L('Basic diagnosis', 'මූලික පරීක්ෂාව'),
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-1.5"><Check size={12} className="mt-[3px] shrink-0 text-emerald-bright" /> {item}</li>
                  ))}
                </ul>
                <div className="mt-5 flex flex-wrap gap-2">
                  <a href={waLink(L('Hi Bishop Technologies, I would like to request a home visit. My location is:', 'ආයුබෝවන් Bishop Technologies, මට ගෙන්වා සේවාවක් අවශ්‍යයි. මගේ ස්ථානය:'))} target="_blank" rel="noopener noreferrer" className="btn btn-whatsapp">
                    <WhatsAppIcon size={15} /> {L('Request home visit', 'ගෙන්වා සේවාව ඉල්ලන්න')}
                  </a>
                  <a href={`tel:${site.hotline.number}`} className="btn border border-white/25 bg-white/[0.06] text-white hover:bg-white/[0.12]">
                    <Phone size={15} /> {site.hotline.display}
                  </a>
                </div>
              </div>
              <div className="relative grid gap-2.5 sm:grid-cols-3 lg:grid-cols-1">
                {homePackages.map((service) => (
                  <button
                    key={service.slug}
                    type="button"
                    onClick={() => book(service)}
                    className="group rounded-2xl border border-white/12 bg-white/[0.06] p-3.5 text-left transition hover:border-emerald-bright/40 hover:bg-white/[0.1]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[13.5px] text-white" style={{ fontWeight: 640 }}>{lang === 'si' && service.nameSi ? service.nameSi : service.name}</p>
                      <p className="shrink-0 font-tabular text-[14px] text-emerald-bright" style={{ fontWeight: 700 }}>{servicePriceLabel(service)}</p>
                    </div>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-white/60">{service.summary}</p>
                    <span className="mt-1.5 inline-flex items-center gap-1 text-[10.5px] text-white/50">
                      <Truck size={11} /> {L('Travel charge depends on distance', 'ගමන් ගාස්තුව දුරස්ථභාවය අනුව')}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Section>

        {/* ------------------------------ booking ------------------------------ */}
        <Section id="book" className="!py-8">
          <div ref={bookingRef} className="scroll-mt-24 grid gap-5 lg:grid-cols-[1.05fr_.95fr] lg:items-start">
            <BookingForm services={services} initialSlug={bookingSlug} />
            <div className="space-y-3">
              <div className="card p-4">
                <h3 className="flex items-center gap-2 text-[15px]"><MapPin size={15} className="text-emerald-deep" /> {L('Workshop', 'වැඩපොළ')}</h3>
                <p className="mt-2 text-[13px] leading-relaxed text-slate-body">{lang === 'si' ? site.addressSi : site.addressEn}</p>
                <p className="mt-1 text-[12.5px] text-muted">{lang === 'si' ? site.hoursSi : site.hoursEn}</p>
                <a href={site.mapUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-[12px] font-semibold text-emerald-deep hover:underline">
                  {L('Get directions', 'මාර්ග උපදෙස්')} <ArrowRight size={12} />
                </a>
              </div>
              <div className="card p-4">
                <h3 className="flex items-center gap-2 text-[15px]"><BadgeCheck size={15} className="text-emerald-deep" /> {L('How booking works', 'වෙන්කිරීම ක්‍රියා කරන ආකාරය')}</h3>
                <ol className="mt-2 space-y-2 text-[12.5px] leading-relaxed text-slate-body">
                  <li><strong>1.</strong> {L('Send the request with your device and location.', 'උපාංගය සහ ස්ථානය සමඟ ඉල්ලීම යවන්න.')}</li>
                  <li><strong>2.</strong> {L('We reply on WhatsApp to confirm the date and time.', 'දිනය සහ වේලාව තහවුරු කිරීමට අපි WhatsApp හරහා පිළිතුරු දෙමු.')}</li>
                  <li><strong>3.</strong> {L('Diagnosis, then a final price before any work.', 'පරීක්ෂාව, පසුව වැඩ ආරම්භ කිරීමට පෙර අවසාන මිල.')}</li>
                </ol>
              </div>
              <div className="card p-4">
                <h3 className="flex items-center gap-2 text-[15px]"><HandCoins size={15} className="text-emerald-deep" /> {L('Payment & parts', 'ගෙවීම් සහ කොටස්')}</h3>
                <p className="mt-2 text-[12.5px] leading-relaxed text-slate-body">
                  {L(
                    'Service fees cover labour and consumables such as thermal paste. Replacement parts, SSDs, RAM and software licences are quoted separately once the correct part is confirmed.',
                    'සේවා ගාස්තු කම්කරු සහ thermal paste වැනි ද්‍රව්‍ය ආවරණය කරයි. ප්‍රතිස්ථාපන කොටස්, SSD, RAM සහ මෘදුකාංග බලපත්‍ර නිවැරදි කොටස තහවුරු වූ පසු වෙන්ව දක්වා ඇත.',
                  )}
                </p>
              </div>
            </div>
          </div>
        </Section>

        {/* ------------------------------- why us ----------------------------- */}
        <Section id="why-us" className="!py-8">
          <SectionHead
            eyebrow={L('Why choose us', 'අප තෝරන්නේ ඇයි')}
            title={L('Why choose Bishop Technologies?', 'Bishop Technologies තෝරන්නේ ඇයි?')}
            lead={L('Local, transparent and accountable. We would rather explain a limitation than promise something the hardware cannot do.', 'දේශීය, විනිවිදභාවයෙන් යුත් සහ වගකීම ගන්නා සේවාවක්. හාඩ්වෙයර් එකට කළ නොහැකි දෙයක් පොරොන්දු වීමට වඩා අපි සීමාව පැහැදිලි කරමු.')}
          />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {WHY_CHOOSE.map((item) => (
              <div key={item.title} className="card p-4">
                <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-mint text-emerald-deep"><Sparkles size={15} /></span>
                <h3 className="mt-2.5 text-[13.5px] leading-snug">{lang === 'si' ? item.titleSi : item.title}</h3>
                <p className="mt-1 text-[12px] leading-relaxed text-slate-body">{lang === 'si' ? item.bodySi : item.body}</p>
              </div>
            ))}
          </div>
        </Section>

        {/* ------------------------------- policy ----------------------------- */}
        <Section id="policy" className="!pt-8">
          <div className="rounded-[22px] border border-line bg-mist/60 p-5 sm:p-7">
            <div className="flex flex-wrap items-center gap-2">
              <ShieldCheck size={17} className="text-emerald-deep" />
              <h2 className="text-[19px] sm:text-[21px]">{L('Service policy', 'සේවා ප්‍රතිපත්තිය')}</h2>
            </div>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {(lang === 'si' ? POLICY_SI : POLICY).map((item) => (
                <li key={item} className="flex gap-2 text-[12.5px] leading-relaxed text-slate-body">
                  <Check size={13} className="mt-[3px] shrink-0 text-emerald" /> {item}
                </li>
              ))}
            </ul>
            <p className="mt-4 flex items-start gap-2 rounded-xl bg-white px-3 py-2.5 text-[11.5px] leading-relaxed text-muted">
              <Clock3 size={13} className="mt-0.5 shrink-0" />
              {L(
                'No Fix – No Fee applies to the labour fee only, on the fault we quoted for, and excludes parts, diagnosis fees and damage found after the work started. Ask us to explain it before you approve any repair.',
                'අලුත්වැඩියා නැත්නම් ගාස්තු නැත යනුවෙන් අදහස් වන්නේ කම්කරු ගාස්තුව පමණි — අප උපුටා දැක්වූ දෝෂය සඳහා පමණක්; කොටස්, පරීක්ෂණ ගාස්තු සහ වැඩ අතරතුර හමුවන හානි ඇතුළත් නොවේ. අලුත්වැඩියාව අනුමත කිරීමට පෙර අපෙන් විස්තර අසන්න.',
              )}
            </p>
          </div>

          <div className="mt-4 flex flex-col gap-3 rounded-[22px] gradient-ink px-5 py-6 text-white sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <div>
              <h2 className="text-[18px] sm:text-[21px]">{L('Not sure which package you need?', 'ඔබට අවශ්‍ය පැකේජය කුමක්දැයි නොදන්නවාද?')}</h2>
              <p className="mt-1 max-w-[520px] text-[12.5px] leading-relaxed text-white/60">
                {L('Send a message with the device and the problem. We will tell you what it needs — and what it does not.', 'උපාංගය සහ ගැටලුව සමඟ message එකක් යවන්න. අවශ්‍ය දේ — සහ අනවශ්‍ය දේ — අපි කියන්නෙමු.')}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <a href={waLink('Hi Bishop Technologies, I need advice about a computer repair.')} target="_blank" rel="noopener noreferrer" className="btn btn-whatsapp">
                <WhatsAppIcon size={15} /> {L('Free consultation', 'නොමිලේ උපදෙස්')}
              </a>
              <a href={`tel:${site.hotline.number}`} className="btn border border-white/25 bg-white/[0.06] text-white hover:bg-white/[0.12]">
                <MessageSquare size={15} /> {L('Call us', 'අමතන්න')}
              </a>
            </div>
          </div>
        </Section>
      </div>
    </div>
  )
}
