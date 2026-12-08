import { useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { PUBLIC_PAGES } from '@/lib/seo'
import { localePath, splitLocalePath } from '@/lib/locale'
import { cn } from '@/lib/utils'

const LANGUAGES = [
  { code: 'en', label: 'EN' },
  { code: 'ms', label: 'BM' },
] as const

export function LanguageSwitcher() {
  const { i18n } = useTranslation()
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const current = LANGUAGES.some((l) => l.code === i18n.language) ? i18n.language : 'en'

  return (
    <div
      role="group"
      aria-label="Language"
      className="inline-flex h-6 items-stretch rounded-full border p-0.5 text-xs"
    >
      {LANGUAGES.map((lng) => (
        <button
          key={lng.code}
          type="button"
          aria-pressed={current === lng.code}
          onClick={() => {
            // On a public page the address carries the language: go to the same page in the other one.
            const { lang, base } = splitLocalePath(pathname)
            if (base in PUBLIC_PAGES) {
              if (lang !== lng.code) navigate(localePath(base, lng.code) + search, { state: { lang: lng.code } })
              else void i18n.changeLanguage(lng.code)
              return
            }
            void i18n.changeLanguage(lng.code)
          }}
          className={cn(
            'inline-flex items-center rounded-full px-2 font-medium transition-colors',
            current === lng.code
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {lng.label}
        </button>
      ))}
    </div>
  )
}
