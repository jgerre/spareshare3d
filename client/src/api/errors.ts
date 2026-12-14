import { isAxiosError } from 'axios'

export function apiErrorMessage(error: unknown): string {
  if (isAxiosError(error)) {
    const response = error.response?.data as { message?: string; errors?: Record<string, string[]> } | undefined
    const validationMessage = response?.errors ? Object.values(response.errors).flat()[0] : undefined
    return validationMessage || response?.message || 'The request could not be completed.'
  }

  return error instanceof Error ? error.message : 'Something went wrong.'
}