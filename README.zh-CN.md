# tsreport-react

[English](./README.md) | [日本語](./README.ja.md) | 简体中文 | [繁體中文](./README.zh-TW.md) | [한국어](./README.ko.md) | [Tiếng Việt](./README.vi.md) | [ไทย](./README.th.md) | [Bahasa Indonesia](./README.id.md) | [Deutsch](./README.de.md) | [Français](./README.fr.md) | [Español](./README.es.md) | [Português](./README.pt.md) | [العربية](./README.ar.md) | [עברית](./README.he.md)

**这是一个用于在浏览器中预览报表的 React 组件。显示的内容与打印为 PDF 时的布局完全一致。**

将模板和数据传递给 `<ReportPreview>` 后，页面会被组装并绘制到 Canvas 上。预览和打印（PDF）经过同一个布局引擎，因此外观是一致的。模板、字体、图片的获取都交给"连接器（connector）"负责，所以**在最小配置下，你甚至不需要编写加载字体的代码**。

## 全貌：4 个软件包之间的关系

tsreport 由 4 个软件包组成。tsreport-react 只负责"在浏览器中显示"。

```mermaid
flowchart LR
    subgraph browser["浏览器"]
        react["tsreport-react\nReportPreview 组件"]
        coreB["tsreport-core\n布局・绘制引擎"]
        react -->|"内部调用"| coreB
    end
    subgraph app["自己的应用服务器"]
        sdk["tsreport-sdk\ncreatePreviewEndpoint（素材中继）\nTsreportClient（PDF打印请求）"]
    end
    subgraph rs["报表服务器"]
        editor["tsreport-editor\n模板的创建・发布\n字体・图片管理 / 打印API"]
        coreS["tsreport-core\n用同一个引擎生成PDF"]
        editor --> coreS
    end
    react -->|"请求素材"| sdk
    sdk -->|"认证后转发"| editor
```

预览由浏览器内的 `tsreport-core` 绘制，打印时则由报表服务器一侧用**同一个 `tsreport-core`** 生成 PDF。这就是"屏幕显示与 PDF 外观一致"的机制所在。

| 软件包 | 作用 |
| --- | --- |
| `tsreport-editor` | 报表服务器。在浏览器上的编辑器中创建、发布模板，管理字体、图片，并提供 PDF 打印 API |
| `tsreport-core` | 布局・绘制引擎。**预览和打印都经过同一个引擎**，因此屏幕显示与 PDF 外观一致 |
| `tsreport-react` | 在浏览器中运行 core、并绘制到 Canvas 的 React 组件（即本软件包） |
| `tsreport-sdk` | 安全连接浏览器与报表服务器的组件。提供放置在应用服务器上的"素材中继端点"，以及供浏览器使用的"连接器" |

tsreport-react 本身不了解通信和认证。素材的获取通过外部注入的连接器完成，布局与绘制则委托给 core。运行时依赖包数量为零（`tsreport-core` 与 React 是 peer dependency）。

## 安装

```sh
npm install tsreport-react tsreport-core tsreport-sdk
```

需要 React 18 以上版本。所有组件和 Hook 都以客户端组件的形式提供，因此在 Next.js App Router 中也可以直接使用。`tsreport-sdk` 用于像下面"第一步"中那样从服务器获取素材的配置（如果字体和模板全部自行准备，则不需要）。

## 第一步：交给连接器来显示

这是最简单的用法。只要通过地址指定报表服务器上已发布的模板，**模板、字体、图片都会由连接器自动全部获取**。你不需要编写加载字体的代码。

只需一个准备步骤：在应用服务器上放置素材中继端点（这是为了不在浏览器中放置认证信息的配置。只需几行代码——具体做法请参考 `tsreport-sdk` 的 README）。

浏览器一侧的代码如下。

```tsx
import { useMemo } from 'react'
import { ReportPreview } from 'tsreport-react'
import { createEndpointConnector } from 'tsreport-sdk'
import type { ReportTemplate } from 'tsreport-core'

function InvoicePreview() {
  // 指向放置在应用服务器上的中继端点的连接器
  const connector = useMemo(() => createEndpointConnector<ReportTemplate>({
    endpoint: '/api/report-preview',
    fetchInit: { credentials: 'include' }, // 发送应用的会话Cookie
  }), [])

  // 要显示的已发布模板的地址
  const source = useMemo(() => ({
    workspace: '工作区键',
    path: 'reports/invoice.report',
    tag: 'v1',
  }), [])

  // 要填入报表的数据
  const dataSource = useMemo(() => ({
    rows: [{ item: '部件A', amount: 12000 }],
  }), [])

  return (
    <ReportPreview
      connector={connector}
      source={source}
      dataSource={dataSource}
      workingDirectory=""
      loadingFallback={<p>加载中…</p>}
    />
  )
}
```

仅此而已，服务器就会返回模板所需的字体列表，连接器会去获取它们，然后布局完成的页面就会显示出来。

- `workingDirectory=""` 用于将模板中相对路径（例如图片）的基准固定为工作区的根目录。浏览器中没有"当前目录"的概念，因此明确指定会更安全
- 各个值都用 `useMemo` 包裹起来的原因，将在下面说明

## 必须了解的约定：传递的值需要进行 memo 化

`ReportPreview` 和 `useReportDocument` 会通过**引用的同一性**来比较接收到的值，以判断是否需要重新布局。这是设计上有意为之的规范。

```tsx
// 坏例子 — 每次渲染都会重新创建对象，每次都会对所有页面重新布局
<ReportPreview dataSource={{ rows: myRows }} fonts={{ jp: font }} />

// 好例子 — 只有内容发生变化时才重新布局
const dataSource = useMemo(() => ({ rows: myRows }), [myRows])
const fonts = useMemo(() => ({ jp: font }), [font])
<ReportPreview dataSource={dataSource} fonts={fonts} />
```

需要注意的是 `template`・`dataSource`・`fonts`・`source`・`fontIds`・`connector`・`resolveImage`・`resolveSubreportTemplate`。尤其是 `connector`，如果每次都重新创建，字体缓存（按连接器单位保存）就无法生效，将不得不重新获取字体。

## 按目的划分的使用方法

### 想显示本地的模板，只想从服务器获取字体 — `template` + `fontIds`

这是像编辑器那样，即时显示正在编辑中的模板的配置。如果直接传入模板，连接器的 `fetchTemplate()` 就不会被调用，只会用于获取字体（`connector` 与"第一步"中创建的相同）。

```tsx
<ReportPreview
  template={editingTemplate}
  fontIds={useMemo(() => ['NotoSansJP'], [])}
  connector={connector}
  dataSource={dataSource}
/>
```

### 也想自己加载字体 — `fonts`

不经过服务器，模板和字体都自行准备的配置。字体通过 `fetch` 等方式获取字节数组后，传给 `Font.load()` 进行加载，然后通过 `fonts` 属性与 ID 对应传入。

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
    rows: [{ item: '部件A', amount: 12000 }],
  }), [])

  if (fonts === null) return <p>正在加载字体…</p>

  return (
    <ReportPreview
      template={template}
      dataSource={dataSource}
      fonts={fonts}
      loadingFallback={<p>正在布局…</p>}
    />
  )
}
```

键名（本例中为 `jp`）需要与模板样式中的 `fontFamily` 相对应。

总结一下，字体的提供方式共有 3 种。本软件包自身不内置字体，也不会自动获取字体。

| 方式 | 使用场景 |
| --- | --- |
| `connector`＋`source` | 显示已发布的模板时。会按照服务器返回的字体ID列表自动加载（第一步中的配置） |
| `connector`＋`fontIds` | 模板在本地，只想从服务器获取字体时 |
| 将 `Font` 直接传给 `fonts` | 自行加载字体时 |

需要注意，**不要从模板中自行推测所需的字体。** 使用哪种字体，是由服务器采用与打印时相同的逻辑计算出的 `fontIds` 才是正确答案，遵循这一点正是预览与打印保持一致的前提条件。

### 想自己控制错误和加载状态 — `useReportDocument()`

当你不想交给组件处理、而是想自己管理状态时使用。`ReportPreview` 就是这个 Hook 的一层薄封装。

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
      <p>{document.pages.length}页</p>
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

这个 Hook 没有用于重试的方法。如果想重新进行布局，需要**重新创建**作为依赖传入的值（`template`・`dataSource`・`connector` 等）的引用。

**将返回值中的 `fonts` 传给 `ReportPage` 这一点非常重要。** 这是"实际用于测量的字体"的记录，包括通过连接器加载的字体以及子报表带入的字体。如果不传递它，文字宽度的计算就会与实际绘制的字形产生偏差（`ReportPreview` 在内部会自动完成这一操作）。

### 只想绘制一页 — `<ReportPage>`

用于自己实现翻页逻辑，或制作缩略图的场景。

```tsx
<ReportPage page={document.pages[currentPage]} fonts={fonts} images={document.images} scale={0.4} />
```

### 想流畅地显示巨大的页面 — `tileSize`

将页面分割成小块（tile），从进入屏幕的部分开始依次绘制。对于用单张 Canvas 绘制会卡顿的、非常大的页面或透明区域较多的页面，这种方式很有效。

```tsx
<ReportPage page={page} fonts={fonts} images={images} tileSize={512} />
```

图块（tile）在进入屏幕之前不会被绘制，且绘制是每次一张、间隔执行的，因此可以保持滚动和输入的响应性。

**`tileSize` 是 `<ReportPage>` 专用的。** 它不会被转发到 `<ReportPreview>`，因此若要使用分块绘制，请将 `useReportDocument()` 与 `<ReportPage>` 组合使用。

### 想放大・缩小 — `scale`

```tsx
<ReportPreview template={template} dataSource={dataSource} fonts={fonts} scale={1.5} />
```

`scale` 是显示倍率。高分辨率显示器上的清晰度由 `devicePixelRatio` 另行负责处理（默认使用 `window.devicePixelRatio`，因此通常不需要指定）。

## 自行实现 `PreviewConnector`

如果不使用 `tsreport-sdk`，而是准备独自的获取路径，则需要传入一个拥有以下 4 个方法的对象。**本软件包完全不关心这些方法是如何获取数据的。**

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
    if (res.status === 404) return null // 找不到时返回null
    return new Uint8Array(await res.arrayBuffer())
  },

  async resolveImage(ref) {
    // ref就是模板中所写的引用字符串本身。不要添加自己的解释规则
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

| 方法 | 调用条件 | 返回值 |
| --- | --- | --- |
| `fetchTemplate(source)` | 未传入 `template` 而指定了 `source` 时。如果直接传入了 `template`，则**不会被调用** | `{ template, fontIds }` |
| `fetchFont(fontId)` | 出现尚未尝试过的字体ID时（无论来自模板还是来自子报表） | 字体的字节数组。**若为未知ID则返回`null`** |
| `resolveImage(ref)` | 未指定 `resolveImage` 选项，且图片不在缓存中时 | 字节数组／data URI／URL字符串。**若找不到则返回`null`** |
| `fetchSubreportTemplate(ref, context)` | 未指定 `resolveSubreportTemplate` 选项，且子报表不在缓存中时 | `{ template, fontIds }`。**若为未知引用则返回`null`** |

实现时需要遵守以下约定。

- **`null` 意味着"未找到"。** 而不是异常。图片为 `null` 时的呈现方式（显示图标・留白・显示错误）由模板侧的 `onError` 指定决定
- **错误请以异常（reject）的形式返回。** 若被吞掉，预览会悄无声息地损坏。被reject的异常会原样作为 `error` 传递给使用方
- **请勿加工 `ref`。** 模板中所写的字符串会原样传入。如果在连接器一侧添加路径解析规则，会与打印结果产生偏差
- 认证是应用自身的责任。请不要将连接器设计成自身持有凭据（如果需要发送cookie，就像 `credentials: 'include'` 那样，交给浏览器的机制去处理）

同一个字体ID，**只要是同一个连接器实例，就绝不会被再次获取和解析**（即使跨组件也会被缓存）。如果每次渲染都重新创建连接器，这个效果就会失效，因此请务必进行 memo 化。

## 异步素材与布局是如何配合的

`tsreport-core` 的布局是同步运行的，但在浏览器中的素材获取是异步的。这个差距是通过以下方式弥合的。

1. 执行布局。遇到尚未在手边的图片或子报表时，当场将其视为"不存在"处理，同时仅启动获取操作
2. 等待获取完成
3. 加入新获取到的素材（以及子报表带入的字体），**再次进行布局**
4. 重复此过程，直到没有新的需要获取的内容为止

正因为有这个收敛过程，图片才能在得知实际尺寸后再进行布局，`retainShape` 这类保持宽高比的指定也能被正确计算。使用方不需要有意识地关注这个动作，但了解**第一次不会完成**这一点，有助于理解其行为。

## API 参考

### `<ReportPreview>`

必需的只有 `dataSource`。模板需要通过 `template` 或 `connector`＋`source` 二者之一提供（两者都没有则会报错）。

| 属性 | 类型 | 必需 | 说明 |
| --- | --- | --- | --- |
| `dataSource` | DataSource | ✓ | 注入到报表中的数据（`{ rows, parameters?, resources? }`） |
| `template` | ReportTemplate |  | 模板定义。省略时通过 `connector`＋`source` 获取 |
| `connector` | PreviewConnector |  | 素材的获取路径。与 `source` 一起使用时也会获取模板本身 |
| `source` | PreviewTemplateSource |  | 已发布模板的地址（`{ workspace, path, tag }`）。需要 `connector` |
| `fontIds` | string[] |  | 直接传入 `template` 时，通过连接器加载的字体ID列表 |
| `fonts` | Record<string, Font> |  | 字体ID→`Font`。同时用于文字宽度的测量与绘制 |
| `resolveImage` | `(ref: string) => Promise<Uint8Array \| string \| null>` |  | 解析图片的函数。指定后优先级高于连接器的 `resolveImage` |
| `resolveSubreportTemplate` | SubreportTemplateResolver |  | 解析子报表的函数（同步）。指定后优先级高于连接器 |
| `workingDirectory` | string |  | 相对引用的基准目录。在浏览器中推荐明确指定为 `""`（根目录） |
| `scale` | number |  | 显示倍率。默认：1 |
| `devicePixelRatio` | number |  | 覆盖设备的像素密度。默认：`window.devicePixelRatio` |
| `pageGap` | number |  | 页面之间的纵向间距（CSS像素）。默认：16 |
| `pageBackground` | string \| null |  | 页面的背景色。为 `null` 时不填充背景。默认：`#FFFFFF` |
| `loadingFallback` | ReactNode |  | 布局进行中时显示的内容。省略则不显示任何内容 |
| `className` / `style` | string / CSSProperties |  | 应用于外层容器。`style` 可覆盖默认样式 |
| `pageClassName` / `pageStyle` | string / CSSProperties |  | 应用于每个页面的 Canvas |

没有回调类属性（`onLoad`・`onError` 等）。失败时会在渲染过程中抛出异常。若想自行处理错误，请使用 `useReportDocument()`。

### `<ReportPage>`

| 属性 | 类型 | 必需 | 说明 |
| --- | --- | --- | --- |
| `page` | RenderPage | ✓ | `RenderDocument.pages` 的一个元素 |
| `fonts` | Record<string, Font> |  | 指定后会绘制字形。传入 `useReportDocument()` 返回的 `fonts` |
| `images` | Record<string, string \| Uint8Array> |  | 原样传入 `RenderDocument.images` |
| `scale` | number |  | 显示倍率。默认：1 |
| `devicePixelRatio` | number |  | 覆盖设备的像素密度。默认：`window.devicePixelRatio` |
| `background` | string \| null |  | 背景色。为 `null` 时不填充。默认：`#FFFFFF` |
| `tileSize` | number |  | 指定后会将页面分割为该大小（CSS像素）的图块，并按进入屏幕的顺序绘制 |
| `className` / `style` | string / CSSProperties |  | 应用于 Canvas 元素（使用图块时为包装元素） |

Canvas 的像素数为 `页面宽度 × scale × devicePixelRatio`，CSS 上的大小为 `页面宽度 × scale`。

### `useReportDocument(template, dataSource, options?)`

第一个参数为 `ReportTemplate` 或 `null`（从连接器获取时使用）。

选项共有 `fonts` / `resolveImage` / `resolveSubreportTemplate` / `workingDirectory` / `connector` / `source` / `fontIds` 这 7 个，含义与 `ReportPreview` 的同名属性相同。明确指定的项目始终优先于连接器。

返回值为以下 4 项，且始终全部齐全。

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `document` | RenderDocument \| null | 完成的布局。加载中和失败后为 `null`（不会保留上一次的成功结果） |
| `fonts` | Record<string, Font> \| null | 实际用于测量的字体记录。**请将其传给 `ReportPage`** |
| `loading` | boolean | 布局或素材获取是否正在进行中 |
| `error` | Error \| null | 失败的原因。该 Hook 不会抛出异常，而是将其放入此字段返回 |

### `createFontMap(fonts)` / `getTextMeasurer(font)`

用于组装传给 `tsreport-core` 的测量器的辅助函数。通常只要使用 `fonts` 属性，内部就会自动调用，因此不需要直接使用。`getTextMeasurer()` 对同一个 `Font` 会返回相同的测量器，因此可以共享 shaping 的缓存。

## 测试

| 命令 | 内容 |
| --- | --- |
| `npm test` | 单元・集成测试（在 jsdom 上加载真实字体进行验证） |
| `npm run test:live` | **以正在运行的 tsreport-editor 和种子数据为前提**的实际服务器联调测试 |

`test:live` 会在单个进程中重现浏览器→应用端点→API服务器这一与生产环境相同的三层架构，并使用实际的字体、图片、子报表进行验证。

## 运行环境

- React 18 以上 / React DOM 18 以上（peer dependency）
- tsreport-core（peer dependency）
- 支持 Canvas 2D 的浏览器
- 无运行时依赖包
- ESM / CommonJS 双支持
- 所有导出均为客户端组件（支持 Next.js App Router）

## 相关项目

- [tsreport-core](https://github.com/pontasan/tsreport-core)
- [tsreport-editor](https://github.com/pontasan/tsreport-editor)
- [tsreport-sdk](https://github.com/pontasan/tsreport-sdk)
- [tsreport-react](https://github.com/pontasan/tsreport-react)

## License

tsreport-react 可由使用者自行选择以 [MIT License](./LICENSE-MIT) 或 [Apache License 2.0](./LICENSE-APACHE) 使用（SPDX：`MIT OR Apache-2.0`）。
