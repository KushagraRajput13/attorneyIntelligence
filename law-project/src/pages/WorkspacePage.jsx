import { useMemo, useRef, useState } from 'react'
import { sampleCaseFiles, demoCases } from '../data/demoCases.js'
import Icon from '../components/Icon.jsx'
import '../styles/workspace.css'

export default function WorkspacePage({ user, onLogout, onManageAccess, onChangePassword }) {
  const [cases, setCases] = useState(demoCases)
  const [selectedId, setSelectedId] = useState(null)
  const [caseQuery, setCaseQuery] = useState('')
  const [message, setMessage] = useState('')
  const [messagesByCase, setMessagesByCase] = useState({})
  const [filesByCase, setFilesByCase] = useState({})
  const [showProfile, setShowProfile] = useState(false)
  const [showSources, setShowSources] = useState(true)
  const [notice, setNotice] = useState('')
  const [loggingOut, setLoggingOut] = useState(false)
  const fileInput = useRef(null)
  const selectedCase = cases.find((item) => item.id === selectedId) || null
  const messages = messagesByCase[selectedId] || []
  const files = filesByCase[selectedId] || []
  const displayedFiles = selectedId === demoCases[0].id ? [...sampleCaseFiles, ...files] : files
  const filteredCases = useMemo(() => cases.filter((item) => `${item.title} ${item.client} ${item.type} ${item.id}`.toLowerCase().includes(caseQuery.toLowerCase())), [cases, caseQuery])
  const initials = user.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()

  function notify(text) {
    setNotice(text)
    window.setTimeout(() => setNotice(''), 3400)
  }

  function createCase() {
    const id = `C-${2050 + cases.length}`
    const newCase = { id, title: 'New case workspace', client: 'Add client name', type: 'Uncategorized', date: 'Just now', status: 'Active', color: 'violet', initials: 'NC', hearing: 'No hearing date set' }
    setCases((current) => [newCase, ...current])
    setSelectedId(id)
    setMessage('')
    notify('Preview workspace created. Case records are not connected to the API yet.')
  }

  function openCase(id) {
    setSelectedId(id)
    setMessage('')
  }

  function submitMessage(event) {
    event.preventDefault()
    if (!message.trim()) return
    const targetId = selectedId || 'new-conversation'
    if (!selectedId) setSelectedId(targetId)
    setMessagesByCase((current) => ({ ...current, [targetId]: [...(current[targetId] || []), { text: message.trim(), time: 'Just now' }] }))
    setMessage('')
    notify('Preview only: connect the case analysis service to generate a response.')
  }

  function addFiles(event) {
    const additions = Array.from(event.target.files || []).map((file) => ({ name: file.name, meta: `${(file.size / 1024 / 1024).toFixed(1)} MB · Browser preview only`, icon: file.name.toLowerCase().endsWith('.docx') ? 'DOC' : 'PDF', tone: file.name.toLowerCase().endsWith('.docx') ? 'doc' : 'pdf' }))
    const targetId = selectedId || 'new-conversation'
    if (!selectedId) setSelectedId(targetId)
    setFilesByCase((current) => ({ ...current, [targetId]: [...(current[targetId] || []), ...additions] }))
    if (additions.length) notify(`${additions.length} file${additions.length > 1 ? 's' : ''} selected in this browser preview.`)
    event.target.value = ''
  }

  function selectSuggestion(prompt) {
    setMessage(prompt)
    document.querySelector('.prompt-composer textarea')?.focus()
  }

  async function signOut() {
    setLoggingOut(true)
    try { await onLogout() }
    catch { notify('Signed out of this browser view. The API could not confirm session revocation.') }
    finally { setLoggingOut(false) }
  }

  const hasConversation = Boolean(selectedId)
  const caseName = selectedCase?.title || 'New conversation'

  return <div className="app-shell">
    <div className="office-backdrop" aria-hidden="true" />
    <header className="topbar">
      <button className="wordmark" onClick={() => { setSelectedId(null); setMessage('') }} aria-label="Suits x AI home">SUITS <span>×</span> AI</button>
      <div className="topbar-right"><span className="preview-chip">CASE DEMO</span><button className="profile-trigger" onClick={() => setShowProfile((value) => !value)} aria-expanded={showProfile}><span className="profile-copy"><b>{user.name}</b><small>{user.role === 'admin' ? 'Firm Administrator' : 'Lawyer'}</small></span><span className="profile-avatar">{initials}</span></button>
        {showProfile && <div className="profile-menu"><div><b>{user.name}</b><small>{user.email}</small></div><button onClick={() => { setShowProfile(false); onChangePassword() }}><Icon name="shield" size={15}/> Change password</button>{user.role === 'admin' && <button onClick={() => { setShowProfile(false); onManageAccess() }}><Icon name="briefcase" size={15}/> Manage lawyer access</button>}<button onClick={signOut} disabled={loggingOut}><Icon name="logout" size={15} /> {loggingOut ? 'Signing out…' : 'Sign out'}</button></div>}
      </div>
    </header>

    <main className={`main-content ${hasConversation ? 'conversation-mode' : 'home-mode'}`}>
      {!hasConversation ? <>
        <section className="welcome-block"><div className="overline"><span /> THE CASE IS YOURS TO MAKE <span /></div><h1>Good morning, {user.name.split(' ')[0]}.</h1><p className="welcome-subtitle">The room is yours. What are we working on?</p>
          <form className="prompt-composer" onSubmit={submitMessage}><textarea aria-label="Ask about a case" placeholder="Ask a question, outline the facts, or start with a case..." rows={3} value={message} onChange={(event) => setMessage(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form.requestSubmit() } }} /><div className="composer-bottom"><div className="composer-tools"><button type="button" onClick={() => fileInput.current?.click()}><Icon name="paperclip" size={16} /> Add files</button><input ref={fileInput} className="visually-hidden" type="file" accept=".pdf,.docx" multiple onChange={addFiles} /><span className="tool-divider"/><span className="private-hint"><Icon name="shield" size={14}/> Session protected · case storage pending</span></div><button type="submit" className="send-button" aria-label="Start analysis" disabled={!message.trim()}><span>Start analysis</span><Icon name="send" size={15}/></button></div></form>
          <div className="suggestions"><button onClick={() => selectSuggestion('Summarize the key facts and evidence in this case.')}>Summarize case</button><button onClick={() => selectSuggestion('Find legal authorities relevant to the facts I provide.')}>Find legal authorities</button><button onClick={() => selectSuggestion('Help me prepare focused questions for my client.')}>Prepare client questions</button></div><div className="preview-disclaimer"><Icon name="shield" size={13}/> Sign-in is active. Case data and uploads below are demo-only and remain in this browser session.</div>
        </section>
        <section className="recent-section"><div className="recent-heading"><div><span className="section-overline">DEMO MATTERS</span><h2>Back to the cases.</h2></div><label className="case-search"><Icon name="search" size={15}/><input aria-label="Search demo cases" placeholder="Search matters" value={caseQuery} onChange={(event) => setCaseQuery(event.target.value)}/></label></div>
          <div className="recent-grid">{filteredCases.slice(0, 4).map((item) => <button className="recent-card" key={item.id} onClick={() => openCase(item.id)}><span className="recent-card-top"><span className="matter-id">{item.id}</span><span className={`status-pill ${item.status.toLowerCase()}`}><i/>{item.status}</span></span><b className="matter-title">{item.title}</b><span className="matter-client">{item.client} <i>·</i> {item.type}</span><span className="matter-footer"><span><Icon name="clock" size={13}/> {item.hearing}</span><Icon name="chevron" size={15}/></span></button>)}</div>
          <button className="view-all" onClick={createCase}><Icon name="plus" size={14}/> Create a case workspace</button>
        </section>
      </> : <>
        <div className="chat-topline"><button onClick={() => { setSelectedId(null); setMessage('') }}>← All matters</button><span>{selectedCase ? `${selectedCase.id} · ${selectedCase.title}` : caseName}</span><button className="materials-toggle" onClick={() => setShowSources((value) => !value)}><Icon name="file" size={15}/> Case materials</button></div>
        <div className={`chat-workspace ${showSources ? '' : 'without-sources'}`}><section className="chat-column"><div className="chat-scroll"><div className="chat-intro"><div className="assistant-stamp">S</div><div><div className="assistant-label">SUITS × AI <span>CASE ANALYST</span></div><h1>{caseName}</h1><p>Sharp analysis starts with the record. I’ll separate what’s supported, what’s disputed, and what we still need to know.</p></div></div>
          {selectedCase?.id === demoCases[0].id && <div className="brief-card"><div className="brief-card-head"><div><span className="brief-kicker">DEMO PREVIEW · SAMPLE DATA</span><h2>Consumer finance dispute</h2></div><span className="status-pill review"><i/>Draft</span></div><p>The sample complaint alleges that Northstar Finance continued collection activity after the account was disputed. The sample correspondence includes a written dispute dated 14 March and a follow-up notice dated 2 April.</p><button className="inline-citation" onClick={() => notify('Source preview is not connected yet.')}><span>1</span> Consumer_Complaint.pdf · p. 3 <Icon name="arrow" size={13}/></button><div className="brief-divider"/><div className="brief-section-label">POINTS TO VERIFY</div><ul><li>Confirm when the client received the account validation notice.</li><li>Check whether the 2 April communication came before or after the dispute.</li></ul><button className="inline-citation" onClick={() => notify('Source preview is not connected yet.')}><span>2</span> Email_Correspondence.docx · pp. 4–6 <Icon name="arrow" size={13}/></button><div className="brief-foot"><Icon name="shield" size={14}/> Sample only · verify source documents before relying on analysis.</div></div>}
          {messages.map((item, index) => <div className="user-message" key={`${item.time}-${index}`}><span className="user-message-avatar">{initials}</span><div><div className="user-message-label">{user.name.toUpperCase()} <small>{item.time}</small></div><p>{item.text}</p><small className="connection-note">Analysis service is not connected yet. This message stays in this page session.</small></div></div>)}
          {files.map((file, index) => <div className="chat-file" key={`${file.name}-${index}`}><span className={`file-type ${file.tone}`}>{file.icon}</span><span><b>{file.name}</b><small>{file.meta}</small></span></div>)}
        </div><form className="chat-composer" onSubmit={submitMessage}><textarea aria-label="Continue case conversation" placeholder="Make the next move. Ask about facts, evidence, or law..." value={message} onChange={(event) => setMessage(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form.requestSubmit() } }} rows={2}/><div><button type="button" onClick={() => fileInput.current?.click()}><Icon name="paperclip" size={15}/> Attach</button><input ref={fileInput} className="visually-hidden" type="file" accept=".pdf,.docx" multiple onChange={addFiles}/><span>Source-grounded analysis · coming next</span><button className="chat-send" type="submit" aria-label="Send" disabled={!message.trim()}><Icon name="send" size={15}/></button></div></form><p className="chat-disclaimer">Review every source and legal authority before relying on analysis.</p></section>
          {showSources && <aside className="materials-panel"><div className="materials-header"><span className="section-overline">CASE FILE</span><h2>Materials <i>{displayedFiles.length}</i></h2></div><label className="materials-search"><Icon name="search" size={14}/><input placeholder="Search materials" aria-label="Search materials"/></label><div className="group-heading">DOCUMENTS <i>{displayedFiles.length}</i></div>{displayedFiles.length ? displayedFiles.map((file, index) => <button key={`${file.name}-${index}`} className="material-row" onClick={() => notify('Document preview is not connected yet.')}><span className={`file-type ${file.tone}`}>{file.icon}</span><span><b>{file.name}</b><small>{file.meta}</small></span><Icon name="more" size={15}/></button>) : <p className="empty-materials">No documents in this case yet. Add the record and we’ll start there.</p>}<button className="upload-button" onClick={() => fileInput.current?.click()}><Icon name="plus" size={15}/> Add case documents</button><div className="research-card"><span className="section-overline">LEGAL RESEARCH</span><h3>Authority wins the room.</h3><p>Jurisdiction-specific provisions, linked to their authoritative source text.</p><button onClick={() => notify('Choose a jurisdiction before enabling legal research.')}>Set jurisdiction <Icon name="chevron" size={13}/></button></div></aside>}
        </div>
      </>}
    </main>
    <footer className="page-footer"><span>BUILT FOR THE MOMENT THAT MATTERS.</span><span>CONFIDENT. PRECISE. ALWAYS GROUNDED.</span></footer>
    {notice && <div className="toast" role="status"><Icon name="shield" size={15}/>{notice}<button aria-label="Dismiss" onClick={() => setNotice('')}><Icon name="close" size={14}/></button></div>}
  </div>
}
