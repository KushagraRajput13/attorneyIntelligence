import { useState } from 'react'
import { useAuth } from '../auth/AuthProvider.jsx'
import '../styles/auth.css'

export default function ChangePasswordPage({ firstLogin = true, onCancel, onComplete }) {
  const { changePassword, serviceError } = useAuth()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    if (newPassword !== confirmPassword) {
      setError('The new passwords do not match.')
      return
    }
    setSubmitting(true)
    try {
      await changePassword(currentPassword, newPassword)
      onComplete?.()
    }
    catch (requestError) { setError(requestError.message) }
    finally { setSubmitting(false) }
  }

  return <main className="auth-page">
    <div className="auth-image" aria-hidden="true" />
    <header className="auth-header"><a className="auth-wordmark" href="/">SUITS <span>×</span> AI</a><span className="auth-caption">{firstLogin ? 'SECURE ACCOUNT SETUP' : 'ACCOUNT SECURITY'}</span></header>
    <section className="auth-card">
      <div className="auth-eyebrow"><span /> {firstLogin ? 'FIRST SIGN-IN' : 'PASSWORD SETTINGS'}</div>
      <h1>{firstLogin ? 'Set your password.' : 'Change your password.'}</h1>
      <p className="auth-lede">{firstLogin ? 'Replace the temporary password with one only you know.' : 'Choose a new password. Other active sessions will be signed out.'}</p>
      {(error || serviceError) && <div className="auth-error" role="alert">{error || serviceError}</div>}
      <form onSubmit={handleSubmit}>
        <label htmlFor="current-password">{firstLogin ? 'Temporary password' : 'Current password'}</label>
        <input id="current-password" type="password" autoComplete="current-password" required maxLength={256} value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />
        <label htmlFor="new-password">New password</label>
        <input id="new-password" type="password" autoComplete="new-password" required minLength={14} maxLength={256} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} />
        <label htmlFor="confirm-password">Confirm new password</label>
        <input id="confirm-password" type="password" autoComplete="new-password" required minLength={14} maxLength={256} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
        <p className="password-rule">Use at least 14 characters. A long passphrase is easiest to remember.</p>
        <div className="auth-actions"><button className="auth-submit" type="submit" disabled={submitting}>{submitting ? 'Saving…' : firstLogin ? 'Set password' : 'Update password'} <span>→</span></button>{!firstLogin && <button className="auth-cancel" type="button" onClick={onCancel}>Cancel</button>}</div>
      </form>
      <div className="auth-card-foot"><span className="auth-lock">◆</span> {firstLogin ? 'You’ll stay signed in on this device after setup.' : 'Your password is stored as a one-way salted hash.'}</div>
    </section>
    <footer className="auth-footer"><span>BUILT FOR THE MOMENT THAT MATTERS.</span><span>SUITS × AI · PREVIEW</span></footer>
  </main>
}
