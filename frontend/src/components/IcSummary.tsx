import { useTranslation } from 'react-i18next'
import { parseIc } from '@/lib/ic'

/** Shows what we read from the IC number ("Born 4 Mar 2018 · Boy"), so the parent can see it is right. */
export function IcSummary({ value }: { value: string | undefined }) {
  const { t, i18n } = useTranslation()
  const parsed = parseIc(value)

  if (!parsed) return null

  const date = new Date(`${parsed.dateOfBirth}T00:00:00`).toLocaleDateString(
    i18n.language === 'ms' ? 'ms-MY' : 'en-MY',
    { day: 'numeric', month: 'short', year: 'numeric' },
  )

  return (
    <p className="text-sm text-muted-foreground">
      {t('auth.registerParent.childIcSummary', {
        date,
        sex: t(`auth.registerParent.${parsed.gender}`),
      })}
    </p>
  )
}
