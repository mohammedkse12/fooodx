import { formatMoney } from '../lib/format.js'

// بطاقة الرصيد الخضراء المشتركة بين محفظة التاجر والمصنع
export default function BalanceCard({ label, amount, caption, stats = [] }) {
  return (
    <section className="bg-gradient-to-br from-secondary to-secondary-dark text-white rounded-3xl p-6 shadow-lg">
      <p className="text-xs text-white/80">{label}</p>
      <p className="mt-1 flex items-baseline gap-2">
        <span className="text-4xl font-extrabold text-primary" aria-live="polite">
          {amount === null ? '...' : Number(amount).toLocaleString('en-US')}
        </span>
        <span className="text-sm font-bold">ج.س</span>
      </p>
      {caption && <p className="text-[11px] text-white/75 mt-2">{caption}</p>}
      {stats.length > 0 && (
        <div className="grid grid-cols-2 gap-3 mt-4">
          {stats.map((s) => (
            <div key={s.label} className="bg-white/10 rounded-2xl p-3.5 border border-white/10">
              <p className="text-[11px] text-white/75 mb-1">{s.label}</p>
              <p className={`font-bold ${s.accent ? 'text-primary' : ''}`}>{s.value === null ? '...' : formatMoney(s.value)}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
