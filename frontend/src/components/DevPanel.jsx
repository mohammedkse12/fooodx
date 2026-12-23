import { useState } from 'react'
import { dev } from '../api.js'
import { useAuth } from '../context/AuthContext.jsx'

// لوحة للتجربة فقط: تغيّر الدور والديون دون خادم. لا تظهر عند الاتصال بالخادم الحقيقي.
export default function DevPanel() {
  const { refresh } = useAuth()
  const [open, setOpen] = useState(false)
  const [, rerender] = useState(0)
  if (!dev) return null

  const session = dev.getSession()
  const change = async (patch) => {
    dev.setSession(patch)
    rerender((n) => n + 1)
    await refresh()
  }

  return (
    <div className="fixed bottom-20 left-3 z-50 text-xs">
      <button onClick={() => setOpen(!open)} className="bg-ink text-white rounded-full px-3 py-1.5 font-bold cursor-pointer">
        أدوات التجربة
      </button>
      {open && (
        <div className="mt-2 bg-ink text-white rounded-2xl p-3 space-y-2 w-52">
          <label className="block">
            الدور
            <select
              value={session.role ?? ''}
              onChange={(e) => change({ role: e.target.value || null })}
              className="block w-full mt-1 bg-white text-ink rounded-lg px-2 py-1"
            >
              <option value="">زائر</option>
              <option value="merchant">تاجر</option>
              <option value="Manufacturer">مصنع</option>
            </select>
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={session.hasDebt} onChange={(e) => change({ hasDebt: e.target.checked })} />
            عليه ديون سابقة
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={!session.factoryBankComplete} onChange={(e) => change({ factoryBankComplete: !e.target.checked })} />
            حساب المصنع البنكي ناقص
          </label>
          <p>رصيد التاجر: {session.balance.toLocaleString('en-US')}</p>
          <p className="text-white/70">قرار المدير على آخر طلب معلق:</p>
          <div className="grid grid-cols-2 gap-1">
            <button onClick={() => { dev.reviewTopup('approved'); change({}) }} className="bg-secondary rounded-lg py-1 cursor-pointer">قبول شحن</button>
            <button onClick={() => { dev.reviewTopup('rejected'); change({}) }} className="bg-rose-700 rounded-lg py-1 cursor-pointer">رفض شحن</button>
            <button onClick={() => { dev.reviewWithdrawal('approved'); change({}) }} className="bg-secondary rounded-lg py-1 cursor-pointer">قبول سحب</button>
            <button onClick={() => { dev.reviewWithdrawal('rejected'); change({}) }} className="bg-rose-700 rounded-lg py-1 cursor-pointer">رفض سحب</button>
          </div>
          <button onClick={() => { dev.reset(); change({}) }} className="underline cursor-pointer">إعادة ضبط كل البيانات</button>
        </div>
      )}
    </div>
  )
}
