import { Route, Routes } from 'react-router'
import AppLayout from './components/AppLayout.jsx'
import RequireRole from './components/RequireRole.jsx'
import LandingPage from './pages/LandingPage.jsx'
import BrowsePage from './pages/BrowsePage.jsx'
import CartPage from './pages/CartPage.jsx'
import AccountPage from './pages/AccountPage.jsx'
import FactoryProductsPage from './pages/FactoryProductsPage.jsx'
import WalletPage from './pages/WalletPage.jsx'
import TopupTransferPage from './pages/TopupTransferPage.jsx'
import TopupStatusPage from './pages/TopupStatusPage.jsx'
import FactoryWalletPage from './pages/FactoryWalletPage.jsx'
import ComingSoonPage from './pages/ComingSoonPage.jsx'
import LoginPage from './pages/LoginPage.jsx'
import MerchantSignupPage from './pages/MerchantSignupPage.jsx'
import FactorySignupPage from './pages/FactorySignupPage.jsx'
import VerifyOtpPage from './pages/VerifyOtpPage.jsx'
import NotFoundPage from './pages/NotFoundPage.jsx'

const merchantOnly = (element) => <RequireRole roles={['merchant']}>{element}</RequireRole>
const factoryOnly = (element) => <RequireRole roles={['Manufacturer']}>{element}</RequireRole>

// ترويسة واحدة لكل الأدوار (AppLayout)، والحماية على مستوى كل صفحة
export default function App() {
  return (
    <Routes>
      {/* صفحات الدخول والتسجيل (خارج الترويسة) */}
      <Route path="login" element={<LoginPage />} />
      <Route path="merchant/signup" element={<MerchantSignupPage />} />
      <Route path="factory/signup" element={<FactorySignupPage />} />
      <Route path="verify-otp" element={<VerifyOtpPage />} />

      <Route element={<AppLayout />}>
        <Route index element={<LandingPage />} />
        <Route path="browse" element={<BrowsePage />} />

        {/* التاجر */}
        <Route path="cart" element={merchantOnly(<CartPage />)} />
        <Route path="orders" element={merchantOnly(<ComingSoonPage title="طلباتي" />)} />
        <Route path="wallet" element={merchantOnly(<WalletPage />)} />
        <Route path="wallet/topup" element={merchantOnly(<TopupTransferPage />)} />
        <Route path="wallet/topup/:id" element={merchantOnly(<TopupStatusPage />)} />
        <Route path="account" element={merchantOnly(<AccountPage />)} />

        {/* المصنع */}
        <Route path="factory" element={factoryOnly(<ComingSoonPage title="لوحة التحكم" />)} />
        <Route path="factory/orders" element={factoryOnly(<ComingSoonPage title="الطلبات" />)} />
        <Route path="factory/products" element={factoryOnly(<FactoryProductsPage />)} />
        <Route path="factory/wallet" element={factoryOnly(<FactoryWalletPage />)} />
        <Route path="factory/account" element={factoryOnly(<AccountPage />)} />

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
