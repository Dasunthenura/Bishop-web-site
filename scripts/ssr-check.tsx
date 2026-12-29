/* Render-smoke test: renders every page in Node with a minimal DOM shim.
   Catches crashes (bad hooks, undefined data) that a type-check cannot. */
const g = globalThis as unknown as Record<string, unknown>

const fakeWindow = {
  location: { pathname: '/', search: '', href: 'http://localhost/' },
  history: { pushState: () => {}, replaceState: () => {} },
  addEventListener: () => {},
  removeEventListener: () => {},
  scrollTo: () => {},
  setTimeout,
  clearTimeout,
  setInterval: () => 0,
  clearInterval: () => {},
  matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
  navigator: { language: 'en' },
}

g.window = fakeWindow
g.document = {
  documentElement: { lang: 'en', style: {} },
  body: { style: {} },
  addEventListener: () => {},
  removeEventListener: () => {},
  visibilityState: 'visible',
}
const mem = new Map<string, string>()
g.localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
}
try { Object.defineProperty(g, 'navigator', { value: { language: 'en' }, configurable: true }) } catch { /* node already provides one */ }
g.IntersectionObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
g.confirm = () => true

async function main() {
  const { renderToString } = await import('react-dom/server')
  const React = await import('react')
  const { AppProvider } = await import('../src/lib/store')

  const home = (await import('../src/pages/home')).default
  const track = (await import('../src/pages/track')).default
  const store = (await import('../src/pages/store')).default
  const repair = (await import('../src/pages/repair')).default
  const services = (await import('../src/pages/services')).default
  const software = (await import('../src/pages/software')).default
  const contact = (await import('../src/pages/contact')).default
  const admin = (await import('../src/pages/admin')).default
  const legal = (await import('../src/pages/legal')).default

  const pages: [string, React.ReactElement][] = [
    ['home', React.createElement(home)],
    ['track (no ref)', React.createElement(track, {})],
    ['track (BT-1042)', React.createElement(track, { initialRef: 'BT-1042' })],
    ['store', React.createElement(store)],
    ['repair', React.createElement(repair)],
    ['services', React.createElement(services)],
    ['software', React.createElement(software)],
    ['contact', React.createElement(contact)],
    ['admin', React.createElement(admin)],
    ['privacy', React.createElement(legal, { kind: 'privacy' })],
    ['terms', React.createElement(legal, { kind: 'terms' })],
  ]

  let failures = 0
  for (const [name, element] of pages) {
    try {
      const html = renderToString(React.createElement(AppProvider, null, element))
      const hasSinhala = /[^\x00-\x7F]/.test(html)
      console.log(`${name.padEnd(16)} OK   ${String(html.length).padStart(6)} chars${hasSinhala ? ' (unicode ok)' : ''}`)
    } catch (error) {
      failures++
      console.log(`${name.padEnd(16)} FAIL ${(error as Error).message.slice(0, 400)}`)
    }
  }
  console.log(failures === 0 ? '\nAll pages rendered.' : `\n${failures} page(s) failed.`)
  process.exitCode = failures === 0 ? 0 : 1
}

void main()
