# tsreport-react

[English](./README.md) | 日本語 | [简体中文](./README.zh-CN.md) | [繁體中文](./README.zh-TW.md) | [한국어](./README.ko.md) | [Tiếng Việt](./README.vi.md) | [ไทย](./README.th.md) | [Bahasa Indonesia](./README.id.md) | [Deutsch](./README.de.md) | [Français](./README.fr.md) | [Español](./README.es.md) | [Português](./README.pt.md) | [العربية](./README.ar.md) | [עברית](./README.he.md)

**帳票をブラウザ上でプレビュー表示するためのReactコンポーネントです。表示されるのは、PDFとして印字されるものと同じレイアウトです。**

`<ReportPreview>`にテンプレートとデータを渡すと、ページが組み上がってCanvasに描画されます。プレビューと印字（PDF）は同じレイアウトエンジンを通るため、見た目が一致します。テンプレート・フォント・画像の取得は「コネクタ」に任せられるので、**最小構成ならフォントを読み込むコードすら書きません**。

## 全体像: 4つのパッケージの関係

tsreportは4つのパッケージで構成されます。tsreport-reactが受け持つのは「ブラウザでの表示」だけです。

```mermaid
flowchart LR
    subgraph browser["ブラウザ"]
        react["tsreport-react\nReportPreview コンポーネント"]
        coreB["tsreport-core\nレイアウト・描画エンジン"]
        react -->|"内部で呼び出す"| coreB
    end
    subgraph app["自分のアプリサーバー"]
        sdk["tsreport-sdk\ncreatePreviewEndpoint（素材の中継）\nTsreportClient（PDF印字の依頼）"]
    end
    subgraph rs["帳票サーバー"]
        editor["tsreport-editor\nテンプレートの作成・公開\nフォント・画像の管理 / 印字API"]
        coreS["tsreport-core\n同じエンジンでPDFを生成"]
        editor --> coreS
    end
    react -->|"素材を要求"| sdk
    sdk -->|"認証して転送"| editor
```

プレビューはブラウザ内の`tsreport-core`が描画し、印字時は帳票サーバー側が**同じ`tsreport-core`**でPDFを生成します。これが「画面とPDFの見た目が一致する」仕組みです。

| パッケージ | 役割 |
| --- | --- |
| `tsreport-editor` | 帳票サーバー。ブラウザ上のエディタでテンプレートを作成・公開し、フォント・画像を管理し、PDF印字APIを提供する |
| `tsreport-core` | レイアウト・描画エンジン。**プレビューも印字もこの同じエンジンを通る**ため、画面とPDFの見た目が一致する |
| `tsreport-react` | coreをブラウザで動かし、Canvasに描くReactコンポーネント（このパッケージ） |
| `tsreport-sdk` | ブラウザと帳票サーバーを安全につなぐ部品。アプリサーバーに置く「素材の中継エンドポイント」と、ブラウザ用の「コネクタ」を提供する |

tsreport-react自身は、通信も認証も知りません。素材の取得はコネクタとして外から注入され、レイアウトと描画はcoreに委ねます。実行時の依存パッケージはゼロです（`tsreport-core`とReactはpeer dependency）。

## インストール

```sh
npm install tsreport-react tsreport-core tsreport-sdk
```

React 18以上が必要です。すべてのコンポーネントとフックはクライアントコンポーネントとして提供されるため、Next.js App Routerでもそのまま利用できます。`tsreport-sdk`は、次の「最初の一歩」のようにサーバーから素材を取得する構成で使います（フォントもテンプレートもすべて自前で用意する場合は不要です）。

## 最初の一歩: コネクタに任せて表示する

最も簡単な使い方です。帳票サーバーで公開済みのテンプレートをアドレスで指定すると、**テンプレートもフォントも画像も、コネクタがすべて自動で取得します**。フォントを読み込むコードは書きません。

準備は1つだけ。アプリサーバーに素材の中継エンドポイントを置きます（ブラウザに認証情報を置かないための構成です。数行で済みます——作り方は`tsreport-sdk`のREADMEを参照）。

ブラウザ側は次のとおりです。

```tsx
import { useMemo } from 'react'
import { ReportPreview } from 'tsreport-react'
import { createEndpointConnector } from 'tsreport-sdk'
import type { ReportTemplate } from 'tsreport-core'

function InvoicePreview() {
  // アプリサーバーに置いた中継エンドポイントを指すコネクタ
  const connector = useMemo(() => createEndpointConnector<ReportTemplate>({
    endpoint: '/api/report-preview',
    fetchInit: { credentials: 'include' }, // アプリのセッションCookieを送る
  }), [])

  // 表示する公開テンプレートのアドレス
  const source = useMemo(() => ({
    workspace: 'ワークスペースキー',
    path: 'reports/invoice.report',
    tag: 'v1',
  }), [])

  // 帳票に流し込むデータ
  const dataSource = useMemo(() => ({
    rows: [{ item: '部品A', amount: 12000 }],
  }), [])

  return (
    <ReportPreview
      connector={connector}
      source={source}
      dataSource={dataSource}
      workingDirectory=""
      loadingFallback={<p>読み込み中…</p>}
    />
  )
}
```

これだけで、テンプレートが必要とするフォントの一覧をサーバーが答え、コネクタがそれを取得し、レイアウトされたページが表示されます。

- `workingDirectory=""`は、テンプレート内の相対パス（画像など）の基準をワークスペースのルートに固定する指定です。ブラウザには「カレントディレクトリ」の概念がないため、明示しておくのが安全です
- 各値を`useMemo`で包んでいる理由は、次で説明します

## 必ず知っておくべき約束: 渡す値はメモ化する

`ReportPreview`と`useReportDocument`は、受け取った値を**参照の同一性**で比較して再レイアウトの要否を判断します。これは仕様として意図されたものです。

```tsx
// 悪い例 — 毎回のレンダーでオブジェクトが作り直され、そのたびに全ページを再レイアウトする
<ReportPreview dataSource={{ rows: myRows }} fonts={{ jp: font }} />

// 良い例 — 中身が変わったときだけ再レイアウトされる
const dataSource = useMemo(() => ({ rows: myRows }), [myRows])
const fonts = useMemo(() => ({ jp: font }), [font])
<ReportPreview dataSource={dataSource} fonts={fonts} />
```

対象は`template`・`dataSource`・`fonts`・`source`・`fontIds`・`connector`・`resolveImage`・`resolveSubreportTemplate`です。特に`connector`は、毎回作り直すとフォントのキャッシュ（コネクタ単位で保持されます）が効かず、フォントを取得し直すことになります。

## 目的別の使い方

### 手元のテンプレートを表示し、フォントだけサーバーから取りたい — `template` + `fontIds`

エディタのように、編集中のテンプレートをその場で表示する構成です。テンプレートを直接渡した場合、コネクタの`fetchTemplate()`は呼ばれず、フォントの取得にだけ使われます（`connector`は「最初の一歩」で作ったものと同じです）。

```tsx
<ReportPreview
  template={editingTemplate}
  fontIds={useMemo(() => ['NotoSansJP'], [])}
  connector={connector}
  dataSource={dataSource}
/>
```

### フォントも自分で読み込みたい — `fonts`

サーバーを介さず、テンプレートもフォントも自前で用意する構成です。フォントは`fetch`などで取得したバイト列を`Font.load()`へ渡して読み込み、`fonts`プロパティにIDと対応づけて渡します。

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
    rows: [{ item: '部品A', amount: 12000 }],
  }), [])

  if (fonts === null) return <p>フォントを読み込み中…</p>

  return (
    <ReportPreview
      template={template}
      dataSource={dataSource}
      fonts={fonts}
      loadingFallback={<p>レイアウト中…</p>}
    />
  )
}
```

キー（この例では`jp`）は、テンプレートのスタイルの`fontFamily`と対応させます。

まとめると、フォントの供給方法は3通りです。このパッケージ自身はフォントを同梱せず、自動取得もしません。

| 方法 | 使う場面 |
| --- | --- |
| `connector`＋`source` | 公開済みテンプレートを表示する場合。サーバーが返すフォントID一覧に従って自動で読み込まれる（最初の一歩の構成） |
| `connector`＋`fontIds` | テンプレートは手元にあり、フォントだけサーバーから取る場合 |
| `fonts`に`Font`を直接渡す | フォントを自前で読み込んでいる場合 |

なお、**必要なフォントをテンプレートから自分で推測してはいけません。** どのフォントを使うかはサーバーが印字時と同じロジックで算出した`fontIds`が正解であり、これに従うことがプレビューと印字の一致条件です。

### エラーやローディングを自分で制御したい — `useReportDocument()`

コンポーネントに任せず、状態を自分で扱いたい場合に使います。`ReportPreview`はこのフックの薄いラッパーです。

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
      <p>{document.pages.length}ページ</p>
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

このフックには再試行のためのメソッドはありません。もう一度レイアウトさせたい場合は、依存として渡している値（`template`・`dataSource`・`connector`など）の**参照を作り直します**。

**戻り値の`fonts`を`ReportPage`へ渡している点が重要です。** これは「実際に計測へ使われたフォント」の記録で、コネクタ経由で読み込まれたものやサブレポートが持ち込んだものも含みます。これを渡さないと、文字幅の計算と実際に描く字形がずれます（`ReportPreview`は内部で自動的にこれを行っています）。

### 1ページだけ描画したい — `<ReportPage>`

ページ送りを自分で実装する場合や、サムネイルを作る場合に使います。

```tsx
<ReportPage page={document.pages[currentPage]} fonts={fonts} images={document.images} scale={0.4} />
```

### 巨大なページを滑らかに表示したい — `tileSize`

ページを小さなタイルに分割し、画面に入ったタイルから順に描画します。1枚のCanvasで描くと固まってしまうような、非常に大きいページや透過の多いページで有効です。

```tsx
<ReportPage page={page} fonts={fonts} images={images} tileSize={512} />
```

タイルは画面に入るまで描画されず、描画は1枚ずつ間隔を空けて実行されるため、スクロールや入力の応答性が保たれます。

**`tileSize`は`<ReportPage>`専用です。** `<ReportPreview>`には転送されないため、タイル描画を使う場合は`useReportDocument()`と`<ReportPage>`を組み合わせてください。

### 拡大・縮小したい — `scale`

```tsx
<ReportPreview template={template} dataSource={dataSource} fonts={fonts} scale={1.5} />
```

`scale`は表示倍率です。高解像度ディスプレイでの鮮明さは`devicePixelRatio`が別途面倒を見ます（既定で`window.devicePixelRatio`が使われるため、通常は指定不要です）。

## `PreviewConnector`を自分で実装する

`tsreport-sdk`を使わず、独自の取得経路を用意する場合は、次の4つのメソッドを持つオブジェクトを渡します。**このパッケージは、これらがどうやってデータを取ってくるかに一切関与しません。**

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
    if (res.status === 404) return null // 見つからないときはnull
    return new Uint8Array(await res.arrayBuffer())
  },

  async resolveImage(ref) {
    // refはテンプレートに書かれた参照文字列そのもの。独自の解釈規則を足さないこと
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

| メソッド | 呼ばれる条件 | 戻り値 |
| --- | --- | --- |
| `fetchTemplate(source)` | `template`を渡さず`source`を指定したとき。`template`を直接渡した場合は**呼ばれない** | `{ template, fontIds }` |
| `fetchFont(fontId)` | まだ試していないフォントIDが現れたとき（テンプレート由来・サブレポート由来の両方） | フォントのバイト列。**未知のIDなら`null`** |
| `resolveImage(ref)` | `resolveImage`オプションを指定しておらず、画像がキャッシュにないとき | バイト列／data URI／URL文字列。**見つからなければ`null`** |
| `fetchSubreportTemplate(ref, context)` | `resolveSubreportTemplate`オプションを指定しておらず、サブレポートがキャッシュにないとき | `{ template, fontIds }`。**未知の参照なら`null`** |

実装するうえでの約束です。

- **`null`は「見つからなかった」を意味します。** 例外ではありません。画像が`null`のときの見え方（アイコン表示・空白・エラー）は、テンプレート側の`onError`指定が決めます
- **エラーは例外（reject）として返してください。** 握りつぶすとプレビューが黙って壊れます。rejectされた例外はそのまま`error`として利用側に届きます
- **`ref`は加工しないでください。** テンプレートに書かれた文字列がそのまま渡ります。パスの解釈規則をコネクタ側で足すと、印字結果とずれます
- 認証はアプリの責任です。コネクタ自身が資格情報を持つ設計にはしないでください（cookieを送るなら`credentials: 'include'`のように、ブラウザの仕組みに任せます）

同じフォントIDは、**同じコネクタインスタンスであれば二度と取得・解析されません**（コンポーネントをまたいでもキャッシュされます）。コネクタを毎レンダー作り直すとこの効果が失われるので、必ずメモ化してください。

## 非同期の素材とレイアウトがどう噛み合うか

`tsreport-core`のレイアウトは同期的に動きますが、ブラウザでの素材取得は非同期です。この溝は次のように埋められています。

1. レイアウトを実行する。まだ手元にない画像やサブレポートに出会うと、その場では「無い」として扱いつつ、取得だけを開始する
2. 取得が終わるのを待つ
3. 新しく手に入った素材（とサブレポートが持ち込んだフォント）を加えて、**もう一度レイアウトする**
4. 新たに取得すべきものが無くなるまで繰り返す

この収束の過程があるため、画像は実寸が分かった状態で配置され、`retainShape`のような縦横比を保つ指定も正しく計算されます。利用側がこの動作を意識する必要はありませんが、**最初の1回で完成しない**ことは知っておくと、挙動を理解しやすくなります。

## APIリファレンス

### `<ReportPreview>`

必須は`dataSource`のみです。テンプレートは`template`か`connector`＋`source`のいずれかで与えます（どちらも無い場合はエラーになります）。

| プロパティ | 型 | 必須 | 説明 |
| --- | --- | --- | --- |
| `dataSource` | DataSource | ✓ | 帳票に流し込むデータ（`{ rows, parameters?, resources? }`） |
| `template` | ReportTemplate |  | テンプレート定義。省略時は`connector`＋`source`で取得する |
| `connector` | PreviewConnector |  | 素材の取得経路。`source`と併用するとテンプレート自体も取得する |
| `source` | PreviewTemplateSource |  | 公開テンプレートのアドレス（`{ workspace, path, tag }`）。`connector`が必要 |
| `fontIds` | string[] |  | `template`を直接渡す場合に、コネクタ経由で読み込むフォントIDの一覧 |
| `fonts` | Record<string, Font> |  | フォントID→`Font`。文字幅の計測と描画の両方に使われる |
| `resolveImage` | `(ref: string) => Promise<Uint8Array \| string \| null>` |  | 画像を解決する関数。指定するとコネクタの`resolveImage`より優先される |
| `resolveSubreportTemplate` | SubreportTemplateResolver |  | サブレポートを解決する関数（同期）。指定するとコネクタより優先される |
| `workingDirectory` | string |  | 相対参照の基準ディレクトリ。ブラウザでは`""`（ルート）の明示指定を推奨 |
| `scale` | number |  | 表示倍率。既定: 1 |
| `devicePixelRatio` | number |  | 端末の画素密度の上書き。既定: `window.devicePixelRatio` |
| `pageGap` | number |  | ページ間の縦の間隔（CSSピクセル）。既定: 16 |
| `pageBackground` | string \| null |  | ページの背景色。`null`で背景を塗らない。既定: `#FFFFFF` |
| `loadingFallback` | ReactNode |  | レイアウト中に表示する内容。省略すると何も表示されない |
| `className` / `style` | string / CSSProperties |  | 外側のコンテナに適用する。`style`は既定のスタイルを上書きできる |
| `pageClassName` / `pageStyle` | string / CSSProperties |  | 各ページのCanvasに適用する |

コールバックのプロパティ（`onLoad`・`onError`など）はありません。失敗時はレンダー中に例外が投げられます。エラーを自分で扱いたい場合は`useReportDocument()`を使ってください。

### `<ReportPage>`

| プロパティ | 型 | 必須 | 説明 |
| --- | --- | --- | --- |
| `page` | RenderPage | ✓ | `RenderDocument.pages`の1要素 |
| `fonts` | Record<string, Font> |  | 指定すると字形を描画する。`useReportDocument()`が返した`fonts`を渡す |
| `images` | Record<string, string \| Uint8Array> |  | `RenderDocument.images`をそのまま渡す |
| `scale` | number |  | 表示倍率。既定: 1 |
| `devicePixelRatio` | number |  | 端末の画素密度の上書き。既定: `window.devicePixelRatio` |
| `background` | string \| null |  | 背景色。`null`で塗らない。既定: `#FFFFFF` |
| `tileSize` | number |  | 指定するとページをこの大きさ（CSSピクセル）のタイルに分割し、画面に入った順に描画する |
| `className` / `style` | string / CSSProperties |  | Canvas要素（タイル使用時はラッパー）に適用する |

Canvasの画素数は`ページ幅 × scale × devicePixelRatio`、CSS上の大きさは`ページ幅 × scale`になります。

### `useReportDocument(template, dataSource, options?)`

第1引数は`ReportTemplate`または`null`（コネクタから取得する場合）です。

オプションは`fonts` / `resolveImage` / `resolveSubreportTemplate` / `workingDirectory` / `connector` / `source` / `fontIds`の7つで、意味は`ReportPreview`の同名プロパティと同じです。明示した項目は常にコネクタより優先されます。

戻り値は次の4つで、常にすべて揃っています。

| フィールド | 型 | 説明 |
| --- | --- | --- |
| `document` | RenderDocument \| null | 完成したレイアウト。読み込み中と失敗後は`null`（前回の成功結果は保持されない） |
| `fonts` | Record<string, Font> \| null | 実際に計測へ使われたフォントの記録。**これを`ReportPage`に渡す** |
| `loading` | boolean | レイアウトまたは素材取得が進行中かどうか |
| `error` | Error \| null | 失敗した理由。フックは例外を投げず、ここに入れて返す |

### `createFontMap(fonts)` / `getTextMeasurer(font)`

`tsreport-core`に渡す計測器を組み立てる補助関数です。通常は`fonts`プロパティを使えば内部で呼ばれるため、直接使う必要はありません。`getTextMeasurer()`は同じ`Font`に対して同じ計測器を返すため、シェーピングのキャッシュが共有されます。

## テスト

| コマンド | 内容 |
| --- | --- |
| `npm test` | 単体・結合テスト（jsdom上で実フォントを読み込んで検証） |
| `npm run test:live` | **稼働中のtsreport-editorとシードデータを前提**とした実サーバー連携テスト |

`test:live`は、ブラウザ→アプリのエンドポイント→APIサーバーという本番同様の3層構成を1プロセスで再現し、実際のフォント・画像・サブレポートを使って検証します。

## 実行環境

- React 18以上 / React DOM 18以上（peer dependency）
- tsreport-core（peer dependency）
- Canvas 2Dが利用できるブラウザ
- 実行時依存パッケージなし
- ESM / CommonJS 両対応
- すべてのエクスポートがクライアントコンポーネント（Next.js App Router対応）

## 関連プロジェクト

- [tsreport-core](https://github.com/pontasan/tsreport-core)
- [tsreport-editor](https://github.com/pontasan/tsreport-editor)
- [tsreport-sdk](https://github.com/pontasan/tsreport-sdk)
- [tsreport-react](https://github.com/pontasan/tsreport-react)

## License

tsreport-reactは、利用者の選択により[MIT License](./LICENSE-MIT)または[Apache License 2.0](./LICENSE-APACHE)で利用できます（SPDX: `MIT OR Apache-2.0`）。
