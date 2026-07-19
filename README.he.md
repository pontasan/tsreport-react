# tsreport-react

[English](./README.md) | [日本語](./README.ja.md) | [简体中文](./README.zh-CN.md) | [繁體中文](./README.zh-TW.md) | [한국어](./README.ko.md) | [Tiếng Việt](./README.vi.md) | [ไทย](./README.th.md) | [Bahasa Indonesia](./README.id.md) | [Deutsch](./README.de.md) | [Français](./README.fr.md) | [Español](./README.es.md) | [Português](./README.pt.md) | [العربية](./README.ar.md) | עברית

**רכיב React להצגת תצוגה מקדימה של דוחות בדפדפן. מה שמוצג הוא בדיוק אותו פריסה שתודפס כ-PDF.**

כאשר מעבירים תבנית ונתונים ל-`<ReportPreview>`, העמודים מורכבים ומצוירים על Canvas. תצוגה מקדימה והדפסה (PDF) עוברות דרך אותו מנוע פריסה, ולכן המראה זהה. אחזור התבנית, הגופנים והתמונות מופקד בידי ה"מחבר" (connector), כך ש**בתצורה המינימלית ביותר אינך כותב אפילו קוד לטעינת גופנים**.

## תמונה כוללת: הקשר בין ארבע החבילות

tsreport מורכב מארבע חבילות. tsreport-react אחראית רק על "התצוגה בדפדפן".

```mermaid
flowchart LR
    subgraph browser["דפדפן"]
        react["tsreport-react\nרכיב ReportPreview"]
        coreB["tsreport-core\nמנוע פריסה וציור"]
        react -->|"קריאה פנימית"| coreB
    end
    subgraph app["שרת האפליקציה שלך"]
        sdk["tsreport-sdk\ncreatePreviewEndpoint (העברת חומרים)\nTsreportClient (בקשת הדפסת PDF)"]
    end
    subgraph rs["שרת הדוחות"]
        editor["tsreport-editor\nיצירה ופרסום תבניות\nניהול גופנים ותמונות / API הדפסה"]
        coreS["tsreport-core\nיצירת PDF באותו מנוע"]
        editor --> coreS
    end
    react -->|"בקשת חומרים"| sdk
    sdk -->|"העברה מאומתת"| editor
```

התצוגה המקדימה מצוירת על ידי `tsreport-core` בתוך הדפדפן, ובעת ההדפסה שרת הדוחות מייצר את ה-PDF באמצעות **אותו `tsreport-core`**. זהו המנגנון שמבטיח ש"המראה על המסך והמראה ב-PDF זהים".

| חבילה | תפקיד |
| --- | --- |
| `tsreport-editor` | שרת הדוחות. יוצר ומפרסם תבניות דרך עורך בדפדפן, מנהל גופנים ותמונות, ומספק API להדפסת PDF |
| `tsreport-core` | מנוע פריסה וציור. **גם התצוגה המקדימה וגם ההדפסה עוברות דרך אותו מנוע**, ולכן המראה במסך וב-PDF זהה |
| `tsreport-react` | מפעילה את core בדפדפן ומציירת על Canvas באמצעות רכיב React (החבילה הזו) |
| `tsreport-sdk` | רכיב שמחבר בין הדפדפן לשרת הדוחות בצורה בטוחה. מספק "נקודת קצה להעברת חומרים" שממוקמת בשרת האפליקציה, ו"מחבר" (connector) לצד הדפדפן |

tsreport-react עצמה אינה יודעת דבר על תקשורת או אימות. אחזור החומרים מוזרק מבחוץ כ-connector, והפריסה והציור מופקדים ב-core. אין לחבילה תלויות זמן-ריצה כלל (`tsreport-core` ו-React הן peer dependencies).

## התקנה

```sh
npm install tsreport-react tsreport-core tsreport-sdk
```

נדרש React 18 ומעלה. כל הרכיבים וההוקים מסופקים כרכיבי לקוח (client components), כך שניתן להשתמש בהם ללא שינוי גם ב-Next.js App Router. יש להשתמש ב-`tsreport-sdk` בתצורה שבה מאחזרים חומרים מהשרת, כפי שמוצג ב"הצעד הראשון" הבא (אין צורך בה אם מכינים בעצמכם את כל הגופנים והתבניות).

## הצעד הראשון: להיעזר ב-connector כדי להציג תצוגה

זהו השימוש הפשוט ביותר. כאשר מציינים כתובת של תבנית שכבר פורסמה בשרת הדוחות, **גם התבנית, גם הגופנים וגם התמונות מאוחזרים אוטומטית על ידי ה-connector**. אינך כותב קוד לטעינת גופנים.

יש להכין דבר אחד בלבד: להציב נקודת קצה להעברת חומרים בשרת האפליקציה שלך (תצורה שנועדה למנוע הצבת פרטי אימות בדפדפן. די בכמה שורות בלבד — עיין ב-README של `tsreport-sdk` לאופן היצירה).

צד הדפדפן נראה כך.

```tsx
import { useMemo } from 'react'
import { ReportPreview } from 'tsreport-react'
import { createEndpointConnector } from 'tsreport-sdk'
import type { ReportTemplate } from 'tsreport-core'

function InvoicePreview() {
  // מחבר המצביע על נקודת הקצה המתווכת שהוצבה בשרת האפליקציה
  const connector = useMemo(() => createEndpointConnector<ReportTemplate>({
    endpoint: '/api/report-preview',
    fetchInit: { credentials: 'include' }, // שולח את ה-Cookie של הסשן של האפליקציה
  }), [])

  // כתובת התבנית המפורסמת שיש להציג
  const source = useMemo(() => ({
    workspace: 'מפתח סביבת העבודה',
    path: 'reports/invoice.report',
    tag: 'v1',
  }), [])

  // הנתונים שמוזרמים אל הדוח
  const dataSource = useMemo(() => ({
    rows: [{ item: 'חלק A', amount: 12000 }],
  }), [])

  return (
    <ReportPreview
      connector={connector}
      source={source}
      dataSource={dataSource}
      workingDirectory=""
      loadingFallback={<p>טוען…</p>}
    />
  )
}
```

זה כל מה שנדרש: השרת משיב עם רשימת הגופנים הדרושים לתבנית, ה-connector מאחזר אותם, והעמוד המפורש מוצג.

- `workingDirectory=""` הוא ציון שקובע את בסיס הנתיבים היחסיים בתבנית (למשל תמונות) לשורש סביבת העבודה. לדפדפן אין מושג של "תיקייה נוכחית", ולכן בטוח לציין זאת במפורש
- הסיבה לעטיפת כל ערך ב-`useMemo` מוסברת בהמשך

## עיקרון חשוב שיש לדעת: יש לבצע memoization לערכים המועברים

`ReportPreview` ו-`useReportDocument` משווים את הערכים שהתקבלו לפי **זהות ההפניה** (reference identity) כדי להחליט אם נדרשת פריסה מחדש. זוהי התנהגות מכוונת של המפרט.

```tsx
// דוגמה רעה — האובייקטים נוצרים מחדש בכל רינדור, ובכל פעם כל העמודים עוברים פריסה מחדש
<ReportPreview dataSource={{ rows: myRows }} fonts={{ jp: font }} />

// דוגמה טובה — פריסה מחדש מתבצעת רק כשהתוכן משתנה
const dataSource = useMemo(() => ({ rows: myRows }), [myRows])
const fonts = useMemo(() => ({ jp: font }), [font])
<ReportPreview dataSource={dataSource} fonts={fonts} />
```

זה חל על `template`, `dataSource`, `fonts`, `source`, `fontIds`, `connector`, `resolveImage` ו-`resolveSubreportTemplate`. בפרט, אם בונים מחדש את `connector` בכל פעם, מטמון הגופנים (הנשמר לפי connector) לא יעבוד, והגופנים יאוחזרו מחדש בכל פעם.

## שימושים לפי מטרה

### רוצים להציג תבנית מקומית ולקבל רק את הגופנים מהשרת — `template` + `fontIds`

תצורה כמו זו של העורך, שבה מוצגת מיידית התבנית שנערכת כרגע. כאשר מעבירים את התבנית ישירות, `fetchTemplate()` של ה-connector אינה נקראת כלל, והוא משמש רק לאחזור הגופנים (ה-`connector` זהה לזה שנבנה ב"הצעד הראשון").

```tsx
<ReportPreview
  template={editingTemplate}
  fontIds={useMemo(() => ['NotoSansJP'], [])}
  connector={connector}
  dataSource={dataSource}
/>
```

### רוצים לטעון גם את הגופנים בעצמכם — `fonts`

תצורה שבה גם התבנית וגם הגופנים מוכנים בעצמכם, ללא מעבר דרך שרת. הגופן נטען באמצעות העברת רצף הבייטים שהתקבל (למשל דרך `fetch`) ל-`Font.load()`, ומועבר במאפיין `fonts` בהתאמה למזהה.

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
    rows: [{ item: 'חלק A', amount: 12000 }],
  }), [])

  if (fonts === null) return <p>טוען גופנים…</p>

  return (
    <ReportPreview
      template={template}
      dataSource={dataSource}
      fonts={fonts}
      loadingFallback={<p>מבצע פריסה…</p>}
    />
  )
}
```

המפתח (במקרה זה `jp`) צריך להתאים ל-`fontFamily` בסגנון התבנית.

לסיכום, יש שלוש דרכים לספק גופנים. החבילה הזו עצמה אינה כוללת גופנים מובנים ואינה מאחזרת אותם באופן אוטומטי.

| שיטה | מתי להשתמש |
| --- | --- |
| `connector` + `source` | להצגת תבנית שכבר פורסמה. הגופנים נטענים אוטומטית לפי רשימת מזהי הגופנים שהשרת מחזיר (התצורה מ"הצעד הראשון") |
| `connector` + `fontIds` | כשהתבנית נמצאת אצלכם, ורק הגופנים מגיעים מהשרת |
| העברת `Font` ישירות ל-`fonts` | כשאתם טוענים את הגופנים בעצמכם |

יש לשים לב: **אין לנחש בעצמכם אילו גופנים דרושים לפי התבנית.** הגופנים הנכונים הם אלה שברשימת ה-`fontIds` שהשרת מחשב לפי אותה לוגיקה המשמשת בזמן ההדפסה, ורק ציות לרשימה זו מבטיח התאמה בין התצוגה המקדימה להדפסה.

### רוצים לשלוט בעצמכם בשגיאות ובטעינה — `useReportDocument()`

משמש כאשר רוצים לטפל במצב בעצמכם ולא להסתמך על הרכיב. `ReportPreview` הוא עטיפה דקה סביב הוק זה.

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
      <p>{document.pages.length} עמודים</p>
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

להוק הזה אין שיטה לניסיון חוזר. אם רוצים לבצע פריסה מחדש, יש **לבנות מחדש את ההפניה** לערכים המועברים כתלות (`template`, `dataSource`, `connector` וכדומה).

**חשוב להעביר את ה-`fonts` שמוחזר אל `ReportPage`.** זהו תיעוד של "הגופנים ששימשו בפועל למדידה", כולל אלו שנטענו דרך ה-connector וגם אלו שהובאו על ידי תת-דוחות. אי-העברת ערך זה תגרום לפער בין חישוב רוחב התווים לצורות הגופן שמצוירות בפועל (`ReportPreview` מבצעת זאת אוטומטית באופן פנימי).

### רוצים לצייר עמוד אחד בלבד — `<ReportPage>`

משמש כאשר מיישמים בעצמכם דפדוף בין עמודים, או כשיוצרים תמונות ממוזערות (thumbnails).

```tsx
<ReportPage page={document.pages[currentPage]} fonts={fonts} images={document.images} scale={0.4} />
```

### רוצים להציג עמוד ענק בצורה חלקה — `tileSize`

מחלק את העמוד לאריחים (tiles) קטנים, ומצייר לפי הסדר את האריחים שנכנסים למסך. יעיל עבור עמודים גדולים מאוד או עמודים עם שקיפות רבה, שציור שלהם על Canvas בודד גורם לתקיעה.

```tsx
<ReportPage page={page} fonts={fonts} images={images} tileSize={512} />
```

אריחים אינם מצוירים עד שהם נכנסים למסך, והציור מתבצע אריח אחר אריח במרווחים, כך שיכולת התגובה לגלילה ולקלט נשמרת.

**`tileSize` שייך רק ל-`<ReportPage>`.** הוא אינו מועבר ל-`<ReportPreview>`, ולכן אם רוצים להשתמש בציור לפי אריחים יש לשלב `useReportDocument()` עם `<ReportPage>`.

### רוצים להגדיל או להקטין — `scale`

```tsx
<ReportPreview template={template} dataSource={dataSource} fonts={fonts} scale={1.5} />
```

`scale` הוא מקדם התצוגה. חדות התצוגה במסכים ברזולוציה גבוהה מטופלת בנפרד על ידי `devicePixelRatio` (כברירת מחדל נעשה שימוש ב-`window.devicePixelRatio`, כך שברוב המקרים אין צורך לציין ערך).

## מימוש `PreviewConnector` בעצמכם

אם אינכם משתמשים ב-`tsreport-sdk` ומכינים ערוץ אחזור משלכם, יש להעביר אובייקט עם ארבע השיטות הבאות. **חבילה זו אינה מתערבת כלל באופן שבו הן מאחזרות את הנתונים.**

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
    if (res.status === 404) return null // מחזירים null כשלא נמצא
    return new Uint8Array(await res.arrayBuffer())
  },

  async resolveImage(ref) {
    // ref הוא מחרוזת ההפניה כפי שנכתבה בתבנית, כלשונה. אין להוסיף כללי פרשנות משלכם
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

| שיטה | מתי נקראת | ערך מוחזר |
| --- | --- | --- |
| `fetchTemplate(source)` | כאשר לא מעבירים `template` ומציינים `source`. אם `template` מועברת ישירות, השיטה **אינה נקראת** | `{ template, fontIds }` |
| `fetchFont(fontId)` | כאשר מופיע מזהה גופן שטרם נוסה (בין אם מקורו בתבנית ובין אם בתת-דוח) | רצף הבייטים של הגופן. **אם המזהה אינו ידוע — `null`** |
| `resolveImage(ref)` | כאשר לא צוין אופציית `resolveImage` והתמונה אינה במטמון | רצף בייטים / data URI / מחרוזת URL. **אם לא נמצא — `null`** |
| `fetchSubreportTemplate(ref, context)` | כאשר לא צוינה אופציית `resolveSubreportTemplate` ותת-הדוח אינו במטמון | `{ template, fontIds }`. **אם ההפניה אינה ידועה — `null`** |

עקרונות למימוש:

- **`null` פירושו "לא נמצא".** אין מדובר בחריגה (exception). האופן שבו תמונה עם ערך `null` תוצג (אייקון, שטח ריק, שגיאה) נקבע לפי הגדרת `onError` בתבנית
- **יש להחזיר שגיאות כחריגה (reject).** הסתרתן תגרום לתצוגה המקדימה להישבר בשקט. חריגה שנדחתה (rejected) מגיעה כמו שהיא אל `error` בצד המשתמש
- **אין לעבד את ה-`ref`.** המחרוזת כפי שנכתבה בתבנית מועברת כמות שהיא. הוספת כללי פענוח נתיבים בצד ה-connector תגרום לחוסר התאמה מול תוצאת ההדפסה
- האימות הוא באחריות האפליקציה. אין לתכנן את ה-connector עצמו כך שיחזיק פרטי הרשאה (אם נשלחת עוגייה, יש להסתמך על מנגנון הדפדפן, למשל `credentials: 'include'`)

אותו מזהה גופן **לעולם לא יאוחזר או ינותח פעמיים באותו מופע connector** (המטמון נשמר גם בין רכיבים שונים). אם בונים מחדש את ה-connector בכל רינדור, יתרון זה אבד — לכן חובה לבצע memoization.

## כיצד חומרים אסינכרוניים ופריסה מתואמים ביניהם

הפריסה של `tsreport-core` פועלת באופן סינכרוני, אך אחזור החומרים בדפדפן הוא אסינכרוני. הפער הזה נסגר באופן הבא.

1. הפריסה מתבצעת. כאשר נתקלים בתמונה או בתת-דוח שאינם זמינים עדיין, הם מטופלים כ"לא קיימים" באותו רגע, אך האחזור שלהם מתחיל מיד
2. ממתינים לסיום האחזור
3. מוסיפים את החומרים שהתקבלו לאחרונה (כולל גופנים שהובאו על ידי תת-דוחות), ומבצעים **פריסה מחדש**
4. חוזרים על התהליך עד שאין עוד דבר חדש לאחזר

בזכות תהליך ההתכנסות הזה, התמונות ממוקמות לאחר שהגודל האמיתי שלהן ידוע, וגם ציון כמו `retainShape`, השומר על יחס הגובה-רוחב, מחושב נכון. אין צורך להיות מודעים לכך בצד המשתמש, אך כדאי לדעת ש**התוצאה אינה מתקבלת מושלמת כבר בסבב הראשון**, כדי להבין טוב יותר את ההתנהגות.

## מדריך API

### `<ReportPreview>`

`dataSource` הוא המאפיין החובה היחיד. יש לספק את התבנית באמצעות `template` או באמצעות השילוב `connector` + `source` (אם אף אחת מהן אינה קיימת, תיזרק שגיאה).

| מאפיין | טיפוס | חובה | תיאור |
| --- | --- | --- | --- |
| `dataSource` | DataSource | ✓ | הנתונים שיוזרמו לדוח (`{ rows, parameters?, resources? }`) |
| `template` | ReportTemplate |  | הגדרת התבנית. אם לא צוין, מאוחזר באמצעות `connector` + `source` |
| `connector` | PreviewConnector |  | ערוץ אחזור החומרים. בשילוב עם `source` מאוחזרת גם התבנית עצמה |
| `source` | PreviewTemplateSource |  | כתובת התבנית המפורסמת (`{ workspace, path, tag }`). דורש `connector` |
| `fontIds` | string[] |  | כאשר מעבירים `template` ישירות, רשימת מזהי הגופנים לטעינה דרך ה-connector |
| `fonts` | Record<string, Font> |  | מיפוי מזהה-גופן ל-`Font`. משמש הן למדידת רוחב תווים והן לציור |
| `resolveImage` | `(ref: string) => Promise<Uint8Array \| string \| null>` |  | פונקציה לפתרון תמונות. אם צוינה, קודמת ל-`resolveImage` של ה-connector |
| `resolveSubreportTemplate` | SubreportTemplateResolver |  | פונקציה סינכרונית לפתרון תת-דוחות. אם צוינה, קודמת ל-connector |
| `workingDirectory` | string |  | תיקיית הבסיס להפניות יחסיות. בדפדפן מומלץ לציין במפורש `""` (שורש) |
| `scale` | number |  | מקדם התצוגה. ברירת מחדל: 1 |
| `devicePixelRatio` | number |  | דריסה של צפיפות הפיקסלים של המכשיר. ברירת מחדל: `window.devicePixelRatio` |
| `pageGap` | number |  | מרווח אנכי בין עמודים (פיקסלי CSS). ברירת מחדל: 16 |
| `pageBackground` | string \| null |  | צבע רקע העמוד. `null` פירושו ללא צביעת רקע. ברירת מחדל: `#FFFFFF` |
| `loadingFallback` | ReactNode |  | תוכן להצגה במהלך הפריסה. אם לא צוין, לא יוצג דבר |
| `className` / `style` | string / CSSProperties |  | מוחל על מיכל החוץ. `style` יכול לדרוס את הסגנון המובנה |
| `pageClassName` / `pageStyle` | string / CSSProperties |  | מוחל על ה-Canvas של כל עמוד |

אין מאפייני callback (כגון `onLoad`, `onError`). במקרה של כישלון תיזרק חריגה במהלך הרינדור. אם רוצים לטפל בשגיאות בעצמכם, יש להשתמש ב-`useReportDocument()`.

### `<ReportPage>`

| מאפיין | טיפוס | חובה | תיאור |
| --- | --- | --- | --- |
| `page` | RenderPage | ✓ | איבר יחיד מתוך `RenderDocument.pages` |
| `fonts` | Record<string, Font> |  | אם צוין, מצייר את צורות הגופן. יש להעביר את ה-`fonts` שהחזיר `useReportDocument()` |
| `images` | Record<string, string \| Uint8Array> |  | יש להעביר את `RenderDocument.images` כמות שהוא |
| `scale` | number |  | מקדם התצוגה. ברירת מחדל: 1 |
| `devicePixelRatio` | number |  | דריסה של צפיפות הפיקסלים של המכשיר. ברירת מחדל: `window.devicePixelRatio` |
| `background` | string \| null |  | צבע רקע. `null` פירושו ללא צביעה. ברירת מחדל: `#FFFFFF` |
| `tileSize` | number |  | אם צוין, מחלק את העמוד לאריחים בגודל זה (פיקסלי CSS) ומצייר לפי הסדר שבו נכנסים למסך |
| `className` / `style` | string / CSSProperties |  | מוחל על אלמנט ה-Canvas (או על העטיפה בעת שימוש באריחים) |

מספר הפיקסלים של ה-Canvas הוא `רוחב העמוד × scale × devicePixelRatio`, וגודלו ב-CSS הוא `רוחב העמוד × scale`.

### `useReportDocument(template, dataSource, options?)`

הפרמטר הראשון הוא `ReportTemplate` או `null` (במקרה של אחזור מה-connector).

האופציות הן שבעה: `fonts` / `resolveImage` / `resolveSubreportTemplate` / `workingDirectory` / `connector` / `source` / `fontIds`, ומשמעותן זהה למאפיינים בעלי אותו שם ב-`ReportPreview`. פריטים שצוינו במפורש קודמים תמיד ל-connector.

הערך המוחזר מורכב מארבעת השדות הבאים, וכולם קיימים תמיד יחדיו.

| שדה | טיפוס | תיאור |
| --- | --- | --- |
| `document` | RenderDocument \| null | הפריסה המושלמת. `null` בזמן טעינה ולאחר כישלון (תוצאת ההצלחה הקודמת אינה נשמרת) |
| `fonts` | Record<string, Font> \| null | תיעוד הגופנים ששימשו בפועל למדידה. **יש להעביר ערך זה ל-`ReportPage`** |
| `loading` | boolean | האם פריסה או אחזור חומרים מתבצעים כרגע |
| `error` | Error \| null | סיבת הכישלון. ההוק אינו זורק חריגה, אלא מחזיר אותה כאן |

### `createFontMap(fonts)` / `getTextMeasurer(font)`

פונקציות עזר לבניית מכשיר המדידה המועבר ל-`tsreport-core`. בדרך כלל אין צורך להשתמש בהן ישירות, מכיוון שהן נקראות באופן פנימי כאשר משתמשים במאפיין `fonts`. `getTextMeasurer()` מחזירה את אותו מכשיר מדידה עבור אותו `Font`, כך שמטמון ה-shaping משותף.

## בדיקות

| פקודה | תיאור |
| --- | --- |
| `npm test` | בדיקות יחידה ואינטגרציה (טעינת גופנים אמיתיים ובדיקה תחת jsdom) |
| `npm run test:live` | בדיקת אינטגרציה עם שרת אמיתי, **בהנחה ש-tsreport-editor פועל ושיש נתוני seed** |

`test:live` משחזר בתהליך אחד מבנה תלת-שכבתי דמוי-ייצור (דפדפן → נקודת קצה של האפליקציה → שרת ה-API), ומאמת שימוש בגופנים, תמונות ותת-דוחות אמיתיים.

## סביבת הרצה

- React 18 ומעלה / React DOM 18 ומעלה (peer dependency)
- tsreport-core (peer dependency)
- דפדפן התומך ב-Canvas 2D
- ללא תלויות זמן-ריצה
- תמיכה הן ב-ESM והן ב-CommonJS
- כל היצואים הם רכיבי לקוח (client components) (תואם ל-Next.js App Router)

## פרויקטים קשורים

- [tsreport-core](https://github.com/pontasan/tsreport-core)
- [tsreport-editor](https://github.com/pontasan/tsreport-editor)
- [tsreport-sdk](https://github.com/pontasan/tsreport-sdk)
- [tsreport-react](https://github.com/pontasan/tsreport-react)

## License

ניתן להשתמש ב-tsreport-react לפי בחירת המשתמש תחת [MIT License](./LICENSE-MIT) או [Apache License 2.0](./LICENSE-APACHE) (SPDX: `MIT OR Apache-2.0`).
