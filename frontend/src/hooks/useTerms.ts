import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getMyTermsAcceptance, getTermsSettings, updateTermsSettings, type TermsInput } from '@/api/terms'

export function useTermsSettings() {
  return useQuery({ queryKey: ['terms-settings'], queryFn: getTermsSettings })
}

export function useUpdateTermsSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: TermsInput) => updateTermsSettings(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['terms-settings'] }),
  })
}

/** The agreement the logged-in parent accepted at sign-up (null if the operator had none). */
export function useMyTermsAcceptance() {
  return useQuery({ queryKey: ['my-terms-acceptance'], queryFn: getMyTermsAcceptance })
}
