import { useCallback, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { api } from '../api.js'
import { formatDate, formatMoney } from '../lib/format.js'
import { useLoad } from '../lib/useLoad.js'
import BalanceCard from '../components/BalanceCard.jsx'
import PageHeading from '../components/PageHeading.jsx'
import StatusBadge from '../components/StatusBadge.jsx'

const quickAmounts = [10000, 50000, 100000]
const typeLabels = { topup: 'شحن رصيد', order: 'دفع طلب', refund: 'استرداد', debt_payment: 'سداد دين' }

const fetchAll = () => Promise.all([api.getWallet(), api.getTopups(), api.getTransactions(), api.getDebts()])

// محفظة التاجر: الرصيد، طلب شحن، الديون، وسجل الحركات
export default function WalletPage() {
  const navigate = useNavigate()
  const load = useLoad(useCallback(fetchAll, []))
  const [amount, setAmount] = useState('')
  const [formError, setFormError] = useState('')
  const [debtMessage, setDebtMessage] = useState({ id: null, text: '' })
  const [paying, setPaying] = useState(null)

  const [wallet, topups, transactions, debts] = load.data ?? [null, [], [], []]

  const continueTopup = (event) => {
    event.preventDefault()
    const value = Number(amount)
    if (!Number.isSafeInteger(value) || value <= 0) {
      setFormError('أدخل مبلغاً صحيحاً أكبر من صفر.')
      return
    }
    navigate(`/wallet/topup?amount=${value}`)
  }

  const payDebt = async (debt) => {
    setPaying(debt.id)
    setDebtMessage({ id: null, text: '' })
    try {
      await api.payDebt(debt.id)
      await load.reload()
    } catch (err) {
      setDebtMessage({ id: debt.id, text: err.message })
    } finally {
      setPaying(null)
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <PageHeading title="محفظتي" text="إدارة الرصيد وطلبات الشحن ومتابعة المبالغ المحجوزة للطلبات." />

      {load.error && (
        <p role="alert" className="text-sm text-rose-700">
          {load.error} <button onClick={load.reload} className="underline font-bold cursor-pointer">إعادة المحاولة</button>
        </p>
      )}

      <BalanceCard
        label="الرصيد المتاح للاستخدام"
        amount={wallet ? wallet.balance : null}
        caption="المبلغ المتاح لإتمام الطلبات من المصانع."
        stats={[
          { label: 'إجمالي الرصيد', value: wallet ? wallet.balance + wallet.held : null },
          { label: 'مبالغ محجوزة للطلبات', value: wallet ? wallet.held : null, accent: true },
        ]}
      />

      {/* طلب شحن */}
      <form onSubmit={continueTopup} className="bg-white border border-line rounded-3xl p-5 space-y-4" noValidate>
        <div>
          <h2 className="font-extrabold">طلب إضافة رصيد</h2>
          <p className="text-xs text-gray-500 mt-1">
            أدخل المبلغ ثم حوّله عبر بنكك. يُضاف الرصيد بعد مراجعة الإدارة والموافقة على الطلب.
          </p>
        </div>
        <div>
          <label htmlFor="topup-amount" className="block text-xs font-bold text-gray-600 mb-1.5">مبلغ الشحن (ج.س)</label>
          <input
            id="topup-amount"
            type="number"
            min="1"
            step="1"
            inputMode="numeric"
            value={amount}
            onChange={(e) => { setAmount(e.target.value); setFormError('') }}
            placeholder="أدخل المبلغ المطلوب شحنه"
            className="w-full border border-gray-200 rounded-2xl px-4 py-3 text-sm font-bold outline-none focus:border-secondary"
          />
          {formError && <p role="alert" className="text-xs font-bold text-rose-600 mt-1.5">{formError}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {quickAmounts.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => { setAmount(String(value)); setFormError('') }}
              className="text-xs font-bold bg-secondary/10 text-secondary px-3.5 py-2 rounded-xl cursor-pointer"
            >
              +{value.toLocaleString('en-US')} ج.س
            </button>
          ))}
        </div>
        <button type="submit" className="w-full bg-primary hover:bg-primary-dark text-ink font-extrabold py-3.5 rounded-2xl cursor-pointer">
          متابعة طلب الشحن
        </button>
      </form>

      {/* الديون */}
      {debts.length > 0 && (
        <section>
          <h2 className="font-extrabold mb-3">ديوني (المتبقي من الطلبات الآجلة)</h2>
          <ul className="space-y-2">
            {debts.map((debt) => (
              <li key={debt.id} className="bg-white border border-line rounded-2xl p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-sm">طلب #{debt.order_id} · {debt.factory_name}</p>
                    <p className="text-xs text-gray-500">
                      {debt.due_date ? `الاستحقاق: ${formatDate(debt.due_date)}` : 'يُحدَّد الاستحقاق (15 يوماً) عند التسليم'}
                    </p>
                  </div>
                  <div className="text-left shrink-0">
                    <p className="font-extrabold">{formatMoney(debt.amount)}</p>
                    <button
                      onClick={() => payDebt(debt)}
                      disabled={paying === debt.id}
                      className="mt-1 text-xs font-bold bg-secondary text-white px-3 py-1.5 rounded-lg cursor-pointer disabled:opacity-50"
                    >
                      سداد من المحفظة
                    </button>
                  </div>
                </div>
                {debtMessage.id === debt.id && <p role="alert" className="text-xs text-rose-700 mt-2">{debtMessage.text}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* طلبات الشحن */}
      <section>
        <h2 className="font-extrabold mb-3">طلبات الشحن</h2>
        {topups.length === 0 ? (
          <p className="text-sm text-gray-500 bg-white border border-dashed border-line rounded-2xl p-5 text-center">لا توجد طلبات شحن بعد.</p>
        ) : (
          <ul className="space-y-2">
            {topups.map((t) => (
              <li key={t.id}>
                <Link to={`/wallet/topup/${t.id}`} className="flex items-center justify-between gap-3 bg-white border border-line rounded-2xl p-4 hover:shadow-sm">
                  <div>
                    <p className="font-extrabold">{formatMoney(t.amount)}</p>
                    <p className="text-[11px] text-gray-500">{formatDate(t.created_at)}</p>
                  </div>
                  <StatusBadge status={t.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* سجل الحركات */}
      <section>
        <h2 className="font-extrabold mb-3">سجل المعاملات</h2>
        {transactions.length === 0 ? (
          <p className="text-sm text-gray-500 bg-white border border-dashed border-line rounded-2xl p-5 text-center">
            ستظهر هنا عمليات الشحن والشراء والسداد.
          </p>
        ) : (
          <ul className="bg-white border border-line rounded-2xl divide-y divide-line">
            {transactions.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="font-bold text-sm">{typeLabels[t.type] ?? t.type}</p>
                  <p className="text-[11px] text-gray-500 truncate">{t.note}</p>
                  <p className="text-[11px] text-gray-400">{formatDate(t.created_at)}</p>
                </div>
                <p dir="ltr" className={`font-extrabold shrink-0 ${t.amount >= 0 ? 'text-secondary' : 'text-ink'}`}>
                  {t.amount >= 0 ? '+' : '−'}{Math.abs(t.amount).toLocaleString('en-US')}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
