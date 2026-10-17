# قريتي — قواعد تسمية الـ API وشكل الردود

> المسؤول: الشخص 3 · الفرع: `feature/docs-api` · يُطبَّق في API-Dog ويُنسخ إلى `docs/api-conventions.md`
> أي تغيير على هذه القواعد يمرّ بـ Pull Request ويُكتب له ADR قصير.

---

## 1. قواعد تسمية الـ URIs

| القاعدة | صحيح ✅ | خطأ ❌ |
|---|---|---|
| البادئة والإصدار دائمًا | `/api/v1/villages` | `/villages` |
| أسماء الموارد جمع، أحرف صغيرة | `/villages` | `/getVillages` ، `/Village` |
| kebab-case للمسارات الطويلة | `/population-records` | `/populationRecords` ، `/population_records` |
| لا أفعال في المسار؛ الفعل هو الـ HTTP method | `POST /villages` | `/villages/create` |
| الموارد المتداخلة بحد أقصى مستويين | `/villages/{villageId}/landmarks` | `/villages/{id}/landmarks/{id}/photos/{id}` |
| المعرّف UUID في المسار | `/villages/3f2a...` | `/villages?id=3f2a...` |
| الحقول في JSON بصيغة camelCase | `villageId`, `createdAt` | `village_id` |
| التواريخ بصيغة ISO 8601 (UTC) | `2026-10-17T16:26:00Z` | `17/10/2026` |

## 2. خريطة الموارد (Endpoints)

**الدخول والمستخدمون** (الشخص 1)
- `POST /api/v1/auth/register` · `POST /api/v1/auth/login` · `POST /api/v1/auth/refresh` · `GET /api/v1/auth/me`
- `GET /api/v1/users` · `PATCH /api/v1/users/{userId}/role` (admin فقط)

**القرى والجغرافيا** (الشخص 2)
- `/api/v1/villages` ← `GET` قائمة · `POST` إنشاء
- `/api/v1/villages/{villageId}` ← `GET` · `PATCH` · `DELETE`
- `/api/v1/villages/{villageId}/names` (أسماء بديلة وتاريخية)
- `/api/v1/villages/{villageId}/nearby` (القرى والمدن المجاورة)
- `/api/v1/governorates`

**محتوى القرية** (الشخص 3)
- `/api/v1/villages/{villageId}/population-records`
- `/api/v1/villages/{villageId}/history` · `/events` · `/landmarks` · `/heritage`
- `/api/v1/villages/{villageId}/economy` · `/facilities`

**جودة البيانات** (الشخص 4)
- `/api/v1/sources`
- `POST /api/v1/{resource}/{id}/verify` — الاستثناء الوحيد المسموح بفعل في المسار، لأنه إجراء (action) وليس تعديل حقل.
- `GET /api/v1/audit-logs` (admin/reviewer)

## 3. استخدام الـ HTTP Methods والـ Status Codes

| العملية | Method | النجاح | ملاحظات |
|---|---|---|---|
| قراءة قائمة | `GET` | `200` | مع pagination |
| قراءة عنصر | `GET` | `200` | |
| إنشاء | `POST` | `201` | يرجع العنصر + هيدر `Location` |
| تعديل جزئي | `PATCH` | `200` | نفضّل `PATCH` على `PUT` |
| حذف | `DELETE` | `204` | بدون body (soft delete عند الحاجة للتدقيق) |

| الخطأ | الكود | متى |
|---|---|---|
| `400` | Bad Request | JSON تالف أو باراميتر غير صالح |
| `401` | Unauthorized | لا يوجد token أو منتهي |
| `403` | Forbidden | مسجّل لكن لا يملك الصلاحية |
| `404` | Not Found | المورد غير موجود |
| `409` | Conflict | تعارض بيانات (مثل سجل سكاني لنفس السنة والمصدر) |
| `422` | Unprocessable Entity | فشل التحقق من المدخلات (validation) |
| `429` | Too Many Requests | تجاوز rate limit |
| `500` | Internal Server Error | خطأ غير متوقع (بدون تفاصيل داخلية) |
| `502/504` | Bad Gateway / Timeout | فشل الـ API الخارجي |

## 4. القوائم: Pagination و Filtering و Sorting

باراميترات موحّدة في كل endpoint قائمة:

| الباراميتر | المعنى | الافتراضي | مثال |
|---|---|---|---|
| `page` | رقم الصفحة (يبدأ من 1) | `1` | `page=2` |
| `limit` | عدد العناصر (الحد الأقصى 100) | `20` | `limit=50` |
| `sort` | الحقل، و`-` قبله للتنازلي | `name` | `sort=-population` |
| `q` | بحث نصي | — | `q=بيتين` |
| فلاتر | اسم الحقل مباشرة | — | `governorate=ramallah` |

مثال: `GET /api/v1/villages?governorate=ramallah&q=بيت&sort=-createdAt&page=1&limit=20`

## 5. شكل الرد عند النجاح

**عنصر واحد:**
```json
{
  "data": {
    "id": "3f2a9c1e-5b7d-4e2a-9f10-aa11bb22cc33",
    "nameAr": "بيتين",
    "nameEn": "Beitin",
    "governorate": "Ramallah and Al-Bireh",
    "createdAt": "2026-10-17T16:26:00Z",
    "updatedAt": "2026-10-17T16:26:00Z"
  }
}
```

**قائمة:**
```json
{
  "data": [ { "id": "...", "nameAr": "بيتين" } ],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 134,
    "totalPages": 7
  }
}
```

القواعد: دائمًا مفتاح `data` · القوائم دائمًا معها `meta` · لا نرجع مصفوفة مجرّدة · `DELETE` يرجع `204` بدون body.

## 6. شكل رد الخطأ (موحّد في كل الـ API)

```json
{
  "statusCode": 422,
  "error": "VALIDATION_ERROR",
  "message": "Validation failed",
  "details": [
    { "field": "year", "message": "year must not be greater than the current year" },
    { "field": "value", "message": "value must be a positive integer" }
  ],
  "path": "/api/v1/villages/3f2a.../population-records",
  "timestamp": "2026-10-17T16:26:00Z",
  "requestId": "a1b2c3d4-0000-4000-8000-123456789abc"
}
```

| الحقل | الوصف |
|---|---|
| `statusCode` | نفس HTTP status |
| `error` | كود ثابت يقرؤه البرنامج (SCREAMING_SNAKE_CASE) |
| `message` | وصف مفهوم للإنسان |
| `details` | اختياري، يُستخدم في أخطاء التحقق فقط |
| `path` | المسار الذي حدث فيه الخطأ |
| `timestamp` | وقت الخطأ |
| `requestId` | نفس معرّف تتبع الطلب في الـ logs (مرتبط بعمل الشخص 1) |

**أكواد `error` المعتمدة:** `BAD_REQUEST` · `VALIDATION_ERROR` · `UNAUTHORIZED` · `TOKEN_EXPIRED` · `FORBIDDEN` · `NOT_FOUND` · `CONFLICT` · `RATE_LIMITED` · `EXTERNAL_SERVICE_UNAVAILABLE` · `INTERNAL_ERROR`

ممنوع: إرجاع stack trace، أو رسائل قاعدة البيانات الخام، أو بيانات حساسة داخل الخطأ.

## 7. المصادقة في التوثيق

- كل الطلبات المحمية: `Authorization: Bearer <accessToken>`
- رد `POST /auth/login`:
```json
{ "data": { "accessToken": "...", "refreshToken": "...", "expiresIn": 900 } }
```
- جدول الصلاحيات (يُحدَّث بعد اتفاق اليوم الأول): `admin` · `editor` · `reviewer` · `contributor`
- كل endpoint في API-Dog يذكر الدور المطلوب في وصفه.

## 8. إعداد API-Dog (قائمة الخطوات)

1. إنشاء مشروع **Qaryati API** ثم Base URL: `{{baseUrl}}/api/v1` مع بيئتين: `local` و `production`.
2. إضافة **Schemas مشتركة** لمرة واحدة وإعادة استخدامها: `PaginationMeta`، `ErrorResponse`، `ValidationErrorDetail`.
3. تعريف **Security Scheme** من نوع Bearer JWT وربطه بكل الـ endpoints المحمية.
4. تقسيم المجلدات: Auth · Users · Villages · Population · History & Heritage · Economy & Facilities · Sources · Audit.
5. لكل endpoint: وصف، الدور المطلوب، request schema، مثال نجاح، وأمثلة أخطاء (`401` `403` `404` `422`).
6. تفعيل وضع المراجعة: أي عضو يضيف endpoint أثناء عمله، وأنت تراجع التسمية والشكل.

## 9. قائمة مراجعة لكل endpoint جديد (تستخدمها في مراجعة الـ PRs)

- [ ] المسار جمع، kebab-case، تحت `/api/v1`
- [ ] الـ method والـ status code صحيحان
- [ ] الرد داخل `data` (و`meta` للقوائم)
- [ ] الأخطاء بالشكل الموحّد وبكود `error` من القائمة
- [ ] باراميترات القوائم بالأسماء المعتمدة
- [ ] موثّق في API-Dog مع أمثلة

## 10. أمور تحتاج اتفاق الفريق

- هل نعتمد `limit` أم `pageSize`؟ (المقترح: `limit`)
- هل نستخدم soft delete للقرى؟ (المقترح: نعم، بسبب التدقيق)
- اللغة: هل الحقول ثنائية (`nameAr`/`nameEn`) أم جدول ترجمات؟ (قرار الشخص 2)

> يُكتب ADR قصير باسم "ADR-002: API conventions and response envelope" يشرح لماذا اخترنا غلاف `data/meta` والبدائل المرفوضة.
