import { formatMoney } from '../lib/format.js'
import { PenIcon, TrashIcon } from './icons.jsx'

// بطاقة منتج واحد في لوحة المصنع: تعرض البيانات وتبلغ الصفحة بما ضغطه المستخدم
export default function ProductCard({ product, categoryName, busy, onEdit, onDelete, onToggle }) {
  const available = product.is_available

  return (
    <div className="bg-white border border-line rounded-2xl overflow-hidden flex flex-col h-full">
      <div className={`h-36 w-full bg-paper relative ${available ? '' : 'opacity-50 grayscale'}`}>
        {product.image_url ? (
          <img src={product.image_url} alt={product.name} className="w-full h-full object-cover" />
        ) : (
          <div className="h-full flex items-center justify-center text-xs text-gray-400">لا توجد صورة</div>
        )}
        <span className="absolute top-2 right-2 text-[10px] bg-white/90 text-gray-600 px-2.5 py-1 rounded-full font-bold">
          {categoryName}
        </span>
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between">
        <div>
          <h4 className="text-sm font-bold line-clamp-1">{product.name}</h4>
          <p className="text-sm font-bold mt-2">{formatMoney(product.price)} للصندوق</p>
          <p className="text-xs text-gray-500 mt-1">عدد الوحدات في الصندوق: {product.units_per_box}</p>

          {/* مفتاح التوافر */}
          <button
            type="button"
            role="switch"
            aria-checked={available}
            onClick={onToggle}
            disabled={busy}
            className="mt-3 flex items-center gap-2 text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <span className={`w-9 h-5 rounded-full p-0.5 flex ${available ? 'bg-secondary justify-end' : 'bg-gray-300 justify-start'}`}>
              <span className="w-4 h-4 bg-white rounded-full" />
            </span>
            <span className={available ? 'text-secondary' : 'text-rose-600'}>
              {available ? 'متوفر للطلب' : 'نفد من المخزن'}
            </span>
          </button>
        </div>

        <div className="mt-4 pt-3 border-t border-line flex gap-2">
          <button
            onClick={onEdit}
            disabled={busy}
            className="flex-1 flex items-center justify-center gap-1.5 bg-paper hover:bg-sand text-xs py-1.5 rounded-lg border border-line font-medium cursor-pointer disabled:opacity-50"
          >
            <PenIcon size={14} /> تعديل
          </button>
          <button
            onClick={onDelete}
            disabled={busy}
            title="حذف المنتج"
            aria-label="حذف المنتج"
            className="bg-rose-50 hover:bg-rose-100 text-rose-600 px-2.5 py-1.5 rounded-lg border border-rose-100 cursor-pointer disabled:opacity-50"
          >
            <TrashIcon size={14} />
          </button>
        </div>
      </div>
    </div>
  )
}
