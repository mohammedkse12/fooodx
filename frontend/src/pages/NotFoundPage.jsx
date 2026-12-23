import { Link } from 'react-router'

export default function NotFoundPage() {
  return (
    <div className="text-center py-16">
      <p className="text-5xl font-extrabold text-secondary">404</p>
      <h1 className="text-xl font-extrabold mt-3">الصفحة غير موجودة</h1>
      <p className="text-sm text-gray-500 mt-2">الرابط الذي فتحته غير صحيح أو تم نقله.</p>
      <Link to="/" className="inline-block mt-5 bg-primary hover:bg-primary-dark text-ink font-bold px-6 py-2.5 rounded-xl">
        العودة للرئيسية
      </Link>
    </div>
  )
}
