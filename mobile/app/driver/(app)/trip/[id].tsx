import { useState } from 'react'
import { View, Text, Pressable, ActivityIndicator, StyleSheet, FlatList, Linking, Alert } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { openDirections } from '../../../../src/lib/maps'
import { router, useLocalSearchParams } from 'expo-router'
import { useBoardingRoster, useEndTrip, useTodayTrips } from '../../../../src/hooks/useTrips'
import { useTripTracking, type SharingState } from '../../../../src/hooks/useTripTracking'
import { queueStatus } from '../../../../src/lib/boardingQueue'
import { stopTracking } from '../../../../src/lib/tripTracking'
import type { RosterStudent, StudentStatus, TripDirection } from '../../../../src/api/trips'
import { BigButton, BrandHeader, cardStyle, Notice, RoundButton } from '../../../../src/components/driver'
import { EndTripCheck } from '../../../../src/components/EndTripCheck'
import { StudentPhoto } from '../../../../src/components/StudentPhoto'
import { Badge, EmptyState } from '../../../../src/components/ui'
import { formatTime } from '../../../../src/lib/format'
import { colors } from '../../../../src/theme'

/**
 * The words for each step depend on the trip. The two steps are the same in the
 * data (on the bus, then off it) but a driver thinks about them differently:
 * in the morning a child is picked up and then reaches school; in the
 * afternoon a child gets on at school and is dropped off at home.
 */
const WORDS: Record<
  TripDirection,
  { title: string; first: string; second: string; secondDone: string; firstDone: string }
> = {
  pickup: {
    title: 'Morning pickup',
    first: 'Picked up',
    second: 'At school',
    firstDone: 'on the bus',
    secondDone: 'at school',
  },
  dropoff: {
    title: 'Afternoon drop-off',
    first: 'On the bus',
    second: 'Dropped off',
    firstDone: 'on the bus',
    secondDone: 'dropped off',
  },
}

// Children still to do come first, then those on the bus, then those finished.
const ORDER: Record<StudentStatus, number> = { waiting: 0, boarded: 1, alighted: 2, absent: 2 }

/** "Drop at Bright Kids TC", or "Pick up at Bright Kids TC · 18:00 → Taman Abu". */
function transitLine(student: RosterStudent): string {
  const transit = student.transit!
  if (transit.action === 'drop') return `Drop at ${transit.center_name}`
  const time = transit.leave_center_at ? ` · ${transit.leave_center_at}` : ''
  const to = student.alight_stop?.name ?? 'school'
  return `Pick up at ${transit.center_name}${time} → ${to}`
}

/** A small button for something beside the main job: calling or finding the way. */
function Chip({ icon, label, onPress }: { icon: 'call' | 'navigate'; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
      onPress={onPress}
    >
      <Ionicons name={icon} size={16} color={colors.text} />
      <Text style={styles.chipText}>{label}</Text>
    </Pressable>
  )
}

function StudentCard({
  student,
  direction,
  onSet,
}: {
  student: RosterStudent
  direction: TripDirection
  onSet: (status: StudentStatus) => void
}) {
  const words = WORDS[direction]
  const classLine = [student.class_name, student.teacher_name].filter(Boolean).join(' · ')
  const done = student.status === 'alighted' || student.status === 'absent'
  const { transit } = student
  const hasPin = transit?.latitude != null && transit.longitude != null

  return (
    <View style={[styles.card, done && styles.cardDone]}>
      <View style={styles.cardTop}>
        <StudentPhoto student={student} />
        <View style={styles.studentInfo}>
          <Text style={styles.studentName}>{student.full_name}</Text>
          {!transit && <Text style={styles.detail}>{student.pickup_stop?.name ?? 'No stop given'}</Text>}
          {classLine !== '' && <Text style={styles.detail}>{classLine}</Text>}
        </View>
        {student.status === 'boarded' && <Badge label="On the bus" tone="warning" />}
        {student.status === 'alighted' && <Badge label={words.second} tone="success" />}
        {student.status === 'absent' && <Badge label="Not coming" />}
      </View>

      {transit && (
        <View style={styles.transitBox}>
          <Text style={styles.transitTag}>TRANSIT</Text>
          <Text style={styles.transitText}>{transitLine(student)}</Text>
        </View>
      )}

      {!done && (hasPin || !!student.school_phone || !!student.parent_profile?.phone) && (
        <View style={styles.chips}>
          {!!student.parent_profile?.phone && (
            <Chip
              icon="call"
              label="Call parent"
              onPress={() => void Linking.openURL(`tel:${student.parent_profile!.phone}`)}
            />
          )}
          {!!student.school_phone && (
            <Chip icon="call" label="Call school" onPress={() => void Linking.openURL(`tel:${student.school_phone}`)} />
          )}
          {hasPin && (
            <Chip
              icon="navigate"
              label="Directions"
              onPress={() => openDirections(transit.latitude!, transit.longitude!, transit.center_name)}
            />
          )}
        </View>
      )}

      {student.status === 'waiting' && (
        <View style={styles.actions}>
          <BigButton label="Not coming" kind="plain" onPress={() => onSet('absent')} style={styles.minorAction} />
          <BigButton label={words.first} icon="checkmark" onPress={() => onSet('boarded')} style={styles.mainAction} />
        </View>
      )}
      {student.status === 'boarded' && (
        <View style={styles.actions}>
          <BigButton label="Undo" kind="plain" onPress={() => onSet('waiting')} style={styles.minorAction} />
          <BigButton
            label={words.second}
            icon="checkmark-done"
            kind="yellow"
            onPress={() => onSet('alighted')}
            style={styles.mainAction}
          />
        </View>
      )}
      {done && (
        <Pressable
          accessibilityRole="button"
          hitSlop={10}
          style={styles.undo}
          onPress={() => onSet(student.status === 'absent' ? 'waiting' : 'boarded')}
        >
          <Ionicons name="arrow-undo" size={16} color={colors.muted} />
          <Text style={styles.undoText}>Undo</Text>
        </Pressable>
      )}
    </View>
  )
}

/** "3 of 12 picked up · 2 at school · 1 not coming" */
function summaryLine(students: RosterStudent[], direction: TripDirection): string {
  const words = WORDS[direction]
  const onBus = students.filter((s) => s.status === 'boarded' || s.status === 'alighted').length
  const finished = students.filter((s) => s.status === 'alighted').length
  const absent = students.filter((s) => s.status === 'absent').length

  return [
    `${onBus} of ${students.length} ${words.first.toLowerCase()}`,
    finished > 0 && `${finished} ${words.secondDone}`,
    absent > 0 && `${absent} not coming`,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** Tells the driver, in plain words, whether parents can see the bus. */
function SharingStatus({ state, onRetry }: { state: SharingState; onRetry: () => void }) {
  if (state === 'sharing') return <Notice tone="good" icon="location" text="Parents can see the bus on the map." />
  if (state === 'starting') return <Notice tone="wait" icon="location-outline" text="Turning on location…" />

  return (
    <Notice
      tone="bad"
      icon="warning"
      text={
        state === 'denied'
          ? 'Location is off, so parents cannot see the bus. Please allow location for this app.'
          : 'Could not turn on location. Parents cannot see the bus.'
      }
    >
      <View style={styles.actions}>
        {state === 'denied' && (
          <BigButton label="Settings" kind="redPlain" onPress={() => void Linking.openSettings()} style={styles.mainAction} />
        )}
        <BigButton label="Try again" kind="red" onPress={onRetry} style={styles.mainAction} />
      </View>
    </Notice>
  )
}

export default function TripScreen() {
  const insets = useSafeAreaInsets()
  const { id } = useLocalSearchParams<{ id: string }>()
  const tripId = Number(id)

  const { data: trips } = useTodayTrips()
  const trip = trips?.find((t) => t.id === tripId)
  const direction: TripDirection = trip?.direction ?? 'pickup'
  const inProgress = trip?.status === 'active'
  const sharing = useTripTracking(tripId, inProgress)

  const { students, unsent, isLoading, isError } = useBoardingRoster(tripId)
  const endTrip = useEndTrip()

  const sorted = students
    ? students
        .map((student, index) => ({ student, index }))
        .sort((a, b) => ORDER[a.student.status] - ORDER[b.student.status] || a.index - b.index)
        .map(({ student }) => student)
    : undefined

  const onBus = (students ?? []).filter((s) => s.status === 'boarded')
  const unmarked = (students ?? []).filter((s) => s.status === 'waiting')
  const notFinished = onBus.length + unmarked.length
  const [checking, setChecking] = useState(false)
  // Share of the work done: each child is two steps, or none to do if not coming.
  const coming = (students ?? []).filter((s) => s.status !== 'absent')
  const steps = coming.reduce((sum, s) => sum + (s.status === 'alighted' ? 2 : s.status === 'boarded' ? 1 : 0), 0)
  const progress = coming.length ? steps / (coming.length * 2) : 0

  const finishTrip = () => {
    setChecking(false)
    endTrip.mutate(tripId, {
      onSuccess: async () => {
        await stopTracking()
        router.back()
      },
      onError: () => Alert.alert('Trip not ended', 'Check your internet and try again.'),
    })
  }

  const confirmEndTrip = () => {
    // Anyone not finished is named; otherwise one quick question will do.
    if (notFinished > 0) {
      setChecking(true)
      return
    }
    Alert.alert('End this trip?', 'Check that nobody is left on the bus. Parents will stop seeing the bus.', [
      { text: 'Keep going', style: 'cancel' },
      { text: 'End trip', style: 'destructive', onPress: finishTrip },
    ])
  }

  return (
    <View style={styles.screen}>
      <BrandHeader>
        <View style={styles.headerRow}>
          <RoundButton icon="chevron-back" label="Back to today's trips" onPress={() => router.back()} />
          <View style={styles.headerText}>
            <Text style={styles.title}>{trip ? WORDS[direction].title : 'Trip'}</Text>
            <Text style={styles.routeName}>{trip?.route.name}</Text>
          </View>
        </View>
        {students && students.length > 0 && (
          <View style={styles.progressBlock}>
            <Text style={styles.summary}>{summaryLine(students, direction)}</Text>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${Math.round(progress * 100)}%` }]} />
            </View>
          </View>
        )}
      </BrandHeader>

      {isLoading ? (
        <ActivityIndicator style={styles.loading} size="large" color={colors.text} />
      ) : (
        <FlatList
          style={styles.flex}
          data={sorted}
          keyExtractor={(student) => String(student.id)}
          renderItem={({ item }) => (
            <StudentCard student={item} direction={direction} onSet={(status) => queueStatus(tripId, item.id, status)} />
          )}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            <View style={styles.notices}>
              {inProgress && <SharingStatus state={sharing.state} onRetry={sharing.retry} />}
              {unsent > 0 && (
                <Notice
                  tone="wait"
                  icon="cloud-offline-outline"
                  text={`${unsent === 1 ? '1 tap is' : `${unsent} taps are`} waiting for signal. It will be sent by itself.`}
                />
              )}
            </View>
          }
          ListEmptyComponent={
            isError ? (
              <EmptyState icon="cloud-offline-outline" title="Could not load the children" body="Check your internet." />
            ) : (
              <EmptyState icon="people-outline" title="No children on this route yet" />
            )
          }
        />
      )}

      {trip && (
        <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 12 }]}>
          {inProgress ? (
            <BigButton
              label="End trip"
              icon="stop-circle"
              kind={students && notFinished === 0 ? 'red' : 'redPlain'}
              busy={endTrip.isPending}
              onPress={confirmEndTrip}
            />
          ) : (
            <Text style={styles.ended}>
              {trip.ended_at ? `Trip ended at ${formatTime(trip.ended_at)}` : 'This trip is not running.'}
            </Text>
          )}
        </View>
      )}

      <EndTripCheck
        visible={checking && inProgress}
        onBus={onBus}
        unmarked={unmarked}
        onBack={() => setChecking(false)}
        onEnd={finishTrip}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  flex: { flex: 1 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerText: { flex: 1 },
  title: { fontSize: 22, fontWeight: '800', color: colors.text },
  routeName: { fontSize: 14, color: '#3f3f46' },
  progressBlock: { gap: 6 },
  summary: { fontSize: 15, fontWeight: '700', color: colors.text },
  track: { height: 10, borderRadius: 5, backgroundColor: '#ffffffaa', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 5, backgroundColor: colors.text },
  loading: { flex: 1 },
  list: { padding: 16, gap: 12 },
  notices: { gap: 10 },
  card: cardStyle,
  cardDone: { opacity: 0.65 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  studentInfo: { flex: 1, gap: 2 },
  studentName: { fontSize: 18, fontWeight: '800', color: colors.text },
  detail: { fontSize: 14, color: colors.muted },
  transitBox: { backgroundColor: colors.primarySoft, borderRadius: 10, padding: 10, gap: 2 },
  transitTag: { fontSize: 11, fontWeight: '800', color: '#92400e', letterSpacing: 0.5 },
  transitText: { fontSize: 15, fontWeight: '700', color: '#92400e' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: '#f3f4f6',
  },
  chipText: { fontSize: 14, fontWeight: '700', color: colors.text },
  pressed: { opacity: 0.7 },
  actions: { flexDirection: 'row', gap: 10 },
  minorAction: { flex: 2 },
  mainAction: { flex: 3 },
  undo: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', gap: 4 },
  undoText: { fontSize: 15, fontWeight: '700', color: colors.muted },
  bottomBar: {
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  ended: { textAlign: 'center', fontSize: 16, fontWeight: '700', color: colors.muted, paddingVertical: 8 },
})
