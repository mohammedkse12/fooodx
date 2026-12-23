import { useEffect, useState } from 'react'

const MAX_IMAGE_MB = 2
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const inputClass =
  'w-full border border-gray-200 rounded-xl px-4 py-2 text-sm outline-none focus:border-secondary'

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="text-xs font-bold text-gray-500 block mb-1">{label}</span>
      {children}
    </label>
  )
}

// نافذة الإضافة والتعديل
export default function ProductModal({ product, categories, onSave, onClose }) {
  const isEdit = Boolean(product.id)
  // حالة واحدة لكل حقول النموذج
  const [form, setForm] = useState({
    name: product.name ?? '',
    category_id: product.category_id ?? '',
    price: product.price ?? '',
    units_per_box: product.units_per_box ?? '',
    is_available: product.is_available ?? true,
  })
  const [image, setImage] = useState(null)
  const [preview, setPreview] = useState(product.image_url ?? '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  // معاينة الصورة المختارة، ثم تحرير الذاكرة عند تغييرها
  useEffect(() => {
    if (!image) return
    const url = URL.createObjectURL(image)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [image])

  const setField = (key) => (e) => {
    const { type, checked, value } = e.target
    setForm((f) => ({ ...f, [key]: type === 'checkbox' ? checked : value }))
  }

  function handleImage(e) {
    const file = e.target.files[0]
    if (!file) return
    if (!IMAGE_TYPES.includes(file.type) || file.size > MAX_IMAGE_MB * 1024 * 1024) {
      setError(`اختر صورة JPG أو PNG أو WebP لا يزيد حجمها على ${MAX_IMAGE_MB} ميجابايت.`)
      e.target.value = ''
      return
    }
    setError('')
    setImage(file)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    const values = {
      name: form.name.trim(),
      category_id: Number(form.category_id),
      price: Number(form.price),
      units_per_box: Number(form.units_per_box),
      is_available: form.is_available,
      image,
    }
    if (!values.name) return setError('اسم المنتج مطلوب.')

    setSaving(true)
    setError('')
    try {
      await onSave(values) // عند النجاح تغلق الصفحة النافذة
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        className="bg-white rounded-[30px] w-full max-w-md max-h-full overflow-y-auto p-6 shadow-2xl space-y-4"
      >
        <h3 id="modal-title" className="text-lg font-bold text-gray-800">
          {isEdit ? 'تعديل بيانات المنتج' : 'إضافة منتج جديد'}
        </h3>

        {error && <p role="alert" className="bg-rose-50 text-rose-700 rounded-xl px-4 py-2 text-xs">{error}</p>}

        <Field label="اسم المنتج">
          <input className={inputClass} value={form.name} onChange={setField('name')} maxLength={100} required />
        </Field>

        <Field label="التصنيف">
          <select className={inputClass} value={form.category_id} onChange={setField('category_id')} required>
            <option value="" disabled>اختر التصنيف</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field label="سعر الصندوق (ج.س)">
            <input type="number" min="0.01" step="0.01" className={inputClass} value={form.price} onChange={setField('price')} required />
          </Field>
          <Field label="عدد الوحدات في الصندوق">
            <input type="number" min="1" step="1" className={inputClass} value={form.units_per_box} onChange={setField('units_per_box')} required />
          </Field>
        </div>

        <Field label="صورة المنتج">
          <input type="file" accept={IMAGE_TYPES.join(',')} onChange={handleImage} className={inputClass} />
        </Field>
        {preview && <img src={preview} alt="معاينة الصورة" className="h-28 w-full object-contain bg-gray-50 rounded-xl" />}

        <label className="flex items-center gap-2 text-sm font-bold text-gray-700">
          <input type="checkbox" checked={form.is_available} onChange={setField('is_available')} className="accent-secondary" />
          متوفر للطلب
        </label>

        <div className="flex gap-2 justify-end">
          <button type="button" onClick={onClose} disabled={saving} className="bg-gray-100 text-gray-500 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer">
            إلغاء
          </button>
          <button type="submit" disabled={saving} className="bg-primary text-ink px-5 py-2 rounded-xl text-xs font-bold hover:bg-primary-dark cursor-pointer disabled:opacity-50">
            {saving ? 'جارٍ الحفظ...' : 'حفظ البيانات'}
          </button>
        </div>
      </form>
    </div>
  )
}
