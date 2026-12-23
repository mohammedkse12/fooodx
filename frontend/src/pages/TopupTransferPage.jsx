import { useCallback, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { api } from '../api.js'
import { formatMoney } from '../lib/format.js'
import { useLoad } from '../lib/useLoad.js'
import PageHeading from '../components/PageHeading.jsx'

const allowedReceipts = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']

function CopyRow({ label, value }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      /* المتصفح منع النسخ: يستطيع المستخدم النسخ يدوياً */
    }
  }
  return (
    <div className="flex items-center justify-between gap-3 py-2.5 border-t border-line first:border-t-0 text-sm">
      <span className="text-gray-500 shrink-0">{label}</span>
      <div className="flex items-center gap-2 min-w-0">
        <span className="font-bold truncate">{value}</span>
        <button type="button" onClick={copy} className="shrink-0 text-[11px] font-bold border border-line rounded-lg px-2.5 py-1 cursor-pointer hover:bg-sand">
          {copied ? 'تم النسخ' : 'نسخ'}
        </button>
      </div>
    </div>
  )
}

// الخطوة الثانية للشحن: بيانات حساب المنصة + إدخال رقم عملية بنكك
export default function TopupTransferPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const amount = Number(params.get('amount'))
  const validAmount = Number.isSafeInteger(amount) && amount > 0
  const bank = useLoad(useCallback(() => api.getBankInfo(), []))
  const [reference, setReference] = useState('')
  const [receipt, setReceipt] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    if (!reference.trim()) {
      setError('يرجى إدخال رقم العملية المرجعي.')
      return
    }
    if (!receipt) {
      setError('أرفق صورة أو ملف إيصال التحويل.')
      return
    }
    if (!allowedReceipts.includes(receipt.type)) {
      setError('نوع الإيصال غير مدعوم (JPG أو PNG أو WEBP أو PDF).')
      return
    }
    if (receipt.size > 2 * 1024 * 1024) {
      setError('حجم الإيصال أكبر من 2MB.')
      return
    }
    setSaving(true)
    try {
      const topup = await api.createTopup({ amount, reference: reference.trim(), receipt })
      navigate(`/wallet/topup/${topup.id}`, { replace: true })
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <div className="max-w-xl mx-auto space-y-5">
      <Link to="/wallet" className="text-sm font-bold text-secondary">← العودة للمحفظة</Link>
      <PageHeading title="تفاصيل التحويل البنكي" text="حوّل المبلغ عبر تطبيق بنكك، ثم أدخل رقم العملية وأرفق الإيصال لإرسال الطلب للمراجعة." />

      {!validAmount ? (
        <p role="alert" className="text-sm font-bold text-rose-600">لم يتم العثور على مبلغ شحن صحيح. عُد إلى المحفظة وأدخل المبلغ من جديد.</p>
      ) : (
        <>
          <div className="bg-secondary/10 border border-secondary/20 rounded-2xl p-4 flex items-center justify-between">
            <span className="text-sm font-bold">المبلغ المطلوب تحويله</span>
            <span className="text-2xl font-extrabold text-secondary">{formatMoney(amount)}</span>
          </div>

          <section className="bg-white border border-line rounded-3xl p-5">
            <h2 className="text-sm font-extrabold text-secondary mb-2">بيانات حساب المنصة</h2>
            {bank.data ? (
              <>
                <CopyRow label="اسم الحساب" value={bank.data.account_name} />
                <CopyRow label="رقم الحساب (بنكك)" value={bank.data.account_number} />
                <CopyRow label="الملاحظة (التعليق)" value={bank.data.note} />
              </>
            ) : (
              <p className="text-sm text-gray-500">{bank.error || 'جارٍ التحميل...'}</p>
            )}
          </section>

          <form onSubmit={submit} className="space-y-4" noValidate>
            <div>
              <label htmlFor="reference" className="block text-xs font-bold text-gray-700 mb-1.5">رقم العملية المرجعي (من تطبيق بنكك) *</label>
              <input
                id="reference"
                dir="ltr"
                maxLength={80}
                autoComplete="off"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="مثال: 20051405466"
                className="w-full border border-line bg-white rounded-2xl px-4 py-3.5 font-mono text-sm outline-none focus:border-secondary"
              />
              <p className="text-[11px] text-gray-400 mt-1">أدخل الرقم كما يظهر في إيصال التحويل البنكي.</p>
            </div>
            <div>
              <label htmlFor="receipt" className="block text-xs font-bold text-gray-700 mb-1.5">إيصال التحويل (صورة أو PDF) *</label>
              <input
                id="receipt"
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={(e) => setReceipt(e.target.files?.[0] ?? null)}
                className="block w-full text-sm border border-line bg-white rounded-2xl px-3 py-2.5 file:ml-3 file:rounded-xl file:border-0 file:bg-secondary file:text-white file:font-bold file:px-4 file:py-1.5 file:cursor-pointer"
              />
              <p className="text-[11px] text-gray-400 mt-1">الحد الأقصى 2MB. يجب أن يظهر في الإيصال المبلغ ورقم العملية.</p>
            </div>
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 text-xs text-amber-900">
              إرسال البيانات ينشئ طلب شحن قيد المراجعة فقط. لن يُضاف المبلغ إلى رصيدك إلا بعد موافقة الإدارة.
            </div>
            {error && <p role="alert" className="text-xs font-bold text-rose-600">{error}</p>}
            <button type="submit" disabled={saving} className="w-full bg-primary hover:bg-primary-dark text-ink font-extrabold py-3.5 rounded-2xl cursor-pointer disabled:opacity-50">
              {saving ? 'جارٍ الإرسال...' : 'إرسال طلب الشحن'}
            </button>
          </form>
        </>
      )}
    </div>
  )
}
