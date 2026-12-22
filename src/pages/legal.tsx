import { ArrowLeft } from 'lucide-react'
import { useApp } from '../lib/store'
import { site } from '../lib/i18n'

export function LegalPage({ kind }: { kind: 'privacy' | 'terms' }) {
  const { t, lang, navigate } = useApp()
  const isPrivacy = kind === 'privacy'

  const en = isPrivacy
    ? [
        {
          h: 'What we collect',
          p: 'When you hand over a device we record your name, phone number, email (if you give it) and the device details, so we can repair it and contact you. For software projects we record your contact details and project information.',
        },
        {
          h: 'What the website shows',
          p: 'Anyone who has your tracking code can see that job: its stage, progress, dates, device model or project name, and our updates to you. Names, phone numbers, email addresses and internal notes are not shown. Public figures, such as how many repairs are open, are totals only.',
        },
        {
          h: 'No customer accounts',
          p: 'You do not need an account. Keep your tracking code private, and share it only with people you want to see your job.',
        },
        {
          h: 'Storage and security',
          p: 'Staff records need a staff sign-in. Tracking codes are stored in scrambled (hashed) form, and repeated lookups of the same code are limited.',
        },
        {
          h: 'Your browser and other services',
          p: 'Your browser remembers your language and game pack on your own device. The map on our contact page is loaded from Google, and messages you send us travel through WhatsApp.',
        },
        {
          h: 'Corrections and removal',
          p: 'Ask us on WhatsApp if you want your details corrected or removed.',
        },
      ]
    : [
        {
          h: 'Repair estimates',
          p: 'Quotes are issued after diagnosis and are valid for 14 days. We do not begin chargeable work until you approve the quote on WhatsApp or in store.',
        },
        {
          h: 'Warranty',
          p: 'Replaced parts carry the warranty printed on your invoice or certificate. Warranty does not cover liquid damage, physical impact or third-party tampering after handover.',
        },
        {
          h: 'Uncollected devices',
          p: 'Devices left more than 60 days after the ready-for-pickup update may be sold to recover storage and labour costs, after we attempt contact twice.',
        },
        {
          h: 'Data on your device',
          p: 'Back up anything important before handing a device over. We take care but cannot guarantee data recovery, and we do not image your files without asking.',
        },
        {
          h: 'Store orders',
          p: 'Prices shown in the store can change. An order is confirmed only when we reply on WhatsApp. Availability is not reserved until confirmed.',
        },
      ]

  const si = isPrivacy
    ? [
        { h: 'අප රැස් කරන දේ', p: 'උපාංගයක් භාරදෙන විට, එය අලුත්වැඩියා කර ඔබ හා සම්බන්ධ වීම සඳහා ඔබේ නම, දුරකථන අංකය, ඊමේල් ලිපිනය (ලබා දුන්නොත්) සහ උපාංග විස්තර සටහන් කරගනිමු. මෘදුකාංග ව්‍යාපෘති සඳහා ඔබේ සම්බන්ධතා විස්තර සහ ව්‍යාපෘති තොරතුරු සටහන් කරගනිමු.' },
        { h: 'වෙබ් අඩවියේ පෙන්වන දේ', p: 'ඔබේ tracking code එක ඇති ඕනෑම කෙනෙකුට එම වැඩෙහි අදියර, ප්‍රගතිය, දින, උපාංග මාදිලිය හෝ ව්‍යාපෘති නම සහ අපගේ යාවත්කාලීන පණිවිඩ බැලිය හැක. නම්, දුරකථන අංක, ඊමේල් ලිපින සහ අභ්‍යන්තර සටහන් නොපෙන්වයි. විවෘත අලුත්වැඩියා ගණන වැනි පොදු සංඛ්‍යා මුළු එකතුවන් පමණි.' },
        { h: 'පාරිභෝගික ගිණුම් නැත', p: 'ගිණුමක් අවශ්‍ය නැත. ඔබේ tracking code එක රහසිගතව තබාගන්න. වැඩේ තත්ත්වය බැලිය යුතු අයට පමණක් එය ලබා දෙන්න.' },
        { h: 'ගබඩා කිරීම සහ ආරක්ෂාව', p: 'කාර්ය මණ්ඩල වාර්තා බැලීමට කාර්ය මණ්ඩල පිවිසුමක් අවශ්‍යයි. Tracking code ගබඩා කරන්නේ කියවිය නොහැකි (hashed) ආකාරයෙනි. එකම code එක නැවත නැවත බැලීම සීමා කර ඇත.' },
        { h: 'ඔබේ බ්‍රවුසරය සහ වෙනත් සේවා', p: 'ඔබේ භාෂාව සහ ක්‍රීඩා පැකේජය ඔබේම උපාංගයේ බ්‍රවුසරයේ මතක තබාගනී. සම්බන්ධ වීමේ පිටුවේ සිතියම Google වෙතින් පූරණය වන අතර, ඔබ අපට යවන පණිවිඩ WhatsApp හරහා යයි.' },
        { h: 'නිවැරදි කිරීම සහ ඉවත් කිරීම', p: 'ඔබේ විස්තර නිවැරදි කිරීමට හෝ ඉවත් කිරීමට අවශ්‍ය නම් WhatsApp හරහා අපට දන්වන්න.' },
      ]
    : [
        { h: 'අලුත්වැඩියා ඇස්තමේන්තු', p: 'මිල ගණන් රෝග විනිශ්චයෙන් පසු නිකුත් වන අතර දින 14ක් වලංගු වේ. ඔබ අනුමත කරන තෙක් ගාස්තු අය කරන වැඩ ආරම්භ නොකෙරේ.' },
        { h: 'වගකීම', p: 'මාරු කළ කොටස් සඳහා ඉන්වොයිසයේ හෝ සහතිකයේ සඳහන් වගකීම බලපායි. දියර හානි, භෞතික බලපෑම් සහ තෙවන පාර්ශවීය වෙනස්කම් ඊට ඇතුළත් නොවේ.' },
        { h: 'නොගෙන යන උපාංග', p: 'ලබාගැනීමට සූදානම් බව දැනුම් දීමෙන් දින 60කට පසුවත් උපාංග නොගන්නේ නම්, දෙපාර්ශවයක් සම්බන්ධ කිරීමෙන් පසු ඒවා විකිණීමට සිදු විය හැක.' },
        { h: 'ඔබේ උපාංගයේ දත්ත', p: 'භාරදීමට පෙර වැදගත් දේ උපස්ථ කරගන්න. අප සැලකිලිමත් වුවත් දත්ත ගොඩනැගීම සහතික නොකෙරේ.' },
        { h: 'වෙළඳසැල් ඇණවුම්', p: 'වෙළඳසැලේ මිල ගණන් වෙනස් විය හැක. WhatsApp පිළිතුරක් ලැබුණු විට පමණක් ඇණවුම තහවුරු වේ.' },
      ]

  const sections = lang === 'si' ? si : en

  return (
    <div className="page-enter">
      <div className="relative overflow-hidden border-b border-line bg-white">
        <div className="pointer-events-none absolute inset-0 circuit circuit-fade opacity-60" aria-hidden="true" />
        <div className="wrap relative pb-8 pt-8 sm:pb-10 sm:pt-12">
          <button type="button" onClick={() => navigate('/')} className="inline-flex items-center gap-1.5 text-[12px] text-muted hover:text-ink">
            <ArrowLeft size={13} />
            {t('legal.backHome')}
          </button>
          <h1 className="mt-3 text-[28px] sm:text-[36px]">{isPrivacy ? t('legal.privacyTitle') : t('legal.termsTitle')}</h1>
          <p className="mt-2 text-[12px] text-muted">
            {site.brand} ·{' '}
            <a href={site.mapUrl} target="_blank" rel="noopener noreferrer" className="hover:text-ink hover:underline">
              {lang === 'si' ? site.addressSi : site.addressEn}
            </a>
          </p>
        </div>
      </div>
      <div className="wrap py-8 sm:py-12">
        <div className="mx-auto max-w-[720px] space-y-5">
          {sections.map((section) => (
            <section key={section.h} className="rounded-[18px] border border-line bg-white p-5">
              <h2 className="text-[18px] sm:text-[15px]">{section.h}</h2>
              <p className="mt-1.5 text-[15px] leading-[1.7] text-slate-body sm:text-[13px]">{section.p}</p>
            </section>
          ))}
          <p className="pt-2 text-[11.5px] text-muted">
            {site.email && <>{site.email} · </>}<a href={`tel:${site.hotline.number}`} className="hover:text-ink hover:underline">{site.hotline.display}</a>
          </p>
        </div>
      </div>
    </div>
  )
}

export default LegalPage
