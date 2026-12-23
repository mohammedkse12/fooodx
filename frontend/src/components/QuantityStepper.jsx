import { MinusIcon, PlusIcon } from './icons.jsx'

// أزرار + و − لتغيير عدد الصناديق
export default function QuantityStepper({ value, onChange, label }) {
  const button = 'w-8 h-8 grid place-items-center rounded-lg border border-line bg-white cursor-pointer'
  return (
    <div className="flex items-center gap-2" role="group" aria-label={label}>
      <button type="button" className={button} onClick={() => onChange(value - 1)} aria-label="إنقاص">
        <MinusIcon size={16} />
      </button>
      <span className="min-w-6 text-center font-bold" aria-live="polite">{value}</span>
      <button type="button" className={button} onClick={() => onChange(value + 1)} aria-label="زيادة">
        <PlusIcon size={16} />
      </button>
    </div>
  )
}
