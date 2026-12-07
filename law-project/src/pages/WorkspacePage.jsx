import { useEffect, useMemo, useRef, useState } from 'react'
import { listCases, createCase } from '../data/casesRepository.js'
import CaseWorkspace from './CaseWorkspace.jsx'
import Icon from '../components/Icon.jsx'
import '../styles/workspace.css'

export default function WorkspacePage({ user, onLogout, onChangePassword }) {
  const [cases, setCases] = useState([])
  const [selectedCaseId, setSelectedCaseId] = useState(null)
  const [query, setQuery] = useState('')
  const [title, setTitle] = useState('')
  const [clientName, setClientName] = useState('')
  const [matterType, setMatterType] = useState('')
  const [jurisdiction, setJurisdiction] = useState('')
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [showProfile, setShowProfile] = useState(false)
  const [loadingCases, setLoadingCases] = useState(true)
  const [savingCase, setSavingCase] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const searchInput = useRef(null)
  const selectedCase = cases.find((item) => item.id === selectedCaseId) || null
  const initials = user.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()
  const filteredCases = useMemo(() => cases.filter((item) => `${item.title} ${item.client_name} ${item.matter_type} ${item.id}`.toLowerCase().includes(query.toLowerCase())), [cases, query])

  useEffect(() => {
    let mounted = true
    listCases()
      .then((rows) => { if (mounted) setCases(rows) })
      .catch((loadError) => { if (mounted) setError(loadError.message) })
      .finally(() => { if (mounted) setLoadingCases(false) })
    return () => { mounted = false }
  }, [])

  async function submitCase(event) {
    event.preventDefault()
    setError('')
    setSavingCase(true)
    try {
      const newCase = await createCase({ title, clientName, matterType, jurisdiction })
      setCases((current) => [newCase, ...current])
      setSelectedCaseId(newCase.id)
      setTitle('')
      setClientName('')
      setMatterType('')
      setJurisdiction('')
      setShowCreateForm(false)
      setNotice('Case saved to your account.')
      window.setTimeout(() => setNotice(''), 2800)
    } catch (saveError) { setError(saveError.message) }
    finally { setSavingCase(false) }
  }

  async function signOut() {
    try { await onLogout() }
    catch (logoutError) { setError(logoutError.message || 'Could not sign out. Try again.') }
  }

  return <div className="app-shell">
    <div className="office-backdrop" aria-hidden="true" />
    <header className="topbar">
      <button className="wordmark" onClick={() => setSelectedCaseId(null)} aria-label="Suits x AI home">SUITS <span>×</span> AI</button>
      <div className="topbar-right"><span className="preview-chip">PRIVATE WORKSPACE</span><button className="profile-trigger" onClick={() => setShowProfile((value) => !value)} aria-expanded={showProfile}><span className="profile-copy"><b>{user.name}</b><small>{user.email}</small></span><span className="profile-avatar">{initials}</span></button>
        {showProfile && <div className="profile-menu"><div><b>{user.name}</b><small>{user.email}</small></div><button onClick={() => { setShowProfile(false); onChangePassword() }}><Icon name="shield" size={15}/> Change password</button><button onClick={signOut}><Icon name="logout" size={15}/> Sign out</button></div>}
      </div>
    </header>

    <main className={`main-content ${selectedCase ? 'conversation-mode' : 'home-mode'}`}>
      {selectedCase ? <CaseWorkspace
        key={selectedCase.id}
        caseRecord={selectedCase}
        onBack={() => setSelectedCaseId(null)}
        onUpdate={(updated) => setCases((current) => current.map((item) => item.id === updated.id ? updated : item))}
      /> : <>
        <section className="welcome-block"><div className="overline"><span/> THE CASE IS YOURS TO MAKE <span/></div><h1>Good morning, {user.name.split(' ')[0]}.</h1><p className="welcome-subtitle">Your matters, saved to your account. Start with a new case.</p>
          {!showCreateForm ? <button className="start-case-button" onClick={() => setShowCreateForm(true)}><Icon name="plus" size={17}/> Create a case</button> : <form className="case-create-form" onSubmit={submitCase}><div className="case-form-heading"><div><span className="section-overline">NEW MATTER</span><h2>Start with the record.</h2></div><button type="button" onClick={() => setShowCreateForm(false)} aria-label="Close form"><Icon name="close" size={17}/></button></div><label htmlFor="case-title">Case name</label><input id="case-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Mehra v. Northstar Finance" maxLength={160} required/><div className="case-form-row"><div><label htmlFor="client-name">Client name</label><input id="client-name" value={clientName} onChange={(event) => setClientName(event.target.value)} placeholder="Client name" maxLength={120} required/></div><div><label htmlFor="matter-type">Matter type</label><input id="matter-type" value={matterType} onChange={(event) => setMatterType(event.target.value)} placeholder="e.g. Consumer law" maxLength={80} required/></div></div><label htmlFor="jurisdiction">Jurisdiction</label><input id="jurisdiction" value={jurisdiction} onChange={(event) => setJurisdiction(event.target.value)} placeholder="e.g. India, Maharashtra" maxLength={80} required/><button className="send-button" type="submit" disabled={savingCase}>{savingCase ? 'Saving…' : 'Save case'} <Icon name="arrow" size={15}/></button></form>}
          <div className="preview-disclaimer"><Icon name="shield" size={13}/> Case records are limited by the API to your account and explicit case access.</div>
        </section>
        <section className="recent-section"><div className="recent-heading"><div><span className="section-overline">YOUR CASES</span><h2>{loadingCases ? 'Loading matters…' : cases.length ? 'Back to the cases.' : 'Your first matter starts here.'}</h2></div><label className="case-search"><Icon name="search" size={15}/><input ref={searchInput} aria-label="Search cases" placeholder="Search your cases" value={query} onChange={(event) => setQuery(event.target.value)}/></label></div>
          {error && <div className="workspace-error" role="alert">{error}</div>}
          {loadingCases ? <div className="cases-empty">Loading your saved cases…</div> : filteredCases.length ? <div className="recent-grid">{filteredCases.map((item) => <button className="recent-card" key={item.id} onClick={() => setSelectedCaseId(item.id)}><span className="recent-card-top"><span className="matter-id">{item.id.slice(0, 8)}</span><span className="status-pill"><i/>{item.status}</span></span><b className="matter-title">{item.title}</b><span className="matter-client">{item.client_name} <i>·</i> {item.matter_type}</span><span className="matter-footer"><span><Icon name="clock" size={13}/> Updated {new Date(item.updated_at).toLocaleDateString()}</span><Icon name="chevron" size={15}/></span></button>)}</div> : <div className="cases-empty">{query ? 'No cases match that search.' : 'No case records yet. Create your first case above.'}</div>}
          {notice && <div className="workspace-notice" role="status">{notice}</div>}
        </section>
      </>}
    </main>
    <footer className="page-footer"><span>BUILT FOR THE MOMENT THAT MATTERS.</span><span>CONFIDENT. PRECISE. ALWAYS GROUNDED.</span></footer>
  </div>
}
