import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { api } from '../api.js'
import AuthLayout, { Field, inputClass } from '../components/AuthLayout.jsx'

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validateMerchantSignup(values) {
  const errors = {}
  const username = values.username.trim()
  const email = values.email.trim()
  const phone = values.phone.trim()
  const location = values.other_location.trim()
  const nationalId = values.national_id.trim()

  if (username.length < 4 || username.length > 30) errors.username = 'اسم المستخدم يجب أن يكون بين 4 و30 حرفاً.'
  if (values.password.length < 8 || values.password.length > 32) errors.password = 'كلمة المرور يجب أن تكون بين 8 و32 حرفاً.'
  if (!emailPattern.test(email)) errors.email = 'يرجى إدخال بريد إلكتروني صحيح.'
  if (!/^\d{9,12}$/.test(phone)) errors.phone = 'رقم الهاتف يجب أن يتكون من 9 إلى 12 رقماً.'
  if (!location) errors.other_location = 'يرجى إدخال الموقع بالتفصيل.'
  if (!/^\d{11,}$/.test(nationalId)) errors.national_id = 'الرقم الوطني يجب أن يتكون من 11 رقماً على الأقل.'
  return errors
}

// إنشاء حساب تاجر ثم التحقق من البريد برمز OTP
export default function MerchantSignupPage() {
  const navigate = useNavigate()
  const [form, setForm] = useState({
    username: '',
    password: '',
    email: '',
    phone: '',
    other_location: '',
    national_id: '',
  })
  const [errors, setErrors] = useState({})
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const set = (key) => (event) => setForm((f) => ({ ...f, [key]: event.target.value }))

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    const nextErrors = validateMerchantSignup(form)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setSaving(true)
    try {
      const values = { ...form, username: form.username.trim(), email: form.email.trim(), phone: form.phone.trim() }
      const result = await api.signupMerchant(values)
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
      title="إنشاء حساب تاجر"
      subtitle="انضم إلينا كتاجر للمواد الغذائية في منصة FoodX."
      footer={
        <p>
          لديك حساب بالفعل؟ <Link to="/login" className="font-bold text-secondary underline">تسجيل الدخول</Link>
        </p>
      }
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <h2 className="text-sm font-extrabold text-secondary">البيانات الأساسية</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="اسم المستخدم *" hint="يُستخدم لتسجيل الدخول لاحقاً" error={errors.username}>
            <input type="text" autoComplete="username" value={form.username} onChange={set('username')} placeholder="مثال: ahmed_store" className={inputClass} />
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

        <Field label="البريد الإلكتروني *" hint="سنقوم بإرسال رمز التحقق (OTP) إلى هذا البريد" error={errors.email}>
          <input type="email" autoComplete="email" dir="ltr" value={form.email} onChange={set('email')} placeholder="example@domain.com" className={inputClass} />
        </Field>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="رقم الهاتف *" error={errors.phone}>
            <input type="tel" dir="ltr" value={form.phone} onChange={set('phone')} placeholder="01XXXXXXXX" className={inputClass} />
          </Field>
          <Field label="الموقع بالتفصيل *" error={errors.other_location}>
            <input type="text" value={form.other_location} onChange={set('other_location')} placeholder="مثال: امدرمان، سوق صابرين" className={inputClass} />
          </Field>
        </div>

        <h2 className="text-sm font-extrabold text-secondary pt-2">التوثيق والبيانات القانونية</h2>
        <Field label="الرقم الوطني *" hint="11 رقماً على الأقل" error={errors.national_id}>
          <input type="text" inputMode="numeric" dir="ltr" value={form.national_id} onChange={set('national_id')} placeholder="أدخل الرقم الوطني" className={inputClass} />
        </Field>

        {error && <p role="alert" className="bg-rose-50 text-rose-700 rounded-xl px-4 py-3 text-sm">{error}</p>}
        <button
          type="submit"
          disabled={saving}
          className="w-full bg-primary hover:bg-primary-dark text-ink font-extrabold py-3.5 rounded-2xl cursor-pointer disabled:opacity-50"
        >
          {saving ? 'جارٍ إرسال الطلب...' : 'إنشاء الحساب'}
        </button>
      </form>
    </AuthLayout>
  )
}
