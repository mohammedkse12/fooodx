// حالة طلب شحن أو سحب: قيد المراجعة / مقبول / مرفوض
const map = {
  pending: ['قيد المراجعة', 'bg-amber-50 text-amber-700'],
  approved: ['تمت الموافقة', 'bg-secondary/10 text-secondary'],
  rejected: ['مرفوض', 'bg-rose-50 text-rose-700'],
}

export default function StatusBadge({ status }) {
  const [label, tone] = map[status] ?? map.pending
  return <span className={`text-[11px] px-2.5 py-1 rounded-full font-bold whitespace-nowrap ${tone}`}>{label}</span>
}
