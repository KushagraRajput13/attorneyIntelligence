import { useEffect, useState } from 'react'
import { AuthContext } from './AuthContext.js'
import { apiRequest } from './api.js'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [serviceError, setServiceError] = useState('')

  // On refresh, ask FastAPI whether the session cookie is still valid.
  useEffect(() => {
    let isMounted = true

    apiRequest('/auth/me')
      .then(({ user: currentUser }) => {
        if (isMounted) setUser(currentUser)
      })
      .catch((error) => {
        if (isMounted && error.status !== 401) setServiceError(error.message)
      })
      .finally(() => {
        if (isMounted) setLoading(false)
      })

    return () => { isMounted = false }
  }, [])

  async function signIn(email, password) {
    setServiceError('')
    const result = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
    setUser(result.user)
  }

  async function signUp(name, email, password) {
    setServiceError('')
    const result = await apiRequest('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    })
    if (!result.confirmation_required) setUser(result.user)
    return result
  }

  async function signOut() {
    await apiRequest('/auth/logout', { method: 'POST' })
    setUser(null)
  }

  async function changePassword(currentPassword, newPassword) {
    const result = await apiRequest('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({
        current_password: currentPassword,
        new_password: newPassword,
      }),
    })
    setUser(result.user)
  }

  const value = { user, loading, serviceError, signIn, signUp, signOut, changePassword }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
