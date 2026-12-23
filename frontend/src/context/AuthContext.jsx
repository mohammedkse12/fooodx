import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api } from '../api.js'

// يعرف الصفحات من هو المستخدم الحالي: null (زائر) أو { role, username ... }
// الأدوار: merchant (تاجر) | Manufacturer (مصنع) | Admin (مدير)
const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    try {
      setUser(await api.me())
    } catch {
      setUser(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  return <AuthContext.Provider value={{ user, loading, refresh }}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
