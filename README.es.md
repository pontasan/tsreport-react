# tsreport-react

[English](./README.md) | [日本語](./README.ja.md) | [简体中文](./README.zh-CN.md) | [繁體中文](./README.zh-TW.md) | [한국어](./README.ko.md) | [Tiếng Việt](./README.vi.md) | [ไทย](./README.th.md) | [Bahasa Indonesia](./README.id.md) | [Deutsch](./README.de.md) | [Français](./README.fr.md) | Español | [Português](./README.pt.md) | [العربية](./README.ar.md) | [עברית](./README.he.md)

**Un componente React para previsualizar informes en el navegador. Lo que se muestra tiene exactamente el mismo diseño que se imprimirá como PDF.**

Al pasar una plantilla y datos a `<ReportPreview>`, las páginas se componen y se dibujan en un Canvas. La vista previa y la impresión (PDF) pasan por el mismo motor de diseño, por lo que el aspecto coincide. La obtención de plantillas, fuentes e imágenes se delega a un "conector", de modo que **en la configuración mínima ni siquiera es necesario escribir código para cargar fuentes**.

## Panorama general: la relación entre los 4 paquetes

tsreport está compuesto por 4 paquetes. tsreport-react se encarga únicamente de la "visualización en el navegador".

```mermaid
flowchart LR
    subgraph browser["Navegador"]
        react["tsreport-react\nComponente ReportPreview"]
        coreB["tsreport-core\nMotor de diseño y renderizado"]
        react -->|"Invoca internamente"| coreB
    end
    subgraph app["Tu servidor de aplicación"]
        sdk["tsreport-sdk\ncreatePreviewEndpoint (retransmisión de materiales)\nTsreportClient (solicitud de impresión de PDF)"]
    end
    subgraph rs["Servidor de informes"]
        editor["tsreport-editor\nCreación y publicación de plantillas\nGestión de fuentes/imágenes / API de impresión"]
        coreS["tsreport-core\nGenera PDF con el mismo motor"]
        editor --> coreS
    end
    react -->|"Solicita materiales"| sdk
    sdk -->|"Autentica y retransmite"| editor
```

La vista previa se dibuja mediante `tsreport-core` dentro del navegador, y en el momento de la impresión, el servidor de informes genera el PDF con **el mismo `tsreport-core`**. Este es el mecanismo por el cual "la pantalla y el PDF coinciden en apariencia".

| Paquete | Función |
| --- | --- |
| `tsreport-editor` | Servidor de informes. Crea y publica plantillas mediante un editor en el navegador, gestiona fuentes e imágenes, y proporciona la API de impresión de PDF |
| `tsreport-core` | Motor de diseño y renderizado. **Tanto la vista previa como la impresión pasan por este mismo motor**, por lo que la pantalla y el PDF coinciden en apariencia |
| `tsreport-react` | Ejecuta core en el navegador y lo dibuja en un Canvas mediante un componente React (este paquete) |
| `tsreport-sdk` | Componente que conecta de forma segura el navegador y el servidor de informes. Proporciona el "endpoint de retransmisión de materiales" que se coloca en el servidor de aplicación, y el "conector" para el navegador |

tsreport-react en sí mismo no conoce nada sobre comunicación ni autenticación. La obtención de materiales se inyecta desde el exterior como conector, y el diseño y el renderizado se delegan a core. No tiene dependencias en tiempo de ejecución (`tsreport-core` y React son peer dependencies).

## Instalación

```sh
npm install tsreport-react tsreport-core tsreport-sdk
```

Se requiere React 18 o superior. Todos los componentes y hooks se proporcionan como client components, por lo que también pueden utilizarse tal cual en Next.js App Router. `tsreport-sdk` se usa en configuraciones donde los materiales se obtienen desde el servidor, como en el siguiente "primer paso" (no es necesario si preparas tú mismo tanto las fuentes como las plantillas).

## Primer paso: mostrar el informe delegando en un conector

Este es el uso más sencillo. Al especificar mediante una dirección una plantilla ya publicada en el servidor de informes, **el conector obtiene automáticamente tanto la plantilla como las fuentes y las imágenes**. No se escribe código para cargar fuentes.

Solo hay una preparación necesaria. Se coloca un endpoint de retransmisión de materiales en el servidor de la aplicación (esto evita colocar credenciales de autenticación en el navegador; basta con unas pocas líneas — consulta el README de `tsreport-sdk` para saber cómo construirlo).

En el lado del navegador es como sigue.

```tsx
import { useMemo } from 'react'
import { ReportPreview } from 'tsreport-react'
import { createEndpointConnector } from 'tsreport-sdk'
import type { ReportTemplate } from 'tsreport-core'

function InvoicePreview() {
  // Conector que apunta al endpoint intermediario ubicado en el servidor de la aplicación
  const connector = useMemo(() => createEndpointConnector<ReportTemplate>({
    endpoint: '/api/report-preview',
    fetchInit: { credentials: 'include' }, // enviar la cookie de sesión de la aplicación
  }), [])

  // Dirección de la plantilla publicada que se va a mostrar
  const source = useMemo(() => ({
    workspace: 'clave del workspace',
    path: 'reports/invoice.report',
    tag: 'v1',
  }), [])

  // Datos que se vierten en el informe
  const dataSource = useMemo(() => ({
    rows: [{ item: 'Pieza A', amount: 12000 }],
  }), [])

  return (
    <ReportPreview
      connector={connector}
      source={source}
      dataSource={dataSource}
      workingDirectory=""
      loadingFallback={<p>Cargando…</p>}
    />
  )
}
```

Con esto es suficiente: el servidor responde con la lista de fuentes que necesita la plantilla, el conector las obtiene, y se muestra la página ya diseñada.

- `workingDirectory=""` es una especificación que fija la base de las rutas relativas dentro de la plantilla (como imágenes) a la raíz del workspace. Como el navegador no tiene el concepto de "directorio actual", es más seguro especificarlo explícitamente
- La razón por la que cada valor está envuelto en `useMemo` se explica a continuación

## Una regla que hay que conocer sin falta: los valores que se pasan deben memoizarse

`ReportPreview` y `useReportDocument` comparan los valores recibidos por **identidad de referencia** para determinar si es necesario volver a diseñar. Esto es un comportamiento intencionado de la especificación.

```tsx
// Mal ejemplo — el objeto se recrea en cada render y, cada vez, se vuelven a maquetar todas las páginas
<ReportPreview dataSource={{ rows: myRows }} fonts={{ jp: font }} />

// Buen ejemplo — solo se vuelve a maquetar cuando cambia el contenido
const dataSource = useMemo(() => ({ rows: myRows }), [myRows])
const fonts = useMemo(() => ({ jp: font }), [font])
<ReportPreview dataSource={dataSource} fonts={fonts} />
```

Esto aplica a `template`, `dataSource`, `fonts`, `source`, `fontIds`, `connector`, `resolveImage` y `resolveSubreportTemplate`. En particular, si `connector` se recrea cada vez, la caché de fuentes (que se mantiene por instancia de conector) deja de funcionar, y las fuentes se vuelven a obtener.

## Uso según el propósito

### Quiero mostrar una plantilla local y obtener solo las fuentes desde el servidor — `template` + `fontIds`

Esta configuración es como la del editor, donde se muestra en el momento la plantilla que se está editando. Cuando se pasa la plantilla directamente, no se llama a `fetchTemplate()` del conector; este se usa únicamente para obtener las fuentes (el `connector` es el mismo que se creó en "primer paso").

```tsx
<ReportPreview
  template={editingTemplate}
  fontIds={useMemo(() => ['NotoSansJP'], [])}
  connector={connector}
  dataSource={dataSource}
/>
```

### Quiero cargar las fuentes yo mismo — `fonts`

Esta configuración prepara tanto la plantilla como las fuentes por cuenta propia, sin pasar por un servidor. Las fuentes se cargan pasando la secuencia de bytes obtenida mediante `fetch` u otro método a `Font.load()`, y se pasan a la propiedad `fonts` asociadas a un ID.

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
    rows: [{ item: 'Pieza A', amount: 12000 }],
  }), [])

  if (fonts === null) return <p>Cargando la fuente…</p>

  return (
    <ReportPreview
      template={template}
      dataSource={dataSource}
      fonts={fonts}
      loadingFallback={<p>Maquetando…</p>}
    />
  )
}
```

La clave (`jp` en este ejemplo) debe corresponder con el `fontFamily` del estilo de la plantilla.

En resumen, hay tres formas de suministrar fuentes. Este paquete en sí mismo no incluye fuentes ni las obtiene automáticamente.

| Método | Escenario de uso |
| --- | --- |
| `connector` + `source` | Al mostrar una plantilla ya publicada. Se cargan automáticamente según la lista de IDs de fuentes que devuelve el servidor (configuración del primer paso) |
| `connector` + `fontIds` | Cuando la plantilla está disponible localmente y solo se obtienen las fuentes desde el servidor |
| Pasar un `Font` directamente a `fonts` | Cuando se cargan las fuentes por cuenta propia |

Además, **no debes inferir por tu cuenta qué fuentes se necesitan a partir de la plantilla.** Qué fuente utilizar es lo que determina correctamente el `fontIds` calculado por el servidor con la misma lógica que en el momento de la impresión, y seguirlo es la condición para que la vista previa y la impresión coincidan.

### Quiero controlar yo mismo los errores y la carga — `useReportDocument()`

Se usa cuando se quiere manejar el estado por cuenta propia en lugar de delegarlo al componente. `ReportPreview` es un envoltorio delgado de este hook.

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
      <p>{document.pages.length} páginas</p>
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

Este hook no tiene ningún método para reintentar. Si se quiere volver a diseñar, hay que **recrear la referencia** del valor pasado como dependencia (`template`, `dataSource`, `connector`, etc.).

**Es importante pasar el valor `fonts` devuelto a `ReportPage`.** Este es el registro de "las fuentes que realmente se usaron para la medición", incluyendo tanto las cargadas a través del conector como las aportadas por subinformes. Si no se pasa esto, el cálculo del ancho del texto y los glifos realmente dibujados quedarán desalineados (`ReportPreview` hace esto automáticamente de forma interna).

### Quiero dibujar solo una página — `<ReportPage>`

Se usa al implementar la paginación por cuenta propia, o al crear miniaturas.

```tsx
<ReportPage page={document.pages[currentPage]} fonts={fonts} images={document.images} scale={0.4} />
```

### Quiero mostrar páginas enormes de forma fluida — `tileSize`

Divide la página en pequeños mosaicos y los dibuja en orden a medida que entran en pantalla. Es útil para páginas muy grandes o con mucha transparencia, en las que dibujar con un único Canvas provocaría bloqueos.

```tsx
<ReportPage page={page} fonts={fonts} images={images} tileSize={512} />
```

Los mosaicos no se dibujan hasta que entran en pantalla, y el dibujo se ejecuta de uno en uno con intervalos, por lo que se mantiene la capacidad de respuesta al desplazamiento y la entrada.

**`tileSize` es exclusivo de `<ReportPage>`.** No se transfiere a `<ReportPreview>`, así que si se quiere usar el dibujo en mosaicos, combina `useReportDocument()` con `<ReportPage>`.

### Quiero ampliar o reducir — `scale`

```tsx
<ReportPreview template={template} dataSource={dataSource} fonts={fonts} scale={1.5} />
```

`scale` es el factor de ampliación de visualización. La nitidez en pantallas de alta resolución la gestiona por separado `devicePixelRatio` (por defecto se usa `window.devicePixelRatio`, por lo que normalmente no es necesario especificarlo).

## Implementar tu propio `PreviewConnector`

Si no se usa `tsreport-sdk` y se prepara una ruta de obtención propia, se pasa un objeto que tenga los siguientes 4 métodos. **Este paquete no interviene en absoluto en cómo se obtienen los datos.**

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
    if (res.status === 404) return null // null cuando no se encuentra
    return new Uint8Array(await res.arrayBuffer())
  },

  async resolveImage(ref) {
    // ref es la cadena de referencia tal cual está escrita en la plantilla. No añadir reglas de interpretación propias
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

| Método | Condición de invocación | Valor de retorno |
| --- | --- | --- |
| `fetchTemplate(source)` | Cuando no se pasa `template` y se especifica `source`. Si se pasa `template` directamente, **no se invoca** | `{ template, fontIds }` |
| `fetchFont(fontId)` | Cuando aparece un ID de fuente aún no probado (tanto proveniente de la plantilla como de un subinforme) | Secuencia de bytes de la fuente. **`null` si el ID es desconocido** |
| `resolveImage(ref)` | Cuando no se ha especificado la opción `resolveImage` y la imagen no está en caché | Secuencia de bytes / data URI / cadena URL. **`null` si no se encuentra** |
| `fetchSubreportTemplate(ref, context)` | Cuando no se ha especificado la opción `resolveSubreportTemplate` y el subinforme no está en caché | `{ template, fontIds }`. **`null` si la referencia es desconocida** |

Reglas a seguir al implementarlo.

- **`null` significa "no se encontró".** No es una excepción. La forma en que se ve cuando la imagen es `null` (mostrar un icono, dejarlo en blanco, mostrar un error) la determina la especificación `onError` del lado de la plantilla
- **Los errores deben devolverse como excepciones (reject).** Si se los ignora silenciosamente, la vista previa se rompe sin avisar. La excepción rechazada llega tal cual como `error` al lado consumidor
- **No modifiques `ref`.** Se pasa tal cual la cadena escrita en la plantilla. Si se añaden reglas de interpretación de rutas del lado del conector, se producirá una discrepancia con el resultado de impresión
- La autenticación es responsabilidad de la aplicación. No diseñes el conector para que él mismo posea credenciales (si se envían cookies, delega en el mecanismo del navegador, como `credentials: 'include'`)

El mismo ID de fuente **nunca se vuelve a obtener ni analizar mientras se use la misma instancia de conector** (se cachea incluso entre componentes). Si el conector se recrea en cada render, este efecto se pierde, así que asegúrate de memoizarlo.

## Cómo encajan los materiales asíncronos y el diseño

El diseño de `tsreport-core` funciona de manera síncrona, pero la obtención de materiales en el navegador es asíncrona. Esta brecha se salva de la siguiente manera.

1. Se ejecuta el diseño. Al encontrarse con imágenes o subinformes que aún no están disponibles localmente, se tratan como "ausentes" en ese momento, mientras se inicia solo su obtención
2. Se espera a que termine la obtención
3. Se añaden los materiales recién obtenidos (y las fuentes aportadas por los subinformes), y **se vuelve a diseñar**
4. Se repite hasta que ya no queden elementos nuevos por obtener

Debido a este proceso de convergencia, las imágenes se colocan con sus dimensiones reales ya conocidas, y especificaciones como `retainShape`, que mantienen la proporción de aspecto, se calculan correctamente. El lado consumidor no necesita ser consciente de este comportamiento, pero conviene saber que **no se completa en la primera pasada**, ya que ayuda a entender el comportamiento.

## Referencia de API

### `<ReportPreview>`

El único obligatorio es `dataSource`. La plantilla se proporciona mediante `template` o mediante `connector` + `source` (si no se da ninguno de los dos, se produce un error).

| Propiedad | Tipo | Obligatorio | Descripción |
| --- | --- | --- | --- |
| `dataSource` | DataSource | ✓ | Datos a inyectar en el informe (`{ rows, parameters?, resources? }`) |
| `template` | ReportTemplate |  | Definición de la plantilla. Si se omite, se obtiene mediante `connector` + `source` |
| `connector` | PreviewConnector |  | Ruta de obtención de materiales. Si se usa junto con `source`, también obtiene la propia plantilla |
| `source` | PreviewTemplateSource |  | Dirección de la plantilla publicada (`{ workspace, path, tag }`). Requiere `connector` |
| `fontIds` | string[] |  | Lista de IDs de fuentes a cargar a través del conector cuando se pasa `template` directamente |
| `fonts` | Record<string, Font> |  | ID de fuente → `Font`. Se usa tanto para la medición del ancho del texto como para el dibujo |
| `resolveImage` | `(ref: string) => Promise<Uint8Array \| string \| null>` |  | Función para resolver imágenes. Si se especifica, tiene prioridad sobre `resolveImage` del conector |
| `resolveSubreportTemplate` | SubreportTemplateResolver |  | Función para resolver subinformes (síncrona). Si se especifica, tiene prioridad sobre el conector |
| `workingDirectory` | string |  | Directorio base para referencias relativas. En el navegador se recomienda especificar explícitamente `""` (raíz) |
| `scale` | number |  | Factor de ampliación de visualización. Por defecto: 1 |
| `devicePixelRatio` | number |  | Sobrescritura de la densidad de píxeles del dispositivo. Por defecto: `window.devicePixelRatio` |
| `pageGap` | number |  | Espacio vertical entre páginas (píxeles CSS). Por defecto: 16 |
| `pageBackground` | string \| null |  | Color de fondo de la página. `null` para no pintar fondo. Por defecto: `#FFFFFF` |
| `loadingFallback` | ReactNode |  | Contenido mostrado durante el diseño. Si se omite, no se muestra nada |
| `className` / `style` | string / CSSProperties |  | Se aplica al contenedor exterior. `style` puede sobrescribir el estilo por defecto |
| `pageClassName` / `pageStyle` | string / CSSProperties |  | Se aplica al Canvas de cada página |

No hay propiedades de callback (`onLoad`, `onError`, etc.). En caso de fallo, se lanza una excepción durante el renderizado. Si se quiere manejar el error por cuenta propia, usa `useReportDocument()`.

### `<ReportPage>`

| Propiedad | Tipo | Obligatorio | Descripción |
| --- | --- | --- | --- |
| `page` | RenderPage | ✓ | Un elemento de `RenderDocument.pages` |
| `fonts` | Record<string, Font> |  | Si se especifica, dibuja los glifos. Pasa el `fonts` devuelto por `useReportDocument()` |
| `images` | Record<string, string \| Uint8Array> |  | Pasa `RenderDocument.images` tal cual |
| `scale` | number |  | Factor de ampliación de visualización. Por defecto: 1 |
| `devicePixelRatio` | number |  | Sobrescritura de la densidad de píxeles del dispositivo. Por defecto: `window.devicePixelRatio` |
| `background` | string \| null |  | Color de fondo. `null` para no pintar. Por defecto: `#FFFFFF` |
| `tileSize` | number |  | Si se especifica, divide la página en mosaicos de este tamaño (píxeles CSS) y los dibuja en el orden en que entran en pantalla |
| `className` / `style` | string / CSSProperties |  | Se aplica al elemento Canvas (al wrapper cuando se usan mosaicos) |

El número de píxeles del Canvas es `ancho de página × scale × devicePixelRatio`, y el tamaño en CSS es `ancho de página × scale`.

### `useReportDocument(template, dataSource, options?)`

El primer argumento es `ReportTemplate` o `null` (cuando se obtiene desde el conector).

Las opciones son `fonts` / `resolveImage` / `resolveSubreportTemplate` / `workingDirectory` / `connector` / `source` / `fontIds`, siete en total, y su significado es el mismo que el de las propiedades homónimas de `ReportPreview`. Los elementos especificados explícitamente siempre tienen prioridad sobre el conector.

El valor de retorno consta de los siguientes 4 campos, que siempre están todos presentes.

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `document` | RenderDocument \| null | El diseño terminado. `null` durante la carga y tras un fallo (no se conserva el resultado exitoso anterior) |
| `fonts` | Record<string, Font> \| null | Registro de las fuentes realmente usadas para la medición. **Pásalo a `ReportPage`** |
| `loading` | boolean | Indica si el diseño o la obtención de materiales está en curso |
| `error` | Error \| null | El motivo del fallo. El hook no lanza excepciones; las devuelve aquí |

### `createFontMap(fonts)` / `getTextMeasurer(font)`

Funciones auxiliares para construir el medidor que se pasa a `tsreport-core`. Normalmente no es necesario usarlas directamente, ya que se invocan internamente al usar la propiedad `fonts`. `getTextMeasurer()` devuelve el mismo medidor para el mismo `Font`, por lo que se comparte la caché de shaping.

## Pruebas

| Comando | Contenido |
| --- | --- |
| `npm test` | Pruebas unitarias e de integración (verificación cargando fuentes reales sobre jsdom) |
| `npm run test:live` | Pruebas de integración con servidor real, que **presuponen un tsreport-editor en funcionamiento y datos de semilla** |

`test:live` reproduce en un solo proceso una estructura de 3 capas similar a producción — navegador → endpoint de la aplicación → servidor API — y verifica usando fuentes, imágenes y subinformes reales.

## Entorno de ejecución

- React 18 o superior / React DOM 18 o superior (peer dependency)
- tsreport-core (peer dependency)
- Un navegador con soporte para Canvas 2D
- Sin dependencias en tiempo de ejecución
- Compatible tanto con ESM como con CommonJS
- Todas las exportaciones son client components (compatible con Next.js App Router)

## Proyectos relacionados

- [tsreport-core](https://github.com/pontasan/tsreport-core)
- [tsreport-editor](https://github.com/pontasan/tsreport-editor)
- [tsreport-sdk](https://github.com/pontasan/tsreport-sdk)
- [tsreport-react](https://github.com/pontasan/tsreport-react)

## License

tsreport-react puede utilizarse, a elección del usuario, bajo la [MIT License](./LICENSE-MIT) o la [Apache License 2.0](./LICENSE-APACHE) (SPDX: `MIT OR Apache-2.0`).
