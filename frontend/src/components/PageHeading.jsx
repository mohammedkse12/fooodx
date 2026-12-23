// عنوان الصفحة مع وصف قصير
export default function PageHeading({ title, text }) {
  return (
    <div className="mb-4">
      <h1 className="text-xl font-extrabold">{title}</h1>
      {text && <p className="text-sm text-gray-500 mt-0.5">{text}</p>}
    </div>
  )
}
