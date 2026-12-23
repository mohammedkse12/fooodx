import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { api } from '../api.js'
import { useCart } from '../context/CartContext.jsx'
import { useCatalog } from '../lib/useCatalog.js'
import { formatMoney } from '../lib/format.js'
import QuantityStepper from '../components/QuantityStepper.jsx'
import { TrashIcon } from '../components/icons.jsx'

const DEFERRED_DAYS = 15 // مهلة سداد الباقي بعد التسليم

export default function CartPage() {
  const { items, setQuantity, toggle, remove, removeMany } = useCart()
  const { products, status, error, reload } = useCatalog()
  const [wallet, setWallet] = useState(null) // { balance, has_debt }
  const [walletError, setWalletError] = useState('')
  const [choice, setChoice] = useState(null) // اختيار التاجر: 'full' | 'deferred'
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [done, setDone] = useState(null) // نتيجة الطلب الناجح

  const loadWallet = useCallback(
    () => api.getWallet().then(setWallet).catch((err) => setWalletError(err.message)),
    [],
  )
  useEffect(() => {
    loadWallet()
  }, [loadWallet])

  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products])

  // ندمج عناصر السلة مع بيانات المنتج الحالية (الأسعار تؤخذ دائماً من الكتالوج)
  const lines = items.map((i) => ({ ...i, product: byId.get(i.productId) }))
  const orderable = (l) => l.selected && l.product?.is_available
  const selected = lines.filter(orderable)
  const missing = status === 'ready' ? lines.filter((l) => !l.product) : []

  // تجميع حسب المصنع، لأن كل مصنع سيستلم طلباً مستقلاً
  const groups = []
  const groupById = new Map()
  lines
    .filter((l) => l.product)
    .forEach((l) => {
      let group = groupById.get(l.product.factory_id)
      if (!group) {
        group = { id: l.product.factory_id, name: l.product.factory_name, lines: [], subtotal: 0 }
        groupById.set(group.id, group)
        groups.push(group)
      }
      group.lines.push(l)
      if (orderable(l)) group.subtotal += l.quantity * l.product.price
    })

  const total = selected.reduce((sum, l) => sum + l.quantity * l.product.price, 0)
  const deposit = Math.ceil(total / 2)
  const remaining = total - deposit

  const canFull = Boolean(wallet) && wallet.balance >= total
  const canDeferred = Boolean(wallet) && !wallet.has_debt && wallet.balance >= deposit
  let mode = choice ?? 'full'
  if (mode === 'full' && !canFull) mode = 'deferred'
  const canSubmit = total > 0 && (mode === 'full' ? canFull : canDeferred) && !submitting

  async function handleSubmit() {
    setSubmitting(true)
    setSubmitError('')
    try {
      const result = await api.createOrder({
        items: selected.map((l) => ({ product_id: l.productId, quantity: l.quantity })),
        payment: mode,
      })
      removeMany(selected.map((l) => l.productId))
      setDone(result)
      loadWallet()
    } catch (err) {
      setSubmitError(err.message)
      loadWallet() // قد يكون الرصيد أو الديون تغيّرت
    } finally {
      setSubmitting(false)
    }
  }

  if (done) {
    return (
      <div className="bg-white border border-line rounded-2xl p-6 text-center space-y-4">
        <h1 className="text-xl font-extrabold text-secondary">تم إرسال طلبك</h1>
        <ul className="text-sm space-y-1">
          {done.orders.map((o) => (
            <li key={o.id}>طلب #{o.id} · {o.factory_name} · {formatMoney(o.total)}</li>
          ))}
        </ul>
        <p className="text-sm text-gray-500">
          دُفع الآن {formatMoney(done.paid)}
          {done.remaining > 0 && ` والباقي ${formatMoney(done.remaining)} خلال ${DEFERRED_DAYS} يوماً من التسليم`}.
        </p>
        <Link to="/browse" className="inline-block bg-primary text-ink font-bold px-6 py-2.5 rounded-xl">متابعة التصفح</Link>
      </div>
    )
  }

  const radio = (value, enabled, title, hint) => (
    <label className={`block border rounded-xl p-3 ${mode === value ? 'border-secondary bg-secondary/5' : 'border-line'} ${enabled ? 'cursor-pointer' : 'opacity-60'}`}>
      <span className="flex items-center gap-2 font-bold text-sm">
        <input type="radio" name="payment" checked={mode === value} disabled={!enabled} onChange={() => setChoice(value)} className="accent-secondary" />
        {title}
      </span>
      <span className="block text-xs text-gray-500 mt-1 mr-6">{hint}</span>
    </label>
  )

  const fullHint = canFull ? `يخصم ${formatMoney(total)} من المحفظة` : 'رصيد المحفظة لا يكفي لكامل المبلغ'
  let deferredHint = `تدفع ${formatMoney(deposit)} الآن، والباقي ${formatMoney(remaining)} خلال ${DEFERRED_DAYS} يوماً من التسليم`
  if (wallet?.has_debt) deferredHint = 'غير متاح: عليك ديون سابقة، سدّد ديونك أولاً'
  else if (wallet && !canDeferred) deferredHint = `غير متاح: رصيدك لا يغطي المقدم (${formatMoney(deposit)})`

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <h1 className="text-2xl font-extrabold">السلة</h1>

      {status === 'loading' && <p className="text-center py-12 text-gray-400">جارٍ تحميل السلة...</p>}
      {status === 'error' && (
        <div role="alert" className="bg-rose-50 text-rose-700 rounded-xl px-4 py-3 text-sm">
          {error}
          <button onClick={reload} className="mr-3 font-bold underline cursor-pointer">إعادة المحاولة</button>
        </div>
      )}

      {status === 'ready' && items.length === 0 && (
        <div className="text-center py-12 text-gray-500">
          <p className="font-semibold">سلتك فارغة.</p>
          <Link to="/browse" className="inline-block mt-3 text-secondary font-bold underline">تصفح المنتجات</Link>
        </div>
      )}

      {missing.length > 0 && (
        <div className="bg-primary/20 rounded-xl px-4 py-3 text-sm">
          بعض المنتجات لم تعد موجودة في المنصة.
          <button onClick={() => removeMany(missing.map((l) => l.productId))} className="mr-3 font-bold underline cursor-pointer">إزالتها</button>
        </div>
      )}

      {groups.map((group) => (
        <section key={group.id} className="bg-white border border-line rounded-2xl p-4">
          <p className="text-xs text-gray-500 mb-2">من: {group.name}</p>
          <ul className="divide-y divide-line">
            {group.lines.map((l) => (
              <li key={l.productId} className={`py-3 flex items-center gap-3 ${l.product.is_available ? '' : 'opacity-60'}`}>
                <input
                  type="checkbox"
                  checked={orderable(l) === true}
                  disabled={!l.product.is_available}
                  onChange={() => toggle(l.productId)}
                  aria-label={`تحديد ${l.product.name}`}
                  className="w-5 h-5 accent-secondary"
                />
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-sm">{l.product.name}</p>
                  <p className="text-xs text-gray-500">
                    {l.product.is_available ? `${formatMoney(l.product.price)} للصندوق` : 'نفد مؤقتاً، لن يدخل في الطلب'}
                  </p>
                </div>
                <QuantityStepper value={l.quantity} onChange={(q) => setQuantity(l.productId, Math.max(q, 1))} label={`عدد صناديق ${l.product.name}`} />
                <button onClick={() => remove(l.productId)} aria-label={`حذف ${l.product.name}`} className="text-rose-600 cursor-pointer">
                  <TrashIcon size={18} />
                </button>
              </li>
            ))}
          </ul>
          <p className="text-sm font-bold text-left pt-2">مجموع المصنع: {formatMoney(group.subtotal)}</p>
        </section>
      ))}

      {selected.length > 0 && (
        <>
          <section className="bg-white border border-line rounded-2xl p-4 space-y-2 text-sm">
            <p className="flex justify-between"><span>التوصيل</span><span className="text-gray-500">حسب المصنع</span></p>
            <p className="flex justify-between font-extrabold text-base border-t border-line pt-2">
              <span>الإجمالي</span><span>{formatMoney(total)}</span>
            </p>
          </section>

          <section className="bg-white border border-line rounded-2xl p-4 space-y-3">
            <p className="text-sm">
              رصيد المحفظة: <b>{wallet ? formatMoney(wallet.balance) : '...'}</b>
            </p>
            {walletError && <p role="alert" className="text-sm text-rose-700">{walletError}</p>}
            {radio('full', canFull, 'الدفع الكامل من المحفظة', fullHint)}
            {radio('deferred', canDeferred, 'الدفع الآجل (50% الآن)', deferredHint)}
            {wallet && !canFull && !canDeferred && (
              <p className="text-sm text-rose-700">
                رصيدك لا يكفي. ألغِ تحديد بعض العناصر أو <Link to="/wallet" className="font-bold underline">اشحن المحفظة</Link>.
              </p>
            )}
          </section>

          {submitError && <p role="alert" className="bg-rose-50 text-rose-700 rounded-xl px-4 py-3 text-sm">{submitError}</p>}

          <button
            onClick={handleSubmit}
            disabled={!canSubmit}
            className="w-full bg-primary hover:bg-primary-dark text-ink font-bold py-3.5 rounded-2xl cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {submitting ? 'جارٍ إرسال الطلب...' : mode === 'full' ? 'تأكيد الطلب والدفع من المحفظة' : `تأكيد الطلب ودفع ${formatMoney(deposit)}`}
          </button>
        </>
      )}

      {items.length > 0 && selected.length === 0 && status === 'ready' && (
        <p className="text-center text-sm text-gray-500">لا توجد عناصر محددة للطلب.</p>
      )}
    </div>
  )
}
