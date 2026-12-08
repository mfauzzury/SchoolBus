export interface ParsedIc {
  /** The plain 12 digits, as the server keeps them. */
  number: string
  /** YYYY-MM-DD */
  dateOfBirth: string
  gender: 'male' | 'female'
}

/** Oldest a child on the bus can be; an IC older than this is a typing mistake. Same as the server. */
export const MAX_CHILD_AGE = 25

export type IcProblem = 'format' | 'date' | 'future' | 'too_old' | 'place'

function plainDigits(value: string | undefined): string {
  return (value ?? '').replace(/[\s-]+/g, '')
}

function birthDate(digits: string, today: Date): { year: number; month: number; day: number; date: Date } | null {
  const yy = Number(digits.slice(0, 2))
  const month = Number(digits.slice(2, 4))
  const day = Number(digits.slice(4, 6))

  // A school child was born this century; a two-digit year later than this year's belongs to the 1900s.
  const year = yy > today.getFullYear() % 100 ? 1900 + yy : 2000 + yy

  const date = new Date(year, month - 1, day)
  const isRealDate = date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day

  return isRealDate ? { year, month, day, date } : null
}

/**
 * What is wrong with an IC number, or null when it is a usable child's IC. With `partial`,
 * a number that is still being typed is only judged on what is already there (once the six
 * date digits are in, an impossible date shows straight away). Mirrors the server
 * (App\Support\MalaysianIc), which is the one that decides.
 */
export function icProblem(value: string | undefined, { partial = false, today = new Date() } = {}): IcProblem | null {
  const digits = plainDigits(value)

  if (!/^\d*$/.test(digits)) return 'format'
  if (partial && digits.length < 6) return null

  if (digits.length >= 6) {
    const born = birthDate(digits.padEnd(12, '0'), today)
    if (!born) return 'date'

    const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate())
    if (born.date >= startOfToday) return 'future'

    const birthday = new Date(today.getFullYear(), born.month - 1, born.day)
    const age = today.getFullYear() - born.year - (birthday > startOfToday ? 1 : 0)
    if (age > MAX_CHILD_AGE) return 'too_old'
  }

  if (digits.length < 12) return partial ? null : 'format'
  if (digits.length > 12) return 'format'

  return digits.slice(6, 8) === '00' ? 'place' : null
}

/**
 * Reads a child's date of birth and sex out of a 12-digit IC or MyKid number
 * (YYMMDD-PB-###G): the first six digits are the birth date, and the last digit
 * is odd for a boy and even for a girl. Null when the number is not a usable child's IC.
 */
export function parseIc(value: string | undefined, today: Date = new Date()): ParsedIc | null {
  if (icProblem(value, { today }) !== null) return null

  const digits = plainDigits(value)
  const { year, month, day } = birthDate(digits, today)!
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
