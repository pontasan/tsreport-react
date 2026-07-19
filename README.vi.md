# tsreport-react

[English](./README.md) | [日本語](./README.ja.md) | [简体中文](./README.zh-CN.md) | [繁體中文](./README.zh-TW.md) | [한국어](./README.ko.md) | Tiếng Việt | [ไทย](./README.th.md) | [Bahasa Indonesia](./README.id.md) | [Deutsch](./README.de.md) | [Français](./README.fr.md) | [Español](./README.es.md) | [Português](./README.pt.md) | [العربية](./README.ar.md) | [עברית](./README.he.md)

**Đây là component React dùng để xem trước (preview) báo cáo (report) trên trình duyệt. Nội dung hiển thị có cùng bố cục (layout) với bản in ra PDF.**

Khi truyền template và dữ liệu vào `<ReportPreview>`, các trang sẽ được dựng lên và vẽ vào Canvas. Vì preview và bản in (PDF) đều đi qua cùng một layout engine, nên hình thức hiển thị sẽ khớp nhau. Việc lấy template, font, và hình ảnh được giao cho "connector" đảm nhiệm, nên **với cấu hình tối thiểu, bạn thậm chí không cần viết code để nạp font**.

## Bức tranh toàn cảnh: mối quan hệ giữa 4 package

tsreport được cấu thành từ 4 package. Phần mà tsreport-react đảm nhiệm chỉ là "hiển thị trên trình duyệt".

```mermaid
flowchart LR
    subgraph browser["Trình duyệt"]
        react["tsreport-react\nComponent ReportPreview"]
        coreB["tsreport-core\nLayout・Rendering engine"]
        react -->|"gọi nội bộ"| coreB
    end
    subgraph app["App server của bạn"]
        sdk["tsreport-sdk\ncreatePreviewEndpoint（trung chuyển tài nguyên）\nTsreportClient（yêu cầu in PDF）"]
    end
    subgraph rs["Report server"]
        editor["tsreport-editor\nTạo và công bố template\nQuản lý font・hình ảnh / API in ấn"]
        coreS["tsreport-core\nTạo PDF bằng cùng engine"]
        editor --> coreS
    end
    react -->|"yêu cầu tài nguyên"| sdk
    sdk -->|"xác thực rồi chuyển tiếp"| editor
```

Preview được vẽ bởi `tsreport-core` bên trong trình duyệt, còn khi in thì phía report server sẽ tạo PDF bằng **cùng `tsreport-core`** đó. Đây chính là cơ chế giúp "hình thức trên màn hình và trên PDF khớp nhau".

| Package | Vai trò |
| --- | --- |
| `tsreport-editor` | Report server. Tạo và công bố template trên editor trong trình duyệt, quản lý font・hình ảnh, cung cấp API in PDF |
| `tsreport-core` | Layout・rendering engine. **Cả preview lẫn in ấn đều đi qua cùng engine này**, nên hình thức trên màn hình và trên PDF khớp nhau |
| `tsreport-react` | Component React chạy core trên trình duyệt và vẽ lên Canvas (chính là package này) |
| `tsreport-sdk` | Thành phần kết nối an toàn giữa trình duyệt và report server. Cung cấp "endpoint trung chuyển tài nguyên" đặt trên app server, và "connector" dùng cho trình duyệt |

Bản thân tsreport-react không biết gì về giao tiếp mạng hay xác thực. Việc lấy tài nguyên được tiêm vào từ bên ngoài dưới dạng connector, còn layout và rendering được ủy thác cho core. Không có dependency nào ở runtime (`tsreport-core` và React là peer dependency).

## Cài đặt

```sh
npm install tsreport-react tsreport-core tsreport-sdk
```

Yêu cầu React 18 trở lên. Tất cả component và hook đều được cung cấp dưới dạng client component, nên có thể dùng trực tiếp với Next.js App Router. `tsreport-sdk` được dùng khi cấu hình lấy tài nguyên từ server như trong "bước đầu tiên" bên dưới (không cần thiết nếu bạn tự chuẩn bị toàn bộ font và template).

## Bước đầu tiên: giao cho connector đảm nhiệm việc hiển thị

Đây là cách dùng đơn giản nhất. Chỉ cần chỉ định địa chỉ của template đã được công bố trên report server, thì **cả template, font, lẫn hình ảnh đều sẽ được connector tự động lấy về**. Bạn không cần viết code để nạp font.

Chỉ cần chuẩn bị đúng một thứ: đặt endpoint trung chuyển tài nguyên trên app server (đây là cấu hình để không đặt thông tin xác thực trên trình duyệt. Chỉ cần vài dòng code — xem cách tạo trong README của `tsreport-sdk`).

Phía trình duyệt như sau.

```tsx
import { useMemo } from 'react'
import { ReportPreview } from 'tsreport-react'
import { createEndpointConnector } from 'tsreport-sdk'
import type { ReportTemplate } from 'tsreport-core'

function InvoicePreview() {
  // Connector trỏ đến endpoint trung gian đặt trên máy chủ ứng dụng
  const connector = useMemo(() => createEndpointConnector<ReportTemplate>({
    endpoint: '/api/report-preview',
    fetchInit: { credentials: 'include' }, // Gửi cookie phiên của ứng dụng
  }), [])

  // Địa chỉ của mẫu đã công bố cần hiển thị
  const source = useMemo(() => ({
    workspace: 'khóa workspace',
    path: 'reports/invoice.report',
    tag: 'v1',
  }), [])

  // Dữ liệu đổ vào báo cáo
  const dataSource = useMemo(() => ({
    rows: [{ item: 'Linh kiện A', amount: 12000 }],
  }), [])

  return (
    <ReportPreview
      connector={connector}
      source={source}
      dataSource={dataSource}
      workingDirectory=""
      loadingFallback={<p>Đang tải…</p>}
    />
  )
}
```

Chỉ với ngần này, server sẽ trả về danh sách các font mà template cần, connector sẽ lấy chúng về, và trang đã được layout sẽ được hiển thị.

- `workingDirectory=""` là chỉ định để cố định thư mục gốc của workspace làm cơ sở cho đường dẫn tương đối (như hình ảnh) trong template. Vì trình duyệt không có khái niệm "thư mục hiện hành", nên việc chỉ định rõ ràng này là an toàn hơn
- Lý do bọc mỗi giá trị bằng `useMemo` sẽ được giải thích ở phần sau

## Điều bắt buộc phải biết: hãy memo hóa các giá trị truyền vào

`ReportPreview` và `useReportDocument` so sánh các giá trị nhận được dựa trên **tính đồng nhất của tham chiếu (reference identity)** để quyết định có cần layout lại hay không. Đây là hành vi được thiết kế có chủ đích.

```tsx
// Ví dụ xấu — đối tượng bị tạo lại ở mỗi lần render, và mỗi lần như vậy toàn bộ các trang bị dàn trang lại
<ReportPreview dataSource={{ rows: myRows }} fonts={{ jp: font }} />

// Ví dụ tốt — chỉ dàn trang lại khi nội dung thay đổi
const dataSource = useMemo(() => ({ rows: myRows }), [myRows])
const fonts = useMemo(() => ({ jp: font }), [font])
<ReportPreview dataSource={dataSource} fonts={fonts} />
```

Đối tượng cần lưu ý là `template`・`dataSource`・`fonts`・`source`・`fontIds`・`connector`・`resolveImage`・`resolveSubreportTemplate`. Đặc biệt với `connector`, nếu tạo lại mỗi lần thì cache font (được giữ theo từng instance của connector) sẽ không có tác dụng, dẫn đến việc phải lấy lại font từ đầu.

## Cách dùng theo từng mục đích

### Muốn hiển thị template đang có sẵn, chỉ lấy font từ server — `template` + `fontIds`

Đây là cấu hình dùng để hiển thị ngay tại chỗ template đang được chỉnh sửa, giống như trong editor. Khi truyền trực tiếp `template`, `fetchTemplate()` của connector sẽ **không được gọi**, và connector chỉ được dùng để lấy font (`connector` giống với cái đã tạo ở phần "bước đầu tiên").

```tsx
<ReportPreview
  template={editingTemplate}
  fontIds={useMemo(() => ['NotoSansJP'], [])}
  connector={connector}
  dataSource={dataSource}
/>
```

### Muốn tự nạp font — `fonts`

Đây là cấu hình không thông qua server, tự chuẩn bị cả template lẫn font. Font được nạp bằng cách lấy chuỗi byte thông qua `fetch` v.v., truyền vào `Font.load()`, rồi gắn với ID tương ứng và truyền vào property `fonts`.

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
    rows: [{ item: 'Linh kiện A', amount: 12000 }],
  }), [])

  if (fonts === null) return <p>Đang tải phông chữ…</p>

  return (
    <ReportPreview
      template={template}
      dataSource={dataSource}
      fonts={fonts}
      loadingFallback={<p>Đang dàn trang…</p>}
    />
  )
}
```

Key (trong ví dụ này là `jp`) tương ứng với `fontFamily` trong style của template.

Tóm lại, có 3 cách để cung cấp font. Bản thân package này không đi kèm font, cũng không tự động lấy font.

| Cách | Trường hợp sử dụng |
| --- | --- |
| `connector`＋`source` | Khi hiển thị template đã công bố. Font sẽ tự động được nạp theo danh sách font ID mà server trả về (cấu hình ở bước đầu tiên) |
| `connector`＋`fontIds` | Khi template đã có sẵn, chỉ cần lấy font từ server |
| Truyền trực tiếp `Font` vào `fonts` | Khi tự nạp font |

Lưu ý, **không được tự suy đoán các font cần thiết từ template.** Danh sách `fontIds` mà server tính toán bằng cùng logic như khi in ấn mới là câu trả lời đúng cho việc cần dùng font nào, và việc tuân theo đó chính là điều kiện để preview và bản in khớp nhau.

### Muốn tự kiểm soát lỗi và trạng thái loading — `useReportDocument()`

Dùng khi bạn muốn tự xử lý trạng thái thay vì giao cho component. `ReportPreview` chỉ là một lớp wrapper mỏng của hook này.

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
      <p>{document.pages.length} trang</p>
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

Hook này không có phương thức để thử lại (retry). Nếu muốn layout lại, hãy **tạo lại tham chiếu** của các giá trị đang truyền vào như dependency (`template`・`dataSource`・`connector` v.v.).

**Điều quan trọng là phải truyền giá trị `fonts` trả về vào `ReportPage`.** Đây là bản ghi "font thực sự được dùng để đo đạc", bao gồm cả font được nạp qua connector lẫn font do subreport mang đến. Nếu không truyền giá trị này, việc tính toán độ rộng ký tự và hình dạng chữ (glyph) thực tế vẽ ra sẽ bị lệch nhau (`ReportPreview` đã tự động thực hiện việc này ở bên trong).

### Muốn vẽ chỉ một trang — `<ReportPage>`

Dùng khi tự implement việc chuyển trang, hoặc khi tạo thumbnail.

```tsx
<ReportPage page={document.pages[currentPage]} fonts={fonts} images={document.images} scale={0.4} />
```

### Muốn hiển thị mượt mà các trang lớn — `tileSize`

Chia trang thành các tile nhỏ, vẽ tuần tự từ tile nào lọt vào màn hình trước. Hữu ích với các trang rất lớn hoặc có nhiều vùng trong suốt, mà nếu vẽ bằng một Canvas duy nhất sẽ gây đơ ứng dụng.

```tsx
<ReportPage page={page} fonts={fonts} images={images} tileSize={512} />
```

Tile sẽ không được vẽ cho đến khi lọt vào màn hình, và việc vẽ được thực hiện từng tile một cách so le, nên độ phản hồi khi cuộn (scroll) hoặc nhập liệu vẫn được duy trì.

**`tileSize` chỉ dành riêng cho `<ReportPage>`.** Vì nó không được truyền tiếp tới `<ReportPreview>`, nếu muốn dùng tile rendering hãy kết hợp `useReportDocument()` với `<ReportPage>`.

### Muốn phóng to・thu nhỏ — `scale`

```tsx
<ReportPreview template={template} dataSource={dataSource} fonts={fonts} scale={1.5} />
```

`scale` là tỷ lệ hiển thị. Độ sắc nét trên màn hình có độ phân giải cao được xử lý riêng bởi `devicePixelRatio` (mặc định dùng `window.devicePixelRatio`, nên thông thường không cần chỉ định).

## Tự implement `PreviewConnector`

Nếu không dùng `tsreport-sdk` mà tự chuẩn bị đường lấy tài nguyên riêng, hãy truyền vào một object có 4 phương thức sau. **Package này hoàn toàn không can thiệp vào việc các phương thức này lấy dữ liệu bằng cách nào.**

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
    if (res.status === 404) return null // trả về null khi không tìm thấy
    return new Uint8Array(await res.arrayBuffer())
  },

  async resolveImage(ref) {
    // ref chính là chuỗi tham chiếu được ghi trong mẫu. Không được thêm quy tắc diễn giải riêng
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

| Phương thức | Điều kiện được gọi | Giá trị trả về |
| --- | --- | --- |
| `fetchTemplate(source)` | Khi không truyền `template` mà chỉ định `source`. Nếu truyền trực tiếp `template` thì **sẽ không được gọi** | `{ template, fontIds }` |
| `fetchFont(fontId)` | Khi xuất hiện font ID chưa từng thử qua (cả từ template lẫn từ subreport) | Chuỗi byte của font. **Nếu là ID chưa biết thì trả về `null`** |
| `resolveImage(ref)` | Khi không chỉ định option `resolveImage`, và hình ảnh chưa có trong cache | Chuỗi byte／data URI／chuỗi URL. **Nếu không tìm thấy thì trả về `null`** |
| `fetchSubreportTemplate(ref, context)` | Khi không chỉ định option `resolveSubreportTemplate`, và subreport chưa có trong cache | `{ template, fontIds }`. **Nếu là tham chiếu chưa biết thì trả về `null`** |

Những điều cần lưu ý khi implement.

- **`null` có nghĩa là "không tìm thấy".** Đây không phải là exception. Cách hiển thị khi hình ảnh là `null` (hiển thị icon, để trống, hay báo lỗi) do chỉ định `onError` phía template quyết định
- **Hãy trả lỗi dưới dạng exception (reject).** Nếu nuốt lỗi, preview sẽ bị hỏng một cách âm thầm. Exception bị reject sẽ được truyền thẳng đến `error` cho bên sử dụng
- **Không được xử lý biến đổi `ref`.** Chuỗi được ghi trong template sẽ được truyền nguyên vẹn. Nếu thêm quy tắc diễn giải đường dẫn ở phía connector, kết quả sẽ bị lệch so với bản in
- Xác thực là trách nhiệm của ứng dụng. Không nên thiết kế để bản thân connector giữ thông tin xác thực (nếu cần gửi cookie, hãy giao cho cơ chế của trình duyệt như `credentials: 'include'`)

Cùng một font ID sẽ **không bao giờ bị lấy và phân tích lại lần thứ hai nếu dùng cùng một instance connector** (cache được giữ xuyên suốt giữa các component). Nếu tạo lại connector ở mỗi lần render, hiệu quả này sẽ mất đi, vì vậy nhất định phải memo hóa.

## Cách tài nguyên bất đồng bộ và layout khớp với nhau

Layout của `tsreport-core` hoạt động đồng bộ, nhưng việc lấy tài nguyên trên trình duyệt lại bất đồng bộ. Khoảng cách này được lấp đầy như sau.

1. Thực hiện layout. Khi gặp hình ảnh hoặc subreport chưa có sẵn, tại thời điểm đó sẽ coi như "không có" và xử lý, đồng thời bắt đầu lấy tài nguyên đó
2. Chờ việc lấy tài nguyên hoàn tất
3. Thêm tài nguyên mới lấy được (và font mà subreport mang đến), rồi **layout lại một lần nữa**
4. Lặp lại cho đến khi không còn gì mới cần lấy

Nhờ có quá trình hội tụ này, hình ảnh được đặt vào vị trí sau khi đã biết kích thước thực, và các chỉ định giữ tỷ lệ khung hình như `retainShape` cũng được tính toán chính xác. Bên sử dụng không cần phải ý thức về hành vi này, nhưng biết rằng **không hoàn thành ngay từ lần đầu tiên** sẽ giúp dễ hiểu hành vi hơn.

## Tài liệu tham khảo API

### `<ReportPreview>`

Chỉ `dataSource` là bắt buộc. Template được cung cấp qua `template` hoặc kết hợp `connector`＋`source` (nếu không có cả hai sẽ báo lỗi).

| Property | Kiểu | Bắt buộc | Mô tả |
| --- | --- | --- | --- |
| `dataSource` | DataSource | ✓ | Dữ liệu đổ vào báo cáo (`{ rows, parameters?, resources? }`) |
| `template` | ReportTemplate |  | Định nghĩa template. Nếu bỏ qua sẽ lấy qua `connector`＋`source` |
| `connector` | PreviewConnector |  | Đường lấy tài nguyên. Khi dùng cùng `source` sẽ lấy cả bản thân template |
| `source` | PreviewTemplateSource |  | Địa chỉ của template công khai (`{ workspace, path, tag }`). Cần có `connector` |
| `fontIds` | string[] |  | Danh sách font ID cần nạp qua connector, dùng khi truyền trực tiếp `template` |
| `fonts` | Record<string, Font> |  | Font ID → `Font`. Được dùng cả cho việc đo độ rộng ký tự lẫn rendering |
| `resolveImage` | `(ref: string) => Promise<Uint8Array \| string \| null>` |  | Hàm giải quyết hình ảnh. Nếu chỉ định, sẽ được ưu tiên hơn `resolveImage` của connector |
| `resolveSubreportTemplate` | SubreportTemplateResolver |  | Hàm giải quyết subreport (đồng bộ). Nếu chỉ định, sẽ được ưu tiên hơn connector |
| `workingDirectory` | string |  | Thư mục cơ sở cho tham chiếu tương đối. Trên trình duyệt nên chỉ định rõ `""` (thư mục gốc) |
| `scale` | number |  | Tỷ lệ hiển thị. Mặc định: 1 |
| `devicePixelRatio` | number |  | Ghi đè mật độ điểm ảnh của thiết bị. Mặc định: `window.devicePixelRatio` |
| `pageGap` | number |  | Khoảng cách dọc giữa các trang (CSS pixel). Mặc định: 16 |
| `pageBackground` | string \| null |  | Màu nền của trang. `null` để không tô nền. Mặc định: `#FFFFFF` |
| `loadingFallback` | ReactNode |  | Nội dung hiển thị trong lúc layout. Nếu bỏ qua sẽ không hiển thị gì |
| `className` / `style` | string / CSSProperties |  | Áp dụng cho container bên ngoài. `style` có thể ghi đè style mặc định |
| `pageClassName` / `pageStyle` | string / CSSProperties |  | Áp dụng cho Canvas của từng trang |

Không có property callback (như `onLoad`・`onError`). Khi thất bại, exception sẽ được throw trong lúc render. Nếu muốn tự xử lý lỗi, hãy dùng `useReportDocument()`.

### `<ReportPage>`

| Property | Kiểu | Bắt buộc | Mô tả |
| --- | --- | --- | --- |
| `page` | RenderPage | ✓ | Một phần tử của `RenderDocument.pages` |
| `fonts` | Record<string, Font> |  | Nếu chỉ định sẽ vẽ glyph. Truyền `fonts` mà `useReportDocument()` trả về |
| `images` | Record<string, string \| Uint8Array> |  | Truyền nguyên `RenderDocument.images` |
| `scale` | number |  | Tỷ lệ hiển thị. Mặc định: 1 |
| `devicePixelRatio` | number |  | Ghi đè mật độ điểm ảnh của thiết bị. Mặc định: `window.devicePixelRatio` |
| `background` | string \| null |  | Màu nền. `null` để không tô. Mặc định: `#FFFFFF` |
| `tileSize` | number |  | Nếu chỉ định, sẽ chia trang thành các tile với kích thước này (CSS pixel), vẽ theo thứ tự lọt vào màn hình |
| `className` / `style` | string / CSSProperties |  | Áp dụng cho phần tử Canvas (là wrapper khi dùng tile) |

Số điểm ảnh của Canvas là `độ rộng trang × scale × devicePixelRatio`, kích thước trên CSS là `độ rộng trang × scale`.

### `useReportDocument(template, dataSource, options?)`

Tham số thứ nhất là `ReportTemplate` hoặc `null` (khi lấy từ connector).

Có 7 option là `fonts` / `resolveImage` / `resolveSubreportTemplate` / `workingDirectory` / `connector` / `source` / `fontIds`, ý nghĩa giống với property cùng tên của `ReportPreview`. Mục nào được chỉ định rõ sẽ luôn được ưu tiên hơn connector.

Giá trị trả về gồm 4 field sau, luôn đầy đủ cả 4.

| Field | Kiểu | Mô tả |
| --- | --- | --- |
| `document` | RenderDocument \| null | Layout đã hoàn thành. Là `null` trong lúc đang tải và sau khi thất bại (kết quả thành công lần trước không được giữ lại) |
| `fonts` | Record<string, Font> \| null | Bản ghi font thực sự được dùng để đo đạc. **Hãy truyền giá trị này vào `ReportPage`** |
| `loading` | boolean | Layout hoặc việc lấy tài nguyên có đang diễn ra hay không |
| `error` | Error \| null | Lý do thất bại. Hook không throw exception mà đặt vào đây để trả về |

### `createFontMap(fonts)` / `getTextMeasurer(font)`

Các hàm hỗ trợ để tạo bộ đo đạc (measurer) truyền vào `tsreport-core`. Thông thường không cần dùng trực tiếp vì chúng được gọi bên trong nếu dùng property `fonts`. `getTextMeasurer()` trả về cùng một bộ đo đạc cho cùng một `Font`, nên cache shaping được chia sẻ.

## Kiểm thử

| Lệnh | Nội dung |
| --- | --- |
| `npm test` | Test đơn vị・test tích hợp (kiểm tra bằng cách nạp font thật trên jsdom) |
| `npm run test:live` | Test liên kết với server thực, **giả định đã có tsreport-editor đang chạy và dữ liệu seed** |

`test:live` tái hiện trong một process cấu trúc 3 lớp giống môi trường production là trình duyệt → endpoint của app → API server, kiểm tra bằng font, hình ảnh, subreport thực tế.

## Môi trường thực thi

- React 18 trở lên / React DOM 18 trở lên (peer dependency)
- tsreport-core (peer dependency)
- Trình duyệt hỗ trợ Canvas 2D
- Không có dependency ở runtime
- Hỗ trợ cả ESM / CommonJS
- Tất cả export đều là client component (hỗ trợ Next.js App Router)

## Các dự án liên quan

- [tsreport-core](https://github.com/pontasan/tsreport-core)
- [tsreport-editor](https://github.com/pontasan/tsreport-editor)
- [tsreport-sdk](https://github.com/pontasan/tsreport-sdk)
- [tsreport-react](https://github.com/pontasan/tsreport-react)

## License

tsreport-react có thể được sử dụng theo lựa chọn của người dùng dưới [MIT License](./LICENSE-MIT) hoặc [Apache License 2.0](./LICENSE-APACHE) (SPDX: `MIT OR Apache-2.0`).
