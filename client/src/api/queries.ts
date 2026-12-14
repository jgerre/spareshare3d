import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { isAxiosError } from 'axios'
import { api, clearAccessToken, setAccessToken } from './client'
import type { ApiEnvelope, ApiUser, AuthResponse, Category, ForgotPasswordResponse, ModelFilters, PaginatedResponse, SharedModel } from './types'

export function useCurrentUser() {
  return useQuery({
    queryKey: ['auth', 'me'],
    queryFn: async (): Promise<ApiUser | null> => {
      try {
        const response = await api.get<ApiEnvelope<ApiUser>>('/api/v1/auth/me')
        return response.data.data
      } catch (error) {
        if (isAxiosError(error) && error.response?.status === 401) return null
        throw error
      }
    },
  })
}

export function useLogin() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (credentials: { email: string; password: string }) => {
      const response = await api.post<AuthResponse>('/api/v1/auth/login', credentials)
      setAccessToken(response.data.access_token)
      return response
    },
    onSuccess: async () => queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
  })
}

export function useRegister() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (payload: { name: string; email: string; password: string; password_confirmation: string }) => {
      const response = await api.post<AuthResponse>('/api/v1/auth/register', payload)
      setAccessToken(response.data.access_token)
      return response
    },
    onSuccess: async () => queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
  })
}

export function useLogout() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async () => {
      try {
        return await api.post('/api/v1/auth/logout')
      } finally {
        clearAccessToken()
      }
    },
    onSuccess: async () => {
      queryClient.setQueryData(['auth', 'me'], null)
    },
  })
}

export function useForgotPassword() {
  return useMutation({
    mutationFn: async (payload: { email: string }) => (await api.post<ForgotPasswordResponse>('/api/v1/auth/forgot-password', payload)).data,
  })
}

export function useResetPassword() {
  return useMutation({
    mutationFn: async (payload: { email: string; token: string; password: string; password_confirmation: string }) => {
      return (await api.post<{ message: string }>('/api/v1/auth/reset-password', payload)).data
    },
  })
}

export function useCategories() {
  return useQuery({
    queryKey: ['categories'],
    queryFn: async () => (await api.get<ApiEnvelope<Category[]>>('/api/v1/categories')).data.data,
  })
}

export function useModels(filters: ModelFilters = {}, enabled = true) {
  return useQuery({
    queryKey: ['models', filters],
    queryFn: async () => (await api.get<PaginatedResponse<SharedModel>>('/api/v1/models', { params: filters })).data,
    enabled,
  })
}

export function useRandomModels(limit = 12, enabled = true) {
  return useQuery({
    queryKey: ['models', 'random', limit],
    queryFn: async () => (await api.get<ApiEnvelope<SharedModel[]>>('/api/v1/models/random', { params: { limit } })).data.data,
    enabled,
  })
}

export function useCategoryModels(categoryId: number, filters: ModelFilters = {}) {
  return useQuery({
    queryKey: ['categories', categoryId, 'models', filters],
    queryFn: async () => (await api.get<PaginatedResponse<SharedModel>>(`/api/v1/categories/${categoryId}/models`, { params: filters })).data,
  })
}

export function useModel(modelId: number) {
  return useQuery({
    queryKey: ['models', modelId],
    queryFn: async () => (await api.get<ApiEnvelope<SharedModel>>(`/api/v1/models/${modelId}`)).data.data,
    refetchInterval: (query) => query.state.data?.status === 'processing' ? 3000 : false,
  })
}

export function useProfile() {
  return useQuery({
    queryKey: ['profile'],
    queryFn: async () => (await api.get<ApiEnvelope<ApiUser>>('/api/v1/user/profile')).data.data,
  })
}

export function useMyModels() {
  return useQuery({
    queryKey: ['user', 'models'],
    queryFn: async () => (await api.get<PaginatedResponse<SharedModel>>('/api/v1/user/models')).data,
  })
}

export function useUpdateProfile() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (profile: { name: string; email: string }) => {
      return api.put('/api/v1/user/profile', profile)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['profile'] })
      await queryClient.invalidateQueries({ queryKey: ['auth', 'me'] })
    },
  })
}

export function useRateModel(modelId: number) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (rating: number) => {
      return api.post(`/api/v1/models/${modelId}/rank`, { rating })
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['models'] })
    },
  })
}

export interface UploadPartItem {
  name?: string
  file: File
  thumbnail?: Blob | null
}

export interface CreateModelPayload {
  category_id: number
  title: string
  description: string
  previewImage?: File | Blob | null
  parts?: UploadPartItem[]
  file?: File
  thumbnail?: Blob | null
  onProgress?: (statusText: string) => void
}

export function useCreateAndUploadModel() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (payload: CreateModelPayload) => {
      payload.onProgress?.('Creating replacement part record…')
      const created = await api.post<ApiEnvelope<SharedModel>>('/api/v1/models', {
        category_id: payload.category_id,
        title: payload.title,
        description: payload.description,
      })
      const modelId = created.data.data.id

      // 1. Upload whole item picture if provided
      if (payload.previewImage) {
        payload.onProgress?.('Uploading picture of the whole item…')
        try {
          const previewForm = new FormData()
          previewForm.append('file', payload.previewImage, 'preview.jpg')
          await api.post(`/api/v1/models/${modelId}/preview`, previewForm)
        } catch (error) {
          console.error('Failed to upload whole item picture:', error)
        }
      }

      // 2. Upload sub-parts
      const parts = payload.parts && payload.parts.length > 0
        ? payload.parts
        : payload.file
          ? [{ name: payload.title, file: payload.file, thumbnail: payload.thumbnail }]
          : []

      for (let i = 0; i < parts.length; i++) {
        const part = parts[i]
        payload.onProgress?.(`Uploading sub-part ${i + 1} of ${parts.length}: ${part.name || part.file.name}…`)
        const partForm = new FormData()
        partForm.append('file', part.file)
        if (part.name) partForm.append('name', part.name)
        if (part.thumbnail) partForm.append('preview', part.thumbnail, 'preview.png')
        await api.post(`/api/v1/models/${modelId}/parts`, partForm)
      }

      // If no whole-item preview was uploaded, but the first part has a thumbnail, use it as fallback
      if (!payload.previewImage && parts[0]?.thumbnail) {
        try {
          const fallbackPreview = new FormData()
          fallbackPreview.append('file', parts[0].thumbnail, 'preview.png')
          await api.post(`/api/v1/models/${modelId}/preview`, fallbackPreview)
        } catch {
          // ignore fallback preview error
        }
      }

      const refreshed = await api.get<ApiEnvelope<SharedModel>>(`/api/v1/models/${modelId}`)
      return refreshed.data.data
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['models'] })
      await queryClient.invalidateQueries({ queryKey: ['user', 'models'] })
      await queryClient.invalidateQueries({ queryKey: ['categories'] })
    },
  })
}

export function useDeletePart() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ modelId, partId }: { modelId: number; partId: number }) => {
      await api.delete(`/api/v1/models/${modelId}/parts/${partId}`)
      return { modelId, partId }
    },
    onSuccess: async ({ modelId }) => {
      await queryClient.invalidateQueries({ queryKey: ['models', modelId] })
      await queryClient.invalidateQueries({ queryKey: ['models'] })
    },
  })
}

export function useTrendingModels(limit = 12, enabled = true) {
  return useQuery({
    queryKey: ['ranking', 'trending', limit],
    queryFn: async () => (await api.get<ApiEnvelope<SharedModel[]>>('/api/v1/ranking/trending', { params: { limit } })).data.data,
    enabled,
  })
}

export function useUpdateModel() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (payload: { id: number; category_id: number; title: string; description: string }) => {
      return (await api.put<ApiEnvelope<SharedModel>>(`/api/v1/models/${payload.id}`, {
        category_id: payload.category_id,
        title: payload.title,
        description: payload.description,
      })).data.data
    },
    onSuccess: async (model) => {
      queryClient.setQueryData(['models', model.id], model)
      await queryClient.invalidateQueries({ queryKey: ['models'] })
      await queryClient.invalidateQueries({ queryKey: ['user', 'models'] })
    },
  })
}

export function useDeleteModel() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (modelId: number) => {
      await api.delete(`/api/v1/models/${modelId}`)
      return modelId
    },
    onSuccess: async (modelId) => {
      queryClient.removeQueries({ queryKey: ['models', modelId] })
      await queryClient.invalidateQueries({ queryKey: ['models'] })
      await queryClient.invalidateQueries({ queryKey: ['user', 'models'] })
      await queryClient.invalidateQueries({ queryKey: ['categories'] })
    },
  })
}

export function useAdminModels(filters: ModelFilters = {}) {
  return useQuery({
    queryKey: ['admin', 'models', filters],
    queryFn: async () => (await api.get<PaginatedResponse<SharedModel>>('/api/v1/admin/models', { params: filters })).data,
  })
}

export function useCreateCategory() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (category: { name: string; description: string; sort_order: number }) => {
      return api.post('/api/v1/admin/categories', category)
    },
    onSuccess: async () => queryClient.invalidateQueries({ queryKey: ['categories'] }),
  })
}

export function useUpdateCategory() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (category: { id: number; name: string; description: string; sort_order: number }) => {
      return api.put(`/api/v1/admin/categories/${category.id}`, category)
    },
    onSuccess: async () => queryClient.invalidateQueries({ queryKey: ['categories'] }),
  })
}

export function useDeleteCategory() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (categoryId: number) => {
      await api.delete(`/api/v1/admin/categories/${categoryId}`)
    },
    onSuccess: async () => queryClient.invalidateQueries({ queryKey: ['categories'] }),
  })
}

/** Upload / replace the preview image for an existing model */
export function useUploadModelPreview() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ modelId, file }: { modelId: number; file: File | Blob }) => {
      const form = new FormData()
      form.append('file', file, 'preview.jpg')
      return (await api.post<ApiEnvelope<SharedModel>>(`/api/v1/models/${modelId}/preview`, form)).data.data
    },
    onSuccess: async (model) => {
      queryClient.setQueryData(['models', model.id], model)
      await queryClient.invalidateQueries({ queryKey: ['models', model.id] })
      await queryClient.invalidateQueries({ queryKey: ['models'] })
      await queryClient.invalidateQueries({ queryKey: ['admin', 'models'] })
    },
  })
}

/** Upload an additional 3D part to an existing model */
export function useAddModelPart() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ modelId, file, name, thumbnail }: { modelId: number; file: File; name: string; thumbnail?: Blob | null }) => {
      const form = new FormData()
      form.append('file', file)
      if (name) form.append('name', name)
      if (thumbnail) form.append('preview', thumbnail, 'preview.png')
      return api.post(`/api/v1/models/${modelId}/parts`, form)
    },
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({ queryKey: ['models', variables.modelId] })
    },
  })
}
