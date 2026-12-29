import { useEffect } from 'react'

type PageSeo = {
  title: string
  description: string
  /** schema.org structured data (LocalBusiness, Service, FAQPage…). */
  jsonLd?: Record<string, unknown> | Record<string, unknown>[]
}

const DEFAULT_DESCRIPTION = 'Bishop Technologies — computer repair, laptop service, PC games and hardware in Padukka, Sri Lanka.'

function setMeta(selector: string, attribute: 'name' | 'property', key: string, content: string) {
  let element = document.head.querySelector<HTMLMetaElement>(selector)
  if (!element) {
    element = document.createElement('meta')
    element.setAttribute(attribute, key)
    document.head.appendChild(element)
  }
  element.setAttribute('content', content)
}

/**
 * Per-route document metadata for the client-rendered pages: title, description,
 * Open Graph copy and schema.org JSON-LD. Everything is removed again on unmount so a
 * later page never inherits the previous page's structured data.
 */
export function usePageSeo({ title, description, jsonLd }: PageSeo) {
  // Serialising keeps the effect dependency stable across renders.
  const jsonLdSource = jsonLd ? JSON.stringify(jsonLd) : ''

  useEffect(() => {
    document.title = title
    setMeta('meta[name="description"]', 'name', 'description', description)
    setMeta('meta[property="og:title"]', 'property', 'og:title', title)
    setMeta('meta[property="og:description"]', 'property', 'og:description', description)

    let script: HTMLScriptElement | null = null
    if (jsonLdSource) {
      script = document.createElement('script')
      script.type = 'application/ld+json'
      script.id = 'bishop-page-jsonld'
      script.textContent = jsonLdSource
      document.head.appendChild(script)
    }
    return () => {
      script?.remove()
      setMeta('meta[name="description"]', 'name', 'description', DEFAULT_DESCRIPTION)
    }
  }, [title, description, jsonLdSource])
}
