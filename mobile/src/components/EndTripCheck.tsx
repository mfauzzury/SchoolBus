import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { BigButton } from './driver'
import type { RosterStudent } from '../api/trips'
import { colors } from '../theme'

function Names({ title, students, loud }: { title: string; students: RosterStudent[]; loud?: boolean }) {
  if (!students.length) return null
  return (
    <View style={[styles.group, loud && styles.groupLoud]}>
      <Text style={[styles.groupTitle, loud && styles.loudText]}>{title}</Text>
      {students.map((student) => (
        <Text key={student.id} style={[styles.name, loud && styles.loudText]}>
          {student.full_name}
        </Text>
      ))}
    </View>
  )
}

/**
 * Shown instead of a quick "are you sure" when a child is not finished: by
 * name, so a child asleep on a back seat is not tapped past as a number.
 */
export function EndTripCheck({
  visible,
  onBus,
  unmarked,
  onBack,
  onEnd,
}: {
  visible: boolean
  onBus: RosterStudent[]
  unmarked: RosterStudent[]
  onBack: () => void
  onEnd: () => void
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onBack}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <ScrollView contentContainerStyle={styles.content} bounces={false}>
            <View style={styles.alarm}>
              <Ionicons name="warning" size={36} color={colors.danger} />
            </View>
            <Text style={styles.title}>Check the bus!</Text>
            <Text style={styles.body}>Walk to the back and look at every seat.</Text>
            <Names title="Still marked on the bus" students={onBus} loud />
            <Names title="Not marked yet" students={unmarked} />
          </ScrollView>
          <BigButton label="Go back" icon="arrow-back" onPress={onBack} />
          <BigButton label="Nobody is left. End trip" kind="redPlain" onPress={onEnd} />
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#000000b3', alignItems: 'center', justifyContent: 'center', padding: 24 },
  sheet: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '100%',
    backgroundColor: colors.background,
    borderRadius: 22,
    padding: 16,
    gap: 10,
  },
  content: { gap: 10, paddingBottom: 4 },
  alarm: {
    alignSelf: 'center',
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 26, fontWeight: '800', color: colors.text, textAlign: 'center' },
  body: { fontSize: 16, color: colors.muted, textAlign: 'center' },
  group: { borderRadius: 14, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 4 },
  groupLoud: { backgroundColor: colors.dangerSoft, borderColor: '#fca5a5' },
  groupTitle: { fontSize: 13, fontWeight: '800', color: colors.muted, textTransform: 'uppercase' },
  name: { fontSize: 20, fontWeight: '800', color: colors.text },
  loudText: { color: colors.danger },
})
