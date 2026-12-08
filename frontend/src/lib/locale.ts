import { useTranslation } from 'react-i18next'
import { PUBLIC_PAGES } from '@/lib/seo'

/** Malay public pages live under /ms (for example /ms/operators); English ones have no prefix. */
export const MS_PREFIX = '/ms'

export type SiteLanguage = 'en' | 'ms'

/** Which language the address asks for, and the same page without the language prefix. */
export function splitLocalePath(pathname: string): { lang: SiteLanguage; base: string } {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  if (path === MS_PREFIX) return { lang: 'ms', base: '/' }
  if (path.startsWith(`${MS_PREFIX}/`)) return { lang: 'ms', base: path.slice(MS_PREFIX.length) }
  return { lang: 'en', base: path || '/' }
}

/** The address of a public page in a language. Pages that are not public (logins, the apps) are left as they are. */
export function localePath(to: string, lang: string): string {
  const path = to.split(/[?#]/)[0]
  if (!lang.startsWith('ms') || !(path in PUBLIC_PAGES)) return to
  return `${MS_PREFIX}${path === '/' ? '' : path}${to.slice(path.length)}`
}

/** `localePath` in the language being shown, for links between public pages. */
export function useLocalePath() {
  const { i18n } = useTranslation()
  return (to: string) => localePath(to, i18n.language ?? 'en')
}
