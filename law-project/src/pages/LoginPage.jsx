import { useState } from 'react'
import { useAuth } from '../auth/useAuth.js'
import '../styles/auth.css'

export default function LoginPage() {
  const { signIn, signUp, serviceError } = useAuth()
  const [mode, setMode] = useState('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const isSignup = mode === 'signup'

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setSubmitting(true)
    try {
      if (isSignup) {
        const result = await signUp(name, email.trim(), password)
        if (result.confirmation_required) {
          setNotice('Check your email to confirm the account, then sign in.')
          setMode('login')
        }
      }
      else await signIn(email.trim(), password)
    } catch (requestError) {
      setError(requestError.message || 'That request could not be completed.')
    } finally {
      setSubmitting(false)
    }
  }

  return <main className="auth-page">
    <div className="auth-image" aria-hidden="true" />
    <header className="auth-header"><a className="auth-wordmark" href="/">SUITS <span>×</span> AI</a><span className="auth-caption">PRIVATE LEGAL WORKSPACE</span></header>
    <section className="auth-card">
      <div className="auth-eyebrow"><span /> {isSignup ? 'CREATE YOUR ACCOUNT' : 'YOUR WORKSPACE'}</div>
      <h1>{isSignup ? 'Make your entrance.' : 'Welcome back.'}</h1>
      <p className="auth-lede">{isSignup ? 'Create an account to start your private lawyer workspace.' : 'Sign in to get back to your matters.'}</p>
      {(error || serviceError) && <div className="auth-error" role="alert">{error || serviceError}</div>}
      {notice && <div className="auth-notice" role="status">{notice}</div>}
      <form onSubmit={handleSubmit}>
        {isSignup && <><label htmlFor="signup-name">Full name</label><input id="signup-name" autoComplete="name" minLength={2} maxLength={120} required placeholder="Your name" value={name} onChange={(event) => setName(event.target.value)} /></>}
        <label htmlFor="login-email">Work email</label><input id="login-email" type="email" autoComplete="username" required maxLength={254} placeholder="you@yourfirm.com" value={email} onChange={(event) => setEmail(event.target.value)} />
        <label htmlFor="login-password">Password</label><input id="login-password" type="password" autoComplete={isSignup ? 'new-password' : 'current-password'} required minLength={isSignup ? 14 : 1} maxLength={256} placeholder={isSignup ? 'At least 14 characters' : 'Enter your password'} value={password} onChange={(event) => setPassword(event.target.value)} />
        {isSignup && <p className="password-rule">Use at least 14 characters. A long passphrase is easiest to remember.</p>}
        <button className="auth-submit" type="submit" disabled={submitting}>{submitting ? 'Working…' : isSignup ? 'Create account' : 'Sign in'} <span>→</span></button>
      </form>
      <div className="auth-links"><button onClick={() => { setError(''); setMode(isSignup ? 'login' : 'signup') }}>{isSignup ? 'Already have an account? Sign in' : 'New here? Create an account'}</button></div>
      <div className="auth-card-foot"><span className="auth-lock">◆</span> Your case records are restricted to your account.</div>
    </section>
    <footer className="auth-footer"><span>BUILT FOR THE MOMENT THAT MATTERS.</span><span>SUITS × AI · PREVIEW</span></footer>
  </main>
}
