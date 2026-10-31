# قريتي — قواعد تسمية الـ API وشكل الردود (الإصدار 2)

> المسؤول: الشخص 3 · هذا الإصدار **مطابق للكود الموجود فعلًا في `backend/src/core` و`backend/src/common`**
> (غلاف القوائم، شكل الأخطاء، الـ pagination، سياسة الصلاحيات). إن تعارض هذا الملف مع الكود فالكود هو المرجع، ويُصحَّح الملف.

## 1. قواعد تسمية الـ URIs

| القاعدة | صحيح ✅ | خطأ ❌ |
|---|---|---|
| كل شيء تحت `/api/v1` (الـ prefix يضيفه `configureApp`، لا تكتبه في الـ controller) | `@Controller('sources')` | `@Controller('api/v1/sources')` |
| أسماء الموارد جمع، أحرف صغيرة | `/villages` | `/getVillages` ، `/Village` |
| kebab-case | `/population-records` | `/populationRecords` |
| لا أفعال في المسار؛ الفعل هو الـ HTTP method | `POST /sources` | `/sources/create` |
| تداخل مستوى واحد: القائمة والإنشاء تحت المالك، والعنصر بمعرّفه | `GET /villages/12/population-records` ثم `GET /population-records/7` | `/villages/12/population-records/7/sources/3` |
| المعرّفات أعداد صحيحة (`ParseIntPipe`) | `/sources/3` | `/sources/abc` |
| حقول JSON بصيغة camelCase | `referenceYear` ، `createdAt` | `reference_year` |
| التواريخ ISO 8601 (UTC) | `2026-10-17T16:26:00.000Z` | `17/10/2026` |
| الحقول ثنائية اللغة تُجمَّع في كائن | `"notes": { "ar": "...", "en": "..." }` | `notesAr`, `notesEn` في الرد |

الـ entities تبقى snake_case في قاعدة البيانات، والتحويل إلى camelCase يتم في دوال `to...Response` فقط.

## 2. خريطة الموارد

**موجودة الآن**
- `GET/POST /sources` · `GET/PATCH/DELETE /sources/:id` · `GET /sources/:id/usage`
- `GET /verifications` · `GET /verifications/:id` · `PATCH /verifications/:id` (قرار المراجع)
- `GET /permissions` (يعرض مصفوفة الصلاحيات)
- `GET /health` و`GET /health/ready` (خارج `/api/v1`)

**السكان (الشخص 3، `feature/population`)**
- `GET/POST /villages/:villageId/population-records`
- `GET/PATCH/DELETE /population-records/:id`

**الجغرافيا (الشخص 2، `feature/geography`)**
- `GET/POST /villages/:villageId/relations`
- `GET/PATCH/DELETE /village-relations/:id`
- `GET/PATCH /villages/:villageId/geography` و`GET /villages/:villageId/geography/suggestions`

**قيد العمل عند باقي الفريق:** auth و users · villages و names و governorates · history و landmarks و heritage · economy و facilities · audit-logs.

مراجعة البيانات تتم عبر `PATCH /verifications/:id` وليس عبر فعل في المسار. السجلات الجديدة أو المعدَّلة تدخل طابور المراجعة تلقائيًا.

## 3. الـ HTTP methods والـ status codes

| العملية | Method | النجاح |
|---|---|---|
| قراءة قائمة / عنصر | `GET` | `200` |
| إنشاء | `POST` | `201` + العنصر المنشأ في الـ body |
| تعديل جزئي (نرسل ما تغيّر فقط، و`null` يمسح حقلًا اختياريًا) | `PATCH` | `200` + العنصر بعد التعديل |
| حذف | `DELETE` | `204` بدون body |

| الكود | `error` | متى |
|---|---|---|
| `400` | `VALIDATION_FAILED` | فشل التحقق من الـ body أو الـ query (مع `details`) |
| `400` | `BAD_REQUEST` | طلب تالف (JSON غير صالح مثلًا) |
| `401` | `UNAUTHORIZED` | لا يوجد مستخدم مصادَق |
| `403` | `FORBIDDEN` | الدور لا يسمح بالإجراء |
| `404` | `NOT_FOUND` | المورد في المسار غير موجود |
| `409` | `CONFLICT` أو كود خاص (`SOURCE_DUPLICATE`، `SOURCE_IN_USE`، `POPULATION_DUPLICATE`) | تكرار أو تعارض مع بيانات موجودة |
| `422` | `BUSINESS_RULE_VIOLATION` أو كود خاص (`VERIFICATION_NOT_PENDING`) | الطلب سليم الشكل لكنه يخالف قاعدة عمل |
| `429` | `TOO_MANY_REQUESTS` | تجاوز الحد |
| `500` | `INTERNAL_ERROR` | خطأ غير متوقع (بدون تفاصيل داخلية) |
| `503` | `SERVICE_UNAVAILABLE` | الخدمة أو الـ API الخارجي غير متاح |

القاعدة الفاصلة: الـ body أو الـ query فاسد أو يشير إلى كيان غير موجود → `400`؛ المسار نفسه يشير إلى مورد غير موجود → `404`؛ صحيح الشكل لكنه يكسر قاعدة عمل → `422`؛ يكرر شيئًا موجودًا → `409`.

الـ services ترمي أخطاء من `common/errors/domain-errors.ts` (`NotFoundError`، `ConflictError`، `BusinessRuleError`، `ValidationFailedError`) ولا تعرف شيئًا عن HTTP؛ الـ `GlobalExceptionFilter` يحوّلها إلى الشكل الموحد.

## 4. القوائم: pagination و filtering و sorting

| الباراميتر | المعنى | الافتراضي |
|---|---|---|
| `page` | رقم الصفحة، يبدأ من 1 | `1` |
| `limit` | عدد العناصر، الحد الأقصى 100 | `20` |
| `sort` | حقول camelCase مفصولة بفاصلة، و`-` قبل الحقل للتنازلي | حسب المورد |
| `q` | بحث نصي (حيث يتوفر) | — |
| فلاتر | اسم الحقل camelCase | — |

مثال: `GET /api/v1/villages/12/population-records?yearFrom=1922&yearTo=1948&typeOfFigure=census&sort=-referenceYear&page=1&limit=20`

- كل resource يعرّف قائمة بيضاء `..._SORT_FIELDS`، وأي حقل خارجها يرجع `400`. هذا ما يمنع إدخال المستخدم من الوصول إلى `ORDER BY`.
- الـ DTO يرث من `PaginationQueryDto` ويضيف فلاتره.
- الترتيب دائمًا ينتهي بـ `id` كفاصل ثابت حتى لا تتكرر العناصر بين الصفحات.

## 5. شكل رد النجاح

**عنصر واحد: الكائن مباشرة بدون غلاف `data`:**
```json
{
  "id": 7,
  "villageId": 12,
  "referenceYear": 1945,
  "population": 640,
  "typeOfFigure": "census",
  "sourceId": 3,
  "notes": null,
  "conflicting": false,
  "createdAt": "2026-10-17T16:26:00.000Z",
  "updatedAt": "2026-10-17T16:26:00.000Z",
  "verification": { "status": "pending", "verifiedAt": null }
}
```

**قائمة: غلاف `Paginated` الموحد:**
```json
{
  "data": [ { "id": 7, "referenceYear": 1945, "population": 640 } ],
  "meta": { "page": 1, "limit": 20, "totalItems": 134, "totalPages": 7 }
}
```

القواعد: القوائم دائمًا `{ data, meta }` ولا تُرجع مصفوفة مجردة · `meta.totalItems` (وليس `total`) · العنصر المفرد بدون غلاف · لا تُرجع الـ entity نفسها أبدًا، بل `...Response` عبر دالة تحويل.

## 6. شكل رد الخطأ (موحّد، ينتجه `GlobalExceptionFilter`)

```json
{
  "statusCode": 400,
  "error": "VALIDATION_FAILED",
  "message": "Request validation failed",
  "details": [
    { "field": "referenceYear", "messages": ["referenceYear must not be greater than 2026"] }
  ],
  "requestId": "4b1f…",
  "timestamp": "2026-10-17T16:26:00.000Z",
  "path": "/api/v1/villages/12/population-records"
}
```

| الحقل | الوصف |
|---|---|
| `statusCode` | نفس الـ HTTP status |
| `error` | كود ثابت يقرؤه البرنامج (SCREAMING_SNAKE_CASE) |
| `message` | وصف للإنسان وقد يتغيّر |
| `details` | اختياري: مصفوفة `{ field, messages[] }` (`messages` مصفوفة، و`field` مسار منقّط مثل `names.0.value`) |
| `requestId` | يطابق معرّف الطلب في الـ logs |
| `timestamp` · `path` | وقت الخطأ ومسار الطلب |

ممنوع: stack trace أو رسائل قاعدة البيانات الخام أو بيانات حساسة في الخطأ. الـ `ValidationPipe` العام يرفض الحقول غير المعرّفة (`forbidNonWhitelisted`)، فأي حقل زائد في الـ body يرجع `400`.

## 7. المصادقة والصلاحيات

- الطلبات المحمية: `Authorization: Bearer <accessToken>`. وحدة auth (الشخص 1) تضع `request.user = { id, roles }`.
- الـ endpoint المحمي يُعلَن بـ `@RequirePermission(resource, action)`؛ بدون decorator يكون عامًا.
- المصدر الوحيد للقواعد هو `permission-policy.ts` (يمكن قراءته من `GET /api/v1/permissions`):

| الإجراء | الأدوار المسموحة (بيانات القرى) |
|---|---|
| `read` | الجميع (عام) |
| `create` | contributor ، editor ، admin |
| `update` | editor ، admin |
| `delete` | admin |
| `verify` | reviewer ، admin |

- لا يوجد token أو مستخدم → `401`؛ الدور لا يسمح → `403`.

## 8. إعداد API-Dog

1. مشروع **Qaryati API**، متغير `{{baseUrl}}` = `http://localhost:3000/api/v1` (راجع المنفذ في `.env.example`) مع بيئتي `local` و`production`.
2. Schemas مشتركة تُعاد استخدامها: `PageMeta` (`page, limit, totalItems, totalPages`)، `ErrorResponse`، `ErrorDetail`، `VerificationSummary`.
3. Security Scheme من نوع Bearer JWT مربوط بالـ endpoints المحمية فقط.
4. مجلدات: Sources · Verifications · Permissions · Population · وبقية الموارد عند اكتمالها.
5. لكل endpoint: وصف، الدور المطلوب (من الجدول أعلاه)، request schema، مثال نجاح، وأمثلة أخطاء (`400` `401` `403` `404` وحسب الحالة `409` `422`).
6. استورد الأمثلة من ردود حقيقية للـ API المحلي لا من ملفات يدوية، حتى يطابق التوثيق الكود.

## 9. قائمة مراجعة لكل endpoint جديد (للـ PRs)

- [ ] المسار جمع kebab-case، بدون `api/v1` داخل الـ controller
- [ ] الـ method والـ status code صحيحان (`201` للإنشاء، `204` للحذف)
- [ ] القائمة ترجع `{ data, meta }`، والعنصر المفرد بدون غلاف، وكلاهما `...Response` وليس entity
- [ ] DTOs بـ camelCase، وقائمة بيضاء للـ sort، والـ query يرث `PaginationQueryDto`
- [ ] الأخطاء من `domain-errors` فقط (لا `throw new Error` ولا `HttpException` مباشرة للقواعد)
- [ ] `@RequirePermission` على كل كتابة، والمورد مذكور في `CONTENT_RESOURCES`
- [ ] الكتابة داخل transaction مع `verification.request / markChanged / remove`
- [ ] اختبارات unit للـ service، وتوثيق في API-Dog مع أمثلة

## 10. نقاط مفتوحة للفريق

- موافق عليها في الكود: `limit` وsoft delete غير مستخدم حاليًا (الحذف الفعلي مع سجل المراجعة)؛ إن أردتم soft delete يلزم قرار جماعي وعمود `deleted_at`.
- الحقول الثنائية: القرار الحالي في الكود أعمدة منفصلة (`name_origin_ar` / `name_origin_eng`) والرد يجمعها في كائن `{ ar, en }`.
