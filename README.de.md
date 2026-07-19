# tsreport-react

[English](./README.md) | [日本語](./README.ja.md) | [简体中文](./README.zh-CN.md) | [繁體中文](./README.zh-TW.md) | [한국어](./README.ko.md) | [Tiếng Việt](./README.vi.md) | [ไทย](./README.th.md) | [Bahasa Indonesia](./README.id.md) | Deutsch | [Français](./README.fr.md) | [Español](./README.es.md) | [Português](./README.pt.md) | [العربية](./README.ar.md) | [עברית](./README.he.md)

**Eine React-Komponente zur Vorschauanzeige von Reports im Browser. Angezeigt wird exakt dasselbe Layout, das auch als PDF gedruckt wird.**

Übergibt man `<ReportPreview>` eine Vorlage (Template) und Daten, werden die Seiten zusammengesetzt und auf ein Canvas gezeichnet. Vorschau und Druck (PDF) durchlaufen dieselbe Layout-Engine, weshalb das Erscheinungsbild übereinstimmt. Das Abrufen von Vorlage, Schriftarten und Bildern wird einem „Connector“ überlassen, sodass **in der minimalen Konfiguration nicht einmal Code zum Laden von Schriftarten geschrieben werden muss**.

## Gesamtüberblick: Das Zusammenspiel der 4 Pakete

tsreport besteht aus 4 Paketen. tsreport-react ist ausschließlich für die „Anzeige im Browser“ zuständig.

```mermaid
flowchart LR
    subgraph browser["Browser"]
        react["tsreport-react\nReportPreview-Komponente"]
        coreB["tsreport-core\nLayout- und Rendering-Engine"]
        react -->|"ruft intern auf"| coreB
    end
    subgraph app["Eigener Anwendungsserver"]
        sdk["tsreport-sdk\ncreatePreviewEndpoint (Weiterleitung von Materialien)\nTsreportClient (Anfrage für PDF-Druck)"]
    end
    subgraph rs["Report-Server"]
        editor["tsreport-editor\nErstellung und Veröffentlichung von Vorlagen\nVerwaltung von Schriftarten/Bildern / Druck-API"]
        coreS["tsreport-core\nErzeugt PDFs mit derselben Engine"]
        editor --> coreS
    end
    react -->|"fordert Materialien an"| sdk
    sdk -->|"authentifiziert und leitet weiter"| editor
```

Die Vorschau wird von `tsreport-core` im Browser gerendert, und beim Drucken erzeugt der Report-Server das PDF mit **derselben `tsreport-core`**. Das ist der Mechanismus, durch den „Bildschirmansicht und PDF im Erscheinungsbild übereinstimmen“.

| Paket | Rolle |
| --- | --- |
| `tsreport-editor` | Report-Server. Erstellt und veröffentlicht Vorlagen über einen Browser-Editor, verwaltet Schriftarten und Bilder und stellt eine PDF-Druck-API bereit |
| `tsreport-core` | Layout- und Rendering-Engine. **Sowohl Vorschau als auch Druck durchlaufen dieselbe Engine**, weshalb Bildschirmansicht und PDF im Erscheinungsbild übereinstimmen |
| `tsreport-react` | Führt core im Browser aus und zeichnet auf ein Canvas – eine React-Komponente (dieses Paket) |
| `tsreport-sdk` | Komponente, die Browser und Report-Server sicher verbindet. Stellt einen „Endpunkt zur Weiterleitung von Materialien“, der auf dem Anwendungsserver platziert wird, sowie einen „Connector“ für den Browser bereit |

tsreport-react selbst kennt weder Kommunikation noch Authentifizierung. Das Abrufen der Materialien wird von außen als Connector injiziert, und Layout sowie Rendering werden core überlassen. Zur Laufzeit gibt es keine Abhängigkeiten (`tsreport-core` und React sind Peer Dependencies).

## Installation

```sh
npm install tsreport-react tsreport-core tsreport-sdk
```

React 18 oder höher ist erforderlich. Da alle Komponenten und Hooks als Client-Komponenten bereitgestellt werden, können sie auch im Next.js App Router direkt verwendet werden. `tsreport-sdk` wird in einer Konfiguration verwendet, in der Materialien wie im folgenden „ersten Schritt“ vom Server abgerufen werden (nicht erforderlich, wenn sowohl Schriftarten als auch Vorlagen vollständig selbst bereitgestellt werden).

## Erster Schritt: Anzeige unter Verwendung eines Connectors

Die einfachste Verwendungsart. Gibt man die Adresse einer bereits auf dem Report-Server veröffentlichten Vorlage an, **ruft der Connector automatisch sowohl die Vorlage als auch Schriftarten und Bilder ab**. Es wird kein Code zum Laden von Schriftarten geschrieben.

Nur eine Vorbereitung ist nötig: Ein Endpunkt zur Weiterleitung von Materialien wird auf dem Anwendungsserver platziert (diese Konfiguration dient dazu, keine Anmeldeinformationen im Browser abzulegen. Es genügen wenige Zeilen — siehe die README von `tsreport-sdk` für die Umsetzung).

Auf der Browserseite sieht es wie folgt aus:

```tsx
import { useMemo } from 'react'
import { ReportPreview } from 'tsreport-react'
import { createEndpointConnector } from 'tsreport-sdk'
import type { ReportTemplate } from 'tsreport-core'

function InvoicePreview() {
  // Connector, der auf den Relay-Endpunkt auf dem App-Server zeigt
  const connector = useMemo(() => createEndpointConnector<ReportTemplate>({
    endpoint: '/api/report-preview',
    fetchInit: { credentials: 'include' }, // sendet das Session-Cookie der App
  }), [])

  // Adresse des anzuzeigenden veröffentlichten Templates
  const source = useMemo(() => ({
    workspace: 'Workspace-Schlüssel',
    path: 'reports/invoice.report',
    tag: 'v1',
  }), [])

  // Daten, die in den Bericht eingespeist werden
  const dataSource = useMemo(() => ({
    rows: [{ item: 'Bauteil A', amount: 12000 }],
  }), [])

  return (
    <ReportPreview
      connector={connector}
      source={source}
      dataSource={dataSource}
      workingDirectory=""
      loadingFallback={<p>Wird geladen…</p>}
    />
  )
}
```

Allein damit beantwortet der Server die Liste der von der Vorlage benötigten Schriftarten, der Connector ruft diese ab, und die layouteten Seiten werden angezeigt.

- `workingDirectory=""` legt fest, dass relative Pfade innerhalb der Vorlage (z. B. für Bilder) auf das Root-Verzeichnis des Workspace bezogen werden. Da der Browser kein Konzept eines „aktuellen Verzeichnisses“ kennt, ist eine explizite Angabe sicherer
- Der Grund, warum jeder Wert in `useMemo` eingeschlossen wird, wird im nächsten Abschnitt erklärt

## Eine unbedingt zu beachtende Regel: Übergebene Werte müssen memoisiert werden

`ReportPreview` und `useReportDocument` beurteilen anhand der **Referenzidentität** der erhaltenen Werte, ob ein erneutes Layout nötig ist. Dies ist ein bewusst so gestaltetes Verhalten.

```tsx
// Schlechtes Beispiel — bei jedem Render werden die Objekte neu erstellt, und jedes Mal werden alle Seiten neu layoutet
<ReportPreview dataSource={{ rows: myRows }} fonts={{ jp: font }} />

// Gutes Beispiel — es wird nur neu layoutet, wenn sich der Inhalt geändert hat
const dataSource = useMemo(() => ({ rows: myRows }), [myRows])
const fonts = useMemo(() => ({ jp: font }), [font])
<ReportPreview dataSource={dataSource} fonts={fonts} />
```

Betroffen sind `template`, `dataSource`, `fonts`, `source`, `fontIds`, `connector`, `resolveImage` und `resolveSubreportTemplate`. Insbesondere bei `connector` führt eine Neuerstellung bei jedem Render dazu, dass der Schriftarten-Cache (der pro Connector-Instanz gehalten wird) nicht greift und Schriftarten erneut abgerufen werden müssen.

## Verwendung je nach Zweck

### Eine lokal vorhandene Vorlage anzeigen und nur Schriftarten vom Server beziehen — `template` + `fontIds`

Eine Konfiguration, wie sie in einem Editor verwendet wird, um eine gerade bearbeitete Vorlage sofort anzuzeigen. Wird die Vorlage direkt übergeben, wird `fetchTemplate()` des Connectors **nicht aufgerufen** und ausschließlich zum Abrufen der Schriftarten verwendet (`connector` ist derselbe wie im „ersten Schritt“ erstellte).

```tsx
<ReportPreview
  template={editingTemplate}
  fontIds={useMemo(() => ['NotoSansJP'], [])}
  connector={connector}
  dataSource={dataSource}
/>
```

### Schriftarten ebenfalls selbst laden — `fonts`

Eine Konfiguration, bei der sowohl Vorlage als auch Schriftarten ganz ohne Server selbst bereitgestellt werden. Schriftarten werden als über `fetch` o. Ä. abgerufene Byte-Folge an `Font.load()` übergeben, geladen und der Eigenschaft `fonts` mit einer zugehörigen ID zugeordnet.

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
    rows: [{ item: 'Bauteil A', amount: 12000 }],
  }), [])

  if (fonts === null) return <p>Schriftarten werden geladen…</p>

  return (
    <ReportPreview
      template={template}
      dataSource={dataSource}
      fonts={fonts}
      loadingFallback={<p>Layout wird erstellt…</p>}
    />
  )
}
```

Der Schlüssel (in diesem Beispiel `jp`) wird der `fontFamily` im Stil der Vorlage zugeordnet.

Zusammengefasst gibt es 3 Möglichkeiten, Schriftarten bereitzustellen. Dieses Paket selbst enthält keine Schriftarten und ruft sie auch nicht automatisch ab.

| Methode | Anwendungsfall |
| --- | --- |
| `connector` + `source` | Zur Anzeige einer bereits veröffentlichten Vorlage. Wird gemäß der vom Server zurückgegebenen Liste von Schriftarten-IDs automatisch geladen (Konfiguration des ersten Schritts) |
| `connector` + `fontIds` | Wenn die Vorlage lokal vorhanden ist und nur die Schriftarten vom Server bezogen werden |
| `Font` direkt an `fonts` übergeben | Wenn Schriftarten selbst geladen werden |

Zu beachten ist: **Die benötigten Schriftarten dürfen nicht selbst aus der Vorlage abgeleitet werden.** Welche Schriftart verwendet wird, ergibt sich korrekt aus dem `fontIds`, das der Server mit derselben Logik wie beim Druck berechnet hat — dem zu folgen ist die Voraussetzung für die Übereinstimmung von Vorschau und Druck.

### Fehler und Ladezustand selbst steuern — `useReportDocument()`

Wird verwendet, wenn der Zustand nicht der Komponente überlassen, sondern selbst verwaltet werden soll. `ReportPreview` ist ein dünner Wrapper um diesen Hook.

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
      <p>{document.pages.length} Seiten</p>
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

Dieser Hook besitzt keine Methode zum erneuten Versuch. Soll das Layout erneut berechnet werden, muss die **Referenz** der als Abhängigkeit übergebenen Werte (`template`, `dataSource`, `connector` usw.) neu erzeugt werden.

**Wichtig ist, dass das zurückgegebene `fonts` an `ReportPage` übergeben wird.** Dies ist der Nachweis der „tatsächlich zur Vermessung verwendeten Schriftarten“, einschließlich derer, die über den Connector geladen wurden, sowie derer, die von Subreports mitgebracht wurden. Wird dies nicht übergeben, weichen die Berechnung der Zeichenbreite und die tatsächlich gezeichneten Glyphen voneinander ab (`ReportPreview` erledigt dies intern automatisch).

### Nur eine einzelne Seite rendern — `<ReportPage>`

Wird verwendet, wenn die Seitenblätterung selbst implementiert wird oder wenn eine Miniaturansicht erstellt werden soll.

```tsx
<ReportPage page={document.pages[currentPage]} fonts={fonts} images={document.images} scale={0.4} />
```

### Große Seiten flüssig anzeigen — `tileSize`

Teilt die Seite in kleine Kacheln (Tiles) auf und rendert die Kacheln in der Reihenfolge, in der sie in den sichtbaren Bereich gelangen. Wirksam bei sehr großen Seiten oder Seiten mit vielen Transparenzen, bei denen das Zeichnen auf ein einzelnes Canvas zu Hängern führen würde.

```tsx
<ReportPage page={page} fonts={fonts} images={images} tileSize={512} />
```

Kacheln werden erst gerendert, wenn sie in den sichtbaren Bereich gelangen, und das Rendering erfolgt in zeitlichen Abständen, eine Kachel nach der anderen, sodass die Reaktionsfähigkeit beim Scrollen und bei Eingaben erhalten bleibt.

**`tileSize` ist ausschließlich für `<ReportPage>` gedacht.** Es wird nicht an `<ReportPreview>` weitergereicht. Soll gekacheltes Rendering verwendet werden, kombiniere daher `useReportDocument()` mit `<ReportPage>`.

### Vergrößern/Verkleinern — `scale`

```tsx
<ReportPreview template={template} dataSource={dataSource} fonts={fonts} scale={1.5} />
```

`scale` ist der Anzeigefaktor. Um die Schärfe auf hochauflösenden Displays kümmert sich separat `devicePixelRatio` (da standardmäßig `window.devicePixelRatio` verwendet wird, ist normalerweise keine Angabe nötig).

## Eigene Implementierung eines `PreviewConnector`

Wird `tsreport-sdk` nicht verwendet und stattdessen ein eigener Abrufweg bereitgestellt, wird ein Objekt mit den folgenden 4 Methoden übergeben. **Dieses Paket ist in keiner Weise daran beteiligt, wie diese die Daten tatsächlich beschaffen.**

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
    if (res.status === 404) return null // null, wenn nicht gefunden
    return new Uint8Array(await res.arrayBuffer())
  },

  async resolveImage(ref) {
    // ref ist exakt die im Template angegebene Referenzzeichenkette. Keine eigenen Interpretationsregeln hinzufügen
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

| Methode | Aufrufbedingung | Rückgabewert |
| --- | --- | --- |
| `fetchTemplate(source)` | Wenn `template` nicht übergeben, sondern `source` angegeben wird. Wird `template` direkt übergeben, wird sie **nicht aufgerufen** | `{ template, fontIds }` |
| `fetchFont(fontId)` | Wenn eine noch nicht versuchte Schriftarten-ID auftaucht (sowohl aus der Vorlage als auch aus Subreports stammend) | Byte-Folge der Schriftart. **`null` bei unbekannter ID** |
| `resolveImage(ref)` | Wenn die Option `resolveImage` nicht angegeben wurde und das Bild nicht im Cache liegt | Byte-Folge / Data-URI / URL-Zeichenkette. **`null`, wenn nicht gefunden** |
| `fetchSubreportTemplate(ref, context)` | Wenn die Option `resolveSubreportTemplate` nicht angegeben wurde und der Subreport nicht im Cache liegt | `{ template, fontIds }`. **`null` bei unbekannter Referenz** |

Zu beachtende Regeln bei der Implementierung:

- **`null` bedeutet „nicht gefunden“.** Es ist keine Ausnahme. Wie ein `null`-Bild angezeigt wird (Symbol, Leerraum, Fehler), wird durch die `onError`-Angabe der Vorlage bestimmt
- **Fehler müssen als Ausnahme (reject) zurückgegeben werden.** Ein Verschlucken führt dazu, dass die Vorschau still fehlschlägt. Eine abgelehnte (rejected) Ausnahme wird unverändert als `error` an die aufrufende Seite weitergereicht
- **`ref` darf nicht verändert werden.** Die in der Vorlage geschriebene Zeichenkette wird unverändert übergeben. Werden Pfadinterpretationsregeln auf Connector-Seite hinzugefügt, weicht das Ergebnis vom Druckergebnis ab
- Authentifizierung liegt in der Verantwortung der Anwendung. Der Connector selbst sollte nicht so gestaltet sein, dass er Anmeldeinformationen besitzt (soll ein Cookie gesendet werden, überlasse dies dem Mechanismus des Browsers, etwa mit `credentials: 'include'`)

Dieselbe Schriftarten-ID wird **innerhalb derselben Connector-Instanz kein zweites Mal abgerufen und geparst** (der Cache wirkt komponentenübergreifend). Wird der Connector bei jedem Render neu erstellt, geht dieser Effekt verloren — daher unbedingt memoisieren.

## Wie asynchrone Materialien und Layout zusammenspielen

Das Layout von `tsreport-core` läuft synchron ab, das Abrufen von Materialien im Browser jedoch asynchron. Diese Lücke wird wie folgt überbrückt:

1. Das Layout wird ausgeführt. Trifft es auf Bilder oder Subreports, die noch nicht vorliegen, werden diese an Ort und Stelle als „nicht vorhanden“ behandelt, während gleichzeitig nur der Abruf gestartet wird
2. Es wird gewartet, bis der Abruf abgeschlossen ist
3. Unter Hinzunahme der neu erhaltenen Materialien (sowie der von Subreports mitgebrachten Schriftarten) wird das Layout **erneut berechnet**
4. Dies wird wiederholt, bis nichts Neues mehr abgerufen werden muss

Aufgrund dieses Konvergenzvorgangs werden Bilder platziert, sobald ihre tatsächliche Größe bekannt ist, und Angaben wie `retainShape`, die das Seitenverhältnis beibehalten, werden korrekt berechnet. Die aufrufende Seite muss sich dieses Verhalten nicht bewusst machen, doch das Wissen, dass **das Ergebnis nicht bereits beim ersten Durchlauf fertig ist**, erleichtert das Verständnis des Verhaltens.

## API-Referenz

### `<ReportPreview>`

Erforderlich ist nur `dataSource`. Die Vorlage wird entweder über `template` oder über `connector` + `source` angegeben (fehlen beide, tritt ein Fehler auf).

| Eigenschaft | Typ | Erforderlich | Beschreibung |
| --- | --- | --- | --- |
| `dataSource` | DataSource | ✓ | In den Report einzuspeisende Daten (`{ rows, parameters?, resources? }`) |
| `template` | ReportTemplate |  | Vorlagendefinition. Wird sie weggelassen, wird sie über `connector` + `source` abgerufen |
| `connector` | PreviewConnector |  | Abrufweg für Materialien. In Kombination mit `source` wird auch die Vorlage selbst abgerufen |
| `source` | PreviewTemplateSource |  | Adresse der veröffentlichten Vorlage (`{ workspace, path, tag }`). Erfordert `connector` |
| `fontIds` | string[] |  | Liste der über den Connector zu ladenden Schriftarten-IDs, wenn `template` direkt übergeben wird |
| `fonts` | Record<string, Font> |  | Zuordnung Schriftarten-ID → `Font`. Wird sowohl zur Vermessung der Zeichenbreite als auch zum Rendering verwendet |
| `resolveImage` | `(ref: string) => Promise<Uint8Array \| string \| null>` |  | Funktion zum Auflösen von Bildern. Wird sie angegeben, hat sie Vorrang vor `resolveImage` des Connectors |
| `resolveSubreportTemplate` | SubreportTemplateResolver |  | Funktion zum Auflösen von Subreports (synchron). Wird sie angegeben, hat sie Vorrang vor dem Connector |
| `workingDirectory` | string |  | Basisverzeichnis für relative Referenzen. Im Browser wird die explizite Angabe von `""` (Root) empfohlen |
| `scale` | number |  | Anzeigefaktor. Standard: 1 |
| `devicePixelRatio` | number |  | Überschreibung der Pixeldichte des Geräts. Standard: `window.devicePixelRatio` |
| `pageGap` | number |  | Vertikaler Abstand zwischen Seiten (CSS-Pixel). Standard: 16 |
| `pageBackground` | string \| null |  | Hintergrundfarbe der Seite. Bei `null` wird kein Hintergrund gezeichnet. Standard: `#FFFFFF` |
| `loadingFallback` | ReactNode |  | Während der Layoutberechnung angezeigter Inhalt. Wird nichts angegeben, wird nichts angezeigt |
| `className` / `style` | string / CSSProperties |  | Wird auf den äußeren Container angewendet. `style` kann die Standardstile überschreiben |
| `pageClassName` / `pageStyle` | string / CSSProperties |  | Wird auf das Canvas jeder Seite angewendet |

Es gibt keine Callback-Eigenschaften (`onLoad`, `onError` usw.). Bei einem Fehlschlag wird während des Renderings eine Ausnahme geworfen. Soll der Fehler selbst behandelt werden, verwende `useReportDocument()`.

### `<ReportPage>`

| Eigenschaft | Typ | Erforderlich | Beschreibung |
| --- | --- | --- | --- |
| `page` | RenderPage | ✓ | Ein Element aus `RenderDocument.pages` |
| `fonts` | Record<string, Font> |  | Wird sie angegeben, werden Glyphen gerendert. Übergib das von `useReportDocument()` zurückgegebene `fonts` |
| `images` | Record<string, string \| Uint8Array> |  | Übergib `RenderDocument.images` unverändert |
| `scale` | number |  | Anzeigefaktor. Standard: 1 |
| `devicePixelRatio` | number |  | Überschreibung der Pixeldichte des Geräts. Standard: `window.devicePixelRatio` |
| `background` | string \| null |  | Hintergrundfarbe. Bei `null` wird nichts gezeichnet. Standard: `#FFFFFF` |
| `tileSize` | number |  | Wird sie angegeben, wird die Seite in Kacheln dieser Größe (CSS-Pixel) aufgeteilt und in der Reihenfolge gerendert, in der sie in den sichtbaren Bereich gelangen |
| `className` / `style` | string / CSSProperties |  | Wird auf das Canvas-Element (bei Kachelverwendung auf den Wrapper) angewendet |

Die Pixelanzahl des Canvas ergibt sich aus `Seitenbreite × scale × devicePixelRatio`, die Größe auf CSS-Ebene aus `Seitenbreite × scale`.

### `useReportDocument(template, dataSource, options?)`

Das erste Argument ist `ReportTemplate` oder `null` (falls über den Connector abgerufen wird).

Die Optionen sind die 7 Felder `fonts` / `resolveImage` / `resolveSubreportTemplate` / `workingDirectory` / `connector` / `source` / `fontIds`, mit derselben Bedeutung wie die gleichnamigen Eigenschaften von `ReportPreview`. Explizit angegebene Werte haben stets Vorrang vor dem Connector.

Der Rückgabewert besteht aus den folgenden 4 Feldern, die stets vollständig vorhanden sind.

| Feld | Typ | Beschreibung |
| --- | --- | --- |
| `document` | RenderDocument \| null | Fertiggestelltes Layout. Während des Ladens und nach einem Fehlschlag `null` (das Ergebnis eines vorherigen erfolgreichen Durchlaufs wird nicht beibehalten) |
| `fonts` | Record<string, Font> \| null | Nachweis der tatsächlich zur Vermessung verwendeten Schriftarten. **Dies an `ReportPage` übergeben** |
| `loading` | boolean | Ob Layout oder Materialabruf gerade läuft |
| `error` | Error \| null | Grund des Fehlschlags. Der Hook wirft keine Ausnahme, sondern legt sie hier ab |

### `createFontMap(fonts)` / `getTextMeasurer(font)`

Hilfsfunktionen zum Zusammenstellen des an `tsreport-core` zu übergebenden Vermessungswerkzeugs. Da diese normalerweise über die Eigenschaft `fonts` intern aufgerufen werden, ist eine direkte Verwendung nicht nötig. `getTextMeasurer()` liefert für dieselbe `Font` stets dasselbe Vermessungswerkzeug zurück, wodurch der Shaping-Cache gemeinsam genutzt wird.

## Tests

| Befehl | Inhalt |
| --- | --- |
| `npm test` | Unit- und Integrationstests (überprüft mit echten Schriftarten, die unter jsdom geladen werden) |
| `npm run test:live` | Test der Anbindung an einen echten Server, der **einen laufenden tsreport-editor und Seed-Daten voraussetzt** |

`test:live` bildet die produktionsnahe 3-Schichten-Struktur Browser → Endpunkt der Anwendung → API-Server in einem einzigen Prozess nach und überprüft sie unter Verwendung echter Schriftarten, Bilder und Subreports.

## Laufzeitumgebung

- React 18 oder höher / React DOM 18 oder höher (Peer Dependency)
- tsreport-core (Peer Dependency)
- Browser mit Unterstützung für Canvas 2D
- Keine Laufzeitabhängigkeiten
- Sowohl ESM als auch CommonJS unterstützt
- Alle Exporte sind Client-Komponenten (kompatibel mit dem Next.js App Router)

## Verwandte Projekte

- [tsreport-core](https://github.com/pontasan/tsreport-core)
- [tsreport-editor](https://github.com/pontasan/tsreport-editor)
- [tsreport-sdk](https://github.com/pontasan/tsreport-sdk)
- [tsreport-react](https://github.com/pontasan/tsreport-react)

## License

tsreport-react kann nach Wahl des Nutzers unter der [MIT License](./LICENSE-MIT) oder der [Apache License 2.0](./LICENSE-APACHE) verwendet werden (SPDX: `MIT OR Apache-2.0`).
