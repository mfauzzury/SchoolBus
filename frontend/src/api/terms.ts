import { apiClient } from './client'

export interface TermsSection {
  title: string
  body: string
}

/** One published version of an operator's terms. A new version is made whenever the content changes. */
export interface OperatorTerms {
  id: number
  version: number
  title: string
  sections: TermsSection[]
  published_at: string
}

export interface TermsSettings {
  /** Parents are asked to accept the terms when they sign up. */
  enabled: boolean
  /** The latest version, even while switched off, so it can be edited. */
  terms: OperatorTerms | null
}

export interface TermsInput {
  enabled: boolean
  title: string
  sections: TermsSection[]
}

/** What a parent (or the operator reviewing them) sees of an accepted agreement. */
export interface MyTermsAcceptance {
  accepted_at: string
  terms: { id: number; version: number; title: string; sections: TermsSection[] }
}

export async function getTermsSettings(): Promise<TermsSettings> {
  const { data } = await apiClient.get<TermsSettings>('/api/operator/terms')
  return data
}

export async function updateTermsSettings(input: TermsInput): Promise<TermsSettings> {
  // The server still accepts extra tick boxes, but sign-up uses one tick, so none are sent.
  const { data } = await apiClient.put<TermsSettings>('/api/operator/terms', { ...input, consents: [] })
  return data
}

export async function getMyTermsAcceptance(): Promise<MyTermsAcceptance | null> {
  const { data } = await apiClient.get<MyTermsAcceptance | null>('/api/parent/terms-acceptance')
  return data
}
