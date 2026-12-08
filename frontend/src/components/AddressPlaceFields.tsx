import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { MALAYSIAN_STATES } from '@/lib/contact'
import { stateFromPostcode, townsOf } from '@/lib/malaysia'

const OTHER = '__other__'

export interface AddressPlace {
  postcode: string
  state: string
  city: string
}

/**
 * Postcode, state (Negeri) and town (Bandar) as dropdowns instead of typing. A full postcode
 * picks the state by itself; the town list follows the state, and "Other" lets a parent type a
 * town that is not listed. Controlled: the form owns the values.
 */
export function AddressPlaceFields({
  value,
  onChange,
  idPrefix = '',
  postcodeError,
}: {
  value: AddressPlace
  onChange: (change: Partial<AddressPlace>) => void
  idPrefix?: string
  postcodeError?: string
}) {
  const { t } = useTranslation()
  const towns = townsOf(value.state)
  const isListedTown = towns.includes(value.city)
  const isCustomTown = value.city !== '' && !isListedTown

  // True after "Other" is chosen, so the text box stays open while it is still empty.
  const [typing, setTyping] = useState(isCustomTown)
  useEffect(() => {
    if (isCustomTown) setTyping(true)
  }, [isCustomTown])

  const cityChoice = typing || isCustomTown ? OTHER : value.city || null

  const changePostcode = (raw: string) => {
    const postcode = raw.replace(/\D+/g, '').slice(0, 5)
    const state = stateFromPostcode(postcode)

    if (state && state !== value.state) {
      // The postcode decides the state; a town from another state no longer fits.
      setTyping(false)
      onChange({ postcode, state, city: '' })
      return
    }

    onChange({ postcode })
  }

  const changeState = (state: string) => {
    setTyping(false)
    onChange({ state, city: townsOf(state).includes(value.city) ? value.city : '' })
  }

  const changeCity = (choice: string | null) => {
    if (choice === OTHER) {
      setTyping(true)
      onChange({ city: isListedTown ? '' : value.city })
      return
    }

    setTyping(false)
    onChange({ city: choice ?? '' })
  }

  return (
    <>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}postcode`}>{t('common.address.postcode')}</Label>
        <Input
          id={`${idPrefix}postcode`}
          inputMode="numeric"
          maxLength={5}
          autoComplete="postal-code"
          placeholder={t('common.address.postcodePlaceholder')}
          value={value.postcode}
          onChange={(e) => changePostcode(e.target.value)}
        />
        {postcodeError && <p className="text-sm text-destructive">{t(postcodeError)}</p>}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}state`}>{t('common.address.state')}</Label>
        <Select
          items={Object.fromEntries(MALAYSIAN_STATES.map((name) => [name, name]))}
          value={value.state || null}
          onValueChange={(state) => changeState(state ?? '')}
        >
          <SelectTrigger id={`${idPrefix}state`} className="w-full">
            <SelectValue placeholder={t('common.address.selectState')} />
          </SelectTrigger>
          <SelectContent>
            {MALAYSIAN_STATES.map((name) => (
              <SelectItem key={name} value={name}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${idPrefix}city`}>{t('common.address.city')}</Label>
        <Select
          items={{
            ...Object.fromEntries(towns.map((town) => [town, town])),
            [OTHER]: t('common.address.otherCity'),
          }}
          value={cityChoice}
          onValueChange={changeCity}
          disabled={!value.state}
        >
          <SelectTrigger id={`${idPrefix}city`} className="w-full">
            <SelectValue
              placeholder={value.state ? t('common.address.selectCity') : t('common.address.selectStateFirst')}
            />
          </SelectTrigger>
          <SelectContent>
            {towns.map((town) => (
              <SelectItem key={town} value={town}>
                {town}
              </SelectItem>
            ))}
            <SelectItem value={OTHER}>{t('common.address.otherCity')}</SelectItem>
          </SelectContent>
        </Select>
        {(typing || isCustomTown) && (
          <Input
            id={`${idPrefix}city_other`}
            autoFocus
            maxLength={100}
            placeholder={t('common.address.typeCity')}
            value={value.city}
            onChange={(e) => onChange({ city: e.target.value })}
          />
        )}
      </div>
    </>
  )
}
