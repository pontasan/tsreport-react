# tsreport-react

[English](./README.md) | [日本語](./README.ja.md) | [简体中文](./README.zh-CN.md) | [繁體中文](./README.zh-TW.md) | [한국어](./README.ko.md) | [Tiếng Việt](./README.vi.md) | [ไทย](./README.th.md) | [Bahasa Indonesia](./README.id.md) | [Deutsch](./README.de.md) | Français | [Español](./README.es.md) | [Português](./README.pt.md) | [العربية](./README.ar.md) | [עברית](./README.he.md)

**Un composant React pour prévisualiser des rapports dans le navigateur. Ce qui s'affiche correspond exactement à la mise en page qui sera imprimée en PDF.**

En passant un modèle (template) et des données à `<ReportPreview>`, les pages sont composées puis dessinées sur un Canvas. La prévisualisation et l'impression (PDF) passent par le même moteur de mise en page, donc le rendu est identique. La récupération des modèles, des polices et des images est déléguée à un « connecteur », de sorte que **dans la configuration minimale, vous n'écrivez même pas de code pour charger les polices**.

## Vue d'ensemble : la relation entre les 4 packages

tsreport est composé de 4 packages. tsreport-react ne prend en charge que « l'affichage dans le navigateur ».

```mermaid
flowchart LR
    subgraph browser["Navigateur"]
        react["tsreport-react\nComposant ReportPreview"]
        coreB["tsreport-core\nMoteur de mise en page et de rendu"]
        react -->|"appel interne"| coreB
    end
    subgraph app["Votre serveur d'application"]
        sdk["tsreport-sdk\ncreatePreviewEndpoint (relais des ressources)\nTsreportClient (demande d'impression PDF)"]
    end
    subgraph rs["Serveur de rapports"]
        editor["tsreport-editor\nCréation et publication de modèles\nGestion des polices/images / API d'impression"]
        coreS["tsreport-core\nGénère le PDF avec le même moteur"]
        editor --> coreS
    end
    react -->|"demande de ressources"| sdk
    sdk -->|"authentifie et transmet"| editor
```

La prévisualisation est dessinée par `tsreport-core` dans le navigateur, et lors de l'impression, le serveur de rapports génère le PDF avec **ce même `tsreport-core`**. C'est ce mécanisme qui garantit que « l'apparence à l'écran et celle du PDF sont identiques ».

| Package | Rôle |
| --- | --- |
| `tsreport-editor` | Le serveur de rapports. Il permet de créer et de publier des modèles dans un éditeur navigateur, de gérer les polices/images, et fournit une API d'impression PDF |
| `tsreport-core` | Le moteur de mise en page et de rendu. **La prévisualisation comme l'impression passent par ce même moteur**, ce qui garantit l'identité entre l'écran et le PDF |
| `tsreport-react` | Fait fonctionner core dans le navigateur et dessine sur un Canvas via un composant React (ce package) |
| `tsreport-sdk` | Le composant qui relie de façon sécurisée le navigateur et le serveur de rapports. Il fournit un « point de relais des ressources » à placer sur le serveur d'application, et un « connecteur » côté navigateur |

tsreport-react lui-même ne connaît ni la communication réseau ni l'authentification. La récupération des ressources est injectée de l'extérieur sous forme de connecteur, et la mise en page ainsi que le rendu sont confiés à core. Il n'a aucune dépendance d'exécution (`tsreport-core` et React sont des peer dependencies).

## Installation

```sh
npm install tsreport-react tsreport-core tsreport-sdk
```

React 18 ou supérieur est requis. Tous les composants et hooks sont fournis en tant que composants clients, ils peuvent donc être utilisés tels quels avec le App Router de Next.js. `tsreport-sdk` s'utilise dans une configuration où les ressources sont récupérées depuis un serveur, comme dans le « premier pas » ci-après (inutile si vous fournissez vous-même toutes les polices et tous les modèles).

## Premier pas : afficher en confiant le travail au connecteur

C'est l'usage le plus simple. En indiquant l'adresse d'un modèle déjà publié sur le serveur de rapports, **le connecteur récupère automatiquement le modèle, les polices et les images**. Vous n'écrivez aucun code pour charger les polices.

Une seule préparation est nécessaire : placer un point de relais des ressources sur votre serveur d'application (cette configuration évite de placer des informations d'authentification dans le navigateur ; elle ne nécessite que quelques lignes — consultez le README de `tsreport-sdk` pour savoir comment le construire).

Côté navigateur, voici comment procéder :

```tsx
import { useMemo } from 'react'
import { ReportPreview } from 'tsreport-react'
import { createEndpointConnector } from 'tsreport-sdk'
import type { ReportTemplate } from 'tsreport-core'

function InvoicePreview() {
  // Connecteur pointant vers l'endpoint relais placé sur le serveur d'application
  const connector = useMemo(() => createEndpointConnector<ReportTemplate>({
    endpoint: '/api/report-preview',
    fetchInit: { credentials: 'include' }, // envoie le cookie de session de l'application
  }), [])

  // Adresse du modèle publié à afficher
  const source = useMemo(() => ({
    workspace: 'clé du workspace',
    path: 'reports/invoice.report',
    tag: 'v1',
  }), [])

  // Données à injecter dans le rapport
  const dataSource = useMemo(() => ({
    rows: [{ item: 'Pièce A', amount: 12000 }],
  }), [])

  return (
    <ReportPreview
      connector={connector}
      source={source}
      dataSource={dataSource}
      workingDirectory=""
      loadingFallback={<p>Chargement…</p>}
    />
  )
}
```

C'est tout : le serveur répond avec la liste des polices nécessaires au modèle, le connecteur les récupère, et les pages mises en page s'affichent.

- `workingDirectory=""` fixe la racine de l'espace de travail comme base pour les chemins relatifs (images, etc.) contenus dans le modèle. Le navigateur n'ayant pas de notion de « répertoire courant », il est plus sûr de le préciser explicitement
- La raison pour laquelle chaque valeur est enveloppée dans `useMemo` est expliquée dans la section suivante

## Une règle à absolument connaître : mémoïsez les valeurs que vous transmettez

`ReportPreview` et `useReportDocument` comparent les valeurs reçues par **identité de référence** pour déterminer si une nouvelle mise en page est nécessaire. Il s'agit d'un comportement voulu, pas d'un détail d'implémentation.

```tsx
// Mauvais exemple — les objets sont recréés à chaque rendu, ce qui relance à chaque fois la mise en page de toutes les pages
<ReportPreview dataSource={{ rows: myRows }} fonts={{ jp: font }} />

// Bon exemple — la mise en page n'est relancée que lorsque le contenu change
const dataSource = useMemo(() => ({ rows: myRows }), [myRows])
const fonts = useMemo(() => ({ jp: font }), [font])
<ReportPreview dataSource={dataSource} fonts={fonts} />
```

Sont concernés : `template`, `dataSource`, `fonts`, `source`, `fontIds`, `connector`, `resolveImage` et `resolveSubreportTemplate`. En particulier, si `connector` est recréé à chaque fois, le cache des polices (conservé par instance de connecteur) ne fonctionne plus et les polices doivent être récupérées à nouveau.

## Utilisations selon l'objectif

### Afficher un modèle local et ne récupérer que les polices depuis le serveur — `template` + `fontIds`

Une configuration où, comme dans un éditeur, le modèle en cours d'édition est affiché directement. Lorsque `template` est transmis directement, la méthode `fetchTemplate()` du connecteur n'est **pas** appelée ; elle n'est utilisée que pour récupérer les polices (le `connector` est le même que celui créé dans le « premier pas »).

```tsx
<ReportPreview
  template={editingTemplate}
  fontIds={useMemo(() => ['NotoSansJP'], [])}
  connector={connector}
  dataSource={dataSource}
/>
```

### Charger soi-même les polices — `fonts`

Une configuration où modèle et polices sont tous deux fournis par vos soins, sans passer par un serveur. Les polices sont chargées en passant les octets récupérés (par exemple via `fetch`) à `Font.load()`, puis transmises via la propriété `fonts`, associées à un identifiant.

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
    rows: [{ item: 'Pièce A', amount: 12000 }],
  }), [])

  if (fonts === null) return <p>Chargement de la police…</p>

  return (
    <ReportPreview
      template={template}
      dataSource={dataSource}
      fonts={fonts}
      loadingFallback={<p>Mise en page en cours…</p>}
    />
  )
}
```

La clé (`jp` dans cet exemple) doit correspondre au `fontFamily` défini dans le style du modèle.

En résumé, il existe trois façons de fournir les polices. Ce package lui-même n'embarque aucune police et n'en récupère aucune automatiquement.

| Méthode | Cas d'usage |
| --- | --- |
| `connector` + `source` | Pour afficher un modèle déjà publié. Le chargement se fait automatiquement selon la liste des identifiants de polices renvoyée par le serveur (configuration du premier pas) |
| `connector` + `fontIds` | Le modèle est disponible localement, seules les polices sont récupérées depuis le serveur |
| Passer directement des `Font` via `fonts` | Les polices sont chargées par vos propres soins |

Notez bien que **vous ne devez pas déduire vous-même les polices nécessaires à partir du modèle.** Le choix des polices à utiliser est déterminé par le `fontIds` calculé par le serveur selon la même logique qu'à l'impression, et c'est le respect de cette liste qui garantit la cohérence entre la prévisualisation et l'impression.

### Contrôler soi-même les erreurs et le chargement — `useReportDocument()`

À utiliser lorsque vous souhaitez gérer l'état vous-même plutôt que de le confier au composant. `ReportPreview` n'est qu'une fine enveloppe autour de ce hook.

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
      <p>{document.pages.length} pages</p>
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

Ce hook ne propose aucune méthode de nouvelle tentative. Pour relancer la mise en page, **recréez la référence** des valeurs passées en dépendance (`template`, `dataSource`, `connector`, etc.).

**Il est important de transmettre le `fonts` renvoyé à `ReportPage`.** Il s'agit du registre des « polices effectivement utilisées pour la mesure », y compris celles chargées via le connecteur ou apportées par des sous-rapports. Sans cela, le calcul de la largeur du texte et les glyphes réellement dessinés seraient décalés (`ReportPreview` le fait automatiquement en interne).

### Ne dessiner qu'une seule page — `<ReportPage>`

À utiliser lorsque vous implémentez vous-même la pagination, ou pour générer des miniatures.

```tsx
<ReportPage page={document.pages[currentPage]} fonts={fonts} images={document.images} scale={0.4} />
```

### Afficher de grandes pages de manière fluide — `tileSize`

Divise la page en petites tuiles et les dessine dans l'ordre où elles entrent dans le champ de vision. Utile pour des pages très volumineuses ou riches en transparence, qui figeraient l'interface si elles étaient dessinées sur un seul Canvas.

```tsx
<ReportPage page={page} fonts={fonts} images={images} tileSize={512} />
```

Les tuiles ne sont dessinées que lorsqu'elles entrent dans le champ de vision, et le rendu s'exécute tuile par tuile avec des intervalles, ce qui préserve la réactivité du défilement et des saisies.

**`tileSize` est réservé à `<ReportPage>`.** Cette propriété n'est pas transmise à `<ReportPreview>` ; si vous souhaitez utiliser le rendu par tuiles, combinez `useReportDocument()` et `<ReportPage>`.

### Agrandir ou réduire l'affichage — `scale`

```tsx
<ReportPreview template={template} dataSource={dataSource} fonts={fonts} scale={1.5} />
```

`scale` est le facteur d'échelle d'affichage. La netteté sur les écrans haute résolution est gérée séparément par `devicePixelRatio` (comme `window.devicePixelRatio` est utilisé par défaut, il n'est généralement pas nécessaire de le préciser).

## Implémenter soi-même un `PreviewConnector`

Si vous n'utilisez pas `tsreport-sdk` et souhaitez mettre en place votre propre voie de récupération, transmettez un objet possédant les 4 méthodes suivantes. **Ce package ne s'implique en aucun cas dans la manière dont ces méthodes récupèrent les données.**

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
    if (res.status === 404) return null // null si introuvable
    return new Uint8Array(await res.arrayBuffer())
  },

  async resolveImage(ref) {
    // ref est la chaîne de référence telle qu'écrite dans le modèle. Ne pas y ajouter de règles d'interprétation propres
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

| Méthode | Condition d'appel | Valeur de retour |
| --- | --- | --- |
| `fetchTemplate(source)` | Appelée quand `source` est indiqué sans transmettre `template`. Si `template` est transmis directement, elle n'est **pas** appelée | `{ template, fontIds }` |
| `fetchFont(fontId)` | Appelée quand un identifiant de police pas encore essayé apparaît (que ce soit issu du modèle ou d'un sous-rapport) | Les octets de la police. **`null` si l'identifiant est inconnu** |
| `resolveImage(ref)` | Appelée quand l'option `resolveImage` n'est pas définie et que l'image n'est pas en cache | Octets, data URI ou chaîne d'URL. **`null` si introuvable** |
| `fetchSubreportTemplate(ref, context)` | Appelée quand l'option `resolveSubreportTemplate` n'est pas définie et que le sous-rapport n'est pas en cache | `{ template, fontIds }`. **`null` si la référence est inconnue** |

Règles à respecter lors de l'implémentation :

- **`null` signifie « introuvable ».** Ce n'est pas une exception. L'apparence lorsque l'image est `null` (icône affichée, espace vide, erreur) est déterminée par l'option `onError` du modèle
- **Les erreurs doivent être renvoyées sous forme d'exception (reject).** Les avaler silencieusement casse la prévisualisation sans avertissement. L'exception rejetée est transmise telle quelle en tant que `error` à l'appelant
- **Ne modifiez pas `ref`.** La chaîne écrite dans le modèle est transmise telle quelle. Si vous ajoutez vos propres règles d'interprétation de chemin côté connecteur, le résultat divergera de celui de l'impression
- L'authentification relève de la responsabilité de l'application. Ne concevez pas le connecteur pour qu'il porte lui-même les identifiants (si vous envoyez des cookies, laissez le mécanisme du navigateur s'en charger, par exemple via `credentials: 'include'`)

Un même identifiant de police **n'est jamais récupéré ni analysé une seconde fois pour la même instance de connecteur** (le cache est partagé même entre plusieurs composants). Si le connecteur est recréé à chaque rendu, cet effet est perdu — pensez donc toujours à le mémoïser.

## Comment les ressources asynchrones et la mise en page s'articulent

La mise en page de `tsreport-core` fonctionne de manière synchrone, mais la récupération des ressources dans le navigateur est asynchrone. Cet écart est comblé de la manière suivante :

1. La mise en page est exécutée. Lorsqu'une image ou un sous-rapport pas encore disponible localement est rencontré, il est traité sur le moment comme « absent » tout en lançant sa récupération
2. On attend la fin de la récupération
3. On relance **une nouvelle mise en page**, en y ajoutant les ressources nouvellement obtenues (ainsi que les polices apportées par les sous-rapports)
4. On répète jusqu'à ce qu'il n'y ait plus rien de nouveau à récupérer

Grâce à ce processus de convergence, les images sont positionnées une fois leurs dimensions réelles connues, et les options comme `retainShape`, qui préservent le rapport largeur/hauteur, sont calculées correctement. L'utilisateur n'a pas besoin d'être conscient de ce comportement, mais **savoir que le résultat n'est pas complet dès la première passe** aide à mieux comprendre le fonctionnement.

## Référence de l'API

### `<ReportPreview>`

Seul `dataSource` est requis. Le modèle est fourni soit via `template`, soit via `connector` + `source` (une erreur survient si aucun des deux n'est fourni).

| Propriété | Type | Requis | Description |
| --- | --- | --- | --- |
| `dataSource` | DataSource | ✓ | Données à injecter dans le rapport (`{ rows, parameters?, resources? }`) |
| `template` | ReportTemplate |  | Définition du modèle. Si omis, récupéré via `connector` + `source` |
| `connector` | PreviewConnector |  | Voie de récupération des ressources. Combiné avec `source`, récupère aussi le modèle lui-même |
| `source` | PreviewTemplateSource |  | Adresse du modèle publié (`{ workspace, path, tag }`). Nécessite `connector` |
| `fontIds` | string[] |  | Liste des identifiants de polices à charger via le connecteur, quand `template` est transmis directement |
| `fonts` | Record<string, Font> |  | Identifiant de police → `Font`. Utilisé à la fois pour la mesure du texte et pour le rendu |
| `resolveImage` | `(ref: string) => Promise<Uint8Array \| string \| null>` |  | Fonction de résolution d'image. Si spécifiée, prioritaire sur le `resolveImage` du connecteur |
| `resolveSubreportTemplate` | SubreportTemplateResolver |  | Fonction de résolution des sous-rapports (synchrone). Si spécifiée, prioritaire sur le connecteur |
| `workingDirectory` | string |  | Répertoire de référence pour les chemins relatifs. Dans le navigateur, il est recommandé d'indiquer explicitement `""` (racine) |
| `scale` | number |  | Facteur d'échelle d'affichage. Défaut : 1 |
| `devicePixelRatio` | number |  | Surcharge de la densité de pixels de l'appareil. Défaut : `window.devicePixelRatio` |
| `pageGap` | number |  | Espacement vertical entre les pages (pixels CSS). Défaut : 16 |
| `pageBackground` | string \| null |  | Couleur de fond de la page. `null` pour ne pas colorer le fond. Défaut : `#FFFFFF` |
| `loadingFallback` | ReactNode |  | Contenu affiché pendant la mise en page. Si omis, rien n'est affiché |
| `className` / `style` | string / CSSProperties |  | Appliqué au conteneur extérieur. `style` peut écraser le style par défaut |
| `pageClassName` / `pageStyle` | string / CSSProperties |  | Appliqué au Canvas de chaque page |

Il n'existe pas de propriétés de rappel (`onLoad`, `onError`, etc.). En cas d'échec, une exception est levée pendant le rendu. Si vous souhaitez gérer les erreurs vous-même, utilisez `useReportDocument()`.

### `<ReportPage>`

| Propriété | Type | Requis | Description |
| --- | --- | --- | --- |
| `page` | RenderPage | ✓ | Un élément de `RenderDocument.pages` |
| `fonts` | Record<string, Font> |  | Si spécifié, dessine les glyphes. Transmettez le `fonts` renvoyé par `useReportDocument()` |
| `images` | Record<string, string \| Uint8Array> |  | Transmettez `RenderDocument.images` tel quel |
| `scale` | number |  | Facteur d'échelle d'affichage. Défaut : 1 |
| `devicePixelRatio` | number |  | Surcharge de la densité de pixels de l'appareil. Défaut : `window.devicePixelRatio` |
| `background` | string \| null |  | Couleur de fond. `null` pour ne pas colorer. Défaut : `#FFFFFF` |
| `tileSize` | number |  | Si spécifié, divise la page en tuiles de cette taille (pixels CSS) et les dessine dans l'ordre où elles entrent dans le champ de vision |
| `className` / `style` | string / CSSProperties |  | Appliqué à l'élément Canvas (ou à l'enveloppe si les tuiles sont utilisées) |

Le nombre de pixels du Canvas est égal à `largeur de la page × scale × devicePixelRatio`, et la taille en CSS est `largeur de la page × scale`.

### `useReportDocument(template, dataSource, options?)`

Le premier argument est un `ReportTemplate` ou `null` (pour une récupération via connecteur).

Les options sont `fonts` / `resolveImage` / `resolveSubreportTemplate` / `workingDirectory` / `connector` / `source` / `fontIds`, soit 7 propriétés, dont le sens est identique aux propriétés de même nom de `ReportPreview`. Toute valeur explicitement indiquée est toujours prioritaire sur le connecteur.

La valeur de retour comprend toujours les 4 champs suivants, tous présents en permanence.

| Champ | Type | Description |
| --- | --- | --- |
| `document` | RenderDocument \| null | La mise en page terminée. `null` pendant le chargement et après un échec (le résultat réussi précédent n'est pas conservé) |
| `fonts` | Record<string, Font> \| null | Le registre des polices effectivement utilisées pour la mesure. **À transmettre à `ReportPage`** |
| `loading` | boolean | Indique si la mise en page ou la récupération des ressources est en cours |
| `error` | Error \| null | La raison de l'échec. Le hook ne lève pas d'exception ; il la place ici et la renvoie |

### `createFontMap(fonts)` / `getTextMeasurer(font)`

Fonctions auxiliaires pour construire les outils de mesure transmis à `tsreport-core`. En général, elles sont appelées en interne dès que la propriété `fonts` est utilisée, il n'est donc pas nécessaire de les utiliser directement. `getTextMeasurer()` renvoie le même outil de mesure pour un même `Font`, ce qui permet de partager le cache de mise en forme (shaping).

## Tests

| Commande | Contenu |
| --- | --- |
| `npm test` | Tests unitaires et d'intégration (chargement et vérification de polices réelles sous jsdom) |
| `npm run test:live` | Tests d'intégration avec un serveur réel, **présupposant une instance tsreport-editor active et des données de départ (seed)** |

`test:live` reproduit en un seul processus une architecture à 3 couches similaire à la production (navigateur → point de terminaison de l'application → serveur API), et effectue la vérification avec de vraies polices, images et sous-rapports.

## Environnement d'exécution

- React 18 ou supérieur / React DOM 18 ou supérieur (peer dependency)
- tsreport-core (peer dependency)
- Un navigateur prenant en charge Canvas 2D
- Aucune dépendance d'exécution
- Compatible ESM et CommonJS
- Tous les exports sont des composants clients (compatible avec le App Router de Next.js)

## Projets associés

- [tsreport-core](https://github.com/pontasan/tsreport-core)
- [tsreport-editor](https://github.com/pontasan/tsreport-editor)
- [tsreport-sdk](https://github.com/pontasan/tsreport-sdk)
- [tsreport-react](https://github.com/pontasan/tsreport-react)

## License

tsreport-react peut être utilisé, au choix de l'utilisateur, sous [MIT License](./LICENSE-MIT) ou sous [Apache License 2.0](./LICENSE-APACHE) (SPDX : `MIT OR Apache-2.0`).
