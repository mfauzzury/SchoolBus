import { useCallback, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { driver, type Driver, type DriveStep } from 'driver.js'
import 'driver.js/dist/driver.css'
import './tour.css'
import { markSeen } from '@/lib/onboarding'

/**
 * The stops of the tour, in order. `target` is a `data-tour` name; a stop whose
 * target is not on screen is left out. That is how phones, where the menu is
 * tucked away, get one "menu" stop in place of the three menu groups.
 */
const STOPS: { key: string; target?: string }[] = [
  { key: 'welcome' },
  { key: 'checklist', target: 'getting-started' },
  { key: 'fleet', target: 'nav-fleet' },
  { key: 'people', target: 'nav-people' },
  { key: 'money', target: 'nav-money' },
  { key: 'menu', target: 'menu-button' },
  { key: 'share', target: 'share' },
  { key: 'replay', target: 'replay-tour' },
]

function onScreen(name: string): HTMLElement | undefined {
  return Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)).find(
    (element) => element.getClientRects().length > 0,
  )
}

/** The guided tour of the operator's dashboard. Returns the function that starts it. */
export function useOperatorTour({ autoStart, seenKey }: { autoStart: boolean; seenKey: string }) {
  const { t } = useTranslation()
  const tour = useRef<Driver | null>(null)

  const start = useCallback(() => {
    if (tour.current?.isActive()) return

    const steps = STOPS.flatMap<DriveStep>(({ key, target }) => {
      const element = target ? onScreen(target) : undefined
      if (target && !element) return []
      return [
        {
          element,
          popover: {
            title: t(`operator.dashboard.tour.${key}Title`),
            description: t(`operator.dashboard.tour.${key}Body`),
          },
        },
      ]
    })

    tour.current = driver({
      steps,
      showProgress: true,
      progressText: '{{current}} / {{total}}',
      nextBtnText: t('operator.dashboard.tour.next'),
      prevBtnText: t('operator.dashboard.tour.back'),
      doneBtnText: t('operator.dashboard.tour.done'),
      closeBtnLabel: t('operator.dashboard.tour.close'),
      popoverClass: 'app-tour',
      // A stray tap outside must not end the tour, and a tap on the lit-up part must not leave the page.
      overlayClickBehavior: 'none',
      disableActiveInteraction: true,
      // Only the user closing or finishing it counts as "seen", not leaving the page.
      onDestroyStarted: (_element, _step, { driver: running }) => {
        markSeen(seenKey)
        running.destroy()
      },
    })
    tour.current.drive()
  }, [t, seenKey])

  // A short wait lets the page settle before anything is measured.
  useEffect(() => {
    if (!autoStart) return
    const timer = setTimeout(start, 500)
    return () => clearTimeout(timer)
  }, [autoStart, start])

  useEffect(() => () => tour.current?.destroy(), [])

  return start
}
