import { useTranslation } from 'react-i18next'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

/**
 * Pick the child's school from the ones this operator's routes go to. An operator
 * who has not set any up yet gets a plain text box instead, so nobody is stuck.
 */
export function SchoolSelect({
  id,
  schools,
  value,
  onChange,
}: {
  id?: string
  schools: string[]
  value: string
  onChange: (school: string) => void
}) {
  const { t } = useTranslation()

  if (schools.length === 0) {
    return <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} />
  }

  return (
    <Select
      items={Object.fromEntries(schools.map((school) => [school, school]))}
      value={value || undefined}
      onValueChange={(school) => onChange(school ?? '')}
    >
      <SelectTrigger id={id} className="w-full">
        <SelectValue placeholder={t('auth.registerParent.selectSchool')} />
      </SelectTrigger>
      <SelectContent>
        {schools.map((school) => (
          <SelectItem key={school} value={school}>
            {school}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
