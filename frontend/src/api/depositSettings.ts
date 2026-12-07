import { apiClient } from './client'

export interface DepositSettings {
  /** Parents pay a deposit when they apply for a child. */
  deposit_enabled: boolean
  deposit_amount: string | null
  /** Shown to parents before they pay, and printed on the receipt. */
  deposit_note: string | null
  /** The platform team has set up online payment for this company. */
  online_payment_ready: boolean
}

export interface DepositSettingsInput {
  deposit_enabled: boolean
  deposit_amount: number | null
  deposit_note: string | null
}

export async function getDepositSettings(): Promise<DepositSettings> {
  const { data } = await apiClient.get<DepositSettings>('/api/operator/deposit-settings')
  return data
}

export async function updateDepositSettings(input: DepositSettingsInput): Promise<DepositSettings> {
  const { data } = await apiClient.put<DepositSettings>('/api/operator/deposit-settings', input)
  return data
}
