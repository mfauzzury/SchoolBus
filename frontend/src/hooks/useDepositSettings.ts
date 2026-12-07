import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  getDepositSettings,
  updateDepositSettings,
  type DepositSettingsInput,
} from '@/api/depositSettings'

export function useDepositSettings() {
  return useQuery({ queryKey: ['deposit-settings'], queryFn: getDepositSettings })
}

export function useUpdateDepositSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: DepositSettingsInput) => updateDepositSettings(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['deposit-settings'] }),
  })
}
