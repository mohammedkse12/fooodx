# واجهة FoodX (React + Vite)

تطبيق React واحد هو واجهة المنصة الوحيدة، يعمل تحت المسار `/app/` ويقدّمه Flask
من `app/templates/spa.html`. أُزيلت كل صفحات الواجهة القديمة (قوالب Jinja
وملفات CSS/JS القديمة) نهائياً، ولم تعد مساراتها القديمة مثل `/login` موجودة.

## التشغيل

```bash
cd frontend
npm ci
npm run dev      # ثم افتح http://localhost:5173/app/
npm run build    # ينتج الملفات في app/static/react ليقدمها Flask
```

`npm run build` مطلوب قبل تشغيل Flask محلياً، أما Docker فينفذه تلقائياً ضمن
مرحلة بناء الواجهة.

في الوضع التجريبي (الحالي `USE_MOCK = true`) تعمل كل الصفحات ببيانات وهمية،
وتظهر زر **أدوات التجربة** أسفل الشاشة لتغيير الدور (زائر / تاجر / مصنع)
وتجربة قرارات الإدارة على الشحن والسحب. رمز التحقق (OTP) في الوضع التجريبي
يظهر على صفحة التحقق مباشرة.

## المسارات

| المسار | الصفحة |
|---|---|
| `/app/` | الصفحة التعريفية (الرئيسية للجميع) |
| `/app/browse` | تصفح ومقارنة الأسعار (يقبل `?category=ID`) |
| `/app/login` | تسجيل الدخول |
| `/app/merchant/signup` | إنشاء حساب تاجر |
| `/app/factory/signup` | إنشاء حساب مصنع |
| `/app/verify-otp` | التحقق من رمز OTP |
| `/app/cart` | سلة التاجر والدفع |
| `/app/orders` | طلبات التاجر (قيد التطوير) |
| `/app/wallet`, `/app/wallet/topup`, `/app/wallet/topup/:id` | محفظة التاجر والشحن والحالة |
| `/app/account` | حساب التاجر + تسجيل الخروج |
| `/app/factory` | لوحة المصنع (قيد التطوير) |
| `/app/factory/orders` | طلبات المصنع (قيد التطوير) |
| `/app/factory/products` | إدارة منتجات المصنع |
| `/app/factory/wallet` | محفظة المصنع وطلبات السحب |
| `/app/factory/account` | حساب المصنع + تسجيل الخروج |

## البنية

| الملف | دوره |
|---|---|
| `src/App.jsx` | المسارات وحماية الصفحات بالدور |
| `src/main.jsx` | نقطة الدخول (`BrowserRouter` بمسار أساسي `/app`) |
| `src/api.js` | كل التواصل مع الخادم (وبديله التجريبي `mock.js`) |
| `src/mock.js` | الخادم الوهمي للبيانات والمصادقة التجريبية |
| `src/context/` | `AuthContext` (المستخدم والدور) و`CartContext` (السلة) |
| `src/components/AuthLayout.jsx` | تخطيط صفحات الدخول والتسجيل |
| `src/components/AppLayout.jsx` | الترويسة الموحدة لكل الأدوار (أقسام حسب الدور + شريط سفلي في الجوال) |
| `src/pages/LoginPage.jsx` | تسجيل الدخول |
| `src/pages/MerchantSignupPage.jsx`, `FactorySignupPage.jsx` | إنشاء حساب تاجر / مصنع |
| `src/pages/VerifyOtpPage.jsx` | التحقق من رمز OTP وإعادة الإرسال |
| `src/pages/LandingPage.jsx` | الصفحة التعريفية (الرئيسية `/app/` للجميع) |
| `src/pages/BrowsePage.jsx` | تصفح ومقارنة الأسعار |
| `src/pages/CartPage.jsx` | السلة والدفع الكامل والآجل |
| `src/pages/WalletPage.jsx`, `TopupTransferPage.jsx`, `TopupStatusPage.jsx` | محفظة التاجر: الرصيد، الشحن، الديون، السجل |
| `src/pages/FactoryWalletPage.jsx` | محفظة المصنع وطلبات السحب |
| `src/pages/FactoryProductsPage.jsx` | إدارة منتجات المصنع |
| `src/pages/AccountPage.jsx` | حسابي + تسجيل الخروج |
| `src/index.css` | ألوان المنصة |

## المطلوب من الخادم (غير منفذ بعد)

المصادقة أصبحت جاهزة كواجهات JSON في Flask (`/api/auth/login`،
`/api/auth/signup/merchant`، `/api/auth/signup/factory`،
`/api/auth/verify-otp`، `/api/auth/resend-otp`، `/api/auth/pending`،
`/api/auth/logout`) إضافة إلى `GET /api/me`.

بقية البيانات ما زالت وهمية. بعد تنفيذ واجهات الخادم التالية غيّر `USE_MOCK`
في `src/api.js` إلى `false` ثم أعد البناء. الأخطاء تُرجع `{ "message": "...", "code": "..." }`
والواجهة تعرض `message` للمستخدم.

**عامة (بلا تسجيل دخول):**

| الطلب | الرد |
|---|---|
| `GET /api/categories` | `[{ id, name }]` |
| `GET /api/catalog` | منتجات كل المصانع النشطة: `{ id, name, category_id, price, units_per_box, is_available, image_url, factory_id, factory_name }` |

**المستخدم:** `GET /api/me` يرجع `{ user: { role, ... } }`، والأدوار `merchant` و`Manufacturer` و`Admin`.

**التاجر:**

| الطلب | المدخلات | الرد |
|---|---|---|
| `GET /api/wallet` | | `{ balance, held, has_debt }` |
| `POST /api/orders` | `{ items: [{ product_id, quantity }], payment: "full" \| "deferred" }` | `201` و`{ orders: [{ id, factory_name, total }], paid, remaining }` |

رموز أخطاء الطلب: `PRODUCT_UNAVAILABLE` و`INSUFFICIENT_BALANCE` و`HAS_DEBT`.

**المصنع** (منتجاته فقط):

| الطلب | المدخلات | الرد |
|---|---|---|
| `GET /api/products` | | مصفوفة المنتجات |
| `POST /api/products` | `multipart/form-data` | المنتج الجديد |
| `PUT /api/products/<id>` | `multipart/form-data` | المنتج المعدل |
| `PATCH /api/products/<id>/availability` | `{ "is_available": false }` | المنتج المعدل |
| `DELETE /api/products/<id>` | | `204` |

### واجهات المحفظة

**التاجر**

| الطلب | الاستجابة / الشروط |
|---|---|
| `GET /api/wallet` | `{ balance, held, has_debt }` |
| `GET /api/wallet/bank-info` | `{ bank, account_name, account_number, note }` |
| `GET /api/wallet/topups` | `[{ id, amount, reference, status, reason, created_at }]` |
| `POST /api/wallet/topups` (FormData: `amount`, `reference`, `receipt`) | رقم العملية والإيصال إلزاميان؛ أخطاء: `INVALID_AMOUNT`، `INVALID_REFERENCE`، `INVALID_RECEIPT`، `DUPLICATE_REFERENCE` |
| `GET /api/wallet/transactions` | `[{ id, type, amount, note, created_at }]` |
| `GET /api/debts` | `[{ id, order_id, factory_name, amount, due_date }]` |
| `POST /api/debts/<id>/pay` | خطأ `INSUFFICIENT_BALANCE` |

**المصنع**

| الطلب | الاستجابة / الشروط |
|---|---|
| `GET /api/factory/wallet` | `{ balance, pending_total, bank: { factory_name, account_name, bank_name, account_number } }` |
| `GET /api/factory/withdrawals` | `[{ id, amount, note, status, reason, created_at, reviewed_at }]` |
| `POST /api/factory/withdrawals` `{ amount, note }` | أخطاء: `BANK_INCOMPLETE`، `INVALID_AMOUNT`، `INSUFFICIENT_BALANCE` |

**قواعد يجب أن ينفذها الخادم:** إعادة حساب الأسعار من قاعدة البيانات، الخصم
والتحقق داخل معاملة واحدة، التحقق من الملكية والأدوار في الخادم، وعدم الثقة
بأي مبلغ أو دور يأتي من الواجهة. ترويسة `X-CSRF-TOKEN` تُرسل مع كل طلب يغيّر
البيانات.
