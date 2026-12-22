import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api, setUnauthorizedHandler, tokenStore } from './api'
import { normalizeRole } from './roles'

const AuthCtx = createContext(null)
export const useAuth = () => useContext(AuthCtx)

function readUser() {
  try {
    return JSON.parse(localStorage.getItem('erp_user'))
  } catch {
    return null
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => (tokenStore.get() ? readUser() : null))

  const logout = useCallback(() => {
    tokenStore.clear()
    setUser(null)
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(logout)
  }, [logout])

  const login = async (eposta, sifre) => {
    const d = await api.post('/kullanicilar/login', { eposta, sifre })
    tokenStore.set(d.access_token)
    const u = { id: d.kullanici_id, ad: d.ad_soyad, rawRole: d.rol, role: normalizeRole(d.rol) }
    localStorage.setItem('erp_user', JSON.stringify(u))
    setUser(u)
  }

  return <AuthCtx.Provider value={{ user, login, logout }}>{children}</AuthCtx.Provider>
}
