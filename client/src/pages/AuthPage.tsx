import { ArrowRight, Box, Check, LoaderCircle, LockKeyhole, Mail } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { apiErrorMessage } from '../api/errors'
import { useCurrentUser, useForgotPassword, useLogin, useRegister, useResetPassword } from '../api/queries'

export function AuthPage({ mode }: { mode: 'login' | 'register' | 'forgot-password' | 'reset-password' }) {
  const navigate = useNavigate()
  const location = useLocation()
  const searchParams = new URLSearchParams(location.search)

  const { data: user } = useCurrentUser()
  const login = useLogin()
  const register = useRegister()
  const forgotPassword = useForgotPassword()
  const resetPassword = useResetPassword()

  const [name, setName] = useState('')
  const [email, setEmail] = useState(searchParams.get('email') ?? '')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [token, setToken] = useState(searchParams.get('token') ?? '')
  const [developmentResetToken, setDevelopmentResetToken] = useState<string | null>(null)
  const [emailSent, setEmailSent] = useState(false)
  const [resetDone, setResetDone] = useState(false)

  if (user) return <Navigate to="/profile" replace />

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    try {
      if (mode === 'register') {
        await register.mutateAsync({ name, email, password, password_confirmation: confirmation })
        navigate('/profile')
      } else if (mode === 'login') {
        await login.mutateAsync({ email, password })
        navigate('/profile')
      } else if (mode === 'forgot-password') {
        const response = await forgotPassword.mutateAsync({ email })
        setDevelopmentResetToken(response.reset_token ?? null)
        setEmailSent(true)
      } else if (mode === 'reset-password') {
        await resetPassword.mutateAsync({
          email,
          token,
          password,
          password_confirmation: confirmation,
        })
        setResetDone(true)
        setTimeout(() => navigate('/login'), 3000)
      }
    } catch {
      return
    }
  }

  const isPending = login.isPending || register.isPending || forgotPassword.isPending || resetPassword.isPending
  const currentError = mode === 'login'
    ? login.error
    : mode === 'register'
      ? register.error
      : mode === 'forgot-password'
        ? forgotPassword.error
        : resetPassword.error

  return (
    <div className="auth-layout page-enter">
      <div className="auth-art">
        <div className="auth-art-mark"><Box size={27} /></div>
        <p className="eyebrow">MODEL SHARE / MEMBER ACCESS</p>
        <h1>Make useful<br />things. <span>Share them.</span></h1>
        <div className="auth-art-foot"><span>OPEN GEOMETRY / OPEN COMMUNITY</span><LockKeyhole size={16} /></div>
      </div>

      <section className="auth-form-panel">
        <p className="eyebrow">
          {mode === 'login' && 'WELCOME BACK'}
          {mode === 'register' && 'JOIN THE WORKSHOP'}
          {mode === 'forgot-password' && 'ACCOUNT RECOVERY'}
          {mode === 'reset-password' && 'SECURITY UPDATE'}
        </p>

        <h2>
          {mode === 'login' && 'Sign in'}
          {mode === 'register' && 'Create your account'}
          {mode === 'forgot-password' && 'Forgot password'}
          {mode === 'reset-password' && 'Set new password'}
          <span className="heading-stop">.</span>
        </h2>

        {/* ── Forgot-password: email-sent confirmation screen ─────────── */}
        {mode === 'forgot-password' && emailSent ? (
          <div className="auth-email-sent">
            <div className="auth-email-sent-icon"><Mail size={28} /></div>
            <h3>Check your inbox</h3>
            <p>
              If <strong>{email}</strong> is associated with an account, you'll receive a password
              reset link within a few minutes.
            </p>
            <p className="auth-email-sent-hint">
              Don't see it? Check your spam folder.
            </p>
            {developmentResetToken && (
              <>
                <p className="auth-email-sent-hint">Local development reset token:</p>
                <code className="reset-token">{developmentResetToken}</code>
                <Link
                  className="primary-button auth-email-sent-btn"
                  to={`/reset-password?email=${encodeURIComponent(email)}&token=${encodeURIComponent(developmentResetToken)}`}
                >
                  Continue to password reset <ArrowRight size={15} />
                </Link>
              </>
            )}
            <Link className="primary-button auth-email-sent-btn" to="/login">
              Back to Sign in <ArrowRight size={15} />
            </Link>
          </div>
        ) : mode === 'reset-password' && resetDone ? (
          /* ── Reset-password: success confirmation screen ────────────── */
          <div className="auth-email-sent">
            <div className="auth-email-sent-icon" style={{ color: '#3aab5c' }}><Check size={28} /></div>
            <h3>Password updated</h3>
            <p>Your password has been reset successfully. Redirecting you to Sign in…</p>
          </div>
        ) : (
          /* ── Normal form ─────────────────────────────────────────────── */
          <>
            <p className="auth-subtitle">
              {mode === 'login' && 'Pick up where your last build left off.'}
              {mode === 'register' && 'Save uploads, rate models, and share your own designs.'}
              {mode === 'forgot-password' && 'Enter your email and we\'ll send you a link to reset your password.'}
              {mode === 'reset-password' && 'Enter your new password below. The reset token is pre-filled from the link in your email.'}
            </p>

            <form className="form-stack" onSubmit={(event) => void submit(event)}>
              {mode === 'register' && (
                <label>
                  Name
                  <input autoComplete="name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
                </label>
              )}

              <label>
                Email
                <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </label>

              {mode === 'reset-password' && (
                <label>
                  Reset token
                  <input
                    type="text"
                    required
                    placeholder="Paste the token from your email"
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                  />
                </label>
              )}

              {(mode === 'login' || mode === 'register' || mode === 'reset-password') && (
                <label>
                  <div className="label-with-link">
                    <span>{mode === 'reset-password' ? 'New password' : 'Password'}</span>
                    {mode === 'login' && (
                      <Link className="forgot-password-link" to="/forgot-password">
                        Forgot password?
                      </Link>
                    )}
                  </div>
                  <input
                    type="password"
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    minLength={8}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </label>
              )}

              {(mode === 'register' || mode === 'reset-password') && (
                <label>
                  Confirm password
                  <input
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={confirmation}
                    onChange={(e) => setConfirmation(e.target.value)}
                  />
                </label>
              )}

              {currentError && <p className="form-error">{apiErrorMessage(currentError)}</p>}

              <button className="primary-button form-submit" type="submit" disabled={isPending}>
                {isPending && <LoaderCircle className="spin" size={17} />}
                {mode === 'login' && 'Sign in'}
                {mode === 'register' && 'Create account'}
                {mode === 'forgot-password' && 'Send reset link'}
                {mode === 'reset-password' && 'Set new password'}
                <ArrowRight size={16} />
              </button>
            </form>

            <div className="auth-switch-links">
              {mode === 'login' ? (
                <p className="auth-switch">
                  New to the workshop? <Link to="/register">Create an account</Link>
                </p>
              ) : mode === 'register' ? (
                <p className="auth-switch">
                  Already have an account? <Link to="/login">Sign in</Link>
                </p>
              ) : (
                <p className="auth-switch">
                  Remember your password? <Link to="/login">Back to Sign in</Link>
                </p>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  )
}
