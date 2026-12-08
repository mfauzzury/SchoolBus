import { useTranslation } from 'react-i18next'
import { icProblem, parseIc } from '@/lib/ic'

/**
 * Under the IC box: what we read from the number ("Born 4 Mar 2018 · Boy") so the parent can
 * see it is right, or, while they type, what is wrong with it (an impossible date shows as soon
 * as the six date digits are in). Nothing is shown for a number that is still being typed.
 */
export function IcSummary({ value }: { value: string | undefined }) {
  const { t, i18n } = useTranslation()
  const problem = icProblem(value, { partial: true })

  if (problem) {
    return <p className="text-sm text-destructive">{t(`auth.validation.childIc_${problem}`)}</p>
  }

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
