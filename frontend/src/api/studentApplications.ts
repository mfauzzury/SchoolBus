import { apiBaseUrl, apiClient } from './client'
import type { DepositStatus } from './parentPortal'

export interface OperatorStudentApplication {
  id: number
  full_name: string
  date_of_birth: string
  ic_number: string | null
  gender: 'male' | 'female' | null
  school_name: string
  package_type: 'one_way' | 'return'
  status: 'pending' | 'approved' | 'rejected'
  route_id: number | null
  fee_override: string | null
  rejection_reason: string | null
  reviewed_at: string | null
  created_at: string
  parent_profile: { id: number; full_name: string; phone: string; email: string } | null
  route: { id: number; name: string } | null
  /** What the parent typed when applying. */
  parent_note: string | null
  /** null = no deposit was asked for. */
  deposit_status: DepositStatus | null
  deposit_amount: string | null
  deposit_paid_at: string | null
  deposit_reference: string | null
  deposit_receipt_number: string | null
  /** The agreement the parent accepted at sign-up; null when the operator had none then. */
  terms_acceptance: { accepted_at: string; version: number; title: string } | null
}

export interface ApplicationFilters {
  status?: string
}

export interface ApproveApplicationInput {
  route_id: number
  school_name: string
  fee_override?: number | null
  pickup_stop_id?: number | null
  billing_start?: 'this_month' | 'next_month'
  // What to charge for the first month instead of the full fee (mid-month join).
  first_month_amount?: number | null
}

export interface RejectApplicationInput {
  rejection_reason: string
}

export async function listStudentApplications(
  filters: ApplicationFilters,
): Promise<OperatorStudentApplication[]> {
  const { data } = await apiClient.get<OperatorStudentApplication[]>('/api/operator/student-applications', {
    params: filters,
  })
  return data
}

export async function getStudentApplication(id: number): Promise<OperatorStudentApplication> {
  const { data } = await apiClient.get<OperatorStudentApplication>(
    `/api/operator/student-applications/${id}`,
  )
  return data
}

export async function approveStudentApplication(
  id: number,
  input: ApproveApplicationInput,
): Promise<OperatorStudentApplication> {
  const { data } = await apiClient.post<OperatorStudentApplication>(
    `/api/operator/student-applications/${id}/approve`,
    input,
  )
  return data
}

export async function rejectStudentApplication(
  id: number,
  input: RejectApplicationInput,
): Promise<OperatorStudentApplication> {
  const { data } = await apiClient.post<OperatorStudentApplication>(
    `/api/operator/student-applications/${id}/reject`,
    input,
  )
  return data
}

/** The operator has handed the deposit back to the parent (done outside the app). */
export async function markDepositRefunded(id: number): Promise<OperatorStudentApplication> {
  const { data } = await apiClient.post<OperatorStudentApplication>(
    `/api/operator/student-applications/${id}/deposit-refunded`,
  )
  return data
}

export function depositReceiptUrl(id: number): string {
  return `${apiBaseUrl}/api/operator/student-applications/${id}/deposit-receipt`
}
