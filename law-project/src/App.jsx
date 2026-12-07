import { AuthProvider, useAuth } from './auth/AuthProvider.jsx'
import ChangePasswordPage from './pages/ChangePasswordPage.jsx'
import LoginPage from './pages/LoginPage.jsx'
import AccessManagementPage from './pages/AccessManagementPage.jsx'
import WorkspacePage from './pages/WorkspacePage.jsx'
import { useState } from 'react'

function AuthenticatedApp() {
  const { user, loading, logout } = useAuth()
  const [showAccessManagement, setShowAccessManagement] = useState(false)
  const [showPasswordSettings, setShowPasswordSettings] = useState(false)

  if (loading) return <main className="auth-loading"><span className="loading-mark">S</span><p>Opening your office…</p></main>
  if (!user) return <LoginPage />
  if (user.password_change_required) return <ChangePasswordPage firstLogin />
  if (showAccessManagement && user.role === 'admin') return <AccessManagementPage user={user} onBack={() => setShowAccessManagement(false)} onLogout={logout} />
  if (showPasswordSettings) return <ChangePasswordPage firstLogin={false} onCancel={() => setShowPasswordSettings(false)} onComplete={() => setShowPasswordSettings(false)} />
  return <WorkspacePage user={user} onLogout={logout} onManageAccess={() => setShowAccessManagement(true)} onChangePassword={() => setShowPasswordSettings(true)} />
}

export default function App() {
  return <AuthProvider><AuthenticatedApp /></AuthProvider>
}
