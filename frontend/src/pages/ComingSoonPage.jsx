// صفحة مؤقتة للأقسام التي لم تُبنَ بعد
export default function ComingSoonPage({ title }) {
  return (
    <div className="text-center py-16">
      <h1 className="text-xl font-extrabold">{title}</h1>
      <p className="text-gray-500 mt-2">هذه الصفحة قيد التطوير.</p>
    </div>
  )
}
