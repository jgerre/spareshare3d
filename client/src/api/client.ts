import axios from 'axios'

const accessTokenKey = 'SpareShare3d.access-token'

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5177',
  headers: { Accept: 'application/json' },
})

api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem(accessTokenKey)
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error) && error.response?.status === 401 && sessionStorage.getItem(accessTokenKey)) {
      clearAccessToken()
      window.dispatchEvent(new Event('auth:expired'))
    }
    return Promise.reject(error)
  },
)

export function setAccessToken(token: string): void {
  sessionStorage.setItem(accessTokenKey, token)
}

export function clearAccessToken(): void {
  sessionStorage.removeItem(accessTokenKey)
}
