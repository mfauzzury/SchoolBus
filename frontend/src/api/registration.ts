import { apiClient } from './client'
import { getCsrfCookie } from './auth'
import type { TermsSection } from './terms'

export interface TenantInfo {
  company_name: string
  logo_path: string | null
  /** The operator asks for a deposit for each child. */
  deposit_required: boolean
  deposit_amount: string | null
  deposit_note: string | null
  /** The schools this operator's routes go to, for the child's school dropdown. */
  schools: string[]
  /** The operator's own terms to accept while signing up; null when they have none. */
  terms: { id: number; title: string; sections: TermsSection[] } | null
}

/** One child being enrolled while registering. */
export interface RegisterChild {
  full_name: string
  /** The 12-digit IC or MyKid number; date of birth and sex are read from it. */
  ic_number: string
  school_name: string
  package_type: 'one_way' | 'return'
}

export interface RegisterInput {
  full_name: string
  relationship?: 'father' | 'mother' | 'guardian'
  gender?: 'male' | 'female'
  phone: string
  email: string
  /** Proof that this browser verified the email (see EmailCodeStep). */
  email_token?: string
  address_line1?: string
  address_line2?: string
  city?: string
  state?: string
  postcode?: string
  password: string
  children: RegisterChild[]
  /** The version of the terms the parent read and agreed to. */
  terms_id?: number
}

export interface RegisterResult {
  /** The parent has deposits to pay now. */
  deposit_due: boolean
}

export async function fetchTenantByCode(operatorCode: string): Promise<TenantInfo> {
  const { data } = await apiClient.get<TenantInfo>(`/api/register/${operatorCode}`)
  return data
}

export async function registerParent(operatorCode: string, input: RegisterInput): Promise<RegisterResult> {
  await getCsrfCookie()
  const { data } = await apiClient.post<RegisterResult>(`/api/register/${operatorCode}`, input)
  return data
}
