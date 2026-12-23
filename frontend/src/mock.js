// خادم وهمي للتطوير: البيانات تبقى في الذاكرة وتضيع عند تحديث الصفحة
// (ما عدا الدور المختار فيُحفظ في المتصفح)
import nobo from './assets/nobo.jpg'
import sayga from './assets/sayga.jpg'
import zadna from './assets/zadna.jpg'
import milk from './assets/milk.jpeg'

const MY_FACTORY_ID = 4 // المصنع المسجل دخوله في الوضع التجريبي
const factories = { 1: 'مصنع النيل', 2: 'مصنع الجزيرة', 3: 'مصنع الأمل الغذائي', 4: 'دال الغذائية' }

// لاحقاً يدير مدير المنصة هذه القائمة من لوحة التحكم
const categories = [
  { id: 1, name: 'الحبوب والنشويات' },
  { id: 2, name: 'الدقيق' },
  { id: 3, name: 'السكريات' },
  { id: 4, name: 'المعلبات والألبان' },
]

// الأسعار تجريبية (للصندوق الواحد)
let products = [
  { id: 1, factory_id: 4, name: 'مكرونة نوبو-كوع', category_id: 1, price: 30000, units_per_box: 20, is_available: true, image_url: nobo },
  { id: 2, factory_id: 4, name: 'دقيق سيقا الخباز', category_id: 2, price: 45000, units_per_box: 10, is_available: false, image_url: sayga },
  { id: 3, factory_id: 4, name: 'دقيق زادنا للكسرة و العصيدة', category_id: 2, price: 84000, units_per_box: 20, is_available: true, image_url: zadna },
  { id: 4, factory_id: 4, name: 'لبن كابو المجفف', category_id: 4, price: 108000, units_per_box: 24, is_available: true, image_url: milk },
  { id: 5, factory_id: 2, name: 'دقيق الخباز بلدي', category_id: 2, price: 47500, units_per_box: 10, is_available: true, image_url: sayga },
  { id: 6, factory_id: 3, name: 'دقيق فاخر 25 كجم', category_id: 2, price: 78000, units_per_box: 4, is_available: true, image_url: zadna },
  { id: 7, factory_id: 2, name: 'مكرونة أسرة كوع', category_id: 1, price: 28500, units_per_box: 20, is_available: true, image_url: nobo },
  { id: 8, factory_id: 1, name: 'مكرونة سباغيتي', category_id: 1, price: 31500, units_per_box: 24, is_available: true, image_url: nobo },
  { id: 9, factory_id: 1, name: 'سكر أبيض 50 كجم', category_id: 3, price: 68000, units_per_box: 1, is_available: true, image_url: null },
  { id: 10, factory_id: 3, name: 'سكر ناعم 50 كجم', category_id: 3, price: 70500, units_per_box: 1, is_available: true, image_url: null },
  { id: 11, factory_id: 2, name: 'لبن مجفف كامل الدسم', category_id: 4, price: 112000, units_per_box: 24, is_available: true, image_url: milk },
  { id: 12, factory_id: 1, name: 'لبن النيل المجفف', category_id: 4, price: 104500, units_per_box: 24, is_available: true, image_url: milk },
]
let nextId = 100
let nextOrderId = 1043

// حالة المستخدم التجريبي: الدور (null = زائر) ورصيد المحفظة والديون
const SESSION_KEY = 'foodx-mock-session'
const BANK = {
  bank: 'بنكك (Bankak)',
  account_name: 'شركة Food X للخدمات التجارية المحدودة',
  account_number: '9425622',
  note: 'شحن محفظة Food X',
}
const defaults = {
  role: null,
  username: null,
  pending: null, // طلب تحقق (OTP) جارٍ: تسجيل دخول أو إنشاء حساب
  hasDebt: false,
  balance: 250000,
  held: 0, // مبالغ دفعها التاجر لطلبات بانتظار موافقة المصنع
  topups: [], // طلبات شحن المحفظة
  transactions: [], // سجل حركات المحفظة (الأحدث أولاً)
  debts: [], // 50% المتبقية للطلبات الآجلة
  factoryBalance: 840000,
  withdrawals: [],
  factoryBankComplete: true,
}
let session = { ...defaults }
try {
  session = { ...defaults, ...JSON.parse(localStorage.getItem(SESSION_KEY) || '{}') }
} catch {
  /* التخزين غير متاح: نبدأ بالقيم الافتراضية */
}
function saveSession() {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  } catch {
    /* لا مشكلة */
  }
}

const delay = (value) => new Promise((resolve) => setTimeout(() => resolve(value), 300))
const fail = (message, code) => Promise.reject(Object.assign(new Error(message), { code }))

function fromForm({ image, ...fields }, oldImage = null) {
  return { ...fields, image_url: image ? URL.createObjectURL(image) : oldImage }
}

function update(id, change) {
  products = products.map((p) => (p.id === id ? { ...p, ...change(p) } : p))
  return delay(products.find((p) => p.id === id))
}

export const mockDev = {
  getSession: () => ({ ...session }),
  setSession(patch) {
    session = { ...session, ...patch }
    saveSession()
  },
  reset() {
    session = { ...defaults, role: session.role, username: session.username }
    saveSession()
  },
  // محاكاة قرار مدير المنصة على آخر طلب (شحن أو سحب) قيد المراجعة
  reviewTopup(status) {
    const req = session.topups.find((t) => t.status === 'pending')
    if (!req) return
    req.status = status
    req.reviewed_at = new Date().toISOString()
    if (status === 'approved') {
      session.balance += req.amount
      addTransaction('topup', req.amount, `شحن عبر بنكك · عملية ${req.reference}`)
    } else {
      req.reason = 'رقم العملية غير مطابق لكشف الحساب.'
    }
    saveSession()
  },
  reviewWithdrawal(status) {
    const req = session.withdrawals.find((w) => w.status === 'pending')
    if (!req) return
    req.status = status
    req.reviewed_at = new Date().toISOString()
    if (status === 'approved') session.factoryBalance -= req.amount
    else req.reason = 'تعذر التحويل إلى الحساب المسجل، راجع بياناتك.'
    saveSession()
  },
}

function addTransaction(type, amount, note) {
  session.transactions = [
    { id: `TX-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, type, amount, note, created_at: new Date().toISOString() },
    ...session.transactions,
  ]
}
const isPositiveInt = (n) => Number.isSafeInteger(n) && n > 0

// أدوات المصادقة التجريبية: رمز تحقق محلي بدل البريد الإلكتروني
const maskEmail = (email) => {
  const [local, domain] = String(email).split('@')
  return domain ? `${local.slice(0, 1)}***@${domain}` : String(email)
}
const newOtp = () => String(Math.floor(100000 + Math.random() * 900000))
function startPending({ mode, role, username, email }) {
  const code = newOtp()
  session.pending = { mode, role, username, email, masked_email: maskEmail(email), code }
  saveSession()
  return {
    ok: true,
    step: 'otp',
    mode,
    masked_email: session.pending.masked_email,
    demo_code: code,
    message: 'وضع التجربة: لم يُرسل بريد فعلي، استخدم رمز التحقق الظاهر بالأسفل.',
  }
}

export const mockApi = {
  me: () =>
    delay(
      session.role
        ? { id: session.role === 'Manufacturer' ? MY_FACTORY_ID : 7, username: session.username || 'تجربة', role: session.role }
        : null,
    ),

  // المصادقة (وضع التجربة)
  login: async ({ user_id, password }) => {
    const id = String(user_id ?? '').trim()
    if (!id || !password) return fail('يرجى إدخال اسم المستخدم وكلمة المرور', 'INVALID_INPUT')
    const role = /factory|مصنع/i.test(id) ? 'Manufacturer' : 'merchant'
    return delay(startPending({ mode: 'login', role, username: id, email: `${id}@foodx.demo` }))
  },
  signupMerchant: async (values) => {
    const username = String(values.username ?? '').trim()
    const email = String(values.email ?? '').trim()
    if (!username || !email || !values.password) return fail('يرجى إكمال الحقول المطلوبة.', 'INVALID_INPUT')
    return delay(startPending({ mode: 'signup', role: 'merchant', username, email }))
  },
  signupFactory: async (values) => {
    const username = String(values.username ?? '').trim()
    const email = String(values.email ?? '').trim()
    if (!username || !email || !values.password) return fail('يرجى إكمال الحقول المطلوبة.', 'INVALID_INPUT')
    return delay(startPending({ mode: 'signup', role: 'Manufacturer', username, email }))
  },
  getPending: () =>
    delay(
      session.pending
        ? { mode: session.pending.mode, masked_email: session.pending.masked_email, state: 'ok', demo_code: session.pending.code }
        : null,
    ),
  verifyOtp: async ({ otp }) => {
    const pending = session.pending
    if (!pending) return fail('لا يوجد طلب تحقق معلق. يرجى البدء من جديد.', 'NO_PENDING')
    if (String(otp ?? '').trim() !== pending.code) return fail('رمز التحقق غير صحيح.', 'INVALID_OTP')
    const { mode, role, username } = pending
    if (mode === 'login') {
      session.role = role
      session.username = username
    }
    session.pending = null
    saveSession()
    return delay({
      ok: true,
      mode,
      message:
        mode === 'login'
          ? 'تم تسجيل الدخول بنجاح'
          : 'تم تأكيد البريد الإلكتروني وإنشاء الحساب بنجاح! يمكنك الآن تسجيل الدخول.',
    })
  },
  resendOtp: async () => {
    if (!session.pending) return fail('لا يوجد طلب تحقق معلق.', 'NO_PENDING')
    session.pending.code = newOtp()
    saveSession()
    return delay({ ok: true, demo_code: session.pending.code, message: 'تم إرسال رمز تحقق جديد (وضع التجربة).' })
  },
  logout: async () => {
    session.role = null
    session.username = null
    session.pending = null
    saveSession()
    return delay({ ok: true })
  },

  // عامة
  getCatalog: () => delay(products.map((p) => ({ ...p, factory_name: factories[p.factory_id] }))),
  getCategories: () => delay([...categories]),

  // التاجر
  getWallet: () => delay({ balance: session.balance, held: session.held, has_debt: session.hasDebt }),
  getBankInfo: () => delay({ ...BANK }),
  getTopups: () => delay([...session.topups]),
  createTopup: async ({ amount, reference, receipt }) => {
    const ref = String(reference ?? '').trim()
    if (!isPositiveInt(amount)) return fail('أدخل مبلغاً صحيحاً أكبر من صفر.', 'INVALID_AMOUNT')
    if (!ref) return fail('أدخل رقم العملية المرجعي.', 'INVALID_REFERENCE')
    if (!receipt) return fail('أرفق صورة أو ملف إيصال التحويل.', 'INVALID_RECEIPT')
    if (!['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(receipt.type)) {
      return fail('نوع الإيصال غير مدعوم (JPG أو PNG أو WEBP أو PDF).', 'INVALID_RECEIPT')
    }
    if (receipt.size > 2 * 1024 * 1024) return fail('حجم الإيصال أكبر من 2MB.', 'INVALID_RECEIPT')
    if (session.topups.some((t) => t.reference === ref)) {
      return fail('رقم العملية هذا مستخدم في طلب سابق.', 'DUPLICATE_REFERENCE')
    }
    const topup = { id: `TOPUP-${Date.now()}`, amount, reference: ref, receipt_name: receipt.name, receipt_url: URL.createObjectURL(receipt), status: 'pending', reason: '', created_at: new Date().toISOString() }
    session.topups = [topup, ...session.topups]
    saveSession()
    return delay(topup)
  },
  getTransactions: () => delay([...session.transactions]),
  getDebts: () => delay([...session.debts]),
  payDebt: async (id) => {
    const debt = session.debts.find((d) => d.id === id)
    if (!debt) return fail('هذا الدين غير موجود.', 'NOT_FOUND')
    if (session.balance < debt.amount) return fail('رصيدك لا يكفي لسداد هذا الدين. اشحن المحفظة أولاً.', 'INSUFFICIENT_BALANCE')
    session.balance -= debt.amount
    session.debts = session.debts.filter((d) => d.id !== id)
    session.hasDebt = session.debts.length > 0
    addTransaction('debt_payment', -debt.amount, `سداد دين طلب #${debt.order_id} · ${debt.factory_name}`)
    saveSession()
    return delay(null)
  },
  createOrder: async ({ items, payment }) => {
    // نحاكي هنا ما سيفعله الخادم الحقيقي: التحقق من كل شيء وعدم الوثوق بالواجهة
    const lines = items.map((i) => ({ product: products.find((p) => p.id === i.product_id), quantity: i.quantity }))
    if (lines.length === 0 || lines.some((l) => !l.product || !l.product.is_available)) {
      return fail('بعض المنتجات لم تعد متوفرة. راجع السلة.', 'PRODUCT_UNAVAILABLE')
    }
    const total = lines.reduce((sum, l) => sum + l.product.price * l.quantity, 0)
    let paid = total
    if (payment === 'deferred') {
      if (session.hasDebt) return fail('لا يمكن الطلب بالآجل لوجود ديون سابقة. سدّد ديونك أولاً.', 'HAS_DEBT')
      paid = Math.ceil(total / 2)
    }
    if (session.balance < paid) return fail('رصيد المحفظة لا يكفي.', 'INSUFFICIENT_BALANCE')

    session.balance -= paid
    session.held += paid
    if (payment === 'deferred') session.hasDebt = true

    // طلب منفصل لكل مصنع
    const byFactory = new Map()
    lines.forEach((l) => {
      byFactory.set(l.product.factory_id, (byFactory.get(l.product.factory_id) ?? 0) + l.product.price * l.quantity)
    })
    const orders = [...byFactory].map(([factoryId, factoryTotal]) => ({
      id: nextOrderId++,
      factory_name: factories[factoryId],
      total: factoryTotal,
    }))
    // نوزّع المدفوع على الطلبات، والباقي يصبح ديناً لكل طلب (50% الآجلة)
    let paidLeft = paid
    orders.forEach((order, i) => {
      const share = i === orders.length - 1 ? paidLeft : Math.round((paid * order.total) / total)
      paidLeft -= share
      addTransaction('order', -share, `دفع طلب #${order.id} · ${order.factory_name}`)
      if (order.total - share > 0) {
        session.debts = [
          ...session.debts,
          { id: `DEBT-${order.id}`, order_id: order.id, factory_name: order.factory_name, amount: order.total - share, due_date: null },
        ]
      }
    })
    saveSession()
    return delay({ orders, paid, remaining: total - paid })
  },

  // محفظة المصنع
  getFactoryWallet: () =>
    delay({
      balance: session.factoryBalance,
      pending_total: session.withdrawals.filter((w) => w.status === 'pending').reduce((sum, w) => sum + w.amount, 0),
      bank: session.factoryBankComplete
        ? { factory_name: factories[MY_FACTORY_ID], account_name: 'مصنع دال للصناعات الغذائية', bank_name: 'بنك الخرطوم', account_number: '1234567' }
        : { factory_name: factories[MY_FACTORY_ID], account_name: '', bank_name: '', account_number: '' },
    }),
  getWithdrawals: () => delay([...session.withdrawals]),
  createWithdrawal: async ({ amount, note }) => {
    if (!session.factoryBankComplete) return fail('بيانات الحساب البنكي غير مكتملة في الملف الشخصي.', 'BANK_INCOMPLETE')
    if (!isPositiveInt(amount)) return fail('أدخل مبلغاً صحيحاً أكبر من صفر.', 'INVALID_AMOUNT')
    const pending = session.withdrawals.filter((w) => w.status === 'pending').reduce((sum, w) => sum + w.amount, 0)
    if (amount > session.factoryBalance - pending) {
      return fail('المبلغ أكبر من الرصيد المتاح بعد احتساب الطلبات المعلقة.', 'INSUFFICIENT_BALANCE')
    }
    const req = { id: `WD-${Date.now()}`, amount, note: note ?? '', status: 'pending', reason: '', created_at: new Date().toISOString() }
    session.withdrawals = [req, ...session.withdrawals]
    saveSession()
    return delay(req)
  },

  // المصنع (منتجاته فقط)
  getProducts: () => delay(products.filter((p) => p.factory_id === MY_FACTORY_ID)),
  createProduct: (values) => {
    const product = { id: nextId++, factory_id: MY_FACTORY_ID, ...fromForm(values) }
    products = [...products, product]
    return delay(product)
  },
  updateProduct: (id, values) => update(id, (p) => fromForm(values, p.image_url)),
  deleteProduct: (id) => {
    products = products.filter((p) => p.id !== id)
    return delay(null)
  },
  setAvailability: (id, isAvailable) => update(id, () => ({ is_available: isAvailable })),
}
