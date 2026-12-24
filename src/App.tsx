import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { AppProvider, useApp } from './lib/store'
import { warmRoute } from './lib/warm-route'
import { Footer, Header } from './components/layout'
import { BottomNav } from './components/bottom-nav'
import { WhatsAppIcon, waLink } from './components/brand'
import HomePage from './pages/home'
import { supabaseConfigured } from './lib/supabase'

const TrackPage = lazy(() => import('./pages/track'))
const StorePage = lazy(() => import('./pages/store'))
const GamesPage = lazy(() => import('./pages/games').then(module => ({ default: module.GamesPage })))
const RepairPage = lazy(() => import('./pages/repair'))
const ServicesPage = lazy(() => import('./pages/services'))
const SoftwarePage = lazy(() => import('./pages/software'))
const ContactPage = lazy(() => import('./pages/contact'))
const AdminPage = lazy(() => import('./pages/admin'))
const CloudAdminPage = lazy(() => import('./pages/cloud-admin'))
const LegalPage = lazy(() => import('./pages/legal'))

function PageFallback() {
  const { t } = useApp()
  return (
    <div className="grid min-h-[52vh] place-items-center">
      <div className="flex flex-col items-center gap-3">
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-emerald-bright" />
        <span className="text-[12px] text-muted">{t('common.loading')}</span>
      </div>
    </div>
  )
}

function NotFound() {
  const { t, navigate } = useApp()
  return (
    <div className="wrap grid min-h-[62vh] place-items-center py-16">
      <div className="text-center">
        <p className="font-tabular text-[64px] leading-none text-line-strong" style={{ fontWeight: 800 }}>404</p>
        <h1 className="mt-3 text-[28px]">{t('notFound.title')}</h1>
        <p className="mt-2 text-[15px] text-slate-body">{t('notFound.body')}</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={() => navigate('/')} className="btn btn-primary btn-sm">{t('nav.home')}</button>
          <button type="button" onClick={() => navigate('/track')} className="btn btn-ghost btn-sm">{t('nav.track')}</button>
          <button type="button" onClick={() => navigate('/store')} className="btn btn-ghost btn-sm">{t('nav.store')}</button>
        </div>
      </div>
    </div>
  )
}

function Router() {
  const { route, error, refresh, t } = useApp()

  // ---- homepage boot loading screen -------------------------------------
  // The static black overlay (in index.html) shows on the initial homepage
  // load only. It is hidden the moment this app paints and the homepage is
  // ready — the logo animation must never delay access. The homepage mounts
  // at the same moment so its intro starts as the screen fades away.
  const bootRoute = useRef(route).current
  const isHomeBoot = bootRoute.name === 'home' && typeof window !== 'undefined' && typeof document !== 'undefined'
  const [gateOpen, setGateOpen] = useState(() => !isHomeBoot)

  useEffect(() => {
    if (!isHomeBoot) return
    const overlay = document.getElementById('loader-overlay')
    if (!overlay) { setGateOpen(true); return }
    let alive = true
    let timer = 0
    const raf = requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!alive) return
      setGateOpen(true)
      overlay.classList.add('loaded')
      timer = window.setTimeout(() => { try { overlay.remove() } catch { /* already gone */ } }, 520)
    }))
    return () => { alive = false; cancelAnimationFrame(raf); window.clearTimeout(timer) }
  }, [isHomeBoot])

  // Warm the Software chunk after Home is ready (not before) so a
  // Home→Software navigation doesn't wait on a fresh module fetch.
  useEffect(() => {
    if (route.name !== 'home') return
    let cancelled = false
    const run = () => { if (!cancelled) warmRoute('software') }
    const ric = (window as { requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number }).requestIdleCallback
    let id = 0
    if (ric) {
      id = ric(run, { timeout: 1500 })
      return () => { cancelled = true; (window as { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback?.(id) }
    }
    id = window.setTimeout(run, 1200)
    return () => { cancelled = true; window.clearTimeout(id) }
  }, [route.name])

  useEffect(() => {
    const titles: Record<string, string> = {
      home: 'Bishop Technologies · PC Repairs, Hardware & Custom Software',
      track: 'Live Service Tracker · Bishop Technologies',
      store: 'Hardware store · Bishop Technologies',
      games: 'PC Games · Bishop Technologies Store',
      'game-detail': 'PC Game details · Bishop Technologies Store',
      repair: 'PC & laptop repair · Bishop Technologies',
      services: 'Computer Repair & Service Center Sri Lanka · Bishop Technologies',
      software: 'Software & web studio · Bishop Technologies',
      contact: 'Contact · Bishop Technologies',
      admin: 'Control room · Bishop Technologies',
      privacy: 'Privacy · Bishop Technologies',
      terms: 'Terms · Bishop Technologies',
    }
    document.title = titles[route.name] || 'Bishop Technologies'
  }, [route.name])

  const page = (() => {
    switch (route.name) {
      case 'home':
        // Only mount once the boot screen is peeling away — the homepage
        // intro starts as the black screen fades away.
        return gateOpen ? <HomePage /> : <div className="min-h-[70vh]" aria-hidden="true" />
      case 'track':
        return <TrackPage initialRef={route.ref} />
      case 'store':
        return <StorePage />
      case 'games':
        return <GamesPage />
      case 'game-detail':
        return <GamesPage slug={route.slug} />
      case 'repair':
        return <RepairPage />
      case 'services':
        return <ServicesPage />
      case 'software':
        return <SoftwarePage />
      case 'contact':
        return <ContactPage />
      case 'admin':
        return import.meta.env.PROD || supabaseConfigured ? <CloudAdminPage /> : <AdminPage />
      case 'privacy':
      case 'terms':
        return <LegalPage kind={route.name} />
      default:
        return <NotFound />
    }
  })()

  return (
    <>
      {error && <div role="status" className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-center text-sm text-amber-950">{t('app.loadError')}<button type="button" className="ml-3 font-semibold underline" onClick={() => void refresh()}>{t('games.retry')}</button></div>}
      <Suspense fallback={<PageFallback />}>
        <main key={route.name} className="page-enter pb-[calc(62px+env(safe-area-inset-bottom))] md:pb-0">{page}</main>
      </Suspense>
    </>
  )
}

function FloatingWhatsApp() {
  const { t, route } = useApp()
  if (route.name === 'admin') return null
  return (
    <a
      href={waLink(t('cta.message'))}
      target="_blank"
      rel="noopener noreferrer"
      className="fixed bottom-6 right-6 z-40 hidden place-items-center rounded-full bg-[#128c4a] text-white shadow-[0_16px_32px_-12px_rgba(18,140,74,.85)] transition-transform duration-300 hover:scale-105 active:scale-95 md:grid"
      style={{ width: 52, height: 52 }}
      aria-label={t('common.whatsapp')}
    >
      <span className="absolute inset-0 animate-ping rounded-full bg-[#128c4a]/25" aria-hidden="true" />
      <WhatsAppIcon size={24} />
    </a>
  )
}

export default function App() {
  return (
    <AppProvider>
      <div className="flex min-h-dvh flex-col bg-white">
        <Header />
        <Router />
        <Footer className="pb-[calc(62px+env(safe-area-inset-bottom))] md:pb-0" />
        <FloatingWhatsApp />
        <BottomNav />
      </div>
    </AppProvider>
  )
}
