import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { apiRequest } from './api.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [serviceError, setServiceError] = useState('')

  useEffect(() => {
    let mounted = true
    apiRequest('/auth/me')
      .then(({ user: currentUser }) => { if (mounted) setUser(currentUser) })
      .catch((error) => {
        if (!mounted || error.status === 401) return
        setServiceError(error.message)
      })
      .finally(() => { if (mounted) setLoading(false) })
    return () => { mounted = false }
  }, [])

  const login = useCallback(async (email, password) => {
    setServiceError('')
    const result = await apiRequest('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) })
    setUser(result.user)
    return result.user
  }, [])

  const logout = useCallback(async () => {
    await apiRequest('/auth/logout', { method: 'POST' })
    setUser(null)
  }, [])

  const changePassword = useCallback(async (currentPassword, newPassword) => {
    const result = await apiRequest('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
    })
    setUser(result.user)
    return result.user
  }, [])

  const value = useMemo(() => ({ user, loading, serviceError, login, logout, changePassword }), [user, loading, serviceError, login, logout, changePassword])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within AuthProvider.')
  return context
}
