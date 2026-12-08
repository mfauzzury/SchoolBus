import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useBrand } from '@/hooks/useBrand'
import { FAQ_KEYS, PUBLIC_PAGES, SITE_URL } from '@/lib/seo'
import { localePath, splitLocalePath } from '@/lib/locale'

function setMeta(attribute: 'name' | 'property', key: string, content: string) {
  let tag = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`)
  if (!tag) {
    tag = document.createElement('meta')
    tag.setAttribute(attribute, key)
    document.head.appendChild(tag)
  }
  tag.setAttribute('content', content)
}

function setCanonical(href: string | null) {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
  if (!href) {
    link?.remove()
    return
  }
  if (!link) {
    link = document.createElement('link')
    link.rel = 'canonical'
    document.head.appendChild(link)
  }
  link.href = href
}

/** The links that tell search engines which address is the same page in another language. */
function setAlternates(links: { hreflang: string; href: string }[]) {
  document.head.querySelectorAll('link[data-alt]').forEach((node) => node.remove())
  for (const { hreflang, href } of links) {
    const link = document.createElement('link')
    link.rel = 'alternate'
    link.setAttribute('hreflang', hreflang)
    link.href = href
    link.setAttribute('data-alt', '')
    document.head.appendChild(link)
  }
}

function setJsonLd(data: object | null) {
  const id = 'route-jsonld'
  let script = document.getElementById(id)
  if (!data) {
    script?.remove()
    return
  }
  if (!script) {
    script = document.createElement('script')
    script.id = id
    script.setAttribute('type', 'application/ld+json')
    document.head.appendChild(script)
  }
  script.textContent = JSON.stringify(data)
}

/**
 * Keeps what search engines and link previews read (title, description, canonical address,
 * language, "may this page be listed", and structured data) in step with the page being shown.
 * Mounted once, inside the router.
 */
export function RouteSeo() {
  const { pathname } = useLocation()
  const { i18n } = useTranslation()
  const brand = useBrand()

  useEffect(() => {
    const { lang: urlLang, base } = splitLocalePath(pathname)
    const key = PUBLIC_PAGES[base]
    // A public page is in the language of its address; any other page follows the visitor's choice.
    const lang = key ? urlLang : i18n.language?.startsWith('ms') ? 'ms' : 'en'
    document.documentElement.lang = lang

    if (!key) {
      // Private or personal pages: a plain title, and kept out of search results.
      document.title = brand.name
      setMeta('name', 'robots', 'noindex, nofollow')
      setCanonical(null)
      setAlternates([])
      setJsonLd(null)
      return
    }

    const path = base
    // Fixed to the page's language, so the text is right even a moment before the visitor's language catches up.
    const tr = i18n.getFixedT(lang)
    const title = tr(`seo.${key}.title`, { brand: brand.name })
    const description = tr(`seo.${key}.description`, { brand: brand.name })
    const url = `${SITE_URL}${localePath(path, lang)}`
    setAlternates([
      { hreflang: 'en', href: `${SITE_URL}${path}` },
      { hreflang: 'ms', href: `${SITE_URL}${localePath(path, 'ms')}` },
      { hreflang: 'x-default', href: `${SITE_URL}${path}` },
    ])

    document.title = title
    setMeta('name', 'description', description)
    setMeta('name', 'robots', 'index, follow')
    setCanonical(url)
    setMeta('property', 'og:title', title)
    setMeta('property', 'og:description', description)
    setMeta('property', 'og:url', url)
    setMeta('property', 'og:site_name', brand.name)
    setMeta('property', 'og:locale', lang === 'ms' ? 'ms_MY' : 'en_MY')
    setMeta('name', 'twitter:title', title)
    setMeta('name', 'twitter:description', description)

    const graph: object[] = []
    if (path === '/operators') {
      graph.push({
        '@type': 'SoftwareApplication',
        name: brand.name,
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web',
        description,
        url,
        inLanguage: lang,
        audience: { '@type': 'BusinessAudience', name: 'School bus operators in Malaysia' },
      })
    }
    const faq = FAQ_KEYS[path]
    if (faq) {
      graph.push({
        '@type': 'FAQPage',
        mainEntity: faq.keys.map((faqKey) => ({
          '@type': 'Question',
          name: tr(`${faq.prefix}.${faqKey}.question`),
          acceptedAnswer: { '@type': 'Answer', text: tr(`${faq.prefix}.${faqKey}.answer`) },
        })),
      })
    }
    setJsonLd(graph.length ? { '@context': 'https://schema.org', '@graph': graph } : null)
  }, [pathname, i18n.language, brand.name]) // eslint-disable-line react-hooks/exhaustive-deps

  return null
}
