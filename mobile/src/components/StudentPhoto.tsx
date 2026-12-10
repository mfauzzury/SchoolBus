import { useState } from 'react'
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { BigButton } from './driver'
import type { RosterStudent } from '../api/trips'
import { colors } from '../theme'

/** The child's picture on their card. Tapping it opens it large, so the driver can be sure who is who. */
export function StudentPhoto({ student }: { student: RosterStudent }) {
  const [open, setOpen] = useState(false)
  // A picture that will not load is treated like no picture.
  const [broken, setBroken] = useState(false)
  const photo = broken ? null : student.avatar_url
  const initial = student.full_name.charAt(0).toUpperCase()
  const classLine = [student.class_name, student.teacher_name].filter(Boolean).join(' · ')
  const close = () => setOpen(false)

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Show photo of ${student.full_name}`}
        hitSlop={6}
        onPress={() => setOpen(true)}
        style={({ pressed }) => pressed && styles.pressed}
      >
        {photo ? (
          <Image source={{ uri: photo }} style={styles.avatar} onError={() => setBroken(true)} />
        ) : (
          <View style={[styles.avatar, styles.fallback]}>
            <Text style={styles.initial}>{initial}</Text>
          </View>
        )}
        {/* Says "this can be opened" without words. */}
        <View style={styles.zoom}>
          <Ionicons name="expand" size={12} color="#ffffff" />
        </View>
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
        <View style={styles.backdrop}>
          {/* Tapping the dark area closes it too. */}
          <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close" onPress={close} />
          <View style={styles.sheet}>
            <ScrollView contentContainerStyle={styles.content} bounces={false}>
              {photo ? (
                <Image source={{ uri: photo }} style={styles.large} resizeMode="contain" />
              ) : (
                <View style={[styles.large, styles.fallback]}>
                  <Text style={styles.largeInitial}>{initial}</Text>
                  <Text style={styles.noPhoto}>No photo yet</Text>
                </View>
              )}
              <Text style={styles.name}>{student.full_name}</Text>
              {classLine !== '' && <Text style={styles.detail}>{classLine}</Text>}
              {!!student.school_name && <Text style={styles.detail}>{student.school_name}</Text>}
              {!!student.pickup_stop && <Text style={styles.detail}>{student.pickup_stop.name}</Text>}
            </ScrollView>
            <BigButton label="Close" icon="close" onPress={close} />
          </View>
        </View>
      </Modal>
    </>
  )
}

const styles = StyleSheet.create({
  avatar: { width: 56, height: 56, borderRadius: 28 },
  fallback: { backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  initial: { fontSize: 22, fontWeight: '800', color: colors.text },
  zoom: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: colors.text,
    borderWidth: 2,
    borderColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.7 },
  backdrop: { flex: 1, backgroundColor: '#000000b3', alignItems: 'center', justifyContent: 'center', padding: 24 },
  sheet: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '100%',
    backgroundColor: colors.background,
    borderRadius: 22,
    padding: 16,
    gap: 14,
  },
  content: { gap: 4 },
  large: { width: '100%', aspectRatio: 1, borderRadius: 16, backgroundColor: colors.primarySoft, marginBottom: 10 },
  largeInitial: { fontSize: 96, fontWeight: '800', color: colors.text },
  noPhoto: { fontSize: 15, color: colors.muted },
  name: { fontSize: 24, fontWeight: '800', color: colors.text, textAlign: 'center' },
  detail: { fontSize: 16, color: colors.muted, textAlign: 'center' },
})
