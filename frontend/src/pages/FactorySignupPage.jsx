import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { api } from '../api.js'
import AuthLayout, { Field, inputClass } from '../components/AuthLayout.jsx'

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validateFactorySignup(values) {
  const errors = {}
  const username = values.username.trim()
  const factoryName = values.factory_name.trim()
  const email = values.email.trim()
  const phone = values.phone.trim()
  const location = values.location.trim()
  const commercialRegister = values.commercial_register.trim()

  if (username.length < 10 || username.length > 30) errors.username = 'اسم المستخدم يجب أن يكون بين 10 و30 حرفاً.'
  if (values.password.length < 8 || values.password.length > 25) errors.password = 'كلمة المرور يجب أن تكون بين 8 و25 حرفاً.'
  else if (!/^[A-Za-z\d@$!%*?&]+$/.test(values.password)) errors.password = 'كلمة المرور تحتوي على رموز غير مسموحة.'
  if (factoryName.length < 2 || factoryName.length > 50) errors.factory_name = 'اسم المصنع يجب أن يكون بين 2 و50 حرفاً.'
  if (!emailPattern.test(email)) errors.email = 'يرجى إدخال بريد إلكتروني صحيح.'
  if (!/^\d{9,12}$/.test(phone)) errors.phone = 'رقم الهاتف يجب أن يتكون من 9 إلى 12 رقماً.'
  if (!location) errors.location = 'يرجى إدخال الموقع بالتفصيل.'
  if (!/^\d+$/.test(commercialRegister)) errors.commercial_register = 'رقم السجل التجاري يجب أن يتكون من أرقام فقط.'
  return errors
}

// إنشاء حساب مصنع ثم التحقق من البريد برمز OTP
export default function FactorySignupPage() {
  const navigate = useNavigate()
  const [form, setForm] = useState({
    username: '',
    password: '',
    factory_name: '',
    email: '',
    phone: '',
    location: '',
    shipping_available: 'yes',
    commercial_register: '',
  })
  const [errors, setErrors] = useState({})
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const set = (key) => (event) => setForm((f) => ({ ...f, [key]: event.target.value }))

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    const nextErrors = validateFactorySignup(form)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setSaving(true)
    try {
      const values = {
        ...form,
        username: form.username.trim(),
        factory_name: form.factory_name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
      }
      const result = await api.signupFactory(values)
      navigate('/verify-otp', {
        state: { masked_email: result.masked_email, demo_code: result.demo_code, message: result.message },
      })
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  return (
    <AuthLayout
      wide
      title="إنشاء حساب مصنع"
      subtitle="انضم إلينا كمزود رئيسي للمواد الغذائية في منصة FoodX."
      footer={
        <p>
          لديك حساب بالفعل؟ <Link to="/login" className="font-bold text-secondary underline">تسجيل الدخول</Link>
        </p>
      }
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <h2 className="text-sm font-extrabold text-secondary">بيانات الدخول</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="اسم المستخدم *" hint="10 أحرف على الأقل" error={errors.username}>
            <input type="text" autoComplete="username" value={form.username} onChange={set('username')} placeholder="مثال: factory_123" className={inputClass} />
          </Field>
          <Field label="كلمة المرور *" error={errors.password}>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={form.password}
                onChange={set('password')}
                placeholder="أدخل كلمة مرور قوية"
                className={`${inputClass} pl-20`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-bold bg-secondary/10 text-secondary px-2.5 py-1 rounded-lg cursor-pointer"
              >
                {showPassword ? 'إخفاء' : 'إظهار'}
              </button>
            </div>
          </Field>
        </div>

        <h2 className="text-sm font-extrabold text-secondary pt-2">البيانات التعريفية والتواصل</h2>
        <Field label="اسم المصنع *" hint="الاسم التجاري الذي سيظهر للتجار على المنصة" error={errors.factory_name}>
          <input type="text" value={form.factory_name} onChange={set('factory_name')} placeholder="اسم المصنع" className={inputClass} />
        </Field>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="البريد الإلكتروني *" hint="أساسي لاستلام رمز التحقق (OTP)" error={errors.email}>
            <input type="email" autoComplete="email" dir="ltr" value={form.email} onChange={set('email')} placeholder="example@factory.com" className={inputClass} />
          </Field>
          <Field label="رقم الهاتف *" error={errors.phone}>
            <input type="tel" dir="ltr" value={form.phone} onChange={set('phone')} placeholder="0XXXXXXXX" className={inputClass} />
          </Field>
        </div>
        <Field label="الموقع بالتفصيل *" error={errors.location}>
          <input type="text" value={form.location} onChange={set('location')} placeholder="مثال: بحري، المنطقة الصناعية" className={inputClass} />
        </Field>

        <fieldset>
          <legend className="text-xs font-bold text-gray-700 mb-1.5">هل تتوفر لديكم وسيلة شحن / توصيل للطلبات؟ *</legend>
          <div className="flex gap-3">
            {[
              ['yes', 'نعم'],
              ['no', 'لا'],
            ].map(([value, label]) => (
              <label
                key={value}
                className={`flex items-center gap-2 border rounded-2xl px-4 py-2.5 text-sm font-bold cursor-pointer ${
                  form.shipping_available === value ? 'border-secondary bg-secondary/5' : 'border-line'
                }`}
              >
                <input
                  type="radio"
                  name="shipping_available"
                  value={value}
                  checked={form.shipping_available === value}
                  onChange={set('shipping_available')}
                  className="accent-secondary"
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        <h2 className="text-sm font-extrabold text-secondary pt-2">الإثبات الرقمي</h2>
        <Field label="رقم السجل التجاري *" hint="سيتم مراجعته وتفعيل الحساب لاحقاً من قِبل الإدارة." error={errors.commercial_register}>
          <input type="text" inputMode="numeric" dir="ltr" value={form.commercial_register} onChange={set('commercial_register')} placeholder="مثال: 12345" className={inputClass} />
        </Field>

        {error && <p role="alert" className="bg-rose-50 text-rose-700 rounded-xl px-4 py-3 text-sm">{error}</p>}
        <button
          type="submit"
          disabled={saving}
          className="w-full bg-primary hover:bg-primary-dark text-ink font-extrabold py-3.5 rounded-2xl cursor-pointer disabled:opacity-50"
        >
          {saving ? 'جارٍ إرسال الطلب...' : 'إرسال طلب التسجيل'}
        </button>
      </form>
    </AuthLayout>
  )
}
