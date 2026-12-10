import { Link } from 'react-router-dom'
import { Circle, CircleCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'

export interface SetupStep {
  /** Translation key under operator.dashboard.start */
  key: 'details' | 'bus' | 'driver' | 'route' | 'share'
  done: boolean
  /** The page where the step is done; without it the button runs `onAction`. */
  to?: string
  onAction?: () => void
}

/** The first-time checklist. Steps tick themselves from what the operator has already added. */
export function GettingStarted({ steps, onHide }: { steps: SetupStep[]; onHide: () => void }) {
  const { t } = useTranslation()
  const doneCount = steps.filter((step) => step.done).length
  const next = steps.find((step) => !step.done)

  return (
    <Card data-tour="getting-started" className="max-w-2xl">
      <CardHeader className="flex flex-row flex-wrap items-baseline justify-between gap-2">
        <CardTitle className="text-base">{t('operator.dashboard.start.title')}</CardTitle>
        <span className="text-sm text-muted-foreground">
          {t('operator.dashboard.start.progress', { done: doneCount, total: steps.length })}
        </span>
      </CardHeader>
      <CardContent className="flex flex-col gap-1">
        <ul className="flex flex-col divide-y">
          {steps.map((step) => {
            const label = t(`operator.dashboard.start.${step.key}Action`)
            const style = cn(buttonVariants({ size: 'sm', variant: step === next ? 'default' : 'outline' }))

            return (
              <li key={step.key} data-done={step.done} className="flex items-center gap-3 py-2.5">
                {step.done ? (
                  <CircleCheck className="size-5 shrink-0 text-green-600 dark:text-green-400" aria-hidden />
                ) : (
                  <Circle className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                )}
                <span className={cn('min-w-0 flex-1 text-sm', step.done && 'text-muted-foreground line-through')}>
                  {t(`operator.dashboard.start.${step.key}`)}
                  {step.done && <span className="sr-only"> ({t('operator.dashboard.start.done')})</span>}
                </span>
                {!step.done &&
                  (step.to ? (
                    <Link to={step.to} className={style}>
                      {label}
                    </Link>
                  ) : (
                    <button type="button" className={style} onClick={step.onAction}>
                      {label}
                    </button>
                  ))}
              </li>
            )
          })}
        </ul>
        <Button type="button" variant="ghost" size="sm" className="self-end" onClick={onHide}>
          {t('operator.dashboard.start.hide')}
        </Button>
      </CardContent>
    </Card>
  )
}
