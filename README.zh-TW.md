# tsreport-react

[English](./README.md) | [日本語](./README.ja.md) | [简体中文](./README.zh-CN.md) | 繁體中文 | [한국어](./README.ko.md) | [Tiếng Việt](./README.vi.md) | [ไทย](./README.th.md) | [Bahasa Indonesia](./README.id.md) | [Deutsch](./README.de.md) | [Français](./README.fr.md) | [Español](./README.es.md) | [Português](./README.pt.md) | [العربية](./README.ar.md) | [עברית](./README.he.md)

**用於在瀏覽器中預覽報表的 React 元件。顯示的內容與作為 PDF 列印的版面配置完全相同。**

只要將範本與資料傳給 `<ReportPreview>`，頁面就會被組合並繪製到 Canvas 上。由於預覽與列印（PDF）都經過相同的版面配置引擎，所以外觀會一致。範本、字型、圖片的取得都可以交給「連接器（connector）」負責，**在最小配置下，甚至不需要撰寫任何載入字型的程式碼**。

## 整體架構：4 個套件之間的關係

tsreport 由 4 個套件組成。tsreport-react 只負責「在瀏覽器中顯示」這一部分。

```mermaid
flowchart LR
    subgraph browser["瀏覽器"]
        react["tsreport-react\nReportPreview 元件"]
        coreB["tsreport-core\n版面配置・繪製引擎"]
        react -->|"內部呼叫"| coreB
    end
    subgraph app["自己的應用程式伺服器"]
        sdk["tsreport-sdk\ncreatePreviewEndpoint（素材的中繼）\nTsreportClient（PDF 列印的請求）"]
    end
    subgraph rs["報表伺服器"]
        editor["tsreport-editor\n範本的建立・發佈\n字型・圖片的管理／列印 API"]
        coreS["tsreport-core\n以相同引擎產生 PDF"]
        editor --> coreS
    end
    react -->|"請求素材"| sdk
    sdk -->|"驗證後轉送"| editor
```

預覽是由瀏覽器內的 `tsreport-core` 繪製，而在列印時，則是由報表伺服器端使用**相同的 `tsreport-core`** 產生 PDF。這就是「畫面與 PDF 外觀一致」的機制。

| 套件 | 角色 |
| --- | --- |
| `tsreport-editor` | 報表伺服器。在瀏覽器上的編輯器中建立與發佈範本、管理字型與圖片，並提供 PDF 列印 API |
| `tsreport-core` | 版面配置・繪製引擎。**預覽與列印都會通過同一個引擎**，因此畫面與 PDF 的外觀會一致 |
| `tsreport-react` | 在瀏覽器中執行 core 並繪製到 Canvas 的 React 元件（本套件） |
| `tsreport-sdk` | 安全連接瀏覽器與報表伺服器的元件。提供放置在應用程式伺服器上的「素材中繼端點」，以及瀏覽器用的「連接器」 |

tsreport-react 本身並不知道通訊與驗證的細節。素材的取得是以連接器的形式從外部注入，而版面配置與繪製則交由 core 負責。執行時期的相依套件數為零（`tsreport-core` 與 React 為 peer dependency）。

## 安裝

```sh
npm install tsreport-react tsreport-core tsreport-sdk
```

需要 React 18 以上版本。所有元件與 hook 都是以客戶端元件的形式提供，因此在 Next.js App Router 中也可以直接使用。`tsreport-sdk` 是在如下一節「最初的一步」那樣、需要從伺服器取得素材的架構中使用（如果字型與範本都完全自行準備，則不需要它）。

## 最初的一步：交給連接器來顯示

這是最簡單的使用方式。只要以位址指定報表伺服器上已發佈的範本，**範本、字型、圖片全部都會由連接器自動取得**。不需要撰寫載入字型的程式碼。

只需要準備一項：在應用程式伺服器上放置素材中繼端點（這是為了不將驗證資訊放在瀏覽器中的架構。只需幾行程式碼——建立方式請參考 `tsreport-sdk` 的 README）。

瀏覽器端的程式碼如下。

```tsx
import { useMemo } from 'react'
import { ReportPreview } from 'tsreport-react'
import { createEndpointConnector } from 'tsreport-sdk'
import type { ReportTemplate } from 'tsreport-core'

function InvoicePreview() {
  // 指向放在應用程式伺服器上的中繼端點的連接器
  const connector = useMemo(() => createEndpointConnector<ReportTemplate>({
    endpoint: '/api/report-preview',
    fetchInit: { credentials: 'include' }, // 傳送應用程式的工作階段Cookie
  }), [])

  // 要顯示的已發布範本的位址
  const source = useMemo(() => ({
    workspace: '工作區金鑰',
    path: 'reports/invoice.report',
    tag: 'v1',
  }), [])

  // 要填入報表的資料
  const dataSource = useMemo(() => ({
    rows: [{ item: '零件A', amount: 12000 }],
  }), [])

  return (
    <ReportPreview
      connector={connector}
      source={source}
      dataSource={dataSource}
      workingDirectory=""
      loadingFallback={<p>載入中…</p>}
    />
  )
}
```

僅需如此，伺服器就會回答範本所需的字型清單，連接器會取得這些字型，並顯示出已完成版面配置的頁面。

- `workingDirectory=""` 是將範本內的相對路徑（例如圖片）的基準固定為工作區根目錄的指定。由於瀏覽器沒有「目前目錄」的概念，明確指定會比較安全
- 各個值都以 `useMemo` 包裝的理由，將在下一節說明

## 必須知道的約定：傳入的值要做記憶化（memoize）

`ReportPreview` 與 `useReportDocument` 會以**參照的同一性（identity）**來比較所接收到的值，藉此判斷是否需要重新進行版面配置。這是刻意設計的規格。

```tsx
// 錯誤範例 — 每次渲染都會重新建立物件，每次都會重新排版所有頁面
<ReportPreview dataSource={{ rows: myRows }} fonts={{ jp: font }} />

// 正確範例 — 只有內容改變時才會重新排版
const dataSource = useMemo(() => ({ rows: myRows }), [myRows])
const fonts = useMemo(() => ({ jp: font }), [font])
<ReportPreview dataSource={dataSource} fonts={fonts} />
```

適用對象為 `template`、`dataSource`、`fonts`、`source`、`fontIds`、`connector`、`resolveImage`、`resolveSubreportTemplate`。特別是 `connector`，如果每次都重新建立，字型快取（以連接器為單位保存）將無法生效，導致字型需要重新取得。

## 依用途區分的使用方式

### 想要顯示手邊的範本，只想從伺服器取得字型 — `template` + `fontIds`

這是像編輯器那樣，即時顯示正在編輯中的範本的架構。若直接傳入範本，連接器的 `fetchTemplate()` 就**不會被呼叫**，僅會用於字型的取得（`connector` 與「最初的一步」中建立的相同）。

```tsx
<ReportPreview
  template={editingTemplate}
  fontIds={useMemo(() => ['NotoSansJP'], [])}
  connector={connector}
  dataSource={dataSource}
/>
```

### 也想自行載入字型 — `fonts`

這是不透過伺服器、範本與字型都自行準備的架構。字型是透過 `fetch` 等方式取得的位元組陣列傳給 `Font.load()` 載入，並以 `fonts` 屬性將 ID 與字型對應後傳入。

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
    rows: [{ item: '零件A', amount: 12000 }],
  }), [])

  if (fonts === null) return <p>正在載入字型…</p>

  return (
    <ReportPreview
      template={template}
      dataSource={dataSource}
      fonts={fonts}
      loadingFallback={<p>排版中…</p>}
    />
  )
}
```

鍵值（此範例中為 `jp`）要與範本樣式中的 `fontFamily` 對應。

總結來說，字型的提供方式共有 3 種。本套件本身不內建任何字型，也不會自動取得字型。

| 方式 | 使用時機 |
| --- | --- |
| `connector`＋`source` | 顯示已發佈的範本時。會依照伺服器回傳的字型 ID 清單自動載入（最初的一步的架構） |
| `connector`＋`fontIds` | 範本已在手邊，只想從伺服器取得字型時 |
| 直接以 `fonts` 傳入 `Font` | 已自行載入字型時 |

另外，**不可以自行從範本推測所需的字型。** 應該使用哪個字型，正確答案是伺服器以與列印時相同邏輯所算出的 `fontIds`，遵循此結果是預覽與列印一致的必要條件。

### 想要自行控制錯誤與載入狀態 — `useReportDocument()`

當你不想交給元件處理，而想自行處理狀態時使用。`ReportPreview` 只是這個 hook 的一層薄封裝。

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
      <p>{document.pages.length}頁</p>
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

這個 hook 沒有用於重試的方法。若想再次執行版面配置，需要**重新建立**作為相依項目傳入的值（`template`、`dataSource`、`connector` 等）的參照。

**將回傳值中的 `fonts` 傳給 `ReportPage` 這一點很重要。** 這是「實際用於量測的字型」記錄，也包含透過連接器載入的字型，以及子報表所帶入的字型。若不傳入此值，文字寬度的計算會與實際繪製的字形不一致（`ReportPreview` 在內部會自動處理此事）。

### 只想繪製一頁 — `<ReportPage>`

用於自行實作換頁功能，或是製作縮圖時使用。

```tsx
<ReportPage page={document.pages[currentPage]} fonts={fonts} images={document.images} scale={0.4} />
```

### 想要流暢地顯示巨大頁面 — `tileSize`

將頁面分割成小的圖磚（tile），並依照進入畫面的圖磚順序繪製。對於以單一 Canvas 繪製時會卡頓的、非常龐大或透明部分很多的頁面很有效。

```tsx
<ReportPage page={page} fonts={fonts} images={images} tileSize={512} />
```

圖磚在進入畫面之前不會被繪製，且繪製是逐一分批間隔執行，因此可以維持捲動與輸入的反應速度。

**`tileSize` 是 `<ReportPage>` 專用的屬性。** 由於它不會轉傳給 `<ReportPreview>`，若要使用圖磚繪製，請組合使用 `useReportDocument()` 與 `<ReportPage>`。

### 想要放大・縮小 — `scale`

```tsx
<ReportPreview template={template} dataSource={dataSource} fonts={fonts} scale={1.5} />
```

`scale` 是顯示倍率。高解析度螢幕上的清晰度則另由 `devicePixelRatio` 負責處理（預設會使用 `window.devicePixelRatio`，因此通常不需要另外指定）。

## 自行實作 `PreviewConnector`

若不使用 `tsreport-sdk`，而要自行準備取得素材的路徑，可傳入具有以下 4 個方法的物件。**本套件完全不涉及這些方法要如何取得資料。**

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
    if (res.status === 404) return null // 找不到時回傳null
    return new Uint8Array(await res.arrayBuffer())
  },

  async resolveImage(ref) {
    // ref就是範本中所寫的參照字串本身。不要加入自訂的解讀規則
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

| 方法 | 呼叫條件 | 回傳值 |
| --- | --- | --- |
| `fetchTemplate(source)` | 未傳入 `template`，而是指定了 `source` 時。若直接傳入 `template`，則**不會被呼叫** | `{ template, fontIds }` |
| `fetchFont(fontId)` | 出現尚未嘗試過的字型 ID 時（無論是範本來源或子報表來源） | 字型的位元組陣列。**若為未知的 ID，則為 `null`** |
| `resolveImage(ref)` | 未指定 `resolveImage` 選項，且圖片不在快取中時 | 位元組陣列／data URI／URL 字串。**找不到則為 `null`** |
| `fetchSubreportTemplate(ref, context)` | 未指定 `resolveSubreportTemplate` 選項，且子報表不在快取中時 | `{ template, fontIds }`。**若為未知的參照，則為 `null`** |

實作時的注意事項：

- **`null` 代表「找不到」的意思。** 並非例外。當圖片為 `null` 時的顯示方式（顯示圖示・空白・錯誤），是由範本端的 `onError` 指定所決定
- **錯誤請以例外（reject）的形式回傳。** 若吞掉錯誤，預覽會在不知不覺間損壞。被 reject 的例外會直接以 `error` 的形式傳達給使用端
- **請勿加工 `ref`。** 範本中所寫的字串會原封不動地傳入。若在連接器端額外加入路徑的解讀規則，會導致與列印結果不一致
- 驗證是應用程式的責任。請勿將連接器設計成自身持有憑證的形式（若要傳送 cookie，請交給瀏覽器的機制處理，例如使用 `credentials: 'include'`）

相同的字型 ID，**只要是同一個連接器實例，就不會被重複取得與解析**（即使跨越元件也會被快取）。若每次渲染都重新建立連接器，這個效果就會失效，因此請務必進行記憶化。

## 非同步的素材與版面配置如何配合運作

`tsreport-core` 的版面配置是同步運作的，但在瀏覽器中素材的取得是非同步的。這道落差是以下列方式來填補的。

1. 執行版面配置。當遇到手邊尚未取得的圖片或子報表時，當下先視為「不存在」來處理，同時開始取得作業
2. 等待取得作業完成
3. 加入新取得的素材（以及子報表所帶入的字型），**再次執行版面配置**
4. 重複執行，直到沒有新的東西需要取得為止

正因為有這個收斂的過程，圖片才會在得知實際尺寸的狀態下被配置，而像 `retainShape` 這類保持長寬比的指定也才能被正確計算。使用端不需要意識到這個運作方式，但只要知道**第一次並不會直接完成**，就更容易理解其行為。

## API 參考

### `<ReportPreview>`

必要的只有 `dataSource`。範本則是以 `template` 或 `connector`＋`source` 其中一種方式提供（兩者皆無時會發生錯誤）。

| 屬性 | 型別 | 必要 | 說明 |
| --- | --- | --- | --- |
| `dataSource` | DataSource | ✓ | 要注入報表中的資料（`{ rows, parameters?, resources? }`） |
| `template` | ReportTemplate |  | 範本定義。省略時會以 `connector`＋`source` 取得 |
| `connector` | PreviewConnector |  | 素材的取得路徑。與 `source` 併用時，範本本身也會一併取得 |
| `source` | PreviewTemplateSource |  | 已發佈範本的位址（`{ workspace, path, tag }`）。需要 `connector` |
| `fontIds` | string[] |  | 當直接傳入 `template` 時，透過連接器載入的字型 ID 清單 |
| `fonts` | Record<string, Font> |  | 字型 ID→`Font`。用於文字寬度的量測與繪製兩者 |
| `resolveImage` | `(ref: string) => Promise<Uint8Array \| string \| null>` |  | 解析圖片的函式。指定時會優先於連接器的 `resolveImage` |
| `resolveSubreportTemplate` | SubreportTemplateResolver |  | 解析子報表的函式（同步）。指定時會優先於連接器 |
| `workingDirectory` | string |  | 相對參照的基準目錄。在瀏覽器中建議明確指定為 `""`（根目錄） |
| `scale` | number |  | 顯示倍率。預設值：1 |
| `devicePixelRatio` | number |  | 覆寫裝置的像素密度。預設值：`window.devicePixelRatio` |
| `pageGap` | number |  | 頁面之間的垂直間距（CSS 像素）。預設值：16 |
| `pageBackground` | string \| null |  | 頁面的背景色。設為 `null` 則不填色。預設值：`#FFFFFF` |
| `loadingFallback` | ReactNode |  | 版面配置期間顯示的內容。省略時則不會顯示任何內容 |
| `className` / `style` | string / CSSProperties |  | 套用於外層容器。`style` 可以覆寫預設樣式 |
| `pageClassName` / `pageStyle` | string / CSSProperties |  | 套用於各頁面的 Canvas |

沒有回呼相關的屬性（`onLoad`、`onError` 等）。失敗時會在渲染過程中拋出例外。若想自行處理錯誤，請使用 `useReportDocument()`。

### `<ReportPage>`

| 屬性 | 型別 | 必要 | 說明 |
| --- | --- | --- | --- |
| `page` | RenderPage | ✓ | `RenderDocument.pages` 的其中一個元素 |
| `fonts` | Record<string, Font> |  | 指定時會繪製字形。請傳入 `useReportDocument()` 所回傳的 `fonts` |
| `images` | Record<string, string \| Uint8Array> |  | 直接傳入 `RenderDocument.images` |
| `scale` | number |  | 顯示倍率。預設值：1 |
| `devicePixelRatio` | number |  | 覆寫裝置的像素密度。預設值：`window.devicePixelRatio` |
| `background` | string \| null |  | 背景色。設為 `null` 則不填色。預設值：`#FFFFFF` |
| `tileSize` | number |  | 指定時，會將頁面分割為此大小（CSS 像素）的圖磚，並依進入畫面的順序繪製 |
| `className` / `style` | string / CSSProperties |  | 套用於 Canvas 元素（使用圖磚時則為外層包裹元素） |

Canvas 的像素數為「頁面寬度 × scale × devicePixelRatio」，CSS 上的顯示大小則為「頁面寬度 × scale」。

### `useReportDocument(template, dataSource, options?)`

第一個參數為 `ReportTemplate` 或 `null`（若要從連接器取得時使用）。

選項共有 `fonts` / `resolveImage` / `resolveSubreportTemplate` / `workingDirectory` / `connector` / `source` / `fontIds` 這 7 個，其意義與 `ReportPreview` 的同名屬性相同。明確指定的項目一律優先於連接器。

回傳值一律固定為以下 4 個欄位，且始終都會齊備。

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `document` | RenderDocument \| null | 完成的版面配置。載入中及失敗後皆為 `null`（不會保留前一次成功的結果） |
| `fonts` | Record<string, Font> \| null | 實際用於量測的字型記錄。**請將此值傳給 `ReportPage`** |
| `loading` | boolean | 版面配置或素材取得是否正在進行中 |
| `error` | Error \| null | 失敗的原因。此 hook 不會拋出例外，而是將其放入此欄位回傳 |

### `createFontMap(fonts)` / `getTextMeasurer(font)`

這是用於組裝要傳給 `tsreport-core` 的量測器的輔助函式。通常只要使用 `fonts` 屬性，內部就會呼叫這些函式，因此不需要直接使用。`getTextMeasurer()` 對於同一個 `Font` 會回傳同一個量測器，因此排版（shaping）的快取可以共享。

## 測試

| 指令 | 內容 |
| --- | --- |
| `npm test` | 單元測試・整合測試（在 jsdom 上載入實際字型進行驗證） |
| `npm run test:live` | **以執行中的 tsreport-editor 與種子資料為前提**的實際伺服器整合測試 |

`test:live` 會在單一行程（process）中重現「瀏覽器→應用程式的端點→API 伺服器」這種與正式環境相同的三層架構，並使用實際的字型、圖片、子報表進行驗證。

## 執行環境

- React 18 以上／React DOM 18 以上（peer dependency）
- tsreport-core（peer dependency）
- 可使用 Canvas 2D 的瀏覽器
- 無執行時期相依套件
- 同時支援 ESM／CommonJS
- 所有匯出項目皆為客戶端元件（支援 Next.js App Router）

## 相關專案

- [tsreport-core](https://github.com/pontasan/tsreport-core)
- [tsreport-editor](https://github.com/pontasan/tsreport-editor)
- [tsreport-sdk](https://github.com/pontasan/tsreport-sdk)
- [tsreport-react](https://github.com/pontasan/tsreport-react)

## License

tsreport-react 可依使用者的選擇，以 [MIT License](./LICENSE-MIT) 或 [Apache License 2.0](./LICENSE-APACHE) 使用（SPDX：`MIT OR Apache-2.0`）。
