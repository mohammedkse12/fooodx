import { Link } from 'react-router'
import logo from '../assets/foodx-logo.jpg'

export const inputClass =
  'w-full border border-line bg-paper rounded-2xl px-4 py-3 text-sm outline-none focus:border-secondary'

// تخطيط موحد لصفحات الدخول والتسجيل والتحقق من الرمز
export default function AuthLayout({ title, subtitle, children, footer, wide = false }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-8">
      <Link to="/" className="flex flex-col items-center gap-2 mb-5" aria-label="العودة للرئيسية">
        <div className="w-20 h-20 rounded-2xl overflow-hidden ring-2 ring-primary/40 bg-white">
          <img src={logo} alt="شعار FoodX" className="w-full h-full scale-[1.8] translate-y-[2%]" />
        </div>
        <span className="font-serif font-extrabold tracking-[0.25em] text-logo text-lg">• FOODX •</span>
      </Link>

      <div className={`w-full ${wide ? 'max-w-2xl' : 'max-w-md'} bg-white border border-line rounded-3xl p-6 shadow-sm`}>
        <h1 className="text-xl font-extrabold">{title}</h1>
        {subtitle && <p className="text-sm text-gray-500 mt-1 mb-5">{subtitle}</p>}
        {children}
      </div>

      {footer && <div className="mt-4 text-sm text-gray-600 text-center">{footer}</div>}
    </div>
  )
}

export function Field({ label, hint, error, children }) {
  return (
    <label className="block">
      <span className="block text-xs font-bold text-gray-700 mb-1.5">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-gray-400 mt-1">{hint}</span>}
      {error && <span role="alert" className="block text-xs font-bold text-rose-600 mt-1">{error}</span>}
    </label>
  )
}
