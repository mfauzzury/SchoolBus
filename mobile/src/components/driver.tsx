/**
 * Building blocks for the driver app. Drivers tap these in a parked bus, in a
 * hurry: big targets, an icon beside every word, and strong contrast.
 */
import type { ReactNode } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { Ionicons } from '@expo/vector-icons'
import { colors } from '../theme'

type IconName = keyof typeof Ionicons.glyphMap

/** The yellow top of every screen, clear of the clock and the camera notch. */
export function BrandHeader({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets()
  return (
    <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
      <StatusBar style="dark" />
      {children}
    </View>
  )
}

export function RoundButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [styles.round, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={22} color={colors.text} />
    </Pressable>
  )
}

export type ButtonKind = 'dark' | 'yellow' | 'green' | 'red' | 'plain' | 'redPlain'

const KINDS: Record<ButtonKind, { background: string; text: string; border: string }> = {
  dark: { background: colors.text, text: '#ffffff', border: colors.text },
  yellow: { background: colors.primary, text: colors.text, border: colors.primary },
  green: { background: colors.success, text: '#ffffff', border: colors.success },
  red: { background: colors.danger, text: '#ffffff', border: colors.danger },
  plain: { background: colors.background, text: colors.text, border: '#d1d5db' },
  redPlain: { background: colors.background, text: colors.danger, border: '#fca5a5' },
}

export function BigButton({
  label,
  icon,
  kind = 'dark',
  busy = false,
  disabled = false,
  onPress,
  style,
}: {
  label: string
  icon?: IconName
  kind?: ButtonKind
  busy?: boolean
  disabled?: boolean
  onPress: () => void
  style?: StyleProp<ViewStyle>
}) {
  const { background, text, border } = KINDS[kind]
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: background, borderColor: border },
        disabled && styles.disabled,
        pressed && styles.pressed,
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={text} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={20} color={text} />}
          <Text style={[styles.buttonText, { color: text }]}>{label}</Text>
        </>
      )}
    </Pressable>
  )
}

/** A coloured strip that says one thing plainly, e.g. whether parents can see the bus. */
export function Notice({
  tone,
  icon,
  text,
  children,
}: {
  tone: 'good' | 'bad' | 'wait'
  icon: IconName
  text: string
  children?: ReactNode
}) {
  const [background, color] = {
    good: [colors.successSoft, colors.success],
    bad: [colors.dangerSoft, colors.danger],
    wait: [colors.primarySoft, '#92400e'],
  }[tone]

  return (
    <View style={[styles.notice, { backgroundColor: background, borderColor: color + '33' }]}>
      <View style={styles.noticeLine}>
        <Ionicons name={icon} size={22} color={color} />
        <Text style={[styles.noticeText, { color }]}>{text}</Text>
      </View>
      {children}
    </View>
  )
}

/** A white card lifted off the grey page. */
export const cardStyle: ViewStyle = {
  backgroundColor: colors.background,
  borderRadius: 18,
  padding: 16,
  gap: 12,
  borderWidth: 1,
  borderColor: colors.border,
  shadowColor: '#000',
  shadowOpacity: 0.05,
  shadowRadius: 8,
  shadowOffset: { width: 0, height: 2 },
  elevation: 1,
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: colors.primary,
    paddingHorizontal: 20,
    paddingBottom: 18,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    gap: 14,
  },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#ffffffcc',
    alignItems: 'center',
    justifyContent: 'center',
  },
  button: {
    minHeight: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontSize: 17, fontWeight: '700' },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
  notice: { borderRadius: 14, borderWidth: 1, padding: 14, gap: 12 },
  noticeLine: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  noticeText: { flex: 1, fontSize: 15, fontWeight: '600', lineHeight: 21 },
})
