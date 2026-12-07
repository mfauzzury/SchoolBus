export interface ParsedIc {
  /** The plain 12 digits, as the server keeps them. */
  number: string
  /** YYYY-MM-DD */
  dateOfBirth: string
  gender: 'male' | 'female'
}

/**
 * Reads a child's date of birth and sex out of a 12-digit IC or MyKid number
 * (YYMMDD-PB-###G): the first six digits are the birth date, and the last digit
 * is odd for a boy and even for a girl. Mirrors the server (App\Support\MalaysianIc),
 * which is the one that decides; this only lets the form say so as the parent types.
 */
export function parseIc(value: string | undefined, today: Date = new Date()): ParsedIc | null {
  const digits = (value ?? '').replace(/[\s-]+/g, '')
  if (!/^\d{12}$/.test(digits)) return null

  const yy = Number(digits.slice(0, 2))
  const month = Number(digits.slice(2, 4))
  const day = Number(digits.slice(4, 6))

  // A school child was born this century; a two-digit year later than this year's belongs to the 1900s.
  const year = yy > today.getFullYear() % 100 ? 1900 + yy : 2000 + yy

  const born = new Date(year, month - 1, day)
  const isRealDate = born.getFullYear() === year && born.getMonth() === month - 1 && born.getDate() === day
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  if (!isRealDate || born >= startOfToday) return null

  const pad = (n: number) => String(n).padStart(2, '0')

  return {
    number: digits,
    dateOfBirth: `${year}-${pad(month)}-${pad(day)}`,
    gender: Number(digits.slice(-1)) % 2 === 1 ? 'male' : 'female',
  }
}

/**
 * An IC number the way Malaysians write it: 180304-01-1234. Keeps only digits (at most 12)
 * and adds the dashes itself, so the box looks like its placeholder while the parent types.
 * The server keeps the plain digits, so this is for showing and typing only.
 */
export function formatIc(value: string | null | undefined): string {
  const digits = (value ?? '').replace(/\D+/g, '').slice(0, 12)
  const parts = [digits.slice(0, 6), digits.slice(6, 8), digits.slice(8)].filter(Boolean)
  return parts.join('-')
}

/**
 * Wraps react-hook-form's register() for an IC box: whatever is typed or pasted is
 * reformatted with dashes before the form sees it.
 */
export function withIcFormat<T extends { onChange: (event: { target: unknown; type?: unknown }) => unknown }>(field: T): T {
  return {
    ...field,
    onChange: (event) => {
      const target = event.target as { value: string }
      target.value = formatIc(target.value)
      return field.onChange(event)
    },
  }
}
