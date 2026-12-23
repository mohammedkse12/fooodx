import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { api } from '../api.js'
import { useAuth } from '../context/AuthContext.jsx'
import AuthLayout, { Field, inputClass } from '../components/AuthLayout.jsx'

// صفحة التحقق من رمز OTP لتسجيل الدخول أو تأكيد التسجيل
export default function VerifyOtpPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { refresh } = useAuth()
  const [pending, setPending] = useState(null)
  const [status, setStatus] = useState('loading') // loading | ready
  const [otp, setOtp] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState(location.state?.message || '')
  const [demoCode, setDemoCode] = useState(location.state?.demo_code || '')
  const [saving, setSaving] = useState(false)
  const [resending, setResending] = useState(false)
  const [done, setDone] = useState('')

  useEffect(() => {
    let active = true
    api
      .getPending()
      .then((result) => {
        if (!active) return
        setPending(result)
        if (result?.demo_code) setDemoCode((current) => current || result.demo_code)
        setStatus('ready')
      })
      .catch((err) => {
        if (!active) return
        setError(err.message)
        setStatus('ready')
      })
    return () => {
      active = false
    }
  }, [])

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    const code = otp.trim()
    if (!/^\d{6}$/.test(code)) {
      setError('أدخل رمز تحقق من 6 أرقام.')
      return
    }
    setSaving(true)
    try {
      const result = await api.verifyOtp({ otp: code })
      if (result.mode === 'login') {
        await refresh()
        navigate('/', { replace: true })
      } else {
        setDone(result.message || 'تم تأكيد البريد الإلكتروني وإنشاء الحساب بنجاح.')
      }
    } catch (err) {
      setError(err.message)
      setSaving(false)
    }
  }

  const resend = async () => {
    setError('')
    setResending(true)
    try {
      const result = await api.resendOtp()
      setInfo(result.message)
      if (result.demo_code) setDemoCode(result.demo_code)
      setOtp('')
    } catch (err) {
      setError(err.message)
    } finally {
      setResending(false)
    }
  }

  const maskedEmail = pending?.masked_email || location.state?.masked_email
  const mode = pending?.mode
  const blocked = pending?.state === 'expired' || pending?.state === 'blocked'

  if (done) {
    return (
      <AuthLayout title="تم إنشاء الحساب" subtitle="تم تأكيد بريدك الإلكتروني بنجاح.">
        <p role="status" className="bg-secondary/10 text-secondary text-sm font-bold rounded-2xl px-4 py-3">{done}</p>
        <Link to="/login" className="block text-center mt-5 bg-primary hover:bg-primary-dark text-ink font-extrabold py-3.5 rounded-2xl">
          تسجيل الدخول
        </Link>
      </AuthLayout>
    )
  }

  if (status === 'ready' && !pending) {
    return (
      <AuthLayout title="لا يوجد طلب تحقق" subtitle="لم نجد طلب تحقق نشطاً، يرجى البدء من جديد.">
        {error && <p role="alert" className="bg-rose-50 text-rose-700 rounded-xl px-4 py-3 text-sm mb-4">{error}</p>}
        <Link to="/login" className="block text-center bg-primary hover:bg-primary-dark text-ink font-extrabold py-3.5 rounded-2xl">
          العودة لتسجيل الدخول
        </Link>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title={mode === 'signup' ? 'تأكيد البريد الإلكتروني' : 'تأكيد تسجيل الدخول'}
      subtitle={
        mode === 'signup'
          ? 'أدخل رمز التحقق المرسل إلى بريدك الإلكتروني لإكمال التسجيل.'
          : 'أدخل رمز التحقق المرسل إلى بريدك الإلكتروني لتأكيد تسجيل الدخول.'
      }
      footer={
        <Link to="/login" className="font-bold text-secondary underline">إلغاء والعودة إلى تسجيل الدخول</Link>
      }
    >
      {maskedEmail && (
        <p className="text-sm font-bold text-secondary text-center mb-4" dir="ltr">{maskedEmail}</p>
      )}

      {info && <p role="status" className="bg-secondary/10 text-secondary text-xs font-bold rounded-2xl px-4 py-3 mb-4">{info}</p>}
      {blocked && (
        <p role="alert" className="bg-rose-50 text-rose-700 text-xs font-bold rounded-2xl px-4 py-3 mb-4">
          {pending.state === 'expired'
            ? 'انتهت صلاحية رمز التحقق. يرجى طلب رمز جديد من الأسفل.'
            : 'تم بلوغ الحد الأقصى للمحاولات (5). يرجى طلب رمز جديد للمتابعة.'}
        </p>
      )}
      {demoCode && (
        <p className="bg-amber-50 border border-amber-200 text-amber-900 text-xs rounded-2xl px-4 py-3 mb-4">
          وضع التجربة — رمز التحقق: <b dir="ltr" className="font-mono text-sm tracking-widest">{demoCode}</b>
        </p>
      )}

      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="رمز التحقق (6 أرقام) *">
          <input
            type="text"
            name="otp"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            dir="ltr"
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
            placeholder="------"
            className={`${inputClass} text-center text-xl font-extrabold tracking-[0.5em]`}
          />
        </Field>
        {error && <p role="alert" className="bg-rose-50 text-rose-700 rounded-xl px-4 py-3 text-sm">{error}</p>}
        <button
          type="submit"
          disabled={saving || status === 'loading'}
          className="w-full bg-primary hover:bg-primary-dark text-ink font-extrabold py-3.5 rounded-2xl cursor-pointer disabled:opacity-50"
        >
          {saving ? 'جارٍ التحقق...' : 'تأكيد'}
        </button>
        <button
          type="button"
          onClick={resend}
          disabled={resending || !pending}
          className="w-full border border-line hover:bg-sand text-sm font-bold py-3 rounded-2xl cursor-pointer disabled:opacity-50"
        >
          {resending ? 'جارٍ الإرسال...' : 'إعادة إرسال الرمز'}
        </button>
      </form>
    </AuthLayout>
  )
}
