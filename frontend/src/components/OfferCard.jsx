import { Link } from 'react-router'
import { formatMoney } from '../lib/format.js'
import QuantityStepper from './QuantityStepper.jsx'

// عرض مصنع لمنتج داخل قائمة المقارنة
export default function OfferCard({ offer, isCheapest, role, quantity, onQuantity }) {
  const unitPrice = Math.round(offer.price / offer.units_per_box)

  let action = null
  if (!offer.is_available) {
    action = <span className="text-xs font-bold text-rose-600">نفد مؤقتاً</span>
  } else if (role === 'merchant') {
    action =
      quantity > 0 ? (
        <QuantityStepper value={quantity} onChange={onQuantity} label={`عدد صناديق ${offer.name}`} />
      ) : (
        <button
          onClick={() => onQuantity(1)}
          className="bg-primary hover:bg-primary-dark text-ink text-xs font-bold px-4 py-2 rounded-xl cursor-pointer"
        >
          أضف إلى السلة
        </button>
      )
  } else if (!role) {
    action = <Link to="/login" className="text-xs font-bold text-secondary underline">سجّل الدخول للطلب</Link>
  }

  return (
    <article className={`bg-white border border-line rounded-2xl p-3 flex gap-3 ${offer.is_available ? '' : 'opacity-70'}`}>
      <div className="w-20 h-20 shrink-0 rounded-xl bg-paper overflow-hidden grid place-items-center text-[10px] text-gray-400">
        {offer.image_url ? (
          <img src={offer.image_url} alt={offer.name} className={`w-full h-full object-cover ${offer.is_available ? '' : 'grayscale'}`} />
        ) : (
          'لا توجد صورة'
        )}
      </div>

      <div className="flex-1 min-w-0 flex flex-col">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-bold text-sm">{offer.name}</h3>
          {isCheapest && (
            <span className="shrink-0 bg-secondary text-white text-[10px] font-extrabold px-2 py-0.5 rounded-full">الأقل سعراً</span>
          )}
        </div>
        <p className="text-xs text-gray-500">{offer.factory_name}</p>
        <p className="mt-1 font-extrabold">
          {formatMoney(offer.price)} <span className="text-xs font-normal text-gray-500">للصندوق</span>
        </p>
        <p className="text-xs text-gray-500">
          {offer.units_per_box} وحدة في الصندوق · ≈ {formatMoney(unitPrice)} للوحدة
        </p>
        <div className="mt-2 flex justify-end">{action}</div>
      </div>
    </article>
  )
}
