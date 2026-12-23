import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useAuth } from '../context/AuthContext.jsx'
import { useCart } from '../context/CartContext.jsx'
import { useCatalog } from '../lib/useCatalog.js'
import OfferCard from '../components/OfferCard.jsx'
import { SearchIcon } from '../components/icons.jsx'

// صفحة المنتجات (/browse): تصفح ومقارنة أسعار المصانع داخل كل تصنيف (متاحة للزوار)
export default function BrowsePage() {
  const { user } = useAuth()
  const cart = useCart()
  const { products, categories, status, error, reload } = useCatalog()
  const [query, setQuery] = useState('')
  // ?category=ID يفتح التصنيف مباشرة (من صفحة الهبوط). null = كل التصنيفات
  const [params] = useSearchParams()
  const [categoryId, setCategoryId] = useState(Number(params.get('category')) || null)

  // لكل تصنيف: عروضه مرتبة بالسعر (غير المتوفر في النهاية) مع تحديد الأقل سعراً
  const sections = useMemo(() => {
    const q = query.trim()
    const matches = (p) => !q || p.name.includes(q) || p.factory_name.includes(q)

    return categories
      .filter((c) => categoryId === null || c.id === categoryId)
      .map((category) => {
        const offers = products
          .filter((p) => p.category_id === category.id && matches(p))
          .sort((a, b) => Number(b.is_available) - Number(a.is_available) || a.price - b.price)
        const available = offers.filter((p) => p.is_available)
        const min = Math.min(...available.map((p) => p.price))
        // الشارة تظهر فقط عندما توجد عروض متوفرة للمقارنة
        const cheapest = new Set(available.length >= 2 ? available.filter((p) => p.price === min).map((p) => p.id) : [])
        return { category, offers, cheapest }
      })
      .filter((s) => s.offers.length > 0)
  }, [products, categories, query, categoryId])

  const quantityOf = (id) => cart.items.find((i) => i.productId === id)?.quantity ?? 0
  const chip = (active) =>
    `shrink-0 px-4 py-2 rounded-full text-sm font-bold border cursor-pointer ${active ? 'bg-secondary text-white border-secondary' : 'bg-white border-line'}`

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      {!user && (
        <div className="rounded-2xl bg-primary/20 p-4 flex items-center justify-between gap-3 text-sm">
          <p>الأسعار ظاهرة للجميع. سجّل حسابك لتتمكن من الطلب والدفع من المحفظة.</p>
          <Link to="/merchant/signup" className="shrink-0 bg-primary text-ink font-bold px-4 py-2 rounded-xl">إنشاء حساب</Link>
        </div>
      )}

      <label className="flex items-center gap-2 bg-white border border-line rounded-2xl px-4 py-3">
        <SearchIcon size={20} className="text-gray-400" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ابحث عن منتج أو مصنع"
          className="flex-1 outline-none bg-transparent text-sm"
        />
      </label>

      <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="التصنيفات">
        <button className={chip(categoryId === null)} aria-pressed={categoryId === null} onClick={() => setCategoryId(null)}>الكل</button>
        {categories.map((c) => (
          <button key={c.id} className={chip(categoryId === c.id)} aria-pressed={categoryId === c.id} onClick={() => setCategoryId(c.id)}>
            {c.name}
          </button>
        ))}
      </div>

      {status === 'loading' && <p className="text-center py-12 text-gray-400">جارٍ تحميل المنتجات...</p>}

      {status === 'error' && (
        <div role="alert" className="bg-rose-50 text-rose-700 rounded-xl px-4 py-3 text-sm">
          {error}
          <button onClick={reload} className="mr-3 font-bold underline cursor-pointer">إعادة المحاولة</button>
        </div>
      )}

      {status === 'ready' && sections.length === 0 && (
        <p className="text-center py-12 text-gray-400 font-semibold">لا توجد منتجات مطابقة.</p>
      )}

      {status === 'ready' &&
        sections.map(({ category, offers, cheapest }) => (
          <section key={category.id} className="space-y-3">
            <h2 className="font-extrabold text-lg">
              {category.name}
              <span className="text-xs font-normal text-gray-500 mr-2">
                {offers.length} {offers.length === 1 ? 'عرض' : 'عروض'}
                {offers.length > 1 && ' · مرتبة من الأقل سعراً'}
              </span>
            </h2>
            {offers.map((offer) => (
              <OfferCard
                key={offer.id}
                offer={offer}
                isCheapest={cheapest.has(offer.id)}
                role={user?.role}
                quantity={quantityOf(offer.id)}
                onQuantity={(q) => cart.setQuantity(offer.id, q)}
              />
            ))}
          </section>
        ))}
    </div>
  )
}
