import { useCallback, useState } from 'react'
import { api } from '../api.js'
import { formatDate, formatMoney } from '../lib/format.js'
import { useLoad } from '../lib/useLoad.js'
import BalanceCard from '../components/BalanceCard.jsx'
import PageHeading from '../components/PageHeading.jsx'
import StatusBadge from '../components/StatusBadge.jsx'

const fetchAll = () => Promise.all([api.getFactoryWallet(), api.getWithdrawals()])

function Row({ label, value, mono }) {
  return (
    <div className="flex justify-between gap-3 text-xs">
      <span className="text-gray-500">{label}</span>
      <strong dir={mono ? 'ltr' : undefined} className={mono ? 'font-mono text-secondary' : ''}>{value || '—'}</strong>
    </div>
  )
}

// محفظة المصنع: الأرباح، وطلب السحب إلى حسابه البنكي المسجل في الملف الشخصي
export default function FactoryWalletPage() {
  const load = useLoad(useCallback(fetchAll, []))
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [saving, setSaving] = useState(false)

  const [wallet, withdrawals] = load.data ?? [null, []]
  const bank = wallet?.bank
  const bankMissing = Boolean(bank) && !(bank.account_name && bank.account_number)
  const available = wallet ? Math.max(0, wallet.balance - wallet.pending_total) : null

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setDone('')
    const value = Number(amount)
    if (!Number.isSafeInteger(value) || value <= 0) {
      setError('أدخل مبلغاً صحيحاً أكبر من صفر.')
      return
    }
    if (available !== null && value > available) {
      setError('المبلغ أكبر من الرصيد المتاح بعد احتساب الطلبات المعلقة.')
      return
    }
    setSaving(true)
    try {
      await api.createWithdrawal({ amount: value, note: note.trim() })
      setAmount('')
      setNote('')
      setDone('تم إرسال طلب السحب إلى الإدارة للمراجعة.')
      await load.reload()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeading title="محفظة المصنع والأرباح" text="إدارة الأرصدة المكتسبة من المبيعات وطلبات السحب البنكي." />

      {load.error && <p role="alert" className="text-sm text-rose-700">{load.error}</p>}

      <BalanceCard
        label="الرصيد المتاح للسحب"
        amount={available}
        caption="المبلغ المتاح بعد خصم طلبات السحب التي لا تزال قيد المراجعة."
        stats={[
          { label: 'إجمالي الرصيد', value: wallet ? wallet.balance : null },
          { label: 'طلبات سحب معلقة', value: wallet ? wallet.pending_total : null, accent: true },
        ]}
      />

      <div className="grid lg:grid-cols-2 gap-6">
        <form onSubmit={submit} className="bg-white border border-line rounded-3xl p-5 space-y-4" noValidate>
          <div>
            <h2 className="font-extrabold">طلب سحب أموال</h2>
            <p className="text-xs text-gray-500 mt-1">تُستخدم بيانات الحساب البنكي المسجلة في ملف المصنع تلقائياً.</p>
          </div>

          <div className="rounded-2xl border border-line bg-paper p-4 space-y-2">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold">بيانات الحساب البنكي المسجل</span>
              <span className="text-[10px] bg-secondary/10 text-secondary px-2 py-0.5 rounded-full font-bold">من الملف الشخصي</span>
            </div>
            <Row label="اسم المصنع" value={bank?.factory_name} />
            <Row label="صاحب الحساب" value={bank?.account_name} />
            <Row label="البنك" value={bank?.bank_name} />
            <Row label="رقم الحساب" value={bank?.account_number} mono />
            {bankMissing && (
              <p role="alert" className="text-[11px] text-rose-600 font-medium pt-1">
                بيانات الحساب البنكي غير مكتملة. استكملها في الملف الشخصي قبل طلب السحب.
              </p>
            )}
          </div>

          <div>
            <label htmlFor="wd-amount" className="block text-xs font-bold text-gray-600 mb-1.5">مبلغ السحب (ج.س)</label>
            <input
              id="wd-amount" type="number" min="1" step="1" inputMode="numeric" value={amount}
              onChange={(e) => setAmount(e.target.value)} placeholder="أدخل المبلغ"
              className="w-full border border-gray-200 rounded-2xl px-4 py-3 text-sm font-bold outline-none focus:border-secondary"
            />
          </div>
          <div>
            <label htmlFor="wd-note" className="block text-xs font-bold text-gray-600 mb-1.5">ملاحظة (اختياري)</label>
            <textarea
              id="wd-note" rows="2" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)}
              placeholder="أي تفاصيل إضافية..."
              className="w-full border border-gray-200 rounded-2xl px-4 py-3 text-sm outline-none focus:border-secondary resize-none"
            />
          </div>

          {error && <p role="alert" className="text-xs font-bold text-rose-600">{error}</p>}
          {done && <p role="status" className="text-xs font-bold text-secondary">{done}</p>}

          <button
            type="submit" disabled={saving || bankMissing}
            className="w-full bg-primary hover:bg-primary-dark text-ink font-extrabold py-3.5 rounded-2xl cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            إرسال طلب السحب
          </button>

          <p className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 text-[11px] leading-5 text-amber-900">
            ينفذ المسؤول التحويل يدوياً إلى الحساب المسجل، ثم يرفق الإيصال ويعتمد الطلب. لن يُخصم المبلغ إلا بعد اعتماد التحويل.
          </p>
        </form>

        <section className="bg-white border border-line rounded-3xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-extrabold">سجل طلبات السحب</h2>
            <button onClick={load.reload} className="text-xs text-secondary font-bold hover:underline cursor-pointer">تحديث</button>
          </div>
          {withdrawals.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-line p-8 text-center text-xs text-gray-500">لا توجد طلبات سحب حتى الآن.</p>
          ) : (
            <ul className="space-y-3 max-h-[500px] overflow-y-auto">
              {withdrawals.map((w) => (
                <li key={w.id} className="border border-line rounded-2xl p-4">
                  <div className="flex justify-between items-start gap-2">
                    <span dir="ltr" className="text-[10px] font-mono text-gray-400">{w.id}</span>
                    <StatusBadge status={w.status} />
                  </div>
                  <div className="flex justify-between items-center mt-3 pt-3 border-t border-line">
                    <strong className="font-extrabold text-secondary">{formatMoney(w.amount)}</strong>
                    <span className="text-[10px] text-gray-400">{formatDate(w.created_at)}</span>
                  </div>
                  {w.note && <p className="text-[11px] text-gray-500 mt-2">ملاحظة: {w.note}</p>}
                  {w.status === 'rejected' && w.reason && <p className="text-[11px] text-rose-700 mt-2">سبب الرفض: {w.reason}</p>}
                  {w.status !== 'pending' && <p className="text-[10px] text-gray-400 mt-2">تاريخ المراجعة: {formatDate(w.reviewed_at)}</p>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
