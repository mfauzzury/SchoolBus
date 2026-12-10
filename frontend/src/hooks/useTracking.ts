import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { listOperatorTrips, listParentTrips } from '@/api/tracking'

const TICK_MS = 2000

/** Re-renders every TICK_MS so "updated Xs ago" labels and simulated buses advance. */
export function useNow(intervalMs = TICK_MS): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}

/** Asked again as often as the driver app reports its position. */
export function useParentTrips() {
  return useQuery({ queryKey: ['parent-trips'], queryFn: listParentTrips, refetchInterval: 10_000 })
}

export function useOperatorTrips() {
  return useQuery({ queryKey: ['operator-trips'], queryFn: listOperatorTrips, refetchInterval: 10_000 })
}

/** Clock times and "Xs / X min ago" labels in the active UI language. */
export function useTimeFormat() {
  const { t, i18n } = useTranslation()
  const locale = i18n.language === 'ms' ? 'ms-MY' : 'en-MY'
  return {
    time: (iso: string) => new Date(iso).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' }),
    ago: (iso: string, now: number) => {
      const seconds = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000))
      return seconds < 60
        ? t('tracking.ago.seconds', { count: seconds })
        : t('tracking.ago.minutes', { count: Math.floor(seconds / 60) })
    },
  }
}
