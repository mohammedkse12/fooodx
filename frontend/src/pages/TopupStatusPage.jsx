import { useCallback } from 'react'
import { Link, useParams } from 'react-router'
import { api } from '../api.js'
import { formatDate, formatMoney } from '../lib/format.js'
import { useLoad } from '../lib/useLoad.js'

const views = {
  pending: {
    icon: '⏳', tone: 'bg-amber-50 text-amber-700', title: 'طلب الشحن قيد المراجعة',
    text: 'تم تسجيل الطلب، وسيتم تحديث رصيدك بعد مراجعة الإدارة والموافقة عليه.',
    note: 'لن تتم إضافة المبلغ إلى رصيدك المتاح إلا بعد موافقة الإدارة.',
  },
  approved: {
    icon: '✓', tone: 'bg-secondary/10 text-secondary', title: 'تمت الموافقة على طلب الشحن',
    text: 'تم اعتماد طلبك وإضافة الرصيد إلى محفظتك.',
    note: 'يمكنك الآن استخدام رصيدك لإتمام طلبات الجملة.',
  },
  rejected: {
    icon: '✕', tone: 'bg-rose-50 text-rose-700', title: 'تم رفض طلب الشحن',
    text: 'لم تتم الموافقة على الطلب.',
    note: 'لم تتم إضافة مبلغ الشحن إلى رصيد المحفظة.',
  },
}

// حالة طلب شحن واحد (قيد المراجعة / مقبول / مرفوض)
export default function TopupStatusPage() {
  const { id } = useParams()
  const { data, error, loading, reload } = useLoad(useCallback(() => api.getTopups(), []))
  const topup = data?.find((t) => String(t.id) === String(id))
  const view = views[topup?.status]

  if (!topup && !loading) {
    return (
      <div className="max-w-xl mx-auto text-center py-12">
        <p className="font-bold">{error || 'لم يتم العثور على طلب الشحن.'}</p>
        <Link to="/wallet" className="inline-block mt-4 text-secondary font-bold underline">العودة للمحفظة</Link>
      </div>
    )
  }
  if (!topup) return <p className="text-center text-gray-500 py-12">جارٍ التحميل...</p>

  return (
    <div className="max-w-xl mx-auto bg-white border border-line rounded-3xl p-6 text-center space-y-5">
      <div className={`w-16 h-16 mx-auto rounded-full grid place-items-center text-3xl ${view.tone}`}>{view.icon}</div>
      <div>
        <h1 className="text-xl font-extrabold">{view.title}</h1>
        <p className="text-sm text-gray-500 mt-1.5">{view.text}</p>
      </div>

      <dl className="bg-paper border border-line rounded-2xl p-4 text-sm text-right space-y-2.5">
        <div className="flex justify-between gap-3"><dt className="text-gray-500">رقم الطلب</dt><dd dir="ltr" className="font-mono font-bold break-all">{topup.id}</dd></div>
        <div className="flex justify-between gap-3 border-t border-line pt-2.5"><dt className="text-gray-500">رقم العملية</dt><dd dir="ltr" className="font-mono font-bold">{topup.reference}</dd></div>
        {topup.receipt_url && (
          <div className="flex justify-between gap-3 border-t border-line pt-2.5">
            <dt className="text-gray-500">الإيصال</dt>
            <dd><a href={topup.receipt_url} target="_blank" rel="noopener noreferrer" className="font-bold text-secondary underline break-all">{topup.receipt_name || 'عرض الإيصال'}</a></dd>
          </div>
        )}
        <div className="flex justify-between gap-3 border-t border-line pt-2.5"><dt className="text-gray-500">مبلغ الشحن</dt><dd className="font-extrabold text-secondary">{formatMoney(topup.amount)}</dd></div>
        <div className="flex justify-between gap-3 border-t border-line pt-2.5"><dt className="text-gray-500">طريقة الدفع</dt><dd className="font-bold">بنكك (Bankak)</dd></div>
        <div className="flex justify-between gap-3 border-t border-line pt-2.5"><dt className="text-gray-500">تاريخ الطلب</dt><dd>{formatDate(topup.created_at)}</dd></div>
        {topup.status === 'rejected' && topup.reason && (
          <div className="flex justify-between gap-3 border-t border-line pt-2.5"><dt className="text-gray-500">سبب الرفض</dt><dd className="text-rose-700 font-bold">{topup.reason}</dd></div>
        )}
      </dl>

      <p className={`text-xs rounded-2xl p-3.5 font-medium ${view.tone}`}>{view.note}</p>

      <div className="space-y-2.5">
        {topup.status === 'pending' && (
          <button onClick={reload} className="w-full bg-sand hover:bg-line font-bold py-3 rounded-2xl text-sm cursor-pointer">تحديث حالة الطلب</button>
        )}
        <Link to="/wallet" className="block w-full bg-primary hover:bg-primary-dark text-ink font-extrabold py-3.5 rounded-2xl">العودة للمحفظة</Link>
      </div>
    </div>
  )
}
