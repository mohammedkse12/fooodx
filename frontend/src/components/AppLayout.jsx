import { Link, NavLink, Outlet } from 'react-router'
import { useAuth } from '../context/AuthContext.jsx'
import { useCart } from '../context/CartContext.jsx'
import { BoxIcon, CartIcon, ClipboardIcon, HomeIcon, UserIcon, WalletIcon } from './icons.jsx'
import DevPanel from './DevPanel.jsx'

// أقسام الترويسة لكل دور (نفس الشكل للجميع، تتغير الروابط فقط)
const merchantTabs = [
  { to: '/', label: 'الرئيسية', Icon: HomeIcon, end: true, desktopOnly: true },
  { to: '/browse', label: 'المنتجات', Icon: BoxIcon },
  { to: '/cart', label: 'السلة', Icon: CartIcon, badge: true },
  { to: '/orders', label: 'طلباتي', Icon: ClipboardIcon },
  { to: '/wallet', label: 'المحفظة', Icon: WalletIcon },
  { to: '/account', label: 'حسابي', Icon: UserIcon },
]
const factoryTabs = [
  { to: '/', label: 'الرئيسية', Icon: HomeIcon, end: true, desktopOnly: true },
  { to: '/factory', label: 'لوحتي', Icon: HomeIcon, end: true },
  { to: '/factory/orders', label: 'الطلبات', Icon: ClipboardIcon },
  { to: '/factory/products', label: 'منتجاتي', Icon: BoxIcon },
  { to: '/factory/wallet', label: 'المحفظة', Icon: WalletIcon },
  { to: '/factory/account', label: 'حسابي', Icon: UserIcon },
]
const guestTabs = [
  { to: '/', label: 'الرئيسية', Icon: HomeIcon, end: true },
  { to: '/browse', label: 'المنتجات', Icon: BoxIcon },
]

function tabsFor(user) {
  if (user?.role === 'merchant') return merchantTabs
  if (user?.role === 'Manufacturer') return factoryTabs
  return guestTabs
}

function Badge({ count }) {
  if (!count) return null
  return (
    <span className="absolute -top-1.5 -left-2.5 min-w-5 h-5 px-1 rounded-full bg-secondary text-white text-[10px] font-bold grid place-items-center">
      {count}
    </span>
  )
}

// التخطيط الموحد: ترويسة صفراء + شريط أبيض بالشعار والأقسام، وشريط سفلي في الجوال
export default function AppLayout() {
  const { user } = useAuth()
  const { count } = useCart()
  const tabs = tabsFor(user)
  const mobileTabs = tabs.filter((t) => !t.desktopOnly)
  const showBottomBar = Boolean(user) && mobileTabs.length > 1
  const cartCount = user?.role === 'merchant' ? count : 0
  const accountPath = user?.role === 'Manufacturer' ? '/factory/account' : '/account'

  return (
    <div className="min-h-screen">
      <header className="bg-primary rounded-b-3xl px-3 pt-3 pb-4 sticky top-0 z-40">
        <div className="max-w-5xl mx-auto bg-white rounded-2xl px-4 h-14 flex items-center gap-4 shadow-sm">
          <Link to="/" className="font-serif font-extrabold tracking-[0.25em] text-logo text-lg whitespace-nowrap">
            • FOODX •
          </Link>

          {/* الأقسام في الحاسوب */}
          <nav className="hidden md:flex items-center gap-1 mx-auto">
            {tabs.map(({ to, label, end, badge }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `relative px-4 py-1.5 text-sm font-bold border-b-2 ${
                    isActive ? 'text-ink border-secondary' : 'text-gray-500 border-transparent hover:text-ink'
                  }`
                }
              >
                {label}
                {badge && <Badge count={cartCount} />}
              </NavLink>
            ))}
          </nav>

          <div className="mr-auto md:mr-0 flex items-center gap-2 text-sm">
            {user ? (
              <>
                {/* في الجوال: السلة تبقى ظاهرة في الترويسة للتاجر */}
                {user.role === 'merchant' && (
                  <Link to="/cart" className="md:hidden relative p-1.5" aria-label="السلة">
                    <CartIcon />
                    <Badge count={cartCount} />
                  </Link>
                )}
                {user.role === 'Manufacturer' && (
                  <Link to="/browse" className="hidden md:inline text-xs font-bold text-secondary underline">تصفح الأسعار</Link>
                )}
                <Link to={accountPath} className="hidden md:flex items-center gap-2 font-bold">
                  <span className="w-8 h-8 rounded-full bg-primary grid place-items-center text-ink">
                    {(user.username || user.name || '?').charAt(0)}
                  </span>
                  {user.username || user.name}
                </Link>
              </>
            ) : (
              <>
                <Link to="/login" className="font-bold text-secondary px-2 py-1">تسجيل الدخول</Link>
                <Link to="/merchant/signup" className="hidden sm:inline bg-primary hover:bg-primary-dark text-ink font-bold px-4 py-1.5 rounded-xl">
                  إنشاء حساب
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className={`max-w-5xl mx-auto px-4 py-5 ${showBottomBar ? 'pb-28 md:pb-10' : 'pb-10'}`}>
        <Outlet />
      </main>

      {/* الشريط السفلي في الجوال */}
      {showBottomBar && (
        <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white border-t border-line z-40">
          <div className="grid" style={{ gridTemplateColumns: `repeat(${mobileTabs.length}, minmax(0, 1fr))` }}>
            {mobileTabs.map(({ to, label, Icon, end, badge }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `relative flex flex-col items-center gap-1 py-2.5 text-[11px] font-bold ${isActive ? 'text-secondary' : 'text-gray-400'}`
                }
              >
                <span className="relative">
                  <Icon />
                  {badge && <Badge count={cartCount} />}
                </span>
                {label}
              </NavLink>
            ))}
          </div>
        </nav>
      )}

      <DevPanel />
    </div>
  )
}
