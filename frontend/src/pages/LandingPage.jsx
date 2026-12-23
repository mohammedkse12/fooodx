import { useMemo } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../context/AuthContext.jsx'
import { useCatalog } from '../lib/useCatalog.js'
import { formatMoney } from '../lib/format.js'
import ConnectIllustration from '../components/ConnectIllustration.jsx'
import { BoxIcon, CartIcon, WalletIcon } from '../components/icons.jsx'
import logo from '../assets/foodx-logo.jpg'

// ألوان بطاقات التصنيفات (تتكرر بالترتيب)
const tints = ['bg-secondary/10', 'bg-primary/25', 'bg-sand', 'bg-secondary/15', 'bg-primary/15']

const steps = [
  { n: '1', title: 'تصفّح وقارن', text: 'أسعار المصانع ظاهرة للجميع، مرتبة داخل كل تصنيف من الأقل سعراً.' },
  { n: '2', title: 'اطلب من عدة مصانع', text: 'اجمع منتجاتك في سلة واحدة، وننشئ لك طلباً منفصلاً لكل مصنع.' },
  { n: '3', title: 'ادفع من محفظتك', text: 'ادفع كاملاً من الرصيد، أو آجلاً بدفعة أولى 50% والباقي لاحقاً.' },
]

const features = [
  { title: 'مقارنة الأسعار', text: 'نفس المنتج من عدة مصانع في مكان واحد، فتختار الأنسب بلا تجوال.', tone: 'bg-secondary text-white', Icon: BoxIcon },
  { title: 'دفع آجل مرن', text: 'ادفع 50% الآن والباقي بعد الاستلام، لتاجر لا ديون سابقة عليه.', tone: 'bg-primary text-ink', Icon: WalletIcon },
  { title: 'شفافية للجميع', text: 'التصفح مفتوح بلا حساب، والطلب للتجار والمصانع الموثّقين فقط.', tone: 'bg-white border border-line', Icon: CartIcon },
]

function SectionTitle({ children, sub }) {
  return (
    <div className="mb-4">
      <h2 className="text-xl font-extrabold">{children}</h2>
      {sub && <p className="text-sm text-gray-500 mt-0.5">{sub}</p>}
    </div>
  )
}

// صفحة الهبوط (الرئيسية للجميع): تعرّف بالمنصة وتقود للتصفح أو التسجيل
export default function LandingPage() {
  const { user } = useAuth()
  const { products, categories, status } = useCatalog()

  const stats = useMemo(
    () => ({
      factories: new Set(products.map((p) => p.factory_id)).size,
      products: products.length,
      categories: categories.length,
    }),
    [products, categories],
  )

  // لكل تصنيف: أقل عرض متوفر + عدد منتجاته
  const byCategory = useMemo(
    () =>
      categories.map((category) => {
        const items = products.filter((p) => p.category_id === category.id)
        const cheapest = items.filter((p) => p.is_available).sort((a, b) => a.price - b.price)[0]
        return { category, count: items.length, cheapest }
      }),
    [products, categories],
  )

  return (
    <div className="space-y-12">
      {/* البطل */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-secondary via-secondary to-secondary-dark text-white p-6 md:p-10">
        <div className="absolute -top-16 -left-16 w-64 h-64 rounded-full bg-primary/25 blur-3xl" aria-hidden="true" />
        <div className="relative grid md:grid-cols-2 gap-8 items-center">
          <div>
            <div className="w-24 h-24 rounded-2xl overflow-hidden mb-4 ring-2 ring-white/20">
              <img src={logo} alt="شعار FoodX" className="w-full h-full scale-[1.8] translate-y-[2%]" />
            </div>
            <h1 className="text-3xl md:text-5xl font-extrabold leading-tight">
              سوق الجملة <span className="text-primary">للمواد الغذائية</span>
            </h1>
            <p className="mt-3 text-white/85 md:text-lg">أسعار شفافة من المصنع إلى التاجر، بلا وسيط.</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/browse" className="bg-primary hover:bg-primary-dark text-ink font-bold px-6 py-3 rounded-2xl">
                تصفّح الأسعار
              </Link>
              {!user && (
                <a href="#join" className="border border-white/60 hover:bg-white/10 font-bold px-6 py-3 rounded-2xl">
                  انضم كتاجر أو مصنع
                </a>
              )}
            </div>
          </div>

          <div className="relative">
            <ConnectIllustration />
          </div>
        </div>
      </section>

      {/* أرقام */}
      {status === 'ready' && (
        <section className="grid grid-cols-3 gap-3 text-center -mt-6">
          {[
            [stats.factories, 'مصنع'],
            [stats.products, 'منتج'],
            [stats.categories, 'تصنيف'],
          ].map(([value, label]) => (
            <div key={label} className="bg-white border border-line rounded-2xl py-4 shadow-sm">
              <p className="text-2xl font-extrabold text-secondary">{value}</p>
              <p className="text-xs text-gray-500">{label}</p>
            </div>
          ))}
        </section>
      )}

      {/* التصنيفات */}
      {byCategory.length > 0 && (
        <section>
          <SectionTitle sub="اختر تصنيفاً لمقارنة أسعار المصانع فيه">التصنيفات</SectionTitle>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {byCategory.map(({ category, count }, i) => (
              <Link
                key={category.id}
                to={`/browse?category=${category.id}`}
                className={`${tints[i % tints.length]} rounded-2xl p-4 min-h-24 flex flex-col justify-between hover:shadow-md transition-shadow`}
              >
                <span className="font-extrabold">{category.name}</span>
                <span className="text-xs text-gray-600">{count} منتج</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* أقل الأسعار */}
      {byCategory.some((c) => c.cheapest) && (
        <section>
          <SectionTitle sub="أقل سعر متوفر للصندوق في كل تصنيف، اليوم">أقل الأسعار</SectionTitle>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {byCategory
              .filter((c) => c.cheapest)
              .map(({ category, cheapest }) => (
                <Link
                  key={category.id}
                  to={`/browse?category=${category.id}`}
                  className="bg-white border border-line rounded-2xl p-3 hover:shadow-md transition-shadow"
                >
                  <div className="aspect-square rounded-xl bg-sand overflow-hidden mb-2">
                    {cheapest.image_url && <img src={cheapest.image_url} alt={cheapest.name} className="w-full h-full object-cover" />}
                  </div>
                  <p className="text-[11px] text-secondary font-bold">{category.name}</p>
                  <p className="font-bold text-sm leading-snug">{cheapest.name}</p>
                  <p className="text-xs text-gray-500">{cheapest.factory_name}</p>
                  <p className="font-extrabold mt-1">{formatMoney(cheapest.price)}</p>
                </Link>
              ))}
          </div>
        </section>
      )}

      {/* مزايا */}
      <section>
        <SectionTitle>لماذا FoodX؟</SectionTitle>
        <div className="grid md:grid-cols-3 gap-3">
          {features.map(({ title, text, tone, Icon }) => (
            <div key={title} className={`${tone} rounded-2xl p-5`}>
              <Icon size={28} />
              <h3 className="font-extrabold mt-3">{title}</h3>
              <p className="text-sm mt-1 opacity-90">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* كيف تعمل */}
      <section>
        <SectionTitle>كيف تعمل المنصة؟</SectionTitle>
        <ol className="grid md:grid-cols-3 gap-3">
          {steps.map((s) => (
            <li key={s.n} className="bg-white border border-line rounded-2xl p-5 flex gap-3">
              <span className="shrink-0 w-9 h-9 rounded-full bg-primary grid place-items-center font-extrabold">{s.n}</span>
              <div>
                <h3 className="font-extrabold">{s.title}</h3>
                <p className="text-sm text-gray-600 mt-1">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="text-xs text-gray-500 mt-3">المنصة تربط التاجر بالمصنع فقط، والتوصيل يتم بينهما مباشرة.</p>
      </section>

      {/* دعوة للتسجيل */}
      {!user && (
        <section id="join" className="scroll-mt-28">
          <SectionTitle sub="الحسابات تُفعَّل بعد موافقة إدارة المنصة">انضم إلى المنصة</SectionTitle>
          <div className="grid md:grid-cols-2 gap-3">
            <div className="rounded-2xl bg-secondary text-white p-6">
              <h3 className="font-extrabold text-lg">أنا تاجر</h3>
              <p className="text-sm text-white/85 mt-1">قارن الأسعار واطلب من عدة مصانع في سلة واحدة.</p>
              <Link to="/merchant/signup" className="inline-block mt-4 bg-primary text-ink font-bold px-5 py-2.5 rounded-xl">سجّل كتاجر</Link>
            </div>
            <div className="rounded-2xl bg-primary p-6">
              <h3 className="font-extrabold text-lg">أنا مصنع</h3>
              <p className="text-sm mt-1">اعرض منتجاتك وأسعارك للتجار مباشرة.</p>
              <Link to="/factory/signup" className="inline-block mt-4 bg-secondary text-white font-bold px-5 py-2.5 rounded-xl">سجّل كمصنع</Link>
            </div>
          </div>
          <p className="text-sm text-gray-600 mt-3">
            لديك حساب؟ <Link to="/login" className="font-bold text-secondary underline">تسجيل الدخول</Link>
          </p>
        </section>
      )}

      {/* التذييل */}
      <footer className="rounded-3xl bg-ink text-white p-6 flex flex-col md:flex-row gap-6 md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <div className="w-14 h-14 rounded-xl overflow-hidden shrink-0">
            <img src={logo} alt="" className="w-full h-full scale-[1.8] translate-y-[2%]" />
          </div>
          <div>
            <p className="font-extrabold tracking-widest">FOODX</p>
            <p className="text-xs text-white/70">سوق الجملة للمواد الغذائية</p>
          </div>
        </div>
        <nav className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-white/80">
          <Link to="/browse">المنتجات</Link>
          {!user && <Link to="/login">تسجيل الدخول</Link>}
          {!user && <Link to="/merchant/signup">تسجيل تاجر</Link>}
          {!user && <Link to="/factory/signup">تسجيل مصنع</Link>}
        </nav>
      </footer>
    </div>
  )
}
