import { useEffect } from 'react'
import { ActivityIndicator, Alert, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useMe, useLogout } from '../../../src/hooks/useAuth'
import { useStartTrip, useTodayTrips } from '../../../src/hooks/useTrips'
import type { Trip } from '../../../src/api/trips'
import { startTracking, stopTracking, trackedTripId } from '../../../src/lib/tripTracking'
import { BigButton, BrandHeader, cardStyle, RoundButton } from '../../../src/components/driver'
import { Badge, EmptyState, type BadgeTone } from '../../../src/components/ui'
import { formatTime } from '../../../src/lib/format'
import { colors } from '../../../src/theme'

const DIRECTION: Record<Trip['direction'], { label: string; icon: 'sunny' | 'home' }> = {
  pickup: { label: 'Morning pickup', icon: 'sunny' },
  dropoff: { label: 'Afternoon drop-off', icon: 'home' },
}

const STATUS: Record<Trip['status'], { label: string; tone: BadgeTone }> = {
  scheduled: { label: 'Not started', tone: 'neutral' },
  active: { label: 'On the way', tone: 'success' },
  completed: { label: 'Finished', tone: 'info' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
}

function TripCard({ trip }: { trip: Trip }) {
  const startTrip = useStartTrip()
  const { label, icon } = DIRECTION[trip.direction]
  const status = STATUS[trip.status]
  const open = () => router.push(`/driver/trip/${trip.id}`)

  const start = () =>
    startTrip.mutate(trip.id, {
      onSuccess: open,
      onError: () => Alert.alert('Trip not started', 'Check your internet and try again.'),
    })

  return (
    <View style={[styles.card, trip.status === 'active' && styles.cardActive]}>
      <View style={styles.cardTop}>
        <View style={styles.tripIcon}>
          <Ionicons name={icon} size={24} color={colors.text} />
        </View>
        <View style={styles.cardText}>
          <Text style={styles.direction}>{label}</Text>
          <Text style={styles.route}>{trip.route.name}</Text>
        </View>
      </View>

      {/* On its own line, so a long trip name is never broken to make room for it. */}
      <Badge label={status.label} tone={status.tone} />

      {trip.status === 'scheduled' && (
        <BigButton label="Start trip" icon="play" onPress={start} busy={startTrip.isPending} />
      )}
      {trip.status === 'active' && <BigButton label="Continue trip" icon="navigate" kind="green" onPress={open} />}
      {trip.status === 'completed' && (
        <BigButton
          label={trip.ended_at ? `Ended ${formatTime(trip.ended_at)} · View` : 'View trip'}
          icon="checkmark-circle"
          kind="plain"
          onPress={open}
        />
      )}
    </View>
  )
}

function greeting(): string {
  const hour = new Date().getHours()
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
}

export default function TodayScreen() {
  const insets = useSafeAreaInsets()
  const { data: me } = useMe()
  const { data: trips, isLoading, isError, refetch, isRefetching } = useTodayTrips()
  const logout = useLogout()

  // Keep location sharing in step with the trips: pick it back up if the app was
  // closed mid-trip, and stop it if no trip is running any more.
  const activeTripId = trips?.find((trip) => trip.status === 'active')?.id
  useEffect(() => {
    if (!trips) return
    void (async () => {
      if (activeTripId === undefined) await stopTracking()
      else if ((await trackedTripId()) !== activeTripId) await startTracking(activeTripId)
    })()
  }, [trips, activeTripId])

  const confirmLogout = () =>
    Alert.alert('Log out?', 'You will need your PIN to sign in again.', [
      { text: 'Stay', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: () => logout.mutate() },
    ])

  // The trip being driven first, whatever time of day it is.
  const sorted = trips && [...trips].sort((a, b) => Number(b.status === 'active') - Number(a.status === 'active'))

  return (
    <View style={styles.screen}>
      <BrandHeader>
        <View style={styles.headerRow}>
          <View style={styles.headerText}>
            <Text style={styles.greeting}>{greeting()},</Text>
            <Text style={styles.name}>{me?.user.name ?? '…'}</Text>
            <Text style={styles.company}>{me?.tenant?.company_name}</Text>
          </View>
          <RoundButton icon="log-out-outline" label="Log out" onPress={confirmLogout} />
        </View>
      </BrandHeader>

      {isLoading ? (
        <ActivityIndicator style={styles.loading} size="large" color={colors.text} />
      ) : isError && !trips ? (
        <View style={styles.list}>
          <EmptyState icon="cloud-offline-outline" title="Could not load your trips" body="Check your internet." />
          <BigButton label="Try again" icon="refresh" onPress={() => void refetch()} />
        </View>
      ) : (
        <FlatList
          data={sorted}
          keyExtractor={(trip) => String(trip.id)}
          renderItem={({ item }) => <TripCard trip={item} />}
          contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 24 }]}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
          ListHeaderComponent={
            <Text style={styles.date}>
              {new Date().toLocaleDateString('en-MY', { weekday: 'long', day: 'numeric', month: 'long' })}
            </Text>
          }
          ListEmptyComponent={
            <EmptyState icon="bus-outline" title="No trips today" body="Ask your office to give you a route." />
          }
        />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  headerText: { flex: 1 },
  greeting: { fontSize: 15, color: '#3f3f46' },
  name: { fontSize: 26, fontWeight: '800', color: colors.text },
  company: { fontSize: 14, color: '#3f3f46' },
  loading: { marginTop: 48 },
  list: { padding: 20, gap: 14 },
  date: { fontSize: 15, fontWeight: '700', color: colors.muted },
  card: { ...cardStyle, gap: 16 },
  cardActive: { borderColor: colors.success, borderWidth: 2 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tripIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardText: { flex: 1, gap: 2 },
  direction: { fontSize: 18, fontWeight: '800', color: colors.text },
  route: { fontSize: 14, color: colors.muted },
})
