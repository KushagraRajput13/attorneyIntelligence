import { useEffect, useState } from 'react'
import {
  askCase,
  deleteDocument,
  listDocuments,
  listMessages,
  updateCase,
  uploadDocument,
} from '../data/casesRepository.js'
import Icon from '../components/Icon.jsx'
import '../styles/case-workspace.css'

export default function CaseWorkspace({ caseRecord, onBack, onUpdate }) {
  const [documents, setDocuments] = useState([])
  const [messages, setMessages] = useState([])
  const [clientContext, setClientContext] = useState(caseRecord.client_context || '')
  const [lawyerNotes, setLawyerNotes] = useState(caseRecord.lawyer_notes || '')
  const [question, setQuestion] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([listDocuments(caseRecord.id), listMessages(caseRecord.id)])
      .then(([savedDocuments, savedMessages]) => {
        if (!active) return
        setDocuments(savedDocuments)
        setMessages(savedMessages)
      })
      .catch((requestError) => { if (active) setError(requestError.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [caseRecord.id])

  async function saveContext(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const saved = await updateCase(caseRecord.id, { client_context: clientContext, lawyer_notes: lawyerNotes })
      onUpdate(saved)
    } catch (requestError) { setError(requestError.message) }
    finally { setBusy(false) }
  }

  async function addFile(event) {
    const file = event.target.files?.[0]
    if (!file) return
    setBusy(true)
    setError('')
    try {
      const document = await uploadDocument(caseRecord.id, file)
      setDocuments((current) => [...current, document])
    } catch (requestError) { setError(requestError.message) }
    finally { setBusy(false); event.target.value = '' }
  }

  async function removeFile(documentId) {
    setBusy(true)
    setError('')
    try {
      await deleteDocument(documentId)
      setDocuments((current) => current.filter((document) => document.id !== documentId))
    } catch (requestError) { setError(requestError.message) }
    finally { setBusy(false) }
  }

  async function sendQuestion(event) {
    event.preventDefault()
    if (!question.trim()) return
    setBusy(true)
    setError('')
    try {
      await askCase(caseRecord.id, question)
      setQuestion('')
      setMessages(await listMessages(caseRecord.id))
    } catch (requestError) { setError(requestError.message) }
    finally { setBusy(false) }
  }

  return <section className="case-detail">
    <button className="case-back" onClick={onBack}>← All cases</button>
    <div className="case-detail-card">
      <span className="section-overline">PRIVATE CASE FILE</span>
      <h1>{caseRecord.title}</h1>
      <div className="case-detail-meta"><span>Client: {caseRecord.client_name}</span><span>Type: {caseRecord.matter_type}</span><span>Jurisdiction: {caseRecord.jurisdiction || 'Not set'}</span><span>Status: {caseRecord.status}</span></div>
    </div>

    <form className="case-notes-form" onSubmit={saveContext}>
      <span className="section-overline">CASE CONTEXT</span>
      <label htmlFor="client-context">Client's account <small>Unverified until supported by evidence</small></label>
      <textarea id="client-context" value={clientContext} onChange={(event) => setClientContext(event.target.value)} maxLength={20000} placeholder="What does the client say happened? Include dates and important details." />
      <label htmlFor="lawyer-notes">Lawyer notes</label>
      <textarea id="lawyer-notes" value={lawyerNotes} onChange={(event) => setLawyerNotes(event.target.value)} maxLength={20000} placeholder="Your verified facts, concerns, and current questions." />
      <button className="case-action-button" disabled={busy}>{busy ? 'Working…' : 'Save context'}</button>
    </form>

    <section className="case-files-panel">
      <div className="case-panel-heading"><div><span className="section-overline">CASE DOCUMENTS</span><h2>Documents and evidence</h2></div>
        <label className="case-action-button upload-button">Upload file<input type="file" accept=".pdf,.docx,.png,.jpg,.jpeg" onChange={addFile} disabled={busy} /></label>
      </div>
      <p className="case-privacy-note">Private storage · PDF, DOCX, PNG, or JPG · 15 MB max</p>
      {loading ? <p>Loading case records…</p> : documents.length ? <ul className="case-document-list">{documents.map((document) => <li key={document.id}>
        <a href={`/api/documents/${document.id}/file`}><Icon name="briefcase" size={15}/><span>{document.original_filename}<small>{Math.ceil(document.size_bytes / 1024)} KB{document.image_count ? ` · ${document.image_count} image regions; review OCR manually` : ''}</small></span></a>
        <button type="button" onClick={() => removeFile(document.id)} disabled={busy} aria-label={`Delete ${document.original_filename}`}>Delete</button>
      </li>)}</ul> : <p>No files yet. Upload the documents you want Gemma to review.</p>}
    </section>

    <section className="case-chat-panel">
      <span className="section-overline">GEMMA CASE REVIEW</span>
      <div className="case-chat-history">{messages.map((message) => <article className={`case-message ${message.role}`} key={message.id}>
        <b>{message.role === 'user' ? 'You' : 'Suits × AI · Draft'}</b><p>{message.content}</p>
      </article>)}{!messages.length && <p>Ask a focused question about the saved case record. Gemma will identify uncertainties and avoid inventing legal citations.</p>}</div>
      <form className="case-question-form" onSubmit={sendQuestion}>
        <textarea value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={4000} placeholder="What facts need verification? What should I ask at the next meeting?" />
        <button className="case-action-button" disabled={busy || !question.trim()}>{busy ? 'Reviewing…' : 'Ask Gemma'} <Icon name="arrow" size={15}/></button>
      </form>
      <p className="case-privacy-note">Case context and extracted text are sent to Google Gemma for analysis. Use only with firm approval. AI output is a draft; verify all legal authorities.</p>
    </section>
    {error && <div className="workspace-error" role="alert">{error}</div>}
  </section>
}
