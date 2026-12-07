import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '../auth/api.js'
import Icon from '../components/Icon.jsx'
import '../styles/admin.css'

export default function AccessManagementPage({ user, onBack, onLogout }) {
  const [lawyers, setLawyers] = useState([])
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [temporaryPassword, setTemporaryPassword] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const loadLawyers = useCallback(async () => {
    try {
      const result = await apiRequest('/admin/lawyers')
      setLawyers(result.lawyers)
      setError('')
    } catch (requestError) { setError(requestError.message) }
  }, [])

  useEffect(() => { loadLawyers() }, [loadLawyers])

  async function createLawyer(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setTemporaryPassword('')
    setNotice('')
    try {
      const result = await apiRequest('/admin/lawyers', { method: 'POST', body: JSON.stringify({ name, email }) })
      setTemporaryPassword(result.temporary_password)
      setNotice(`Account created for ${result.email}. Share the temporary password through a secure channel.`)
      setName('')
      setEmail('')
      await loadLawyers()
    } catch (requestError) { setError(requestError.message) }
    finally { setBusy(false) }
  }

  async function resetPassword(lawyer) {
    if (!window.confirm(`Reset the password for ${lawyer.full_name}? Their existing sessions will be revoked.`)) return
    setBusy(true)
    setError('')
    setTemporaryPassword('')
    setNotice('')
    try {
      const result = await apiRequest(`/admin/lawyers/${lawyer.id}/reset-password`, { method: 'POST' })
      setTemporaryPassword(result.temporary_password)
      setNotice(`Temporary password created for ${lawyer.email}. It is shown once; share it securely.`)
      await loadLawyers()
    } catch (requestError) { setError(requestError.message) }
    finally { setBusy(false) }
  }

  async function setAccess(lawyer, isActive) {
    const action = isActive ? 'restore access for' : 'revoke access for'
    if (!window.confirm(`Are you sure you want to ${action} ${lawyer.full_name}?`)) return
    setBusy(true)
    setError('')
    setTemporaryPassword('')
    setNotice('')
    try {
      await apiRequest(`/admin/lawyers/${lawyer.id}/access`, { method: 'PATCH', body: JSON.stringify({ is_active: isActive }) })
      setNotice(`${lawyer.full_name}’s access was ${isActive ? 'restored' : 'revoked'}.`)
      await loadLawyers()
    } catch (requestError) { setError(requestError.message) }
    finally { setBusy(false) }
  }

  async function copyPassword() {
    try { await navigator.clipboard.writeText(temporaryPassword); setNotice('Temporary password copied. Share it securely.') }
    catch { setError('Could not copy to clipboard. Select the password and copy it manually.') }
  }

  async function signOut() {
    try { await onLogout() }
    catch (requestError) { setError(requestError.message || 'Could not revoke the current session.') }
  }

  const initials = user.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()

  return <main className="admin-page">
    <div className="office-backdrop" aria-hidden="true" />
    <header className="admin-topbar"><button className="wordmark" onClick={onBack}>SUITS <span>×</span> AI</button><div className="admin-user"><span>{user.name} · Administrator</span><span className="profile-avatar">{initials}</span><button onClick={signOut}>Sign out</button></div></header>
    <section className="admin-content"><button className="admin-back" onClick={onBack}>← Back to workspace</button><div className="admin-title"><span className="section-overline">FIRM ADMINISTRATION</span><h1>Manage lawyer access.</h1><p>Provision accounts for this firm, reset credentials, or revoke access. Changes are recorded in the audit log.</p></div>
      {error && <div className="admin-alert error" role="alert">{error}</div>}{notice && <div className="admin-alert success" role="status">{notice}</div>}
      {temporaryPassword && <div className="temp-password-box"><div><b>Temporary password</b><p>{temporaryPassword}</p><small>The lawyer must replace this on first sign-in. This value won’t be shown again.</small></div><button onClick={copyPassword}>Copy password</button></div>}
      <div className="admin-grid"><form className="admin-card invite-card" onSubmit={createLawyer}><span className="section-overline">NEW ACCOUNT</span><h2>Bring counsel in.</h2><label htmlFor="lawyer-name">Full name</label><input id="lawyer-name" autoComplete="name" minLength={2} maxLength={120} required value={name} onChange={(event) => setName(event.target.value)} placeholder="Lawyer name"/><label htmlFor="lawyer-email">Work email</label><input id="lawyer-email" type="email" autoComplete="email" maxLength={254} required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="lawyer@yourfirm.com"/><p className="admin-help">A temporary password is generated automatically. Share it through a secure channel; it is shown once.</p><button className="admin-primary" disabled={busy}>Create lawyer account <Icon name="plus" size={15}/></button></form>
        <section className="admin-card lawyers-card"><div className="lawyers-heading"><div><span className="section-overline">YOUR FIRM</span><h2>Lawyers <i>{lawyers.length}</i></h2></div><button onClick={loadLawyers} aria-label="Refresh lawyer list"><Icon name="more" size={17}/></button></div>{lawyers.length === 0 ? <p className="admin-empty">No lawyer accounts have been added yet.</p> : <div className="lawyer-list">{lawyers.map((lawyer) => <article className={`lawyer-row ${lawyer.is_active ? '' : 'disabled-lawyer'}`} key={lawyer.id}><span className="lawyer-avatar">{lawyer.full_name.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span><span className="lawyer-identity"><b>{lawyer.full_name}</b><small>{lawyer.email}</small><small className="account-status">{lawyer.is_active ? 'Access active' : 'Access revoked'}{lawyer.password_change_required ? ' · password setup required' : ''}</small></span><div className="lawyer-actions"><button disabled={busy || !lawyer.is_active} onClick={() => resetPassword(lawyer)}>Reset password</button><button className={lawyer.is_active ? 'revoke-action' : 'restore-action'} disabled={busy} onClick={() => setAccess(lawyer, !lawyer.is_active)}>{lawyer.is_active ? 'Revoke access' : 'Restore access'}</button></div></article>)}</div>}</section></div>
      <div className="admin-security-note"><Icon name="shield" size={16}/><span><b>Access is checked on the server.</b> Revoking an account immediately invalidates its current sessions. Case sharing will require an explicit membership grant.</span></div>
    </section>
  </main>
}
