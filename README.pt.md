# tsreport-react

[English](./README.md) | [日本語](./README.ja.md) | [简体中文](./README.zh-CN.md) | [繁體中文](./README.zh-TW.md) | [한국어](./README.ko.md) | [Tiếng Việt](./README.vi.md) | [ไทย](./README.th.md) | [Bahasa Indonesia](./README.id.md) | [Deutsch](./README.de.md) | [Français](./README.fr.md) | [Español](./README.es.md) | Português | [العربية](./README.ar.md) | [עברית](./README.he.md)

**Um componente React para pré-visualizar relatórios no navegador. O que é exibido é o mesmo layout que será impresso como PDF.**

Ao passar um modelo e dados para `<ReportPreview>`, as páginas são montadas e desenhadas em um Canvas. Como a pré-visualização e a impressão (PDF) passam pelo mesmo mecanismo de layout, a aparência é idêntica. A obtenção de modelos, fontes e imagens é delegada a um "conector", então **na configuração mínima você nem precisa escrever código para carregar fontes**.

## Visão geral: a relação entre os quatro pacotes

O tsreport é composto por quatro pacotes. O tsreport-react é responsável apenas pela "exibição no navegador".

```mermaid
flowchart LR
    subgraph browser["Navegador"]
        react["tsreport-react\nComponente ReportPreview"]
        coreB["tsreport-core\nMecanismo de layout e renderização"]
        react -->|"chama internamente"| coreB
    end
    subgraph app["Seu servidor de aplicação"]
        sdk["tsreport-sdk\ncreatePreviewEndpoint (retransmissão de recursos)\nTsreportClient (solicitação de impressão de PDF)"]
    end
    subgraph rs["Servidor de relatórios"]
        editor["tsreport-editor\nCriação e publicação de modelos\nGerenciamento de fontes e imagens / API de impressão"]
        coreS["tsreport-core\nGera o PDF com o mesmo mecanismo"]
        editor --> coreS
    end
    react -->|"solicita recursos"| sdk
    sdk -->|"autentica e encaminha"| editor
```

A pré-visualização é renderizada pelo `tsreport-core` dentro do navegador, e no momento da impressão, o servidor de relatórios gera o PDF usando **o mesmo `tsreport-core`**. É esse mecanismo que garante que "a aparência na tela e no PDF coincidam".

| Pacote | Papel |
| --- | --- |
| `tsreport-editor` | Servidor de relatórios. Cria e publica modelos em um editor no navegador, gerencia fontes e imagens, e fornece a API de impressão de PDF |
| `tsreport-core` | Mecanismo de layout e renderização. **Tanto a pré-visualização quanto a impressão passam por este mesmo mecanismo**, garantindo que a aparência na tela e no PDF coincidam |
| `tsreport-react` | Componente React que executa o core no navegador e desenha no Canvas (este pacote) |
| `tsreport-sdk` | Componente que conecta com segurança o navegador ao servidor de relatórios. Fornece um "endpoint de retransmissão de recursos" para colocar no servidor de aplicação e um "conector" para o navegador |

O próprio tsreport-react não sabe nada sobre comunicação ou autenticação. A obtenção de recursos é injetada de fora como um conector, e o layout e a renderização são delegados ao core. Não há dependências de tempo de execução (`tsreport-core` e React são peer dependencies).

## Instalação

```sh
npm install tsreport-react tsreport-core tsreport-sdk
```

É necessário React 18 ou superior. Todos os componentes e hooks são fornecidos como componentes cliente, então podem ser usados diretamente também no App Router do Next.js. O `tsreport-sdk` é usado em configurações que obtêm recursos do servidor, como no exemplo "primeiro passo" a seguir (não é necessário se você preparar tudo por conta própria, incluindo fontes e modelos).

## Primeiro passo: exibir delegando ao conector

O uso mais simples. Ao especificar um modelo já publicado no servidor de relatórios por meio de um endereço, **o conector obtém automaticamente o modelo, as fontes e as imagens**. Você não escreve código para carregar fontes.

Há apenas uma preparação necessária. Coloque um endpoint de retransmissão de recursos no servidor de aplicação (essa configuração evita colocar informações de autenticação no navegador. Basta algumas linhas — veja o README do `tsreport-sdk` para saber como criá-lo).

O lado do navegador é o seguinte.

```tsx
import { useMemo } from 'react'
import { ReportPreview } from 'tsreport-react'
import { createEndpointConnector } from 'tsreport-sdk'
import type { ReportTemplate } from 'tsreport-core'

function InvoicePreview() {
  // Conector que aponta para o endpoint intermediário colocado no servidor da aplicação
  const connector = useMemo(() => createEndpointConnector<ReportTemplate>({
    endpoint: '/api/report-preview',
    fetchInit: { credentials: 'include' }, // Envia o cookie de sessão da aplicação
  }), [])

  // Endereço do template publicado a exibir
  const source = useMemo(() => ({
    workspace: 'chave do workspace',
    path: 'reports/invoice.report',
    tag: 'v1',
  }), [])

  // Dados a injetar no relatório
  const dataSource = useMemo(() => ({
    rows: [{ item: 'Peça A', amount: 12000 }],
  }), [])

  return (
    <ReportPreview
      connector={connector}
      source={source}
      dataSource={dataSource}
      workingDirectory=""
      loadingFallback={<p>Carregando…</p>}
    />
  )
}
```

Com isso, o servidor responde com a lista de fontes que o modelo precisa, o conector as obtém, e a página com o layout aplicado é exibida.

- `workingDirectory=""` é uma especificação que fixa a raiz do workspace como referência para caminhos relativos (como imagens) dentro do modelo. Como o navegador não tem o conceito de "diretório atual", é mais seguro especificar isso explicitamente
- O motivo de envolver cada valor com `useMemo` é explicado a seguir

## Uma regra que você deve conhecer: memorize os valores que passa

`ReportPreview` e `useReportDocument` comparam os valores recebidos por **identidade de referência** para decidir se é necessário refazer o layout. Isso é um comportamento intencional da especificação.

```tsx
// Exemplo ruim — o objeto é recriado a cada renderização e, a cada vez, o layout de todas as páginas é refeito
<ReportPreview dataSource={{ rows: myRows }} fonts={{ jp: font }} />

// Exemplo bom — o layout só é refeito quando o conteúdo muda
const dataSource = useMemo(() => ({ rows: myRows }), [myRows])
const fonts = useMemo(() => ({ jp: font }), [font])
<ReportPreview dataSource={dataSource} fonts={fonts} />
```

Isso se aplica a `template`, `dataSource`, `fonts`, `source`, `fontIds`, `connector`, `resolveImage` e `resolveSubreportTemplate`. Em particular, se `connector` for recriado a cada vez, o cache de fontes (mantido por instância do conector) deixa de funcionar, e as fontes acabam sendo obtidas novamente.

## Usos por objetivo

### Quero exibir um modelo local e obter apenas as fontes do servidor — `template` + `fontIds`

Uma configuração como a de um editor, exibindo na hora o modelo que está sendo editado. Quando o modelo é passado diretamente, o `fetchTemplate()` do conector não é chamado, sendo usado apenas para obter as fontes (o `connector` é o mesmo criado no "primeiro passo").

```tsx
<ReportPreview
  template={editingTemplate}
  fontIds={useMemo(() => ['NotoSansJP'], [])}
  connector={connector}
  dataSource={dataSource}
/>
```

### Quero carregar as fontes eu mesmo — `fonts`

Uma configuração em que tanto o modelo quanto as fontes são preparados por conta própria, sem passar pelo servidor. As fontes são carregadas passando os bytes obtidos via `fetch` (ou similar) para `Font.load()`, e associadas a um ID na propriedade `fonts`.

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
    rows: [{ item: 'Peça A', amount: 12000 }],
  }), [])

  if (fonts === null) return <p>Carregando fontes…</p>

  return (
    <ReportPreview
      template={template}
      dataSource={dataSource}
      fonts={fonts}
      loadingFallback={<p>Aplicando layout…</p>}
    />
  )
}
```

A chave (`jp` neste exemplo) deve corresponder ao `fontFamily` do estilo do modelo.

Em resumo, há três formas de fornecer fontes. Este pacote não inclui fontes embutidas nem as obtém automaticamente.

| Método | Quando usar |
| --- | --- |
| `connector` + `source` | Ao exibir um modelo já publicado. As fontes são carregadas automaticamente conforme a lista de IDs de fonte retornada pelo servidor (configuração do primeiro passo) |
| `connector` + `fontIds` | Quando o modelo está disponível localmente, mas as fontes devem ser obtidas do servidor |
| Passar `Font` diretamente em `fonts` | Quando você carrega as fontes por conta própria |

Observe que **você não deve inferir por conta própria quais fontes são necessárias a partir do modelo.** As fontes corretas são as `fontIds` calculadas pelo servidor usando a mesma lógica usada na impressão, e seguir isso é a condição para que a pré-visualização e a impressão coincidam.

### Quero controlar erros e carregamento por conta própria — `useReportDocument()`

Use isso quando quiser tratar o estado você mesmo, em vez de delegar ao componente. `ReportPreview` é apenas um wrapper fino deste hook.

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

Este hook não tem um método para tentar novamente. Se quiser refazer o layout, **recrie a referência** do valor passado como dependência (`template`, `dataSource`, `connector` etc.).

**É importante passar o `fonts` do valor de retorno para `ReportPage`.** Esse é o registro das "fontes realmente usadas para a medição", incluindo tanto as originadas do modelo quanto as trazidas por sub-relatórios. Se não for passado, o cálculo da largura do texto e o glifo realmente desenhado ficarão dessincronizados (o `ReportPreview` faz isso automaticamente internamente).

### Quero renderizar apenas uma página — `<ReportPage>`

Use isso quando quiser implementar a navegação entre páginas por conta própria ou criar miniaturas.

```tsx
<ReportPage page={document.pages[currentPage]} fonts={fonts} images={document.images} scale={0.4} />
```

### Quero exibir páginas grandes de forma fluida — `tileSize`

Divide a página em pequenos blocos (tiles) e os renderiza na ordem em que entram na tela. É eficaz para páginas muito grandes ou com muita transparência, que travariam se desenhadas em um único Canvas.

```tsx
<ReportPage page={page} fonts={fonts} images={images} tileSize={512} />
```

Os blocos não são renderizados até entrarem na tela, e a renderização é executada um por um com intervalos, o que mantém a responsividade da rolagem e da entrada de dados.

**`tileSize` é exclusivo de `<ReportPage>`.** Como não é repassado para `<ReportPreview>`, combine `useReportDocument()` com `<ReportPage>` se quiser usar a renderização em blocos.

### Quero ampliar ou reduzir — `scale`

```tsx
<ReportPreview template={template} dataSource={dataSource} fonts={fonts} scale={1.5} />
```

`scale` é o fator de exibição. A nitidez em telas de alta resolução é tratada separadamente pelo `devicePixelRatio` (por padrão, `window.devicePixelRatio` é usado, então normalmente não é necessário especificar).

## Implementando um `PreviewConnector` você mesmo

Se você não usar o `tsreport-sdk` e preparar seu próprio caminho de obtenção de dados, passe um objeto com os quatro métodos a seguir. **Este pacote não tem nenhum envolvimento em como esses dados são obtidos.**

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
    if (res.status === 404) return null // null quando não for encontrada
    return new Uint8Array(await res.arrayBuffer())
  },

  async resolveImage(ref) {
    // ref é exatamente a string de referência escrita no template. Não adicione regras de interpretação próprias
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

| Método | Condição de chamada | Valor de retorno |
| --- | --- | --- |
| `fetchTemplate(source)` | Quando `source` é especificado sem passar `template`. **Não é chamado** se `template` for passado diretamente | `{ template, fontIds }` |
| `fetchFont(fontId)` | Quando aparece um ID de fonte ainda não tentado (tanto originado do modelo quanto de sub-relatórios) | Os bytes da fonte. **`null` se o ID for desconhecido** |
| `resolveImage(ref)` | Quando a opção `resolveImage` não foi especificada e a imagem não está no cache | Bytes / data URI / string de URL. **`null` se não for encontrado** |
| `fetchSubreportTemplate(ref, context)` | Quando a opção `resolveSubreportTemplate` não foi especificada e o sub-relatório não está no cache | `{ template, fontIds }`. **`null` se a referência for desconhecida** |

Regras a seguir na implementação.

- **`null` significa "não encontrado".** Não é uma exceção. A forma como uma imagem `null` é exibida (exibição de ícone, espaço em branco, erro) é determinada pela especificação `onError` do modelo
- **Erros devem ser retornados como exceções (reject).** Se forem engolidos, a pré-visualização quebra silenciosamente. Exceções rejeitadas chegam diretamente como `error` para quem está usando
- **Não processe o `ref`.** A string escrita no modelo é passada como está. Se adicionar regras de interpretação de caminho no conector, isso causará divergência com o resultado da impressão
- A autenticação é responsabilidade da aplicação. Não projete o conector para ter credenciais próprias (se estiver enviando cookies, deixe isso a cargo do mecanismo do navegador, como em `credentials: 'include'`)

O mesmo ID de fonte **nunca é obtido ou analisado uma segunda vez para a mesma instância de conector** (o cache é mantido mesmo entre componentes). Se o conector for recriado a cada renderização, esse efeito é perdido, então lembre-se sempre de memorizá-lo.

## Como os recursos assíncronos e o layout se encaixam

O layout do `tsreport-core` funciona de forma síncrona, mas a obtenção de recursos no navegador é assíncrona. Essa lacuna é preenchida da seguinte forma.

1. Executa o layout. Ao encontrar imagens ou sub-relatórios ainda não disponíveis, trata-os naquele momento como "ausentes" e, ao mesmo tempo, inicia a obtenção
2. Aguarda a conclusão da obtenção
3. Adiciona os recursos recém-obtidos (e as fontes trazidas por sub-relatórios) e **refaz o layout**
4. Repete até que não haja mais nada novo a obter

Graças a esse processo de convergência, as imagens são posicionadas já com o tamanho real conhecido, e especificações que preservam a proporção, como `retainShape`, são calculadas corretamente. Quem usa a biblioteca não precisa se preocupar com esse comportamento, mas é útil saber que **o layout não fica pronto na primeira tentativa**, pois ajuda a entender o comportamento.

## Referência de API

### `<ReportPreview>`

O único obrigatório é `dataSource`. O modelo é fornecido por `template` ou pela combinação `connector` + `source` (é um erro se nenhum dos dois for fornecido).

| Propriedade | Tipo | Obrigatório | Descrição |
| --- | --- | --- | --- |
| `dataSource` | DataSource | ✓ | Dados a serem inseridos no relatório (`{ rows, parameters?, resources? }`) |
| `template` | ReportTemplate |  | Definição do modelo. Se omitido, é obtido via `connector` + `source` |
| `connector` | PreviewConnector |  | Caminho de obtenção de recursos. Combinado com `source`, também obtém o próprio modelo |
| `source` | PreviewTemplateSource |  | Endereço do modelo publicado (`{ workspace, path, tag }`). Requer `connector` |
| `fontIds` | string[] |  | Lista de IDs de fonte a serem carregados via conector quando `template` é passado diretamente |
| `fonts` | Record<string, Font> |  | Mapa de ID de fonte para `Font`. Usado tanto para medição de largura de texto quanto para renderização |
| `resolveImage` | `(ref: string) => Promise<Uint8Array \| string \| null>` |  | Função para resolver imagens. Se especificada, tem prioridade sobre o `resolveImage` do conector |
| `resolveSubreportTemplate` | SubreportTemplateResolver |  | Função para resolver sub-relatórios (síncrona). Se especificada, tem prioridade sobre o conector |
| `workingDirectory` | string |  | Diretório de referência para referências relativas. No navegador, recomenda-se especificar explicitamente `""` (raiz) |
| `scale` | number |  | Fator de exibição. Padrão: 1 |
| `devicePixelRatio` | number |  | Sobrescrita da densidade de pixels do dispositivo. Padrão: `window.devicePixelRatio` |
| `pageGap` | number |  | Espaçamento vertical entre páginas (em pixels CSS). Padrão: 16 |
| `pageBackground` | string \| null |  | Cor de fundo da página. `null` para não pintar o fundo. Padrão: `#FFFFFF` |
| `loadingFallback` | ReactNode |  | Conteúdo exibido durante o layout. Se omitido, nada é exibido |
| `className` / `style` | string / CSSProperties |  | Aplicado ao contêiner externo. `style` pode sobrescrever o estilo padrão |
| `pageClassName` / `pageStyle` | string / CSSProperties |  | Aplicado ao Canvas de cada página |

Não há propriedades de callback (`onLoad`, `onError` etc.). Em caso de falha, uma exceção é lançada durante a renderização. Se quiser tratar erros por conta própria, use `useReportDocument()`.

### `<ReportPage>`

| Propriedade | Tipo | Obrigatório | Descrição |
| --- | --- | --- | --- |
| `page` | RenderPage | ✓ | Um elemento de `RenderDocument.pages` |
| `fonts` | Record<string, Font> |  | Se especificado, desenha os glifos. Passe o `fonts` retornado por `useReportDocument()` |
| `images` | Record<string, string \| Uint8Array> |  | Passe `RenderDocument.images` diretamente |
| `scale` | number |  | Fator de exibição. Padrão: 1 |
| `devicePixelRatio` | number |  | Sobrescrita da densidade de pixels do dispositivo. Padrão: `window.devicePixelRatio` |
| `background` | string \| null |  | Cor de fundo. `null` para não pintar. Padrão: `#FFFFFF` |
| `tileSize` | number |  | Se especificado, divide a página em blocos deste tamanho (em pixels CSS) e os renderiza na ordem em que entram na tela |
| `className` / `style` | string / CSSProperties |  | Aplicado ao elemento Canvas (ou ao wrapper, quando blocos são usados) |

O número de pixels do Canvas é `largura da página × scale × devicePixelRatio`, e o tamanho em CSS é `largura da página × scale`.

### `useReportDocument(template, dataSource, options?)`

O primeiro argumento é `ReportTemplate` ou `null` (quando obtido via conector).

As opções são sete: `fonts` / `resolveImage` / `resolveSubreportTemplate` / `workingDirectory` / `connector` / `source` / `fontIds`, com o mesmo significado das propriedades homônimas de `ReportPreview`. Itens especificados explicitamente sempre têm prioridade sobre o conector.

O valor de retorno é composto pelos quatro campos a seguir, sempre presentes.

| Campo | Tipo | Descrição |
| --- | --- | --- |
| `document` | RenderDocument \| null | O layout finalizado. `null` durante o carregamento e após uma falha (o resultado bem-sucedido anterior não é mantido) |
| `fonts` | Record<string, Font> \| null | Registro das fontes realmente usadas para a medição. **Passe isso para `ReportPage`** |
| `loading` | boolean | Se o layout ou a obtenção de recursos está em andamento |
| `error` | Error \| null | Motivo da falha. O hook não lança exceções; em vez disso, retorna o valor aqui |

### `createFontMap(fonts)` / `getTextMeasurer(font)`

Funções auxiliares para montar o medidor a ser passado ao `tsreport-core`. Normalmente, usar a propriedade `fonts` já invoca isso internamente, então não é necessário usá-las diretamente. `getTextMeasurer()` retorna o mesmo medidor para o mesmo `Font`, permitindo compartilhar o cache de formatação (shaping).

## Testes

| Comando | Conteúdo |
| --- | --- |
| `npm test` | Testes unitários e de integração (carrega fontes reais no jsdom para verificação) |
| `npm run test:live` | Teste de integração com servidor real, **pressupondo um tsreport-editor em execução e dados de seed** |

O `test:live` reproduz em um único processo a arquitetura de três camadas semelhante à de produção — navegador → endpoint da aplicação → servidor de API — e faz a verificação usando fontes, imagens e sub-relatórios reais.

## Ambiente de execução

- React 18 ou superior / React DOM 18 ou superior (peer dependency)
- tsreport-core (peer dependency)
- Navegador com suporte a Canvas 2D
- Nenhuma dependência de tempo de execução
- Compatível com ESM e CommonJS
- Todas as exportações são componentes cliente (compatível com o App Router do Next.js)

## Projetos relacionados

- [tsreport-core](https://github.com/pontasan/tsreport-core)
- [tsreport-editor](https://github.com/pontasan/tsreport-editor)
- [tsreport-sdk](https://github.com/pontasan/tsreport-sdk)
- [tsreport-react](https://github.com/pontasan/tsreport-react)

## License

O tsreport-react pode ser usado, à escolha do usuário, sob a [MIT License](./LICENSE-MIT) ou a [Apache License 2.0](./LICENSE-APACHE) (SPDX: `MIT OR Apache-2.0`).
