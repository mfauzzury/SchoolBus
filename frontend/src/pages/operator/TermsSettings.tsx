import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useIsOperatorAdmin } from '@/hooks/useAuth'
import { useTermsSettings, useUpdateTermsSettings } from '@/hooks/useTerms'
import type { TermsSection } from '@/api/terms'
import { formatDay } from '@/lib/utils'

const emptySection: TermsSection = { title: '', body: '' }

/** Swap two neighbours; used by the up/down buttons. */
function move<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length) return list
  const next = [...list]
  ;[next[from], next[to]] = [next[to], next[from]]
  return next
}

/**
 * The company's own terms that parents accept when they sign up: a title, sections
 * of plain text, and the tick boxes parents answer. Saving a change publishes a new
 * version; parents who already signed up keep the version they accepted.
 */
export function TermsSettings() {
  const { t, i18n } = useTranslation()
  const isAdmin = useIsOperatorAdmin()
  const { data, isLoading } = useTermsSettings()
  const update = useUpdateTermsSettings()

  const [enabled, setEnabled] = useState(false)
  const [title, setTitle] = useState('')
  const [sections, setSections] = useState<TermsSection[]>([])

  useEffect(() => {
    if (!data) return
    setEnabled(data.enabled)
    setTitle(data.terms?.title ?? '')
    setSections(data.terms?.sections ?? [])
  }, [data])

  const sectionsComplete = sections.every((s) => s.title.trim() && s.body.trim())
  const contentValid = title.trim() !== '' && sections.length > 0 && sectionsComplete
  // Switched off, a draft may be saved half-written; switched on, parents will read it, so it must be complete.
  const valid = enabled ? contentValid : sectionsComplete

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (!valid) return
    update.mutate({
      enabled,
      title: title.trim(),
      sections: sections.map((s) => ({ title: s.title.trim(), body: s.body.trim() })),
    })
  }

  const setSection = (index: number, change: Partial<TermsSection>) =>
    setSections((list) => list.map((s, i) => (i === index ? { ...s, ...change } : s)))

  if (isLoading) return <p className="text-sm text-muted-foreground">{t('common.loading')}</p>

  return (
    <form className="flex max-w-3xl flex-col gap-6" onSubmit={onSubmit}>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('operator.terms.title')}</CardTitle>
          <p className="text-sm text-muted-foreground">{t('operator.terms.description')}</p>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <label className="flex items-center gap-2 text-sm font-medium">
            <Checkbox
              checked={enabled}
              onCheckedChange={(checked) => setEnabled(checked === true)}
              disabled={!isAdmin}
            />
            {t('operator.terms.enable')}
          </label>

          {data?.terms && (
            <p className="text-sm text-muted-foreground">
              {t('operator.terms.currentVersion', {
                version: data.terms.version,
                date: formatDay(data.terms.published_at, i18n.language),
              })}
            </p>
          )}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="terms_title">{t('operator.terms.docTitle')}</Label>
            <Input
              id="terms_title"
              maxLength={200}
              disabled={!isAdmin}
              placeholder={t('operator.terms.docTitlePlaceholder')}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t('operator.terms.sectionsHeading')}</CardTitle>
          <p className="text-sm text-muted-foreground">{t('operator.terms.sectionsHint')}</p>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {sections.map((section, index) => (
            <div key={index} className="flex flex-col gap-3 rounded-lg border p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium">{t('operator.terms.sectionNumber', { number: index + 1 })}</p>
                {isAdmin && (
                  <div className="flex gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t('operator.terms.moveUp')}
                      disabled={index === 0}
                      onClick={() => setSections((list) => move(list, index, index - 1))}
                    >
                      <ArrowUp className="size-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t('operator.terms.moveDown')}
                      disabled={index === sections.length - 1}
                      onClick={() => setSections((list) => move(list, index, index + 1))}
                    >
                      <ArrowDown className="size-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={t('operator.terms.removeSection')}
                      onClick={() => setSections((list) => list.filter((_, i) => i !== index))}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`section_${index}_title`}>{t('operator.terms.sectionTitle')}</Label>
                <Input
                  id={`section_${index}_title`}
                  maxLength={200}
                  disabled={!isAdmin}
                  value={section.title}
                  onChange={(e) => setSection(index, { title: e.target.value })}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`section_${index}_body`}>{t('operator.terms.sectionBody')}</Label>
                <Textarea
                  id={`section_${index}_body`}
                  rows={8}
                  maxLength={10000}
                  disabled={!isAdmin}
                  value={section.body}
                  onChange={(e) => setSection(index, { body: e.target.value })}
                />
              </div>
            </div>
          ))}

          {sections.length === 0 && <p className="text-sm text-muted-foreground">{t('operator.terms.noSections')}</p>}

          {isAdmin && sections.length < 40 && (
            <Button type="button" variant="outline" onClick={() => setSections((list) => [...list, { ...emptySection }])}>
              <Plus className="size-4" />
              {t('operator.terms.addSection')}
            </Button>
          )}
        </CardContent>
      </Card>

      {enabled && !contentValid && <p className="text-sm text-destructive">{t('operator.terms.incomplete')}</p>}
      {update.isError && <p className="text-sm text-destructive">{t('operator.settings.saveError')}</p>}
      {update.isSuccess && <p className="text-sm text-muted-foreground">{t('operator.terms.saved')}</p>}

      {isAdmin && (
        <div className="flex flex-col gap-2">
          <Button type="submit" className="self-start" disabled={!valid || update.isPending}>
            {update.isPending ? t('common.saving') : t('operator.terms.save')}
          </Button>
          <p className="text-xs text-muted-foreground">{t('operator.terms.versionNote')}</p>
        </div>
      )}
    </form>
  )
}
