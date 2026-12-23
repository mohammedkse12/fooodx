import { useState } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../api.js'
import { useAuth } from '../context/AuthContext.jsx'

const roleLabels = { merchant: 'تاجر', Manufacturer: 'مصنع', Admin: 'مدير المنصة' }

// صفحة حسابي: بيانات مختصرة + تسجيل الخروج
export default function AccountPage() {
  const { user, refresh } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const name = user?.username || user?.name || ''

  const logout = async () => {
    setError('')
    setBusy(true)
    try {
      await api.logout()
      await refresh()
      navigate('/login', { replace: true })
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <div className="max-w-md mx-auto bg-white border border-line rounded-2xl p-6 text-center">
      <div className="w-16 h-16 rounded-full bg-primary grid place-items-center text-2xl font-extrabold mx-auto">
        {name.charAt(0)}
      </div>
      <h1 className="font-extrabold text-lg mt-3">{name}</h1>
      <p className="text-sm text-gray-500">{roleLabels[user?.role]}</p>
      <p className="text-xs text-gray-400 mt-4">بقية إعدادات الحساب قيد التطوير.</p>
      {error && <p role="alert" className="text-xs font-bold text-rose-600 mt-4">{error}</p>}
      <button
        type="button"
        onClick={logout}
        disabled={busy}
        className="inline-block mt-5 border border-line rounded-xl px-6 py-2.5 text-sm font-bold text-rose-600 hover:bg-rose-50 cursor-pointer disabled:opacity-50"
      >
        {busy ? 'جارٍ تسجيل الخروج...' : 'تسجيل الخروج'}
      </button>
    </div>
  )
}
