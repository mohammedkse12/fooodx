import { Link } from 'react-router'
import { useAuth } from '../context/AuthContext.jsx'

// يحمي الصفحة: الزائر يُطلب منه تسجيل الدخول، وصاحب الدور الخطأ يُمنع.
// هذا لتحسين التجربة فقط، والحماية الحقيقية تتم في الخادم.
export default function RequireRole({ roles, children }) {
  const { user, loading } = useAuth()

  if (loading) return <p className="text-center py-16 text-gray-400">جارٍ التحميل...</p>

  if (!user) {
    return (
      <div className="text-center py-16">
        <p className="font-bold">سجّل الدخول للمتابعة</p>
        <Link to="/login" className="inline-block mt-4 bg-primary text-ink font-bold px-6 py-2.5 rounded-xl">
          تسجيل الدخول
        </Link>
      </div>
    )
  }

  if (!roles.includes(user.role)) {
    return (
      <div className="text-center py-16">
        <p className="font-bold">هذه الصفحة غير متاحة لحسابك.</p>
        <Link to="/" className="inline-block mt-4 text-secondary font-bold underline">العودة للرئيسية</Link>
      </div>
    )
  }

  return children
}
