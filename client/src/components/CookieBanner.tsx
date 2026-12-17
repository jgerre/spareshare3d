import { Check, Cookie, Info, ShieldCheck, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { COOKIE_CONSENT_KEY, OPEN_COOKIE_EVENT, getCookieConsent, type CookiePreferences } from '../utils/cookieConsent'

export function CookieBanner() {
  const [isOpen, setIsOpen] = useState(() => !getCookieConsent())
  const [showDetails, setShowDetails] = useState(false)

  useEffect(() => {
    function handleOpenEvent() {
      setShowDetails(true)
      setIsOpen(true)
    }

    window.addEventListener(OPEN_COOKIE_EVENT, handleOpenEvent)
    return () => window.removeEventListener(OPEN_COOKIE_EVENT, handleOpenEvent)
  }, [])

  function saveConsent(essentialOnly: boolean) {
    const preferences: CookiePreferences = {
      essentialOnly,
      timestamp: Date.now(),
    }
    localStorage.setItem(COOKIE_CONSENT_KEY, JSON.stringify(preferences))
    setIsOpen(false)
    setShowDetails(false)
  }

  if (!isOpen) return null

  return (
    <div className="cookie-banner-backdrop" role="presentation">
      <div
        className="cookie-banner"
        role="dialog"
        aria-labelledby="cookie-banner-title"
        aria-describedby="cookie-banner-desc"
      >
        <div className="cookie-banner-header">
          <div className="cookie-banner-badge">
            <Cookie size={16} aria-hidden="true" />
            <span id="cookie-banner-title">EU Cookie & Privacy Compliance</span>
          </div>
          <button
            type="button"
            className="cookie-close-btn"
            onClick={() => saveConsent(true)}
            title="Accept essential cookies and close"
            aria-label="Close cookie banner"
          >
            <X size={16} />
          </button>
        </div>

        <p id="cookie-banner-desc" className="cookie-banner-text">
          In compliance with the <strong>European Union ePrivacy Directive</strong> and <strong>GDPR (EU 2016/679)</strong>,
          ModelShare uses strictly necessary cookies and local storage tokens for authentication security and CSRF protection.
          We do not deploy third-party advertising or cross-site tracking cookies.
        </p>

        {showDetails && (
          <div className="cookie-details-grid" aria-label="Detailed cookie breakdown">
            <div className="cookie-detail-card">
              <div className="cookie-detail-head">
                <ShieldCheck size={16} className="cookie-icon-accent" />
                <strong>Strictly Necessary (Always Active)</strong>
              </div>
              <p>
                Essential for core system functionality, user authentication state (<code className="cookie-code">SpareShare3d_session</code>),
                and forgery attack defense (<code className="cookie-code">XSRF-TOKEN</code>). Cannot be switched off under European law.
              </p>
            </div>

            <div className="cookie-detail-card cookie-detail-card-inactive">
              <div className="cookie-detail-head">
                <Info size={16} />
                <strong>Analytics & Tracking (Disabled)</strong>
              </div>
              <p>
                Zero commercial third-party trackers, Google Analytics, or marketing pixels are embedded on this platform.
              </p>
            </div>
          </div>
        )}

        <div className="cookie-banner-actions">
          <button
            type="button"
            className="cookie-details-toggle"
            onClick={() => setShowDetails((prev) => !prev)}
            aria-expanded={showDetails}
          >
            {showDetails ? 'Hide details' : 'Customize & view cookies'}
          </button>

          <div className="cookie-action-buttons">
            <button
              type="button"
              className="cookie-btn-secondary"
              onClick={() => saveConsent(true)}
            >
              Essential Only
            </button>
            <button
              type="button"
              className="cookie-btn-primary"
              onClick={() => saveConsent(false)}
            >
              <Check size={15} />
              Accept All
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
