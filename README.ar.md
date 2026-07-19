# tsreport-react

[English](./README.md) | [日本語](./README.ja.md) | [简体中文](./README.zh-CN.md) | [繁體中文](./README.zh-TW.md) | [한국어](./README.ko.md) | [Tiếng Việt](./README.vi.md) | [ไทย](./README.th.md) | [Bahasa Indonesia](./README.id.md) | [Deutsch](./README.de.md) | [Français](./README.fr.md) | [Español](./README.es.md) | [Português](./README.pt.md) | العربية | [עברית](./README.he.md)

**مكوّن React لعرض التقارير معاينةً في المتصفح. ما يُعرض هو نفس التخطيط الذي سيُطبع كملف PDF.**

عند تمرير القالب والبيانات إلى `<ReportPreview>`، تُبنى الصفحات وتُرسم على Canvas. تمر كل من المعاينة والطباعة (PDF) عبر نفس محرك التخطيط، لذا يتطابق المظهر تمامًا. تُترك مهمة جلب القوالب والخطوط والصور لـ"موصل" (connector)، لذا **في الإعداد الأدنى لن تكتب حتى كودًا لتحميل الخطوط**.

## نظرة شاملة: العلاقة بين الحزم الأربع

يتكوّن tsreport من أربع حزم. الدور الذي تتولاه tsreport-react هو "العرض في المتصفح" فقط.

```mermaid
flowchart LR
    subgraph browser["المتصفح"]
        react["tsreport-react\nمكوّن ReportPreview"]
        coreB["tsreport-core\nمحرك التخطيط والرسم"]
        react -->|"يُستدعى داخليًا"| coreB
    end
    subgraph app["خادم التطبيق الخاص بك"]
        sdk["tsreport-sdk\ncreatePreviewEndpoint (تمرير المواد)\nTsreportClient (طلب طباعة PDF)"]
    end
    subgraph rs["خادم التقارير"]
        editor["tsreport-editor\nإنشاء القوالب ونشرها\nإدارة الخطوط والصور / واجهة برمجة الطباعة"]
        coreS["tsreport-core\nيولّد PDF بنفس المحرك"]
        editor --> coreS
    end
    react -->|"طلب المواد"| sdk
    sdk -->|"التحقق والتحويل"| editor
```

تقوم `tsreport-core` داخل المتصفح برسم المعاينة، وعند الطباعة يقوم خادم التقارير بتوليد PDF باستخدام **نفس `tsreport-core`**. هذه هي الآلية التي تضمن "تطابق المظهر بين الشاشة وملف PDF".

| الحزمة | الدور |
| --- | --- |
| `tsreport-editor` | خادم التقارير. ينشئ القوالب وينشرها عبر محرر يعمل في المتصفح، ويدير الخطوط والصور، ويوفّر واجهة برمجة لطباعة PDF |
| `tsreport-core` | محرك التخطيط والرسم. **تمر كل من المعاينة والطباعة عبر نفس هذا المحرك**، لذا يتطابق المظهر بين الشاشة وملف PDF |
| `tsreport-react` | يشغّل core داخل المتصفح ويرسمه على Canvas عبر مكوّن React (هذه الحزمة) |
| `tsreport-sdk` | مكوّن يربط المتصفح بخادم التقارير بأمان. يوفّر "نقطة تمرير المواد" التي توضع في خادم التطبيق، و"الموصل" (connector) الخاص بالمتصفح |

لا تعرف tsreport-react ذاتها شيئًا عن الاتصال أو المصادقة. يتم حقن جلب المواد من الخارج عبر الموصل، بينما يُترك التخطيط والرسم لـ core. لا توجد أي حزمة تبعية وقت التشغيل (كل من `tsreport-core` وReact هما peer dependency).

## التثبيت

```sh
npm install tsreport-react tsreport-core tsreport-sdk
```

مطلوب React 18 أو أحدث. تُقدَّم جميع المكوّنات والـ hooks كمكوّنات عميل (client components)، لذا يمكن استخدامها مباشرة أيضًا في Next.js App Router. تُستخدم `tsreport-sdk` في تكوين يجلب المواد من الخادم كما في "الخطوة الأولى" التالية (وهي غير ضرورية إن كنت ستُعِدّ الخطوط والقوالب بنفسك بالكامل).

## الخطوة الأولى: العرض بالاعتماد على الموصل

هذا هو الاستخدام الأبسط. عند تحديد عنوان قالب منشور مسبقًا على خادم التقارير، **يقوم الموصل تلقائيًا بجلب القالب والخطوط والصور جميعًا**. لن تكتب أي كود لتحميل الخطوط.

التحضير المطلوب واحد فقط. ضع نقطة تمرير للمواد في خادم التطبيق (هذا تكوين لتجنّب وضع بيانات الاعتماد في المتصفح. يكفي بضعة أسطر — راجع ملف README الخاص بـ`tsreport-sdk` لطريقة الإنشاء).

الجانب الخاص بالمتصفح كالتالي.

```tsx
import { useMemo } from 'react'
import { ReportPreview } from 'tsreport-react'
import { createEndpointConnector } from 'tsreport-sdk'
import type { ReportTemplate } from 'tsreport-core'

function InvoicePreview() {
  // موصل يشير إلى نقطة النهاية الوسيطة الموضوعة على خادم التطبيق
  const connector = useMemo(() => createEndpointConnector<ReportTemplate>({
    endpoint: '/api/report-preview',
    fetchInit: { credentials: 'include' }, // إرسال ملف تعريف ارتباط جلسة التطبيق
  }), [])

  // عنوان القالب المنشور المراد عرضه
  const source = useMemo(() => ({
    workspace: 'مفتاح مساحة العمل',
    path: 'reports/invoice.report',
    tag: 'v1',
  }), [])

  // البيانات التي تُصب في التقرير
  const dataSource = useMemo(() => ({
    rows: [{ item: 'القطعة A', amount: 12000 }],
  }), [])

  return (
    <ReportPreview
      connector={connector}
      source={source}
      dataSource={dataSource}
      workingDirectory=""
      loadingFallback={<p>جارٍ التحميل…</p>}
    />
  )
}
```

بهذا القدر فقط، يستجيب الخادم بقائمة الخطوط التي يحتاجها القالب، ويجلبها الموصل، وتُعرض الصفحات بعد تخطيطها.

- `workingDirectory=""` هو تحديد يثبّت أساس المسارات النسبية داخل القالب (مثل الصور) إلى جذر مساحة العمل. بما أن المتصفح لا يملك مفهوم "الدليل الحالي"، فمن الآمن تحديده صراحة
- سبب تغليف كل قيمة بـ`useMemo` مُوضَّح في القسم التالي

## قاعدة يجب معرفتها: يجب تخزين القيم الممرَّرة مؤقتًا (memoize)

يقارن كل من `ReportPreview` و`useReportDocument` القيم المستلمة عبر **هوية المرجع** (reference identity) للحكم على ضرورة إعادة التخطيط. هذا سلوك مقصود ضمن التصميم.

```tsx
// مثال سيئ — يُعاد إنشاء الكائنات في كل عملية عرض، ويُعاد تخطيط جميع الصفحات في كل مرة
<ReportPreview dataSource={{ rows: myRows }} fonts={{ jp: font }} />

// مثال جيد — يُعاد التخطيط فقط عند تغيّر المحتوى
const dataSource = useMemo(() => ({ rows: myRows }), [myRows])
const fonts = useMemo(() => ({ jp: font }), [font])
<ReportPreview dataSource={dataSource} fonts={fonts} />
```

تشمل هذه القاعدة `template` و`dataSource` و`fonts` و`source` و`fontIds` و`connector` و`resolveImage` و`resolveSubreportTemplate`. بشكل خاص، إذا أُعيد إنشاء `connector` في كل مرة، فلن تعمل ذاكرة تخزين الخطوط المؤقتة (المحتفَظ بها لكل موصل)، مما يؤدي إلى إعادة جلب الخطوط من جديد.

## طرق الاستخدام حسب الغرض

### أريد عرض قالب موجود لديّ محليًا وجلب الخطوط فقط من الخادم — `template` + `fontIds`

هذا تكوين يعرض القالب قيد التحرير مباشرةً، كما في المحرر. عند تمرير القالب مباشرة، لا يُستدعى `fetchTemplate()` الخاص بالموصل، ويُستخدم الموصل فقط لجلب الخطوط (`connector` هنا هو نفسه الذي أُنشئ في "الخطوة الأولى").

```tsx
<ReportPreview
  template={editingTemplate}
  fontIds={useMemo(() => ['NotoSansJP'], [])}
  connector={connector}
  dataSource={dataSource}
/>
```

### أريد تحميل الخطوط بنفسي أيضًا — `fonts`

هذا تكوين يُعِدّ فيه المستخدم القالب والخطوط بنفسه دون المرور عبر خادم. تُحمَّل الخطوط بتمرير البيانات الثنائية (bytes) التي جُلبت مثلًا عبر `fetch` إلى `Font.load()`، ثم تُمرَّر عبر خاصية `fonts` مع ربطها بمعرّف (ID).

```tsx
import { useEffect, useMemo, useState } from 'react'
import { ReportPreview } from 'tsreport-react'
import { Font, type ReportTemplate } from 'tsreport-core'

function Preview({ template }: { template: ReportTemplate }) {
  const [fonts, setFonts] = useState<Record<string, Font> | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch('/fonts/NotoSansJP-Regular.otf')
      .then((response) => response.arrayBuffer())
      .then((buffer) => {
        if (!cancelled) setFonts({ jp: Font.load(buffer) })
      })
    return () => { cancelled = true }
  }, [])

  const dataSource = useMemo(() => ({
    rows: [{ item: 'القطعة A', amount: 12000 }],
  }), [])

  if (fonts === null) return <p>جارٍ تحميل الخط…</p>

  return (
    <ReportPreview
      template={template}
      dataSource={dataSource}
      fonts={fonts}
      loadingFallback={<p>جارٍ التخطيط…</p>}
    />
  )
}
```

يُطابَق المفتاح (`jp` في هذا المثال) مع `fontFamily` المحدد في نمط القالب.

بالإجمال، هناك ثلاث طرق لتوفير الخطوط. لا تحتوي هذه الحزمة على خطوط مضمّنة، ولا تجلبها تلقائيًا بنفسها.

| الطريقة | متى تُستخدم |
| --- | --- |
| `connector` + `source` | عند عرض قالب منشور مسبقًا. تُحمَّل الخطوط تلقائيًا وفق قائمة معرّفات الخطوط التي يُعيدها الخادم (تكوين "الخطوة الأولى") |
| `connector` + `fontIds` | عندما يكون القالب موجودًا محليًا، وتحتاج فقط لجلب الخطوط من الخادم |
| تمرير `Font` مباشرة عبر `fonts` | عندما تُحمّل الخطوط بنفسك |

يُلاحظ أنه **لا ينبغي تخمين الخطوط اللازمة من القالب بنفسك.** الإجابة الصحيحة عن الخطوط المستخدَمة هي `fontIds` التي يحسبها الخادم بنفس منطق الطباعة، والالتزام بهذه القائمة هو شرط تطابق المعاينة مع الطباعة.

### أريد التحكم بنفسي في الأخطاء وحالة التحميل — `useReportDocument()`

يُستخدم عندما تريد إدارة الحالة بنفسك بدلًا من الاعتماد على المكوّن. `ReportPreview` هو غلاف رقيق حول هذا الـ hook.

```tsx
import { useReportDocument, ReportPage } from 'tsreport-react'

import type { DataSource, Font, ReportTemplate } from 'tsreport-core'

function CustomPreview({ template, dataSource, fonts }: {
  template: ReportTemplate
  dataSource: DataSource
  fonts: Record<string, Font>
}) {
  const { document, fonts: effectiveFonts, loading, error } = useReportDocument(
    template, dataSource, { fonts },
  )

  if (loading) return <Spinner />
  if (error) return <ErrorPanel message={error.message} />
  if (document === null) return null

  return (
    <div>
      <p>{document.pages.length} صفحة</p>
      {document.pages.map((page, index) => (
        <ReportPage
          key={index}
          page={page}
          fonts={effectiveFonts ?? undefined}
          images={document.images}
        />
      ))}
    </div>
  )
}
```

ليس لهذا الـ hook أي دالة لإعادة المحاولة. إذا أردت إعادة التخطيط، **أعِد إنشاء مرجع** للقيمة الممرَّرة كتبعية (مثل `template` أو `dataSource` أو `connector`).

**من المهم تمرير `fonts` من القيمة المُعادة إلى `ReportPage`.** فهي سجل "الخطوط المستخدمة فعليًا في القياس"، بما في ذلك تلك المحمَّلة عبر الموصل أو التي أحضرتها التقارير الفرعية (subreports). إن لم تُمرَّرها، سيحدث تباين بين حساب عرض النص والحروف المرسومة فعليًا (تقوم `ReportPreview` بهذا تلقائيًا داخليًا).

### أريد رسم صفحة واحدة فقط — `<ReportPage>`

يُستخدم عند تنفيذ التنقل بين الصفحات بنفسك، أو عند إنشاء صور مصغّرة (thumbnails).

```tsx
<ReportPage page={document.pages[currentPage]} fonts={fonts} images={document.images} scale={0.4} />
```

### أريد عرضًا سلسًا للصفحات الضخمة — `tileSize`

يقسّم الصفحة إلى بلاطات (tiles) صغيرة، ويرسم البلاطات التي تدخل نطاق الشاشة أولًا بالترتيب. مفيد للصفحات الكبيرة جدًا أو ذات الشفافية الكثيرة التي قد تُجمّد المتصفح عند رسمها في Canvas واحد.

```tsx
<ReportPage page={page} fonts={fonts} images={images} tileSize={512} />
```

لا تُرسم البلاطات إلا عند دخولها نطاق الشاشة، ويتم الرسم بلاطة تلو الأخرى مع فواصل زمنية، مما يحافظ على استجابة التمرير والإدخال.

**`tileSize` مخصصة لـ`<ReportPage>` فقط.** لا تُمرَّر إلى `<ReportPreview>`، لذا إذا أردت استخدام الرسم بالبلاطات فادمج `useReportDocument()` مع `<ReportPage>`.

### أريد التكبير أو التصغير — `scale`

```tsx
<ReportPreview template={template} dataSource={dataSource} fonts={fonts} scale={1.5} />
```

`scale` هي نسبة التكبير المعروضة. أما الوضوح على الشاشات ذات الدقة العالية فتتكفل به `devicePixelRatio` بشكل منفصل (تُستخدم افتراضيًا قيمة `window.devicePixelRatio`، لذا عادةً لا حاجة لتحديدها).

## تنفيذ `PreviewConnector` بنفسك

إذا كنت لا تستخدم `tsreport-sdk` وتريد إعداد مسار جلب خاص بك، مرّر كائنًا يحتوي على الدوال الأربع التالية. **لا تتدخل هذه الحزمة إطلاقًا في كيفية جلب هذه البيانات.**

```ts
import type { PreviewConnector } from 'tsreport-react'

const connector: PreviewConnector = {
  async fetchTemplate(source) {
    // source: { workspace, path, tag }
    const res = await fetch(`/my-api/template?path=${encodeURIComponent(source.path)}`)
    return await res.json() // { template, fontIds }
  },

  async fetchFont(fontId) {
    const res = await fetch(`/my-api/fonts/${encodeURIComponent(fontId)}`)
    if (res.status === 404) return null // عند عدم العثور عليه تُعاد null
    return new Uint8Array(await res.arrayBuffer())
  },

  async resolveImage(ref) {
    // ref هي سلسلة المرجع كما هي مكتوبة في القالب حرفيًا. لا تُضِف قواعد تفسير خاصة بك
    const res = await fetch(`/my-api/file?ref=${encodeURIComponent(ref)}`)
    if (res.status === 404) return null
    return new Uint8Array(await res.arrayBuffer())
  },

  async fetchSubreportTemplate(ref, context) {
    // context: { workingDirectory }
    const res = await fetch(`/my-api/subreport?ref=${encodeURIComponent(ref)}&dir=${encodeURIComponent(context.workingDirectory)}`)
    if (res.status === 404) return null
    return await res.json() // { template, fontIds }
  },
}
```

| الدالة | شرط الاستدعاء | القيمة المُعادة |
| --- | --- | --- |
| `fetchTemplate(source)` | عند تحديد `source` دون تمرير `template`. إذا مُرِّر `template` مباشرة فـ**لن تُستدعى** | `{ template, fontIds }` |
| `fetchFont(fontId)` | عند ظهور معرّف خط لم يُجرَّب بعد (سواء كان مصدره القالب أو تقريرًا فرعيًا) | البيانات الثنائية للخط. **إن كان المعرّف مجهولًا، أعِد `null`** |
| `resolveImage(ref)` | عندما لا يُحدَّد خيار `resolveImage` والصورة غير موجودة في ذاكرة التخزين المؤقت | بيانات ثنائية / data URI / سلسلة URL. **إن لم تُوجد، أعِد `null`** |
| `fetchSubreportTemplate(ref, context)` | عندما لا يُحدَّد خيار `resolveSubreportTemplate` والتقرير الفرعي غير موجود في ذاكرة التخزين المؤقت | `{ template, fontIds }`. **إن كان المرجع مجهولًا، أعِد `null`** |

قواعد يجب مراعاتها عند التنفيذ.

- **تعني `null` أنه "لم يُعثر عليه".** ليست استثناءً (exception). طريقة عرض حالة الصورة عند `null` (عرض أيقونة / فراغ / خطأ) يحددها خيار `onError` في القالب
- **أرجِع الأخطاء كاستثناء (reject).** إخفاؤها يؤدي إلى تعطّل المعاينة بصمت. الاستثناء المرفوض (rejected) يصل كما هو إلى `error` عند جهة الاستخدام
- **لا تُعالج `ref`.** تُمرَّر السلسلة كما هي مكتوبة في القالب. إضافة قواعد تفسير للمسار من جانب الموصل يؤدي إلى تباين مع نتيجة الطباعة
- المصادقة هي مسؤولية التطبيق. لا تُصمّم الموصل بحيث يحمل بيانات اعتماد بنفسه (إن كنت ترسل كوكيز، اترك ذلك لآلية المتصفح كما في `credentials: 'include'`)

لن يُجلَب أو يُحلَّل نفس معرّف الخط مرتين طالما **استُخدم نفس نسخة الموصل** (يُخزَّن مؤقتًا حتى عبر المكوّنات المختلفة). إذا أُعيد إنشاء الموصل في كل عملية رندر، يُفقَد هذا الأثر، لذا احرص دائمًا على تخزينه مؤقتًا (memoize).

## كيف تتلاءم المواد غير المتزامنة مع عملية التخطيط

يعمل تخطيط `tsreport-core` بشكل متزامن (synchronous)، بينما جلب المواد في المتصفح غير متزامن (asynchronous). تُسَدّ هذه الفجوة كالتالي.

1. تنفيذ التخطيط. عند مصادفة صور أو تقارير فرعية غير متوفرة بعد، تُعامَل مؤقتًا على أنها "غير موجودة" مع بدء جلبها في الخلفية
2. الانتظار حتى انتهاء الجلب
3. إضافة المواد المُجلَبة حديثًا (وأيضًا الخطوط التي جلبتها التقارير الفرعية)، ثم **إعادة التخطيط من جديد**
4. التكرار حتى لا يتبقى شيء يحتاج جلبًا جديدًا

بفضل عملية التقارب هذه، تُوضَع الصور بعد معرفة أبعادها الفعلية، وتُحسَب بشكل صحيح خيارات مثل `retainShape` التي تحافظ على نسبة العرض إلى الارتفاع. لا حاجة لجهة الاستخدام لإدراك هذا السلوك، لكن معرفة أن **العملية لا تكتمل من المحاولة الأولى** يساعد على فهم السلوك العام.

## مرجع واجهة البرمجة (API)

### `<ReportPreview>`

الخاصية الوحيدة الإلزامية هي `dataSource`. يُقدَّم القالب إما عبر `template` أو عبر `connector` + `source` (يحدث خطأ إن لم يُقدَّم أي منهما).

| الخاصية | النوع | إلزامية | الوصف |
| --- | --- | --- | --- |
| `dataSource` | DataSource | ✓ | البيانات التي تُدرَج في التقرير (`{ rows, parameters?, resources? }`) |
| `template` | ReportTemplate |  | تعريف القالب. إذا حُذف، يُجلَب عبر `connector` + `source` |
| `connector` | PreviewConnector |  | مسار جلب المواد. عند استخدامه مع `source` يُجلَب القالب نفسه أيضًا |
| `source` | PreviewTemplateSource |  | عنوان القالب المنشور (`{ workspace, path, tag }`). يتطلب `connector` |
| `fontIds` | string[] |  | قائمة معرّفات الخطوط التي تُجلَب عبر الموصل عند تمرير `template` مباشرة |
| `fonts` | Record<string, Font> |  | معرّف الخط ← `Font`. تُستخدم لكل من قياس عرض النص والرسم |
| `resolveImage` | `(ref: string) => Promise<Uint8Array \| string \| null>` |  | دالة لحل مرجع الصورة. عند تحديدها تُعطى الأولوية على `resolveImage` الخاص بالموصل |
| `resolveSubreportTemplate` | SubreportTemplateResolver |  | دالة لحل التقرير الفرعي (متزامنة). عند تحديدها تُعطى الأولوية على الموصل |
| `workingDirectory` | string |  | الدليل الأساسي للمراجع النسبية. يُنصَح في المتصفح بتحديد `""` (الجذر) صراحة |
| `scale` | number |  | نسبة التكبير المعروضة. القيمة الافتراضية: 1 |
| `devicePixelRatio` | number |  | تجاوز كثافة بكسل الجهاز. القيمة الافتراضية: `window.devicePixelRatio` |
| `pageGap` | number |  | الفاصل الرأسي بين الصفحات (بوحدة بكسل CSS). القيمة الافتراضية: 16 |
| `pageBackground` | string \| null |  | لون خلفية الصفحة. `null` لعدم تلوين الخلفية. القيمة الافتراضية: `#FFFFFF` |
| `loadingFallback` | ReactNode |  | المحتوى المعروض أثناء التخطيط. إذا حُذف، لا يُعرَض شيء |
| `className` / `style` | string / CSSProperties |  | يُطبَّق على الحاوية الخارجية. يمكن لـ`style` تجاوز الأنماط الافتراضية |
| `pageClassName` / `pageStyle` | string / CSSProperties |  | يُطبَّق على Canvas الخاص بكل صفحة |

لا توجد خصائص من نوع callback (مثل `onLoad` أو `onError`). عند الفشل يُرمى استثناء أثناء الرندر. إن أردت معالجة الأخطاء بنفسك، استخدم `useReportDocument()`.

### `<ReportPage>`

| الخاصية | النوع | إلزامية | الوصف |
| --- | --- | --- | --- |
| `page` | RenderPage | ✓ | عنصر واحد من `RenderDocument.pages` |
| `fonts` | Record<string, Font> |  | عند تحديدها تُرسَم الحروف. مرّر `fonts` المُعادة من `useReportDocument()` |
| `images` | Record<string, string \| Uint8Array> |  | مرّر `RenderDocument.images` كما هي |
| `scale` | number |  | نسبة التكبير المعروضة. القيمة الافتراضية: 1 |
| `devicePixelRatio` | number |  | تجاوز كثافة بكسل الجهاز. القيمة الافتراضية: `window.devicePixelRatio` |
| `background` | string \| null |  | لون الخلفية. `null` لعدم التلوين. القيمة الافتراضية: `#FFFFFF` |
| `tileSize` | number |  | عند تحديدها، تُقسَّم الصفحة إلى بلاطات بهذا الحجم (بوحدة بكسل CSS) وتُرسَم بترتيب دخولها نطاق الشاشة |
| `className` / `style` | string / CSSProperties |  | يُطبَّق على عنصر Canvas (أو الغلاف عند استخدام البلاطات) |

يكون عدد بكسلات Canvas مساويًا لـ`عرض الصفحة × scale × devicePixelRatio`، بينما الحجم في CSS يكون `عرض الصفحة × scale`.

### `useReportDocument(template, dataSource, options?)`

الوسيط الأول هو `ReportTemplate` أو `null` (عند الجلب من الموصل).

الخيارات المتاحة سبعة: `fonts` / `resolveImage` / `resolveSubreportTemplate` / `workingDirectory` / `connector` / `source` / `fontIds`، وهي مطابقة في معناها للخاصية ذات الاسم نفسه في `ReportPreview`. ما يُحدَّد صراحةً تكون له الأولوية دائمًا على الموصل.

القيمة المُعادة تتألف من أربعة حقول، وتكون جميعها متوفرة دائمًا.

| الحقل | النوع | الوصف |
| --- | --- | --- |
| `document` | RenderDocument \| null | التخطيط النهائي المكتمل. `null` أثناء التحميل وبعد الفشل (لا يُحتفَظ بنتيجة النجاح السابقة) |
| `fonts` | Record<string, Font> \| null | سجل الخطوط المستخدمة فعليًا في القياس. **مرّرها إلى `ReportPage`** |
| `loading` | boolean | هل التخطيط أو جلب المواد لا يزال جاريًا |
| `error` | Error \| null | سبب الفشل. لا يرمي الـ hook استثناءً، بل يضعه هنا ويعيده |

### `createFontMap(fonts)` / `getTextMeasurer(font)`

دوال مساعدة لبناء أداة القياس التي تُمرَّر إلى `tsreport-core`. عادةً لا حاجة لاستخدامها مباشرة لأنها تُستدعى داخليًا عند استخدام خاصية `fonts`. تُعيد `getTextMeasurer()` نفس أداة القياس لنفس كائن `Font`، لذا تُشارَك ذاكرة التخزين المؤقت للتشكيل (shaping cache).

## الاختبارات

| الأمر | المحتوى |
| --- | --- |
| `npm test` | اختبارات وحدة وتكامل (تُحمَّل خطوط حقيقية وتُختبَر داخل jsdom) |
| `npm run test:live` | اختبار تكامل مع خادم حقيقي، **يفترض وجود tsreport-editor قيد التشغيل وبيانات بذرة (seed)** |

يُعيد `test:live` تمثيل بنية ثلاثية الطبقات مشابهة للإنتاج (متصفح ← نقطة نهاية التطبيق ← خادم API) داخل عملية واحدة، ويتحقق باستخدام خطوط وصور وتقارير فرعية حقيقية فعليًا.

## بيئة التشغيل

- React 18 أو أحدث / React DOM 18 أو أحدث (peer dependency)
- tsreport-core (peer dependency)
- متصفح يدعم Canvas 2D
- لا توجد حزم تبعية وقت التشغيل
- متوافق مع كل من ESM وCommonJS
- جميع الصادرات (exports) هي مكوّنات عميل (client components) (متوافقة مع Next.js App Router)

## المشاريع ذات الصلة

- [tsreport-core](https://github.com/pontasan/tsreport-core)
- [tsreport-editor](https://github.com/pontasan/tsreport-editor)
- [tsreport-sdk](https://github.com/pontasan/tsreport-sdk)
- [tsreport-react](https://github.com/pontasan/tsreport-react)

## License

يمكن استخدام tsreport-react بموجب [MIT License](./LICENSE-MIT) أو [Apache License 2.0](./LICENSE-APACHE) حسب اختيار المستخدم (SPDX: `MIT OR Apache-2.0`).
