import { AlertTriangle, Box, Cookie, Shield, ShieldCheck, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { openCookieBanner } from '../utils/cookieConsent'

const CURRENT_YEAR = new Date().getFullYear()

export function SiteFooter() {
  const [disclaimerOpen, setDisclaimerOpen] = useState(false)
  const disclaimerRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = disclaimerRef.current
    if (!dialog) return

    if (disclaimerOpen && !dialog.open) dialog.showModal()
    if (!disclaimerOpen && dialog.open) dialog.close()
  }, [disclaimerOpen])

  return (
    <footer className="site-footer" aria-label="Site footer and legal disclaimers">
      <div className="footer-content">
        <div className="footer-top-grid">
          {/* Brand & Platform Mission */}
          <div className="footer-column footer-brand-column">
            <Link className="wordmark footer-wordmark" to="/" aria-label="ModelShare home">
              <span className="wordmark-symbol"><Box size={18} strokeWidth={2.4} /></span>
              <span>MODEL<span className="wordmark-light">/</span>SHARE</span>
            </Link>
            <p className="footer-bio">
              The open, community-driven repository for 3D printable replacement parts and mechanical sub-assemblies.
              Extending device lifespans through open hardware repair.
            </p>
          </div>
        </div>

        <dialog
          ref={disclaimerRef}
          className="footer-disclaimer-dialog"
          aria-labelledby="disclaimer-title"
          onClose={() => setDisclaimerOpen(false)}
          onCancel={(event) => {
            event.preventDefault()
            setDisclaimerOpen(false)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setDisclaimerOpen(false)
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) setDisclaimerOpen(false)
          }}
        >
          <div className="disclaimer-header">
            <div className="disclaimer-icon-wrap">
              <AlertTriangle size={18} />
            </div>
            <div>
              <h3 id="disclaimer-title" className="disclaimer-title">European Regulatory Standards & 3D Fabrication Disclaimer</h3>
              <p className="disclaimer-subtitle">
                Legal notice pursuant to European Union directives on general product safety and digital services.
              </p>
            </div>
            <button autoFocus type="button" className="cookie-close-btn" onClick={() => setDisclaimerOpen(false)} aria-label="Close disclaimer">
              <X size={16} />
            </button>
          </div>

          <div className="disclaimer-body">
            <div className="disclaimer-section">
              <div className="disclaimer-section-title">
                <Shield size={14} />
                <strong>Data Protection & Privacy (GDPR):</strong>
              </div>
              <p>
                This platform is hosted and operated strictly adhering to European Union privacy principles (Regulation (EU) 2016/679).
                Account credentials and authorization tokens are encrypted and handled exclusively for authentication session integrity.
                No personal data or browsing profiles are sold, monetized, or transferred to third-party commercial brokers.
              </p>
            </div>

            <div className="disclaimer-section">
              <div className="disclaimer-section-title">
                <AlertTriangle size={14} />
                <strong>3D Printed Replacement Parts & Mechanical Liability:</strong>
              </div>
              <p>
                All 3D models, geometry files (STL, OBJ, GLTF, GLB), and assembly instructions shared on ModelShare are user-contributed
                designs published for prototyping, educational reference, and hobbyist repair. Models are provided &ldquo;as is&rdquo; without
                statutory guarantees, merchantability fitness, or European CE safety certifications.
                Neither ModelShare nor original model creators assume liability for mechanical failure, electrical hazard, thermal degradation,
                material incompatibility, or personal injury arising from the manufacture or use of physical parts.
                Users are solely responsible for engineering material selection (e.g. PETG, ABS, nylon, food-safe filaments),
                print slicing tolerances, structural infill, and ensuring compliance with applicable European safety standards before deploying parts
                in machinery or household appliances.
              </p>
            </div>
          </div>
        </dialog>

        {/* Bottom Bar */}
        <div className="footer-bottom-bar">
          <p className="footer-copy">
            &copy; {CURRENT_YEAR} ModelShare / SpareShare3d. Dedicated to circular economy and open right-to-repair in Europe.
          </p>
          <div className="footer-bottom-actions">
            <button
              type="button"
              className="footer-cookie-btn"
              onClick={() => setDisclaimerOpen(true)}
            >
              <ShieldCheck size={13} />
              Safety & privacy notice
            </button>
            <button
              type="button"
              className="footer-cookie-btn"
              onClick={openCookieBanner}
            >
              <Cookie size={13} />
              Manage Cookies
            </button>
          </div>
        </div>
      </div>
    </footer>
  )
}
