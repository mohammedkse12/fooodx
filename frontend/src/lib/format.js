// عرض المبالغ بالجنيه السوداني، مثل: 42,000 ج.س
export const formatMoney = (value) => `${Number(value).toLocaleString('en-US')} ج.س`

// تاريخ ووقت بالعربية، أو "—" إذا لم يوجد
export function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('ar', { dateStyle: 'medium', timeStyle: 'short' })
}
