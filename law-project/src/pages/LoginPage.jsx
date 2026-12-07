import { useState } from 'react'
import { useAuth } from '../auth/AuthProvider.jsx'
import '../styles/auth.css'

export default function LoginPage() {
  const { login, serviceError } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try { await login(email.trim(), password) }
    catch (requestError) { setError(requestError.message) }
    finally { setSubmitting(false) }
  }

  return <main className="auth-page">
    <div className="auth-image" aria-hidden="true" />
    <header className="auth-header"><a className="auth-wordmark" href="/">SUITS <span>×</span> AI</a><span className="auth-caption">PRIVATE LEGAL WORKSPACE</span></header>
    <section className="auth-card">
      <div className="auth-eyebrow"><span /> AUTHORIZED PERSONNEL ONLY</div>
      <h1>Welcome back.</h1>
      <p className="auth-lede">Your cases are waiting. Let’s get to work.</p>
      {(error || serviceError) && <div className="auth-error" role="alert">{error || serviceError}</div>}
      <form onSubmit={handleSubmit}>
        <label htmlFor="login-email">Work email</label>
        <input id="login-email" type="email" autoComplete="username" required maxLength={254} placeholder="you@yourfirm.com" value={email} onChange={(event) => setEmail(event.target.value)} />
        <label htmlFor="login-password">Password</label>
        <input id="login-password" type="password" autoComplete="current-password" required maxLength={256} placeholder="Enter your password" value={password} onChange={(event) => setPassword(event.target.value)} />
        <button className="auth-submit" type="submit" disabled={submitting}>{submitting ? 'Signing in…' : 'Sign in'} <span>→</span></button>
      </form>
      <div className="auth-card-foot"><span className="auth-lock">◆</span> Accounts are provisioned by your firm administrator.</div>
    </section>
    <footer className="auth-footer"><span>BUILT FOR THE MOMENT THAT MATTERS.</span><span>SUITS × AI · PREVIEW</span></footer>
  </main>
}
