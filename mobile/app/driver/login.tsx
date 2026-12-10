import { useState } from 'react'
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { router } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import axios from 'axios'
import { driverLogin } from '../../src/api/auth'
import { setToken } from '../../src/lib/secureToken'
import { BigButton, BrandHeader, cardStyle, Notice } from '../../src/components/driver'
import { colors } from '../../src/theme'

function Field({
  label,
  icon,
  ...input
}: TextInputProps & { label: string; icon: keyof typeof Ionicons.glyphMap }) {
  const [focused, setFocused] = useState(false)
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.inputBox, focused && styles.inputBoxFocused]}>
        <Ionicons name={icon} size={20} color={colors.muted} />
        <TextInput
          {...input}
          accessibilityLabel={label}
          style={styles.input}
          placeholderTextColor="#9ca3af"
          autoCapitalize="none"
          autoCorrect={false}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
      </View>
    </View>
  )
}

/** What went wrong, in words a driver can act on. */
function problem(error: unknown): string {
  const status = axios.isAxiosError(error) ? error.response?.status : undefined
  if (status === 422) return 'Wrong Operator ID, phone number or PIN.'
  if (status === 429) return 'Too many wrong tries. Wait a while, then try again.'
  return 'Cannot reach the server. Check your internet and try again.'
}

export default function LoginScreen() {
  const insets = useSafeAreaInsets()
  const [operatorCode, setOperatorCode] = useState('')
  const [phone, setPhone] = useState('')
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const filled = operatorCode.trim() !== '' && phone.trim() !== '' && pin.length === 4

  const onSubmit = async () => {
    setError(null)
    setSubmitting(true)
    try {
      const { token } = await driverLogin({
        operator_code: operatorCode,
        phone,
        pin,
        device_name: 'driver-app',
      })
      await setToken(token)
      router.replace('/driver')
    } catch (e) {
      setError(problem(e))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        keyboardShouldPersistTaps="handled"
        bounces={false}
      >
        <BrandHeader>
          <View style={styles.brand}>
            <View style={styles.logoBox}>
              <Image source={require('../../assets/icon.png')} style={styles.logo} />
            </View>
            <Text style={styles.appName}>BasSekolah Driver</Text>
            <Text style={styles.tagline}>Sign in to see your trips</Text>
          </View>
        </BrandHeader>

        <View style={styles.form}>
          <Field
            label="Operator ID"
            icon="business-outline"
            placeholder="5 numbers"
            value={operatorCode}
            onChangeText={setOperatorCode}
            keyboardType="number-pad"
            maxLength={5}
          />
          <Field
            label="Your phone number"
            icon="call-outline"
            placeholder="012-345 6789"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
          />
          <Field
            label="PIN"
            icon="lock-closed-outline"
            placeholder="4 numbers"
            value={pin}
            onChangeText={setPin}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={4}
          />

          {error && <Notice tone="bad" icon="alert-circle" text={error} />}

          <BigButton label="Sign in" icon="log-in-outline" onPress={onSubmit} busy={submitting} disabled={!filled} />
          <Text style={styles.help}>No PIN, or forgot it? Ask your office.</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  brand: { alignItems: 'center', gap: 6, paddingTop: 20, paddingBottom: 14 },
  logoBox: { width: 104, height: 104, borderRadius: 28, backgroundColor: '#ffffff', overflow: 'hidden', marginBottom: 8 },
  logo: { width: '100%', height: '100%' },
  appName: { fontSize: 26, fontWeight: '800', color: colors.text },
  tagline: { fontSize: 15, color: '#3f3f46' },
  form: { ...cardStyle, margin: 20, gap: 16, padding: 20 },
  field: { gap: 6 },
  label: { fontSize: 14, fontWeight: '700', color: colors.text },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.5,
    borderColor: '#d1d5db',
    borderRadius: 14,
    paddingHorizontal: 14,
    backgroundColor: '#ffffff',
  },
  inputBoxFocused: { borderColor: colors.text },
  input: { flex: 1, minHeight: 52, fontSize: 18, color: colors.text },
  help: { textAlign: 'center', fontSize: 14, color: colors.muted },
})
