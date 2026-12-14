export interface ApiEnvelope<T> {
  data: T
}

export interface AuthResponse {
  data: ApiUser
  access_token: string
  token_type: 'Bearer'
  expires_at: string
}

export interface ForgotPasswordResponse {
  message: string
  reset_token?: string
}

export interface ApiUser {
  id: number
  name: string
  email: string
  is_admin: boolean
  created_at?: string
}

export interface Category {
  id: number
  name: string
  slug: string
  description: string | null
  sort_order?: number
  models_count?: number
}

export interface ModelPart {
  id: number
  model_id: number
  name: string
  file_type: 'stl' | 'obj' | 'gltf' | 'glb'
  file_size: number
  preview_url: string | null
  viewer_url: string
  download_url: string
  download_count: number
  sort_order: number
  created_at?: string
}

export interface SharedModel {
  id: number
  title: string
  description: string
  status: 'draft' | 'processing' | 'ready' | 'rejected' | 'failed'
  file_type: 'stl' | 'obj' | 'gltf' | 'glb' | null
  file_size: number | null
  download_count: number
  average_rating: number | null
  ratings_count?: number
  preview_url: string | null
  viewer_url: string | null
  download_url: string | null
  parts_count?: number
  parts?: ModelPart[]
  category: Category
  user: Pick<ApiUser, 'id' | 'name'>
  created_at: string
}

export interface PaginatedResponse<T> {
  data: T[]
  links: {
    first: string | null
    last: string | null
    prev: string | null
    next: string | null
  }
  meta: {
    current_page: number
    per_page: number
    total: number
    last_page: number
  }
}

export interface ModelFilters {
  category_id?: number
  search?: string
  sort?: 'latest' | 'popular' | 'rating'
  status?: SharedModel['status']
  per_page?: number
  page?: number
}