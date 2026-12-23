import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import App from './App.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import { CartProvider } from './context/CartContext.jsx'
import './index.css'

// كل صفحات React تعمل تحت المسار /app (يقدّمه Flask).
// أي رابط خارجه (مثل http://localhost:5173/ في وضع التطوير) نحوّله إلى /app/
if (!window.location.pathname.startsWith('/app')) {
  window.location.replace('/app/')
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter basename="/app">
      <AuthProvider>
        <CartProvider>
          <App />
        </CartProvider>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)
