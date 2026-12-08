import { useTranslation } from 'react-i18next'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { TermsSections } from '@/components/TermsSections'
import { useMyTermsAcceptance } from '@/hooks/useTerms'
import { formatDay } from '@/lib/utils'

/** The agreement the parent accepted when they signed up, kept so they can read it again. */
export function AgreementCard() {
  const { t, i18n } = useTranslation()
  const { data } = useMyTermsAcceptance()

  if (!data) return null

  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle className="text-base">{data.terms.title}</CardTitle>
        <p className="text-sm text-muted-foreground">
          {t('parent.agreement.accepted', {
            version: data.terms.version,
            date: formatDay(data.accepted_at, i18n.language),
          })}
        </p>
      </CardHeader>
      <CardContent>
        <TermsSections title={data.terms.title} sections={data.terms.sections} />
      </CardContent>
    </Card>
  )
}
