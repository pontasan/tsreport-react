# tsreport-react

[English](./README.md) | [日本語](./README.ja.md) | [简体中文](./README.zh-CN.md) | [繁體中文](./README.zh-TW.md) | 한국어 | [Tiếng Việt](./README.vi.md) | [ไทย](./README.th.md) | [Bahasa Indonesia](./README.id.md) | [Deutsch](./README.de.md) | [Français](./README.fr.md) | [Español](./README.es.md) | [Português](./README.pt.md) | [العربية](./README.ar.md) | [עברית](./README.he.md)

**브라우저에서 장표를 미리보기 위한 React 컴포넌트입니다. 표시되는 내용은 PDF로 인쇄되는 것과 동일한 레이아웃입니다.**

`<ReportPreview>`에 템플릿과 데이터를 전달하면 페이지가 구성되어 Canvas에 렌더링됩니다. 미리보기와 인쇄(PDF)는 동일한 레이아웃 엔진을 거치기 때문에 외형이 일치합니다. 템플릿·폰트·이미지의 취득은 "커넥터"에 맡길 수 있으므로, **최소 구성이라면 폰트를 불러오는 코드조차 작성할 필요가 없습니다**.

## 전체 구조: 4개 패키지의 관계

tsreport는 4개의 패키지로 구성됩니다. tsreport-react가 담당하는 것은 "브라우저에서의 표시"뿐입니다.

```mermaid
flowchart LR
    subgraph browser["브라우저"]
        react["tsreport-react\nReportPreview 컴포넌트"]
        coreB["tsreport-core\n레이아웃·렌더링 엔진"]
        react -->|"내부에서 호출"| coreB
    end
    subgraph app["자체 애플리케이션 서버"]
        sdk["tsreport-sdk\ncreatePreviewEndpoint（소재 중계）\nTsreportClient（PDF 인쇄 요청）"]
    end
    subgraph rs["장표 서버"]
        editor["tsreport-editor\n템플릿 작성·게시\n폰트·이미지 관리 / 인쇄 API"]
        coreS["tsreport-core\n동일한 엔진으로 PDF 생성"]
        editor --> coreS
    end
    react -->|"소재 요청"| sdk
    sdk -->|"인증 후 전달"| editor
```

미리보기는 브라우저 내의 `tsreport-core`가 렌더링하고, 인쇄 시에는 장표 서버 측이 **동일한 `tsreport-core`**로 PDF를 생성합니다. 이것이 "화면과 PDF의 외형이 일치하는" 구조입니다.

| 패키지 | 역할 |
| --- | --- |
| `tsreport-editor` | 장표 서버. 브라우저상의 에디터로 템플릿을 작성·게시하고, 폰트·이미지를 관리하며, PDF 인쇄 API를 제공한다 |
| `tsreport-core` | 레이아웃·렌더링 엔진. **미리보기도 인쇄도 이 동일한 엔진을 거치기** 때문에 화면과 PDF의 외형이 일치한다 |
| `tsreport-react` | core를 브라우저에서 동작시켜 Canvas에 그리는 React 컴포넌트(이 패키지) |
| `tsreport-sdk` | 브라우저와 장표 서버를 안전하게 연결하는 부품. 애플리케이션 서버에 두는 "소재 중계 엔드포인트"와 브라우저용 "커넥터"를 제공한다 |

tsreport-react 자체는 통신도 인증도 알지 못합니다. 소재의 취득은 커넥터로서 외부에서 주입되며, 레이아웃과 렌더링은 core에 위임됩니다. 실행 시 의존 패키지는 없습니다(`tsreport-core`와 React는 peer dependency).

## 설치

```sh
npm install tsreport-react tsreport-core tsreport-sdk
```

React 18 이상이 필요합니다. 모든 컴포넌트와 훅은 클라이언트 컴포넌트로 제공되므로 Next.js App Router에서도 그대로 사용할 수 있습니다. `tsreport-sdk`는 다음 "첫걸음"과 같이 서버에서 소재를 취득하는 구성에서 사용합니다(폰트도 템플릿도 모두 직접 준비하는 경우에는 필요 없습니다).

## 첫걸음: 커넥터에 맡겨서 표시하기

가장 간단한 사용법입니다. 장표 서버에 게시된 템플릿을 주소로 지정하면, **템플릿도 폰트도 이미지도 모두 커넥터가 자동으로 취득합니다**. 폰트를 불러오는 코드는 작성하지 않습니다.

준비는 하나뿐입니다. 애플리케이션 서버에 소재 중계 엔드포인트를 둡니다(브라우저에 인증 정보를 두지 않기 위한 구성입니다. 몇 줄이면 충분합니다 — 작성 방법은 `tsreport-sdk`의 README를 참조).

브라우저 측은 다음과 같습니다.

```tsx
import { useMemo } from 'react'
import { ReportPreview } from 'tsreport-react'
import { createEndpointConnector } from 'tsreport-sdk'
import type { ReportTemplate } from 'tsreport-core'

function InvoicePreview() {
  // 앱 서버에 둔 중계 엔드포인트를 가리키는 커넥터
  const connector = useMemo(() => createEndpointConnector<ReportTemplate>({
    endpoint: '/api/report-preview',
    fetchInit: { credentials: 'include' }, // 앱의 세션 Cookie를 보낸다
  }), [])

  // 표시할 공개 템플릿의 주소
  const source = useMemo(() => ({
    workspace: '워크스페이스 키',
    path: 'reports/invoice.report',
    tag: 'v1',
  }), [])

  // 장표에 흘려 넣을 데이터
  const dataSource = useMemo(() => ({
    rows: [{ item: '부품A', amount: 12000 }],
  }), [])

  return (
    <ReportPreview
      connector={connector}
      source={source}
      dataSource={dataSource}
      workingDirectory=""
      loadingFallback={<p>불러오는 중…</p>}
    />
  )
}
```

이것만으로 템플릿이 필요로 하는 폰트 목록을 서버가 응답하고, 커넥터가 이를 취득하여, 레이아웃된 페이지가 표시됩니다.

- `workingDirectory=""`는 템플릿 내의 상대 경로(이미지 등)의 기준을 워크스페이스 루트로 고정하는 지정입니다. 브라우저에는 "현재 디렉터리"라는 개념이 없으므로 명시해 두는 것이 안전합니다
- 각 값을 `useMemo`로 감싼 이유는 다음 절에서 설명합니다

## 반드시 알아야 할 약속: 전달하는 값은 메모이제이션할 것

`ReportPreview`와 `useReportDocument`는 전달받은 값을 **참조의 동일성**으로 비교하여 재레이아웃 필요 여부를 판단합니다. 이는 의도된 사양입니다.

```tsx
// 나쁜 예 — 렌더링할 때마다 객체가 다시 만들어져, 그때마다 전체 페이지를 다시 레이아웃한다
<ReportPreview dataSource={{ rows: myRows }} fonts={{ jp: font }} />

// 좋은 예 — 내용이 바뀔 때만 다시 레이아웃된다
const dataSource = useMemo(() => ({ rows: myRows }), [myRows])
const fonts = useMemo(() => ({ jp: font }), [font])
<ReportPreview dataSource={dataSource} fonts={fonts} />
```

대상은 `template`·`dataSource`·`fonts`·`source`·`fontIds`·`connector`·`resolveImage`·`resolveSubreportTemplate`입니다. 특히 `connector`는 매번 새로 만들면 폰트 캐시(커넥터 단위로 유지됩니다)가 작동하지 않아 폰트를 다시 취득하게 됩니다.

## 목적별 사용법

### 수중의 템플릿을 표시하고, 폰트만 서버에서 가져오고 싶다 — `template` + `fontIds`

에디터처럼 편집 중인 템플릿을 그 자리에서 표시하는 구성입니다. 템플릿을 직접 전달한 경우, 커넥터의 `fetchTemplate()`은 호출되지 않으며 폰트 취득에만 사용됩니다(`connector`는 "첫걸음"에서 만든 것과 동일합니다).

```tsx
<ReportPreview
  template={editingTemplate}
  fontIds={useMemo(() => ['NotoSansJP'], [])}
  connector={connector}
  dataSource={dataSource}
/>
```

### 폰트도 직접 불러오고 싶다 — `fonts`

서버를 거치지 않고 템플릿도 폰트도 직접 준비하는 구성입니다. 폰트는 `fetch` 등으로 취득한 바이트열을 `Font.load()`에 전달해 불러오고, `fonts` 프로퍼티에 ID와 대응시켜 전달합니다.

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
    rows: [{ item: '부품A', amount: 12000 }],
  }), [])

  if (fonts === null) return <p>폰트를 불러오는 중…</p>

  return (
    <ReportPreview
      template={template}
      dataSource={dataSource}
      fonts={fonts}
      loadingFallback={<p>레이아웃 중…</p>}
    />
  )
}
```

키(이 예에서는 `jp`)는 템플릿 스타일의 `fontFamily`와 대응시킵니다.

정리하면, 폰트의 공급 방법은 3가지입니다. 이 패키지 자체는 폰트를 동봉하지 않으며, 자동 취득도 하지 않습니다.

| 방법 | 사용하는 상황 |
| --- | --- |
| `connector`＋`source` | 게시된 템플릿을 표시하는 경우. 서버가 반환하는 폰트 ID 목록에 따라 자동으로 불러온다(첫걸음의 구성) |
| `connector`＋`fontIds` | 템플릿은 수중에 있고, 폰트만 서버에서 가져오는 경우 |
| `fonts`에 `Font`를 직접 전달 | 폰트를 직접 불러온 경우 |

또한, **필요한 폰트를 템플릿으로부터 스스로 추측해서는 안 됩니다.** 어떤 폰트를 사용할지는 서버가 인쇄 시와 동일한 로직으로 산출한 `fontIds`가 정답이며, 이를 따르는 것이 미리보기와 인쇄의 일치 조건입니다.

### 에러나 로딩을 직접 제어하고 싶다 — `useReportDocument()`

컴포넌트에 맡기지 않고 상태를 직접 다루고 싶은 경우에 사용합니다. `ReportPreview`는 이 훅의 얇은 래퍼입니다.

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
      <p>{document.pages.length}페이지</p>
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

이 훅에는 재시도를 위한 메서드가 없습니다. 다시 레이아웃하고 싶은 경우에는 의존 값으로 전달한 값(`template`·`dataSource`·`connector` 등)의 **참조를 새로 만듭니다**.

**반환값의 `fonts`를 `ReportPage`에 전달하는 것이 중요합니다.** 이는 "실제로 측정에 사용된 폰트"의 기록으로, 커넥터를 통해 불러온 것이나 서브리포트가 가져온 것도 포함됩니다. 이를 전달하지 않으면 글자 너비 계산과 실제로 그려지는 글꼴 형태가 어긋납니다(`ReportPreview`는 내부에서 자동으로 이를 수행합니다).

### 페이지 하나만 렌더링하고 싶다 — `<ReportPage>`

페이지 넘기기를 직접 구현하는 경우나 썸네일을 만드는 경우에 사용합니다.

```tsx
<ReportPage page={document.pages[currentPage]} fonts={fonts} images={document.images} scale={0.4} />
```

### 거대한 페이지를 매끄럽게 표시하고 싶다 — `tileSize`

페이지를 작은 타일로 분할하여 화면에 들어온 타일부터 순서대로 렌더링합니다. Canvas 한 장으로 그리면 멈춰버릴 만큼 매우 큰 페이지나 투명도가 많은 페이지에서 효과적입니다.

```tsx
<ReportPage page={page} fonts={fonts} images={images} tileSize={512} />
```

타일은 화면에 들어올 때까지 렌더링되지 않으며, 렌더링은 한 장씩 간격을 두고 실행되므로 스크롤이나 입력의 응답성이 유지됩니다.

**`tileSize`는 `<ReportPage>` 전용입니다.** `<ReportPreview>`에는 전달되지 않으므로, 타일 렌더링을 사용하는 경우 `useReportDocument()`와 `<ReportPage>`를 조합해서 사용하세요.

### 확대·축소하고 싶다 — `scale`

```tsx
<ReportPreview template={template} dataSource={dataSource} fonts={fonts} scale={1.5} />
```

`scale`은 표시 배율입니다. 고해상도 디스플레이에서의 선명도는 `devicePixelRatio`가 별도로 처리합니다(기본값으로 `window.devicePixelRatio`가 사용되므로 보통은 지정할 필요가 없습니다).

## `PreviewConnector`를 직접 구현하기

`tsreport-sdk`를 사용하지 않고 독자적인 취득 경로를 준비하는 경우, 다음 4가지 메서드를 가진 객체를 전달합니다. **이 패키지는 이들이 어떻게 데이터를 가져오는지에 전혀 관여하지 않습니다.**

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
    if (res.status === 404) return null // 찾을 수 없을 때는 null
    return new Uint8Array(await res.arrayBuffer())
  },

  async resolveImage(ref) {
    // ref는 템플릿에 적힌 참조 문자열 그 자체. 독자적인 해석 규칙을 추가하지 말 것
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

| 메서드 | 호출되는 조건 | 반환값 |
| --- | --- | --- |
| `fetchTemplate(source)` | `template`을 전달하지 않고 `source`를 지정했을 때. `template`을 직접 전달한 경우에는 **호출되지 않음** | `{ template, fontIds }` |
| `fetchFont(fontId)` | 아직 시도하지 않은 폰트 ID가 나타났을 때(템플릿 유래·서브리포트 유래 모두) | 폰트의 바이트열. **미지의 ID라면 `null`** |
| `resolveImage(ref)` | `resolveImage` 옵션을 지정하지 않았고, 이미지가 캐시에 없을 때 | 바이트열／data URI／URL 문자열. **찾지 못하면 `null`** |
| `fetchSubreportTemplate(ref, context)` | `resolveSubreportTemplate` 옵션을 지정하지 않았고, 서브리포트가 캐시에 없을 때 | `{ template, fontIds }`. **미지의 참조라면 `null`** |

구현 시의 약속입니다.

- **`null`은 "찾을 수 없었음"을 의미합니다.** 예외가 아닙니다. 이미지가 `null`일 때의 표시 방식(아이콘 표시·공백·에러)은 템플릿 측의 `onError` 지정이 결정합니다
- **에러는 예외(reject)로 반환하세요.** 삼켜버리면 미리보기가 조용히 망가집니다. reject된 예외는 그대로 `error`로서 이용 측에 전달됩니다
- **`ref`는 가공하지 마세요.** 템플릿에 기재된 문자열이 그대로 전달됩니다. 경로 해석 규칙을 커넥터 쪽에서 추가하면 인쇄 결과와 어긋납니다
- 인증은 애플리케이션의 책임입니다. 커넥터 자체가 자격 증명을 가지는 설계로 하지 마세요(쿠키를 보낸다면 `credentials: 'include'`처럼 브라우저의 구조에 맡깁니다)

동일한 폰트 ID는 **동일한 커넥터 인스턴스라면 두 번 다시 취득·해석되지 않습니다**(컴포넌트를 넘나들어도 캐시됩니다). 커넥터를 매 렌더링마다 새로 만들면 이 효과가 사라지므로 반드시 메모이제이션하세요.

## 비동기 소재와 레이아웃이 어떻게 맞물리는가

`tsreport-core`의 레이아웃은 동기적으로 동작하지만, 브라우저에서의 소재 취득은 비동기입니다. 이 간극은 다음과 같이 메워집니다.

1. 레이아웃을 실행한다. 아직 수중에 없는 이미지나 서브리포트를 만나면 그 자리에서는 "없음"으로 취급하면서도 취득만은 시작한다
2. 취득이 끝나기를 기다린다
3. 새로 손에 넣은 소재(및 서브리포트가 가져온 폰트)를 추가하여 **다시 한번 레이아웃한다**
4. 새롭게 취득해야 할 것이 없어질 때까지 반복한다

이 수렴 과정이 있기 때문에 이미지는 실제 크기를 안 상태로 배치되고, `retainShape`와 같이 종횡비를 유지하는 지정도 올바르게 계산됩니다. 이용하는 쪽에서 이 동작을 의식할 필요는 없지만, **처음 한 번에 완성되지 않는다**는 것을 알아두면 동작을 이해하기 쉬워집니다.

## API 레퍼런스

### `<ReportPreview>`

필수는 `dataSource`뿐입니다. 템플릿은 `template` 또는 `connector`＋`source` 중 하나로 지정합니다(둘 다 없는 경우에는 에러가 됩니다).

| 프로퍼티 | 타입 | 필수 | 설명 |
| --- | --- | --- | --- |
| `dataSource` | DataSource | ✓ | 장표에 흘려 넣을 데이터(`{ rows, parameters?, resources? }`) |
| `template` | ReportTemplate |  | 템플릿 정의. 생략 시 `connector`＋`source`로 취득한다 |
| `connector` | PreviewConnector |  | 소재의 취득 경로. `source`와 병용하면 템플릿 자체도 취득한다 |
| `source` | PreviewTemplateSource |  | 게시된 템플릿의 주소(`{ workspace, path, tag }`). `connector`가 필요 |
| `fontIds` | string[] |  | `template`을 직접 전달하는 경우, 커넥터를 통해 불러올 폰트 ID 목록 |
| `fonts` | Record<string, Font> |  | 폰트 ID→`Font`. 글자 너비 측정과 렌더링 양쪽에 사용된다 |
| `resolveImage` | `(ref: string) => Promise<Uint8Array \| string \| null>` |  | 이미지를 해석하는 함수. 지정하면 커넥터의 `resolveImage`보다 우선된다 |
| `resolveSubreportTemplate` | SubreportTemplateResolver |  | 서브리포트를 해석하는 함수(동기). 지정하면 커넥터보다 우선된다 |
| `workingDirectory` | string |  | 상대 참조의 기준 디렉터리. 브라우저에서는 `""`(루트)의 명시적 지정을 권장 |
| `scale` | number |  | 표시 배율. 기본값: 1 |
| `devicePixelRatio` | number |  | 단말의 화소 밀도 오버라이드. 기본값: `window.devicePixelRatio` |
| `pageGap` | number |  | 페이지 사이의 세로 간격(CSS 픽셀). 기본값: 16 |
| `pageBackground` | string \| null |  | 페이지의 배경색. `null`로 배경을 칠하지 않음. 기본값: `#FFFFFF` |
| `loadingFallback` | ReactNode |  | 레이아웃 중에 표시할 내용. 생략하면 아무것도 표시되지 않는다 |
| `className` / `style` | string / CSSProperties |  | 바깥쪽 컨테이너에 적용한다. `style`은 기본 스타일을 덮어쓸 수 있다 |
| `pageClassName` / `pageStyle` | string / CSSProperties |  | 각 페이지의 Canvas에 적용한다 |

콜백 프로퍼티(`onLoad`·`onError` 등)는 없습니다. 실패 시에는 렌더링 중에 예외가 던져집니다. 에러를 직접 다루고 싶은 경우에는 `useReportDocument()`를 사용하세요.

### `<ReportPage>`

| 프로퍼티 | 타입 | 필수 | 설명 |
| --- | --- | --- | --- |
| `page` | RenderPage | ✓ | `RenderDocument.pages`의 요소 하나 |
| `fonts` | Record<string, Font> |  | 지정하면 글꼴 형태를 렌더링한다. `useReportDocument()`가 반환한 `fonts`를 전달한다 |
| `images` | Record<string, string \| Uint8Array> |  | `RenderDocument.images`를 그대로 전달한다 |
| `scale` | number |  | 표시 배율. 기본값: 1 |
| `devicePixelRatio` | number |  | 단말의 화소 밀도 오버라이드. 기본값: `window.devicePixelRatio` |
| `background` | string \| null |  | 배경색. `null`로 칠하지 않음. 기본값: `#FFFFFF` |
| `tileSize` | number |  | 지정하면 페이지를 이 크기(CSS 픽셀)의 타일로 분할하여 화면에 들어온 순서대로 렌더링한다 |
| `className` / `style` | string / CSSProperties |  | Canvas 요소(타일 사용 시에는 래퍼)에 적용한다 |

Canvas의 화소 수는 `페이지 너비 × scale × devicePixelRatio`, CSS상의 크기는 `페이지 너비 × scale`이 됩니다.

### `useReportDocument(template, dataSource, options?)`

첫 번째 인수는 `ReportTemplate` 또는 `null`(커넥터에서 취득하는 경우)입니다.

옵션은 `fonts` / `resolveImage` / `resolveSubreportTemplate` / `workingDirectory` / `connector` / `source` / `fontIds`의 7가지로, 의미는 `ReportPreview`의 동명 프로퍼티와 같습니다. 명시한 항목은 항상 커넥터보다 우선됩니다.

반환값은 다음 4가지로, 항상 모두 갖추어져 있습니다.

| 필드 | 타입 | 설명 |
| --- | --- | --- |
| `document` | RenderDocument \| null | 완성된 레이아웃. 로딩 중과 실패 후에는 `null`(이전 성공 결과는 유지되지 않는다) |
| `fonts` | Record<string, Font> \| null | 실제로 측정에 사용된 폰트의 기록. **이것을 `ReportPage`에 전달한다** |
| `loading` | boolean | 레이아웃 또는 소재 취득이 진행 중인지 여부 |
| `error` | Error \| null | 실패한 이유. 훅은 예외를 던지지 않고 여기에 담아 반환한다 |

### `createFontMap(fonts)` / `getTextMeasurer(font)`

`tsreport-core`에 전달할 측정기를 조립하는 보조 함수입니다. 보통은 `fonts` 프로퍼티를 사용하면 내부에서 호출되므로 직접 사용할 필요는 없습니다. `getTextMeasurer()`는 동일한 `Font`에 대해 동일한 측정기를 반환하므로 셰이핑 캐시가 공유됩니다.

## 테스트

| 명령 | 내용 |
| --- | --- |
| `npm test` | 단위·통합 테스트(jsdom에서 실제 폰트를 불러와 검증) |
| `npm run test:live` | **가동 중인 tsreport-editor와 시드 데이터를 전제**로 한 실제 서버 연동 테스트 |

`test:live`는 브라우저→앱의 엔드포인트→API 서버라는 실제 운영과 동일한 3계층 구성을 하나의 프로세스에서 재현하여, 실제 폰트·이미지·서브리포트를 사용해 검증합니다.

## 실행 환경

- React 18 이상 / React DOM 18 이상(peer dependency)
- tsreport-core(peer dependency)
- Canvas 2D를 사용할 수 있는 브라우저
- 실행 시 의존 패키지 없음
- ESM / CommonJS 양쪽 지원
- 모든 export가 클라이언트 컴포넌트(Next.js App Router 대응)

## 관련 프로젝트

- [tsreport-core](https://github.com/pontasan/tsreport-core)
- [tsreport-editor](https://github.com/pontasan/tsreport-editor)
- [tsreport-sdk](https://github.com/pontasan/tsreport-sdk)
- [tsreport-react](https://github.com/pontasan/tsreport-react)

## License

tsreport-react는 이용자의 선택에 따라 [MIT License](./LICENSE-MIT) 또는 [Apache License 2.0](./LICENSE-APACHE)으로 이용할 수 있습니다(SPDX: `MIT OR Apache-2.0`).
