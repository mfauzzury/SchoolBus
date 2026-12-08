import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { PUBLIC_PAGES } from '@/lib/seo'
import { localePath, splitLocalePath } from '@/lib/locale'

/**
 * On public pages the address decides the language (/ms/... is Malay, the rest English), so
 * each language has its own address for search engines. A visitor whose saved or browser
 * language is Malay and who opens an English address is sent to the Malay one, unless they
 * just chose English with the language switch. Crawlers have no saved language and stay put.
 * Mounted once, inside the router.
 */
export function LocaleByUrl() {
  const { pathname, search, state } = useLocation()
  const navigate = useNavigate()
  const { i18n } = useTranslation()

  useEffect(() => {
    const { lang, base } = splitLocalePath(pathname)
    if (!(base in PUBLIC_PAGES)) return
    const current = i18n.language ?? 'en'

    if (lang === 'ms') {
      if (!current.startsWith('ms')) void i18n.changeLanguage('ms')
      return
    }
    if ((state as { lang?: string } | null)?.lang === 'en') {
      if (current.startsWith('ms')) void i18n.changeLanguage('en')
      return
    }
    if (current.startsWith('ms')) navigate(localePath(base, 'ms') + search, { replace: true })
  }, [pathname]) // eslint-disable-line react-hooks/exhaustive-deps

  return null
}
