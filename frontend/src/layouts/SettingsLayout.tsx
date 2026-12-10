import { Outlet, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { PageHeader } from '@/components/PageHeader'

/** Company settings. The menu picks the section; this just titles it. */
export function SettingsLayout() {
  const { t } = useTranslation()
  const { pathname } = useLocation()

  const [title, description] = pathname.endsWith('/billing')
    ? [t('nav.settingsBilling'), t('pageHelp.settingsBilling')]
    : pathname.endsWith('/terms')
      ? [t('nav.settingsTerms'), t('operator.terms.description')]
      : [t('nav.settingsGeneral'), t('pageHelp.settingsGeneral')]

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={title} description={description} />

      <Outlet />
    </div>
  )
}
