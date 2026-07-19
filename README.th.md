# tsreport-react

[English](./README.md) | [日本語](./README.ja.md) | [简体中文](./README.zh-CN.md) | [繁體中文](./README.zh-TW.md) | [한국어](./README.ko.md) | [Tiếng Việt](./README.vi.md) | ไทย | [Bahasa Indonesia](./README.id.md) | [Deutsch](./README.de.md) | [Français](./README.fr.md) | [Español](./README.es.md) | [Português](./README.pt.md) | [العربية](./README.ar.md) | [עברית](./README.he.md)

**เป็น React component สำหรับแสดงตัวอย่างรายงาน (report) บนเบราว์เซอร์ สิ่งที่แสดงจะมีเลย์เอาต์เหมือนกับที่จะพิมพ์ออกมาเป็น PDF ทุกประการ**

เมื่อคุณส่งเทมเพลตและข้อมูลเข้าไปที่ `<ReportPreview>` หน้าเอกสารจะถูกประกอบขึ้นและวาดลงบน Canvas เนื่องจากการแสดงตัวอย่าง (preview) และการพิมพ์ (PDF) ใช้ layout engine ตัวเดียวกัน หน้าตาที่แสดงจึงตรงกันเสมอ การดึงเทมเพลต ฟอนต์ และรูปภาพจะถูกมอบหมายให้ "connector" เป็นผู้จัดการ ดังนั้น **ในโครงสร้างขั้นต่ำสุด คุณไม่จำเป็นต้องเขียนโค้ดสำหรับโหลดฟอนต์เลยด้วยซ้ำ**

## ภาพรวม: ความสัมพันธ์ของ 4 แพ็กเกจ

tsreport ประกอบด้วย 4 แพ็กเกจ โดย tsreport-react รับผิดชอบเพียง "การแสดงผลบนเบราว์เซอร์" เท่านั้น

```mermaid
flowchart LR
    subgraph browser["เบราว์เซอร์"]
        react["tsreport-react\nคอมโพเนนต์ ReportPreview"]
        coreB["tsreport-core\nเอนจินเลย์เอาต์และการวาด"]
        react -->|"เรียกใช้งานภายใน"| coreB
    end
    subgraph app["แอปเซิร์ฟเวอร์ของคุณเอง"]
        sdk["tsreport-sdk\ncreatePreviewEndpoint (ตัวกลางส่งต่อทรัพยากร)\nTsreportClient (ขอให้พิมพ์ PDF)"]
    end
    subgraph rs["เซิร์ฟเวอร์รายงาน"]
        editor["tsreport-editor\nสร้าง/เผยแพร่เทมเพลต\nจัดการฟอนต์และรูปภาพ / API พิมพ์เอกสาร"]
        coreS["tsreport-core\nสร้าง PDF ด้วยเอนจินเดียวกัน"]
        editor --> coreS
    end
    react -->|"ขอทรัพยากร"| sdk
    sdk -->|"ยืนยันตัวตนแล้วส่งต่อ"| editor
```

การแสดงตัวอย่างจะถูกวาดด้วย `tsreport-core` ที่ทำงานอยู่ในเบราว์เซอร์ ในขณะที่เวลาพิมพ์จริง ฝั่งเซิร์ฟเวอร์รายงานจะสร้าง PDF ด้วย **`tsreport-core` ตัวเดียวกัน** นี่คือกลไกที่ทำให้ "หน้าตาบนหน้าจอกับ PDF ตรงกัน"

| แพ็กเกจ | บทบาท |
| --- | --- |
| `tsreport-editor` | เซิร์ฟเวอร์รายงาน สร้างและเผยแพร่เทมเพลตผ่าน editor บนเบราว์เซอร์ จัดการฟอนต์และรูปภาพ และให้บริการ API สำหรับพิมพ์ PDF |
| `tsreport-core` | เอนจินเลย์เอาต์และการวาด **ทั้งการแสดงตัวอย่างและการพิมพ์จะผ่านเอนจินตัวเดียวกันนี้** จึงทำให้หน้าตาบนหน้าจอกับ PDF ตรงกัน |
| `tsreport-react` | คอมโพเนนต์ React ที่รัน core บนเบราว์เซอร์และวาดลงบน Canvas (แพ็กเกจนี้) |
| `tsreport-sdk` | ส่วนประกอบที่เชื่อมต่อเบราว์เซอร์กับเซิร์ฟเวอร์รายงานอย่างปลอดภัย ให้ทั้ง "endpoint ตัวกลางส่งต่อทรัพยากร" ที่วางไว้บนแอปเซิร์ฟเวอร์ และ "connector" สำหรับฝั่งเบราว์เซอร์ |

ตัว tsreport-react เองไม่รู้เรื่องการสื่อสารหรือการยืนยันตัวตนเลย การดึงทรัพยากรจะถูกฉีดเข้ามาจากภายนอกในรูปแบบ connector ส่วนเลย์เอาต์และการวาดจะมอบหมายให้ core เป็นผู้จัดการ แพ็กเกจนี้ไม่มี dependency ที่ต้องใช้ตอน runtime เลย (`tsreport-core` และ React เป็น peer dependency)

## การติดตั้ง

```sh
npm install tsreport-react tsreport-core tsreport-sdk
```

ต้องใช้ React 18 ขึ้นไป เนื่องจากคอมโพเนนต์และฮุกทั้งหมดถูกจัดเตรียมไว้ในรูปแบบ client component จึงสามารถใช้งานได้เลยแม้ใน Next.js App Router `tsreport-sdk` จะใช้ในโครงสร้างที่ดึงทรัพยากรจากเซิร์ฟเวอร์อย่างที่แสดงใน "ก้าวแรก" ถัดไป (หากคุณเตรียมทั้งฟอนต์และเทมเพลตเองทั้งหมด ก็ไม่จำเป็นต้องใช้)

## ก้าวแรก: มอบหมายให้ connector จัดการแล้วแสดงผล

นี่คือวิธีใช้งานที่ง่ายที่สุด เพียงระบุแอดเดรสของเทมเพลตที่เผยแพร่ไว้แล้วบนเซิร์ฟเวอร์รายงาน **connector จะดึงทั้งเทมเพลต ฟอนต์ และรูปภาพให้โดยอัตโนมัติทั้งหมด** คุณไม่ต้องเขียนโค้ดสำหรับโหลดฟอนต์เลย

สิ่งที่ต้องเตรียมมีเพียงหนึ่งเดียว คือวาง endpoint ตัวกลางส่งต่อทรัพยากรไว้บนแอปเซิร์ฟเวอร์ (เป็นโครงสร้างเพื่อไม่ให้ข้อมูลยืนยันตัวตนอยู่บนเบราว์เซอร์ ใช้โค้ดเพียงไม่กี่บรรทัด — ดูวิธีสร้างได้ที่ README ของ `tsreport-sdk`)

ฝั่งเบราว์เซอร์จะเป็นดังนี้

```tsx
import { useMemo } from 'react'
import { ReportPreview } from 'tsreport-react'
import { createEndpointConnector } from 'tsreport-sdk'
import type { ReportTemplate } from 'tsreport-core'

function InvoicePreview() {
  // คอนเนกเตอร์ที่ชี้ไปยังเอนด์พอยต์ตัวกลางที่วางไว้บนเซิร์ฟเวอร์แอป
  const connector = useMemo(() => createEndpointConnector<ReportTemplate>({
    endpoint: '/api/report-preview',
    fetchInit: { credentials: 'include' }, // ส่ง Cookie เซสชันของแอป
  }), [])

  // ที่อยู่ของเทมเพลตที่เผยแพร่แล้วซึ่งจะนำมาแสดง
  const source = useMemo(() => ({
    workspace: 'คีย์เวิร์กสเปซ',
    path: 'reports/invoice.report',
    tag: 'v1',
  }), [])

  // ข้อมูลที่จะเติมลงในรายงาน
  const dataSource = useMemo(() => ({
    rows: [{ item: 'ชิ้นส่วน A', amount: 12000 }],
  }), [])

  return (
    <ReportPreview
      connector={connector}
      source={source}
      dataSource={dataSource}
      workingDirectory=""
      loadingFallback={<p>กำลังโหลด…</p>}
    />
  )
}
```

เพียงเท่านี้ เซิร์ฟเวอร์จะตอบรายการฟอนต์ที่เทมเพลตต้องการ connector จะดึงฟอนต์เหล่านั้นมา แล้วหน้าเอกสารที่จัดเลย์เอาต์แล้วก็จะแสดงผลออกมา

- `workingDirectory=""` เป็นการระบุให้ path สัมพัทธ์ในเทมเพลต (เช่น รูปภาพ) อ้างอิงจากรากของ workspace เนื่องจากเบราว์เซอร์ไม่มีแนวคิด "ไดเรกทอรีปัจจุบัน" การระบุให้ชัดเจนจึงปลอดภัยกว่า
- เหตุผลที่ห่อค่าต่างๆ ด้วย `useMemo` จะอธิบายในหัวข้อถัดไป

## ข้อควรรู้เสมอ: ต้อง memoize ค่าที่ส่งเข้าไป

`ReportPreview` และ `useReportDocument` จะเปรียบเทียบค่าที่ได้รับด้วย **ความเป็นอ้างอิงเดียวกัน (reference identity)** เพื่อตัดสินว่าจำเป็นต้องจัดเลย์เอาต์ใหม่หรือไม่ นี่คือพฤติกรรมที่ตั้งใจออกแบบไว้

```tsx
// ตัวอย่างที่ไม่ดี — ออบเจ็กต์ถูกสร้างใหม่ทุกครั้งที่เรนเดอร์ และทุกครั้งจะจัดเลย์เอาต์ทุกหน้าใหม่
<ReportPreview dataSource={{ rows: myRows }} fonts={{ jp: font }} />

// ตัวอย่างที่ดี — จะจัดเลย์เอาต์ใหม่เฉพาะเมื่อเนื้อหาเปลี่ยนเท่านั้น
const dataSource = useMemo(() => ({ rows: myRows }), [myRows])
const fonts = useMemo(() => ({ jp: font }), [font])
<ReportPreview dataSource={dataSource} fonts={fonts} />
```

เป้าหมายคือ `template`, `dataSource`, `fonts`, `source`, `fontIds`, `connector`, `resolveImage`, `resolveSubreportTemplate` โดยเฉพาะ `connector` หากสร้างใหม่ทุกครั้ง แคชฟอนต์ (ที่เก็บไว้ตาม connector แต่ละตัว) จะไม่ทำงาน ทำให้ต้องดึงฟอนต์ใหม่ซ้ำอีกครั้ง

## วิธีใช้งานตามวัตถุประสงค์

### ต้องการแสดงเทมเพลตที่มีอยู่แล้วในเครื่อง แต่ต้องการดึงเฉพาะฟอนต์จากเซิร์ฟเวอร์ — `template` + `fontIds`

เป็นโครงสร้างสำหรับแสดงเทมเพลตที่กำลังแก้ไขทันที เหมือนที่ใช้ใน editor เมื่อส่งเทมเพลตเข้าไปโดยตรง `fetchTemplate()` ของ connector จะ**ไม่ถูกเรียก** และจะถูกใช้เพียงเพื่อดึงฟอนต์เท่านั้น (`connector` เป็นตัวเดียวกับที่สร้างไว้ใน "ก้าวแรก")

```tsx
<ReportPreview
  template={editingTemplate}
  fontIds={useMemo(() => ['NotoSansJP'], [])}
  connector={connector}
  dataSource={dataSource}
/>
```

### ต้องการโหลดฟอนต์เองด้วย — `fonts`

เป็นโครงสร้างที่ไม่ผ่านเซิร์ฟเวอร์ โดยเตรียมทั้งเทมเพลตและฟอนต์เอง ฟอนต์จะดึงมาเป็น byte array ด้วย `fetch` เป็นต้น แล้วส่งเข้าไปที่ `Font.load()` เพื่อโหลด จากนั้นจับคู่กับ ID แล้วส่งเข้าไปที่ property `fonts`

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
    rows: [{ item: 'ชิ้นส่วน A', amount: 12000 }],
  }), [])

  if (fonts === null) return <p>กำลังโหลดฟอนต์…</p>

  return (
    <ReportPreview
      template={template}
      dataSource={dataSource}
      fonts={fonts}
      loadingFallback={<p>กำลังจัดเลย์เอาต์…</p>}
    />
  )
}
```

คีย์ (ในตัวอย่างนี้คือ `jp`) จะสอดคล้องกับ `fontFamily` ในสไตล์ของเทมเพลต

สรุปแล้ว มีวิธีจัดหาฟอนต์ 3 แบบ แพ็กเกจนี้เองไม่ได้แนบฟอนต์มาด้วยและไม่ได้ดึงมาให้อัตโนมัติ

| วิธี | ใช้เมื่อ |
| --- | --- |
| `connector` + `source` | แสดงเทมเพลตที่เผยแพร่แล้ว ฟอนต์จะถูกโหลดโดยอัตโนมัติตามรายการ font ID ที่เซิร์ฟเวอร์ส่งกลับมา (โครงสร้างใน "ก้าวแรก") |
| `connector` + `fontIds` | มีเทมเพลตอยู่ในเครื่องแล้ว แต่ต้องการดึงเฉพาะฟอนต์จากเซิร์ฟเวอร์ |
| ส่ง `Font` เข้าไปที่ `fonts` โดยตรง | กรณีที่โหลดฟอนต์เองอยู่แล้ว |

และ **ห้ามคาดเดาฟอนต์ที่จำเป็นจากเทมเพลตด้วยตัวเอง** คำตอบที่ถูกต้องคือ `fontIds` ที่เซิร์ฟเวอร์คำนวณด้วยตรรกะเดียวกันกับตอนพิมพ์จริง การทำตามค่านี้เป็นเงื่อนไขที่ทำให้การแสดงตัวอย่างกับการพิมพ์ตรงกัน

### ต้องการควบคุม error หรือ loading เอง — `useReportDocument()`

ใช้เมื่อต้องการจัดการ state ด้วยตัวเองแทนที่จะปล่อยให้คอมโพเนนต์จัดการ `ReportPreview` เป็นเพียง wrapper บาง ๆ ของฮุกนี้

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
      <p>{document.pages.length} หน้า</p>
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

ฮุกนี้ไม่มีเมธอดสำหรับ retry หากต้องการให้จัดเลย์เอาต์ใหม่อีกครั้ง ให้ **สร้างค่าอ้างอิงใหม่** ของค่าที่ส่งเป็น dependency (`template`, `dataSource`, `connector` เป็นต้น)

**สิ่งสำคัญคือการส่งค่า `fonts` ที่ได้จาก return value ไปยัง `ReportPage`** นี่คือบันทึกของ "ฟอนต์ที่ถูกใช้จริงในการวัดขนาด" ซึ่งรวมถึงฟอนต์ที่โหลดผ่าน connector และฟอนต์ที่ subreport นำเข้ามาด้วย หากไม่ส่งค่านี้ การคำนวณความกว้างตัวอักษรกับรูปแบบตัวอักษรที่วาดจริงจะไม่ตรงกัน (`ReportPreview` ทำสิ่งนี้ให้โดยอัตโนมัติภายใน)

### ต้องการวาดเพียงหน้าเดียว — `<ReportPage>`

ใช้เมื่อต้องการทำระบบเปลี่ยนหน้าเอง หรือสร้าง thumbnail

```tsx
<ReportPage page={document.pages[currentPage]} fonts={fonts} images={document.images} scale={0.4} />
```

### ต้องการแสดงหน้าขนาดใหญ่ให้ลื่นไหล — `tileSize`

แบ่งหน้าออกเป็น tile ขนาดเล็ก แล้ววาดตามลำดับจาก tile ที่เข้ามาในหน้าจอ มีประโยชน์สำหรับหน้าที่มีขนาดใหญ่มากหรือมีความโปร่งใสจำนวนมาก ซึ่งหากวาดด้วย Canvas แผ่นเดียวจะทำให้ค้าง

```tsx
<ReportPage page={page} fonts={fonts} images={images} tileSize={512} />
```

Tile จะไม่ถูกวาดจนกว่าจะเข้ามาในหน้าจอ และการวาดจะทำทีละแผ่นโดยเว้นช่วงเวลา ทำให้การเลื่อนหน้าจอและการตอบสนองของอินพุตยังคงราบรื่น

**`tileSize` ใช้ได้เฉพาะกับ `<ReportPage>` เท่านั้น** เนื่องจากไม่ได้ถูกส่งต่อไปยัง `<ReportPreview>` หากต้องการใช้การวาดแบบ tile ให้ใช้ `useReportDocument()` ร่วมกับ `<ReportPage>`

### ต้องการซูมเข้า/ออก — `scale`

```tsx
<ReportPreview template={template} dataSource={dataSource} fonts={fonts} scale={1.5} />
```

`scale` คืออัตราส่วนการแสดงผล ความคมชัดบนจอความละเอียดสูงจะถูกจัดการแยกต่างหากด้วย `devicePixelRatio` (โดยค่าเริ่มต้นจะใช้ `window.devicePixelRatio` จึงมักไม่จำเป็นต้องระบุ)

## การเขียน `PreviewConnector` เอง

หากไม่ใช้ `tsreport-sdk` และต้องการเตรียมเส้นทางการดึงข้อมูลเอง ให้ส่ง object ที่มี 4 เมธอดต่อไปนี้เข้าไป **แพ็กเกจนี้ไม่เกี่ยวข้องเลยว่าเมธอดเหล่านี้จะดึงข้อมูลมาได้อย่างไร**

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
    if (res.status === 404) return null // คืนค่า null เมื่อไม่พบ
    return new Uint8Array(await res.arrayBuffer())
  },

  async resolveImage(ref) {
    // ref คือสตริงอ้างอิงตามที่เขียนไว้ในเทมเพลตทุกประการ ห้ามเพิ่มกฎการตีความของตัวเอง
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

| เมธอด | เงื่อนไขที่ถูกเรียก | ค่าที่คืนกลับ |
| --- | --- | --- |
| `fetchTemplate(source)` | เมื่อไม่ได้ส่ง `template` และระบุ `source` เข้ามา หากส่ง `template` โดยตรง **จะไม่ถูกเรียก** | `{ template, fontIds }` |
| `fetchFont(fontId)` | เมื่อพบ font ID ที่ยังไม่เคยลองมาก่อน (ทั้งที่มาจากเทมเพลตและจาก subreport) | byte array ของฟอนต์ **หาก ID ไม่รู้จักให้คืน `null`** |
| `resolveImage(ref)` | เมื่อไม่ได้ระบุ option `resolveImage` และรูปภาพยังไม่มีในแคช | byte array / data URI / URL string **หากไม่พบให้คืน `null`** |
| `fetchSubreportTemplate(ref, context)` | เมื่อไม่ได้ระบุ option `resolveSubreportTemplate` และ subreport ยังไม่มีในแคช | `{ template, fontIds }` **หาก reference ไม่รู้จักให้คืน `null`** |

ข้อควรระวังในการนำไปใช้งาน

- **`null` หมายถึง "ไม่พบ"** ไม่ใช่ exception ลักษณะที่แสดงผลเมื่อรูปภาพเป็น `null` (แสดงไอคอน / ว่างเปล่า / error) จะถูกกำหนดโดย `onError` ที่ระบุไว้ในเทมเพลต
- **ให้คืน error เป็น exception (reject)** หากกลืน error ไว้ การแสดงตัวอย่างจะเสียหายโดยไม่มีข้อความแจ้ง exception ที่ reject จะถูกส่งต่อไปยังฝั่งผู้ใช้งานในรูปแบบ `error` ตามเดิม
- **ห้ามแก้ไข `ref`** string ที่เขียนไว้ในเทมเพลตจะถูกส่งมาตรงๆ หากเพิ่มกฎการตีความ path เองในฝั่ง connector ผลลัพธ์จะไม่ตรงกับตอนพิมพ์จริง
- การยืนยันตัวตนเป็นความรับผิดชอบของแอป อย่าออกแบบให้ connector เองถือ credential ไว้ (หากต้องการส่ง cookie ให้ใช้กลไกของเบราว์เซอร์ เช่น `credentials: 'include'`)

Font ID เดียวกัน **จะไม่ถูกดึงหรือ parse ซ้ำอีกเป็นครั้งที่สองตราบใดที่เป็น connector instance เดียวกัน** (แคชไว้ข้ามคอมโพเนนต์ได้ด้วย) หากสร้าง connector ใหม่ทุกครั้งที่ render ประสิทธิภาพนี้จะหายไป ดังนั้นต้อง memoize เสมอ

## กลไกที่ทรัพยากรแบบ asynchronous กับเลย์เอาต์ทำงานสอดคล้องกันอย่างไร

เลย์เอาต์ของ `tsreport-core` ทำงานแบบ synchronous แต่การดึงทรัพยากรบนเบราว์เซอร์เป็นแบบ asynchronous ช่องว่างนี้ถูกเติมเต็มด้วยขั้นตอนต่อไปนี้

1. เริ่มการจัดเลย์เอาต์ เมื่อพบรูปภาพหรือ subreport ที่ยังไม่มีในมือ จะถือว่า "ยังไม่มี" ไปก่อนในขณะนั้น พร้อมกับเริ่มการดึงข้อมูลไปด้วย
2. รอจนกว่าการดึงข้อมูลจะเสร็จสิ้น
3. เพิ่มทรัพยากรที่ได้มาใหม่ (และฟอนต์ที่ subreport นำเข้ามา) แล้ว **จัดเลย์เอาต์อีกครั้ง**
4. ทำซ้ำจนกว่าจะไม่มีสิ่งใดที่ต้องดึงเพิ่มอีก

เนื่องจากมีกระบวนการลู่เข้า (convergence) นี้ รูปภาพจึงถูกจัดวางในสภาพที่รู้ขนาดจริงแล้ว และการระบุอย่าง `retainShape` ที่รักษาอัตราส่วนก็จะถูกคำนวณอย่างถูกต้อง ผู้ใช้งานไม่จำเป็นต้องคำนึงถึงพฤติกรรมนี้ แต่การรู้ว่า **จะไม่เสร็จสมบูรณ์ในครั้งแรก** จะช่วยให้เข้าใจพฤติกรรมได้ง่ายขึ้น

## เอกสารอ้างอิง API

### `<ReportPreview>`

สิ่งที่จำเป็นมีเพียง `dataSource` เท่านั้น ส่วนเทมเพลตให้ระบุผ่าน `template` หรือ `connector` + `source` อย่างใดอย่างหนึ่ง (หากไม่มีทั้งสองอย่างจะเกิด error)

| Property | ชนิด | จำเป็น | คำอธิบาย |
| --- | --- | --- | --- |
| `dataSource` | DataSource | ✓ | ข้อมูลที่ป้อนเข้าไปในรายงาน (`{ rows, parameters?, resources? }`) |
| `template` | ReportTemplate |  | นิยามเทมเพลต หากไม่ระบุจะดึงผ่าน `connector` + `source` |
| `connector` | PreviewConnector |  | เส้นทางการดึงทรัพยากร หากใช้ร่วมกับ `source` จะดึงตัวเทมเพลตด้วย |
| `source` | PreviewTemplateSource |  | แอดเดรสของเทมเพลตที่เผยแพร่แล้ว (`{ workspace, path, tag }`) ต้องใช้คู่กับ `connector` |
| `fontIds` | string[] |  | รายการ font ID ที่จะดึงผ่าน connector เมื่อส่ง `template` โดยตรง |
| `fonts` | Record<string, Font> |  | font ID → `Font` ใช้ทั้งการวัดความกว้างตัวอักษรและการวาด |
| `resolveImage` | `(ref: string) => Promise<Uint8Array \| string \| null>` |  | ฟังก์ชันสำหรับ resolve รูปภาพ หากระบุจะมีความสำคัญเหนือกว่า `resolveImage` ของ connector |
| `resolveSubreportTemplate` | SubreportTemplateResolver |  | ฟังก์ชันสำหรับ resolve subreport (แบบ synchronous) หากระบุจะมีความสำคัญเหนือกว่า connector |
| `workingDirectory` | string |  | ไดเรกทอรีฐานสำหรับ reference แบบสัมพัทธ์ บนเบราว์เซอร์แนะนำให้ระบุเป็น `""` (root) อย่างชัดเจน |
| `scale` | number |  | อัตราส่วนการแสดงผล ค่าเริ่มต้น: 1 |
| `devicePixelRatio` | number |  | การเขียนทับความหนาแน่นพิกเซลของอุปกรณ์ ค่าเริ่มต้น: `window.devicePixelRatio` |
| `pageGap` | number |  | ระยะห่างแนวตั้งระหว่างหน้า (CSS pixel) ค่าเริ่มต้น: 16 |
| `pageBackground` | string \| null |  | สีพื้นหลังของหน้า `null` เพื่อไม่ทาสีพื้นหลัง ค่าเริ่มต้น: `#FFFFFF` |
| `loadingFallback` | ReactNode |  | เนื้อหาที่แสดงระหว่างจัดเลย์เอาต์ หากไม่ระบุจะไม่แสดงอะไรเลย |
| `className` / `style` | string / CSSProperties |  | ใช้กับ container ด้านนอก `style` สามารถเขียนทับสไตล์เริ่มต้นได้ |
| `pageClassName` / `pageStyle` | string / CSSProperties |  | ใช้กับ Canvas ของแต่ละหน้า |

ไม่มี property callback (เช่น `onLoad`, `onError`) เมื่อล้มเหลว exception จะถูก throw ระหว่าง render หากต้องการจัดการ error เอง ให้ใช้ `useReportDocument()`

### `<ReportPage>`

| Property | ชนิด | จำเป็น | คำอธิบาย |
| --- | --- | --- | --- |
| `page` | RenderPage | ✓ | หนึ่งใน element ของ `RenderDocument.pages` |
| `fonts` | Record<string, Font> |  | ถ้าระบุจะวาดรูปแบบตัวอักษรจริง ให้ส่งค่า `fonts` ที่ได้จาก `useReportDocument()` |
| `images` | Record<string, string \| Uint8Array> |  | ส่ง `RenderDocument.images` เข้าไปตรงๆ |
| `scale` | number |  | อัตราส่วนการแสดงผล ค่าเริ่มต้น: 1 |
| `devicePixelRatio` | number |  | การเขียนทับความหนาแน่นพิกเซลของอุปกรณ์ ค่าเริ่มต้น: `window.devicePixelRatio` |
| `background` | string \| null |  | สีพื้นหลัง `null` เพื่อไม่ทาสี ค่าเริ่มต้น: `#FFFFFF` |
| `tileSize` | number |  | หากระบุ จะแบ่งหน้าออกเป็น tile ขนาดนี้ (CSS pixel) และวาดตามลำดับที่เข้ามาในหน้าจอ |
| `className` / `style` | string / CSSProperties |  | ใช้กับ element Canvas (หรือ wrapper เมื่อใช้ tile) |

จำนวนพิกเซลของ Canvas จะเป็น `ความกว้างหน้า × scale × devicePixelRatio` และขนาดบน CSS จะเป็น `ความกว้างหน้า × scale`

### `useReportDocument(template, dataSource, options?)`

argument ตัวแรกคือ `ReportTemplate` หรือ `null` (กรณีดึงจาก connector)

Option มีทั้งหมด 7 ตัว ได้แก่ `fonts` / `resolveImage` / `resolveSubreportTemplate` / `workingDirectory` / `connector` / `source` / `fontIds` ซึ่งมีความหมายเดียวกันกับ property ชื่อเดียวกันใน `ReportPreview` รายการที่ระบุอย่างชัดเจนจะมีความสำคัญเหนือ connector เสมอ

ค่าที่คืนกลับมีทั้งหมด 4 รายการ และจะมีครบทุกครั้งเสมอ

| Field | ชนิด | คำอธิบาย |
| --- | --- | --- |
| `document` | RenderDocument \| null | เลย์เอาต์ที่เสร็จสมบูรณ์แล้ว ระหว่างโหลดหรือหลังจากล้มเหลวจะเป็น `null` (ผลลัพธ์ที่สำเร็จครั้งก่อนหน้าจะไม่ถูกเก็บไว้) |
| `fonts` | Record<string, Font> \| null | บันทึกฟอนต์ที่ถูกใช้จริงในการวัดขนาด **ให้ส่งค่านี้ไปยัง `ReportPage`** |
| `loading` | boolean | กำลังจัดเลย์เอาต์หรือดึงทรัพยากรอยู่หรือไม่ |
| `error` | Error \| null | เหตุผลของความล้มเหลว ฮุกนี้จะไม่ throw exception แต่จะใส่ไว้ในค่านี้แล้วคืนกลับมา |

### `createFontMap(fonts)` / `getTextMeasurer(font)`

เป็นฟังก์ชันช่วยสำหรับสร้างตัววัดที่ส่งเข้าไปที่ `tsreport-core` โดยปกติหากใช้ property `fonts` จะถูกเรียกใช้ภายในอยู่แล้ว จึงไม่จำเป็นต้องใช้โดยตรง `getTextMeasurer()` จะคืนตัววัดเดียวกันสำหรับ `Font` เดียวกันเสมอ ทำให้แคชของ shaping ถูกใช้ร่วมกันได้

## การทดสอบ

| คำสั่ง | เนื้อหา |
| --- | --- |
| `npm test` | การทดสอบ unit และ integration (ตรวจสอบโดยโหลดฟอนต์จริงบน jsdom) |
| `npm run test:live` | การทดสอบเชื่อมต่อกับเซิร์ฟเวอร์จริง **โดยตั้งสมมติฐานว่า tsreport-editor กำลังทำงานอยู่พร้อมกับข้อมูล seed** |

`test:live` จำลองโครงสร้าง 3 ชั้นแบบเดียวกับ production ในโปรเซสเดียว (เบราว์เซอร์ → endpoint ของแอป → API เซิร์ฟเวอร์) และตรวจสอบโดยใช้ฟอนต์ รูปภาพ และ subreport จริง

## สภาพแวดล้อมการทำงาน

- React 18 ขึ้นไป / React DOM 18 ขึ้นไป (peer dependency)
- tsreport-core (peer dependency)
- เบราว์เซอร์ที่รองรับ Canvas 2D
- ไม่มี dependency ที่ต้องใช้ตอน runtime
- รองรับทั้ง ESM / CommonJS
- ทุก export เป็น client component (รองรับ Next.js App Router)

## โครงการที่เกี่ยวข้อง

- [tsreport-core](https://github.com/pontasan/tsreport-core)
- [tsreport-editor](https://github.com/pontasan/tsreport-editor)
- [tsreport-sdk](https://github.com/pontasan/tsreport-sdk)
- [tsreport-react](https://github.com/pontasan/tsreport-react)

## License

tsreport-react สามารถใช้งานได้ภายใต้ [MIT License](./LICENSE-MIT) หรือ [Apache License 2.0](./LICENSE-APACHE) ตามที่ผู้ใช้งานเลือก (SPDX: `MIT OR Apache-2.0`)
