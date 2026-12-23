import { useEffect, useState } from 'react'
import { api } from '../api.js'
import ProductCard from '../components/ProductCard.jsx'
import ProductModal from '../components/ProductModal.jsx'
import { PlusIcon } from '../components/icons.jsx'

// صفحة المصنع لإدارة منتجاته
export default function FactoryProductsPage() {
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [status, setStatus] = useState('loading') // loading | ready | error
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null) // المنتج الذي ينتظر رد الخادم
  // null: النافذة مغلقة | {}: منتج جديد | منتج: تعديل
  const [editing, setEditing] = useState(null)

  async function load() {
    setStatus('loading')
    setError('')
    try {
      const [productList, categoryList] = await Promise.all([api.getProducts(), api.getCategories()])
      setProducts(productList)
      setCategories(categoryList)
      setStatus('ready')
    } catch (err) {
      setError(err.message)
      setStatus('error')
    }
  }

  // جلب البيانات مرة واحدة عند فتح الصفحة
  useEffect(() => {
    load()
  }, [])

  // الأخطاء هنا تلتقطها النافذة وتعرضها
  async function handleSave(values) {
    if (editing.id) {
      const saved = await api.updateProduct(editing.id, values)
      setProducts((list) => list.map((p) => (p.id === saved.id ? saved : p)))
    } else {
      const created = await api.createProduct(values)
      setProducts((list) => [...list, created])
    }
    setEditing(null)
  }

  async function handleDelete(product) {
    if (!window.confirm(`هل أنت متأكد من حذف "${product.name}"؟`)) return
    setBusyId(product.id)
    setError('')
    try {
      await api.deleteProduct(product.id)
      setProducts((list) => list.filter((p) => p.id !== product.id))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  async function handleToggle(product) {
    setBusyId(product.id)
    setError('')
    try {
      const saved = await api.setAvailability(product.id, !product.is_available)
      setProducts((list) => list.map((p) => (p.id === saved.id ? saved : p)))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  const categoryName = (id) => categories.find((c) => c.id === id)?.name ?? 'بدون تصنيف'

  return (
    <>
      <div className="flex justify-between items-start gap-3">
        <div>
          <h1 className="text-2xl font-extrabold">إدارة المنتجات</h1>
          <p className="text-sm text-gray-500 mt-1">أضف منتجاتك، وحدّث أسعارها وتوافرها للتجار.</p>
        </div>
        <button
          onClick={() => setEditing({})}
          disabled={status !== 'ready'}
          className="shrink-0 flex items-center gap-1.5 bg-primary hover:bg-primary-dark text-ink px-5 py-2.5 rounded-xl text-sm font-bold cursor-pointer disabled:opacity-50"
        >
          <PlusIcon size={18} /> إضافة منتج
        </button>
      </div>

      <div className="mt-6">
        {error && (
          <div role="alert" className="mb-4 bg-rose-50 text-rose-700 rounded-xl px-4 py-3 text-sm">
            {error}
            {status === 'error' && (
              <button onClick={load} className="mr-3 font-bold underline cursor-pointer">إعادة المحاولة</button>
            )}
          </div>
        )}

        {status === 'loading' && <p className="text-center py-12 text-gray-400">جارٍ تحميل المنتجات...</p>}

        {status === 'ready' && products.length === 0 && (
          <p className="text-center py-12 text-gray-400 font-semibold">لا توجد منتجات بعد، أضف أول منتج.</p>
        )}

        {status === 'ready' && products.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {products.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                categoryName={categoryName(product.category_id)}
                busy={busyId === product.id}
                onEdit={() => setEditing(product)}
                onDelete={() => handleDelete(product)}
                onToggle={() => handleToggle(product)}
              />
            ))}
          </div>
        )}
      </div>

      {editing && (
        <ProductModal
          product={editing}
          categories={categories}
          onSave={handleSave}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}
