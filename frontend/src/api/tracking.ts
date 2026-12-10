/**
 * Live bus tracking. Only the bus position is tracked (no stop geometry, no ETA).
 */
import { apiClient } from '@/api/client'

export type TrackedTripStatus = 'scheduled' | 'active' | 'completed'
export type TrackedTripDirection = 'pickup' | 'dropoff'

export interface BusLocation {
  lat: number
  lng: number
  heading: number | null
  speed: number | null
  recorded_at: string
}

export interface TrackedStudent {
  id: number
  full_name: string
  boarded_at: string | null
  alighted_at: string | null
  /** The driver marked the child as not coming. */
  absent: boolean
}

export interface TrackedTrip {
  id: number
  direction: TrackedTripDirection
  status: TrackedTripStatus
  started_at: string | null
  ended_at: string | null
  route: { id: number; name: string }
  bus: { id: number; plate_number: string } | null
  driver: { id: number; full_name: string; phone: string } | null
  location: BusLocation | null
  /** Parent endpoint: only the parent's own children. Operator endpoint: the full roster. */
  students: TrackedStudent[]
}

/** Today's trips that carry the signed-in parent's children. */
export async function listParentTrips(): Promise<TrackedTrip[]> {
  const { data } = await apiClient.get<TrackedTrip[]>('/api/parent/trips')
  return data
}

/** All of today's trips, for the operator's Tracker page. */
export async function listOperatorTrips(): Promise<TrackedTrip[]> {
  const { data } = await apiClient.get<TrackedTrip[]>('/api/operator/trips')
  return data
}

export type SignalState = 'live' | 'stale' | 'lost' | 'none'

/** >2 min without a ping is "stale", >5 min is "lost" (driver app likely closed or offline). */
export function signalState(location: BusLocation | null, now = Date.now()): SignalState {
  if (!location) return 'none'
  const ageMs = now - new Date(location.recorded_at).getTime()
  if (ageMs > 5 * 60_000) return 'lost'
  if (ageMs > 2 * 60_000) return 'stale'
  return 'live'
}
