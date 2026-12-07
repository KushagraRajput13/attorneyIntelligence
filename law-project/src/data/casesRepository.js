import { apiRequest } from '../auth/api.js'

export async function listCases() {
  const result = await apiRequest('/cases')
  return result.cases
}

export async function createCase({ title, clientName, matterType, jurisdiction }) {
  const result = await apiRequest('/cases', {
    method: 'POST',
    body: JSON.stringify({
      title: title.trim(),
      client_name: clientName.trim(),
      matter_type: matterType.trim(),
      jurisdiction: jurisdiction.trim(),
    }),
  })
  return result.case
}

export async function updateCase(caseId, changes) {
  const result = await apiRequest(`/cases/${caseId}`, {
    method: 'PATCH',
    body: JSON.stringify(changes),
  })
  return result.case
}

export async function listDocuments(caseId) {
  const result = await apiRequest(`/cases/${caseId}/documents`)
  return result.documents
}

export async function uploadDocument(caseId, file) {
  const form = new FormData()
  form.append('file', file)
  const result = await apiRequest(`/cases/${caseId}/documents`, {
    method: 'POST',
    body: form,
  })
  return result.document
}

export async function deleteDocument(documentId) {
  return apiRequest(`/documents/${documentId}`, { method: 'DELETE' })
}

export async function listMessages(caseId) {
  const result = await apiRequest(`/cases/${caseId}/messages`)
  return result.messages
}

export async function askCase(caseId, question) {
  const result = await apiRequest(`/cases/${caseId}/analyze`, {
    method: 'POST',
    body: JSON.stringify({ question }),
  })
  return result.answer
}
