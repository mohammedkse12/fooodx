import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { api } from '../api.js'
import AuthLayout, { Field, inputClass } from '../components/AuthLayout.jsx'

// صفحة تسجيل الدخول: بيانات الحساب ثم رمز التحقق (OTP)
export default function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [form, setForm] = useState({ user_id: '', password: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const notice = location.state?.message

  const set = (key) => (event) => setForm((f) => ({ ...f, [key]: event.target.value }))

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    if (!form.user_id.trim() || !form.password) {
      setError('يرجى إدخال اسم المستخدم وكلمة المرور')
      return
    }
    setSaving(true)
    try {
      const result = await api.login({ user_id: form.user_id.trim(), password: form.password })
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
      title="تسجيل الدخول"
      subtitle="مرحباً بك مجدداً، أدخل بياناتك للمتابعة إلى حسابك."
      footer={
        <p>
          ليس لديك حساب؟{' '}
          <Link to="/merchant/signup" className="font-bold text-secondary underline">تاجر</Link>
          {' · '}
          <Link to="/factory/signup" className="font-bold text-secondary underline">مصنع</Link>
        </p>
      }
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        {notice && <p role="status" className="bg-secondary/10 text-secondary text-sm font-bold rounded-2xl px-4 py-3">{notice}</p>}
        <Field label="اسم المستخدم أو البريد الإلكتروني">
          <input
            type="text"
            name="user_id"
            autoComplete="username"
            value={form.user_id}
            onChange={set('user_id')}
            placeholder="أدخل اسم المستخدم"
            className={inputClass}
          />
        </Field>
        <Field label="كلمة المرور">
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              name="password"
              autoComplete="current-password"
              value={form.password}
              onChange={set('password')}
              placeholder="أدخل كلمة المرور"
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
        {error && <p role="alert" className="bg-rose-50 text-rose-700 rounded-xl px-4 py-3 text-sm">{error}</p>}
        <button
          type="submit"
          disabled={saving}
          className="w-full bg-primary hover:bg-primary-dark text-ink font-extrabold py-3.5 rounded-2xl cursor-pointer disabled:opacity-50"
        >
          {saving ? 'جارٍ التحقق...' : 'تسجيل الدخول'}
        </button>
      </form>
    </AuthLayout>
  )
}
