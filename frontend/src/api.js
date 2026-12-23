// كل التواصل مع الخادم يمر من هنا، والصفحات لا تعرف من أين تأتي البيانات
import { mockApi, mockDev } from './mock.js'

// الواجهة تعمل الآن مع خادم Flask وقاعدة البيانات مباشرة
const USE_MOCK = false

// قراءة رمز CSRF الذي يضعه الخادم في الكوكيز بعد تسجيل الدخول
function csrfToken() {
  const match = document.cookie.match(/(?:^|; )csrf_access_token=([^;]+)/)
  return match ? decodeURIComponent(match[1]) : ''
}

async function request(url, { method = 'GET', body, redirectOn401 = true } = {}) {
  const headers = {}
  if (method !== 'GET') headers['X-CSRF-TOKEN'] = csrfToken()

  // FormData (لرفع الصورة) يضبط المتصفح نوعه بنفسه
  if (body && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(body)
  }

  const response = await fetch(url, { method, headers, body, credentials: 'same-origin' })
  const data = response.status === 204 ? null : await response.json().catch(() => undefined)

  if (response.status === 401 && redirectOn401) {
    window.location.assign('/app/login') // انتهت الجلسة
    throw new Error('انتهت الجلسة، يرجى تسجيل الدخول من جديد.')
  }
  if (!response.ok || data === undefined) {
    // code: رمز الخطأ القادم من الخادم مثل HAS_DEBT
    throw Object.assign(new Error(data?.message || 'تعذر الاتصال بالخادم، حاول مرة أخرى.'), {
      status: response.status,
      code: data?.code,
    })
  }
  return data
}

// تحويل بيانات النموذج إلى FormData لأنها قد تحتوي ملف صورة
function toFormData({ image, ...fields }) {
  const form = new FormData()
  Object.entries(fields).forEach(([key, value]) => form.append(key, value))
  if (image) form.append('image', image)
  return form
}

const serverApi = {
  // المصادقة
  login: (payload) => request('/api/auth/login', { method: 'POST', body: payload, redirectOn401: false }),
  signupMerchant: (values) => request('/api/auth/signup/merchant', { method: 'POST', body: values }),
  signupFactory: (values) => request('/api/auth/signup/factory', { method: 'POST', body: values }),
  verifyOtp: (payload) => request('/api/auth/verify-otp', { method: 'POST', body: payload, redirectOn401: false }),
  resendOtp: () => request('/api/auth/resend-otp', { method: 'POST', redirectOn401: false }),
  getPending: () => request('/api/auth/pending', { redirectOn401: false }),
  logout: () => request('/api/auth/logout', { method: 'POST', redirectOn401: false }),

  // المستخدم الحالي، أو null للزائر
  me: async () => {
    try {
      return (await request('/api/me', { redirectOn401: false })).user
    } catch (err) {
      if (err.status === 401) return null
      throw err
    }
  },

  // عامة (للزوار)
  getCatalog: () => request('/api/catalog'),
  getCategories: () => request('/api/categories'),

  // التاجر
  getWallet: () => request('/api/wallet'),
  getBankInfo: () => request('/api/wallet/bank-info'),
  getTopups: () => request('/api/wallet/topups'),
  createTopup: ({ amount, reference, receipt }) => {
    const form = new FormData() // الإيصال ملف، فنرسله كـ FormData
    form.append('amount', amount)
    form.append('reference', reference)
    form.append('receipt', receipt)
    return request('/api/wallet/topups', { method: 'POST', body: form })
  },
  getTransactions: () => request('/api/wallet/transactions'),
  getDebts: () => request('/api/debts'),
  payDebt: (id) => request(`/api/debts/${id}/pay`, { method: 'POST' }),
  createOrder: (payload) => request('/api/orders', { method: 'POST', body: payload }),

  // المصنع
  getFactoryWallet: () => request('/api/factory/wallet'),
  getWithdrawals: () => request('/api/factory/withdrawals'),
  createWithdrawal: (payload) => request('/api/factory/withdrawals', { method: 'POST', body: payload }),
  getProducts: () => request('/api/products'),
  createProduct: (values) => request('/api/products', { method: 'POST', body: toFormData(values) }),
  updateProduct: (id, values) => request(`/api/products/${id}`, { method: 'PUT', body: toFormData(values) }),
  deleteProduct: (id) => request(`/api/products/${id}`, { method: 'DELETE' }),
  setAvailability: (id, isAvailable) =>
    request(`/api/products/${id}/availability`, { method: 'PATCH', body: { is_available: isAvailable } }),
}

export const api = USE_MOCK ? mockApi : serverApi
// أدوات التجربة (تغيير الدور...) متاحة في الوضع التجريبي فقط
export const dev = USE_MOCK ? mockDev : null
