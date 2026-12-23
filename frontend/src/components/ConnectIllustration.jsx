// رسم يشرح فكرة المنصة: مصنع ↔ شاحنة ↔ متجر التاجر، بدون وسيط
export default function ConnectIllustration() {
  return (
    <svg viewBox="0 0 400 220" className="w-full h-auto" role="img" aria-label="رسم يوضح الربط المباشر بين المصنع والتاجر">
      {/* المصنع (يمين) */}
      <g transform="translate(300 60)">
        <rect x="0" y="40" width="70" height="70" rx="6" fill="#fff" />
        <path d="M0 40l20-18v18l20-18v18l20-18v18" fill="#fff" />
        <rect x="8" y="0" width="12" height="30" rx="2" fill="#fff" />
        <rect x="12" y="62" width="14" height="18" rx="2" fill="#04775a" />
        <rect x="44" y="62" width="14" height="18" rx="2" fill="#04775a" />
        <rect x="26" y="86" width="18" height="24" rx="2" fill="#f8c827" />
      </g>
      <text x="335" y="190" textAnchor="middle" fill="#fff" fontSize="14" fontWeight="700">المصنع</text>

      {/* متجر التاجر (يسار) */}
      <g transform="translate(30 70)">
        <path d="M0 30l8-26h54l8 26z" fill="#f8c827" />
        <rect x="6" y="30" width="58" height="50" rx="4" fill="#fff" />
        <rect x="14" y="44" width="22" height="36" rx="2" fill="#04775a" />
        <rect x="42" y="44" width="14" height="14" rx="2" fill="#f8c827" />
      </g>
      <text x="65" y="190" textAnchor="middle" fill="#fff" fontSize="14" fontWeight="700">التاجر</text>

      {/* الطريق */}
      <line x1="115" y1="150" x2="290" y2="150" stroke="#fff" strokeOpacity=".6" strokeWidth="3" strokeDasharray="2 9" strokeLinecap="round" />

      {/* الشاحنة */}
      <g transform="translate(240 112)">
        <g className="truck-run">
          <rect x="0" y="0" width="38" height="30" rx="5" fill="#f8c827" />
          <path d="M38 8h14l9 10v12H38z" fill="#f8c827" />
          <path d="M43 12h6l5 6h-11z" fill="#04775a" />
          <circle cx="14" cy="32" r="7" fill="#04775a" stroke="#f8c827" strokeWidth="3" />
          <circle cx="50" cy="32" r="7" fill="#04775a" stroke="#f8c827" strokeWidth="3" />
        </g>
      </g>

      {/* نص وسط */}
      <text x="200" y="40" textAnchor="middle" fill="#fff" fontSize="15" fontWeight="800">بدون وسيط</text>
      <path d="M150 52h100" stroke="#f8c827" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}
