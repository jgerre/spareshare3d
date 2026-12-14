export const COOKIE_CONSENT_KEY = 'modelshare_cookie_consent'
export const OPEN_COOKIE_EVENT = 'modelshare:open-cookies'

export interface CookiePreferences {
  essentialOnly: boolean
  timestamp: number
}

export function openCookieBanner() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OPEN_COOKIE_EVENT))
  }
}

export function getCookieConsent(): CookiePreferences | null {
  if (typeof window === 'undefined') return null
  const stored = localStorage.getItem(COOKIE_CONSENT_KEY)
  if (!stored) return null
  try {
    return JSON.parse(stored) as CookiePreferences
  } catch {
    return null
  }
}

