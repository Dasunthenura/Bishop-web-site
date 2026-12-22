import { Package, Star } from 'lucide-react'
import { useApp } from '../lib/store'
import { cardPrice, stockState } from '../lib/format'
import type { Product } from '../lib/types'
import { WhatsAppIcon, waLink } from './brand'

/** Deterministic gradient stand-in so the grid looks intentional without product photos. */
const swatchFor = (seed: string) => {
  const palettes = [
    ['#102a24', '#1b5e4b'],
    ['#16221f', '#2f6f5c'],
    ['#0f2b2a', '#127a63'],
    ['#1a2622', '#3a7d66'],
    ['#12251f', '#0d6b4b'],
    ['#1d2b28', '#55a98a'],
  ]
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) % 997
  return palettes[h % palettes.length]
}

export function StockBadge({ product, compact = false }: { product: Product; compact?: boolean }) {
  const { t, lang } = useApp()
  const state = stockState(product)
  const base = compact ? 'pill text-[9.5px] px-2 py-[3px]' : 'pill'
  if (state === 'check')
    return <span className={`${base} bg-mist text-slate-body`}>{lang === 'si' ? 'විමසන්න' : 'Check availability'}</span>
  if (state === 'out')
    return <span className={`${base} bg-[#fdeceb] text-[#a63a2f]`}>{t('store.outStock')}</span>
  if (state === 'low')
    return <span className={`${base} bg-mint text-emerald-deep`}>{t('store.inStock')}</span>
  return (
    <span className={`${base} bg-mint text-emerald-deep`}>
      <span className="h-1.5 w-1.5 rounded-full bg-emerald-bright" />
      {t('store.inStock')}
    </span>
  )
}

export function ProductThumb({ product, className = '' }: { product: Product; className?: string }) {
  const { t } = useApp()
  const [from, to] = swatchFor(product.sku || product.name)
  if (product.image_url) {
    return (
      <div className={`overflow-hidden bg-white ${className}`}>
        <img
          src={product.image_url}
          alt={product.imageAlt || product.name}
          loading="lazy"
          className="h-full w-full object-contain p-3 transition-transform duration-500 group-hover:scale-[1.04]"
        />
      </div>
    )
  }
  return (
    <div
      className={`relative grid place-items-center overflow-hidden ${className}`}
      style={{ background: `linear-gradient(140deg, ${from}, ${to})` }}
      aria-hidden="true"
    >
      <div className="absolute inset-0 circuit-light opacity-20" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_18%,rgba(255,255,255,.16),transparent_60%)]" />
      <span className="relative flex flex-col items-center gap-2 text-white/75">
        <Package size={28} strokeWidth={1.4} />
        <small className="text-[10px] tracking-normal">{t('store.photoUnavailable')}</small>
      </span>
    </div>
  )
}

export function orderLink(
  product: Product,
  lang: 'en' | 'si',
  t: (key: never, vars?: Record<string, string | number>) => string,
) {
  const tr = t as unknown as (key: string, vars?: Record<string, string | number>) => string
  const inStock = stockState(product) === 'in' || stockState(product) === 'low'
  const availabilityUnknown = stockState(product) === 'check'
  const contactPrice = product.priceStatus === 'on_request' || product.priceLKR === null
  const price = product.priceLKR ?? product.price
  const priceText = contactPrice ? 'Contact for Price' : `LKR ${new Intl.NumberFormat('en-LK').format(price)}`
  const availabilityText = availabilityUnknown ? 'Check Availability' : inStock ? 'In Stock' : 'Out of Stock'
  const message = `Hi Bishop Technologies, please confirm this item: ${product.name}. Listed price: ${priceText}. Availability: ${availabilityText}. Reference: ${product.sku}.`
  void lang
  void tr
  return { href: waLink(message), inStock, availabilityUnknown }
}

export function ProductCard({ product }: { product: Product }) {
  const { t, lang } = useApp()
  const L = (en: string, si: string) => lang === 'si' ? si : en
  const { href, inStock, availabilityUnknown } = orderLink(product, lang, t as never)
  const name = lang === 'si' ? product.name_si || product.name : product.name
  const contactPrice = product.priceStatus === 'on_request' || product.priceLKR === null
  const displayPrice = product.priceLKR ?? product.price

  return (
    <article className="card card-hover group flex h-full flex-col overflow-hidden">
      <div className="relative overflow-hidden">
        <ProductThumb product={product} className="aspect-[5/4] w-full" />
        <div className="absolute left-2 top-2">
          <StockBadge product={product} compact />
        </div>
        {product.featured && (
          <span className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-white/95 text-[#b07d1a] shadow-sm">
            <Star size={11} fill="currentColor" />
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col p-3">
        <p className="text-[9px] uppercase tracking-[0.12em] text-muted" style={{ fontWeight: 650 }}>
          {product.brand ? `${product.brand} · ${product.category}` : product.category}
        </p>
        <h3 className="mt-1 line-clamp-2 text-[16px] leading-[1.35] text-ink sm:min-h-[34px] sm:text-[12.5px]" style={{ fontWeight: 610 }}>
          {name}
        </h3>
        <div className="mt-auto flex items-end justify-between gap-1.5 pt-2.5">
          <div>
            <p className="whitespace-nowrap font-tabular text-[15px] leading-none text-ink" style={{ fontWeight: 700 }}>
              {contactPrice ? <span className="text-[12px]">{L('Contact for price', 'මිල විමසන්න')}</span> : <><span className="text-[10px] text-muted">LKR </span>{cardPrice(displayPrice)}</>}
            </p>
            {product.priceStatus === 'draft' && <p className="mt-1 text-[9px] font-semibold text-amber-700">{L('Estimated price · confirm before ordering', 'ඇස්තමේන්තු මිලකි · ඇණවුමට පෙර තහවුරු කරන්න')}</p>}
          </div>
          <p className="pb-0.5 font-tabular text-[8.5px] leading-none text-muted/70">{product.sku}</p>
        </div>
        <details className="mt-2 rounded-lg border border-line px-2.5 py-2 text-[11px] text-slate-body">
          <summary className="cursor-pointer font-semibold text-emerald-deep">{L('View details', 'විස්තර')}</summary>
          <div className="mt-2 space-y-1.5">
            <p>{t('store.category')}: {product.category}</p>
            {product.detail && <p className="whitespace-pre-line">{product.detail}</p>}
            {product.image_urls && product.image_urls.length > 1 && <div className="flex gap-2 overflow-x-auto">{product.image_urls.map((src,index)=><img key={src} src={src} alt={`${product.name} photo ${index+1}`} loading="lazy" className="h-16 w-20 rounded border object-contain" />)}</div>}
            {product.warranty && <p>{L('Warranty', 'වගකීම')}: {product.warranty}</p>}
            {product.image_url && <a href={product.image_url} target="_blank" rel="noopener noreferrer" className="font-semibold underline">{L('View photo', 'ඡායාරූපය බලන්න')}</a>}
          </div>
        </details>
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className={`mt-2.5 flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg py-2 text-[12.5px] transition-all duration-300 ${
            inStock
              ? 'bg-mint text-emerald-deep hover:bg-[#d8f0e6] active:scale-[0.98]'
              : 'bg-mist text-slate-body hover:bg-mist-deep active:scale-[0.98]'
          }`}
          style={{ fontWeight: 640 }}
        >
          <WhatsAppIcon size={12} className="shrink-0" />
          <span className="text-center leading-tight">{availabilityUnknown ? L('Check availability', 'ලබාගත හැකිදැයි විමසන්න') : !inStock ? t('store.notify') : contactPrice ? L('Ask on WhatsApp', 'WhatsApp හරහා විමසන්න') : t('store.order')}</span>
        </a>
      </div>
    </article>
  )
}
