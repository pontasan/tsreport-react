# tsreport-react

[English](./README.md) | [日本語](./README.ja.md) | [简体中文](./README.zh-CN.md) | [繁體中文](./README.zh-TW.md) | [한국어](./README.ko.md) | [Tiếng Việt](./README.vi.md) | [ไทย](./README.th.md) | Bahasa Indonesia | [Deutsch](./README.de.md) | [Français](./README.fr.md) | [Español](./README.es.md) | [Português](./README.pt.md) | [العربية](./README.ar.md) | [עברית](./README.he.md)

**Komponen React untuk menampilkan pratinjau laporan di browser. Yang ditampilkan adalah tata letak yang sama persis dengan yang akan dicetak sebagai PDF.**

Dengan meneruskan template dan data ke `<ReportPreview>`, halaman akan disusun dan digambar ke Canvas. Karena pratinjau dan pencetakan (PDF) melalui mesin tata letak yang sama, tampilannya akan konsisten. Pengambilan template, font, dan gambar diserahkan ke "connector", sehingga **pada konfigurasi minimal Anda bahkan tidak perlu menulis kode untuk memuat font**.

## Gambaran besar: hubungan antara 4 paket

tsreport terdiri dari 4 paket. Yang menjadi tanggung jawab tsreport-react hanyalah "tampilan di browser".

```mermaid
flowchart LR
    subgraph browser["Browser"]
        react["tsreport-react\nKomponen ReportPreview"]
        coreB["tsreport-core\nMesin tata letak & rendering"]
        react -->|"dipanggil secara internal"| coreB
    end
    subgraph app["Server aplikasi Anda"]
        sdk["tsreport-sdk\ncreatePreviewEndpoint（relai materi）\nTsreportClient（permintaan pencetakan PDF）"]
    end
    subgraph rs["Server laporan"]
        editor["tsreport-editor\nPembuatan & publikasi template\nManajemen font/gambar & API pencetakan"]
        coreS["tsreport-core\nMenghasilkan PDF dengan mesin yang sama"]
        editor --> coreS
    end
    react -->|"meminta materi"| sdk
    sdk -->|"autentikasi & teruskan"| editor
```

Pratinjau digambar oleh `tsreport-core` di dalam browser, dan saat pencetakan, sisi server laporan menghasilkan PDF menggunakan **`tsreport-core` yang sama**. Inilah mekanisme di balik "tampilan layar dan PDF selalu konsisten".

| Paket | Peran |
| --- | --- |
| `tsreport-editor` | Server laporan. Membuat dan mempublikasikan template melalui editor di browser, mengelola font/gambar, serta menyediakan API pencetakan PDF |
| `tsreport-core` | Mesin tata letak & rendering. **Pratinjau maupun pencetakan sama-sama melalui mesin yang sama ini**, sehingga tampilan layar dan PDF konsisten |
| `tsreport-react` | Komponen React yang menjalankan core di browser dan menggambarnya ke Canvas (paket ini) |
| `tsreport-sdk` | Komponen yang menghubungkan browser dan server laporan secara aman. Menyediakan "endpoint relai materi" yang ditempatkan di server aplikasi, serta "connector" untuk browser |

tsreport-react sendiri tidak mengetahui apa pun tentang komunikasi maupun autentikasi. Pengambilan materi disuntikkan dari luar sebagai connector, dan tata letak beserta rendering diserahkan ke core. Paket dependensi saat runtime nol (`tsreport-core` dan React adalah peer dependency).

## Instalasi

```sh
npm install tsreport-react tsreport-core tsreport-sdk
```

React 18 ke atas diperlukan. Karena semua komponen dan hook disediakan sebagai client component, Anda juga bisa langsung menggunakannya di Next.js App Router. `tsreport-sdk` digunakan pada konfigurasi yang mengambil materi dari server seperti pada "Langkah pertama" berikutnya (tidak diperlukan jika Anda menyiapkan sendiri semua font dan template).

## Langkah pertama: menampilkan dengan menyerahkan tugas ke connector

Ini adalah cara penggunaan paling sederhana. Dengan menentukan alamat template yang sudah dipublikasikan di server laporan, **connector akan otomatis mengambil template, font, maupun gambar sekaligus**. Anda tidak perlu menulis kode untuk memuat font.

Hanya diperlukan satu persiapan. Tempatkan endpoint relai materi di server aplikasi Anda (konfigurasi ini untuk tidak menempatkan informasi autentikasi di browser. Cukup beberapa baris kode saja — lihat README `tsreport-sdk` untuk cara membuatnya).

Berikut sisi browsernya.

```tsx
import { useMemo } from 'react'
import { ReportPreview } from 'tsreport-react'
import { createEndpointConnector } from 'tsreport-sdk'
import type { ReportTemplate } from 'tsreport-core'

function InvoicePreview() {
  // Konektor yang menunjuk ke endpoint relai yang ditempatkan di server aplikasi
  const connector = useMemo(() => createEndpointConnector<ReportTemplate>({
    endpoint: '/api/report-preview',
    fetchInit: { credentials: 'include' }, // Mengirim cookie sesi aplikasi
  }), [])

  // Alamat templat terpublikasi yang akan ditampilkan
  const source = useMemo(() => ({
    workspace: 'kunci workspace',
    path: 'reports/invoice.report',
    tag: 'v1',
  }), [])

  // Data yang akan diisikan ke laporan
  const dataSource = useMemo(() => ({
    rows: [{ item: 'Komponen A', amount: 12000 }],
  }), [])

  return (
    <ReportPreview
      connector={connector}
      source={source}
      dataSource={dataSource}
      workingDirectory=""
      loadingFallback={<p>Sedang memuat…</p>}
    />
  )
}
```

Hanya dengan ini, server akan menjawab daftar font yang dibutuhkan oleh template, connector akan mengambilnya, dan halaman yang sudah diberi tata letak akan ditampilkan.

- `workingDirectory=""` adalah penentuan agar acuan path relatif di dalam template (seperti gambar) tetap pada root workspace. Karena browser tidak memiliki konsep "direktori saat ini", lebih aman untuk menentukannya secara eksplisit
- Alasan setiap nilai dibungkus dengan `useMemo` dijelaskan pada bagian berikutnya

## Aturan yang wajib diketahui: memoisasi nilai yang diteruskan

`ReportPreview` dan `useReportDocument` membandingkan nilai yang diterima berdasarkan **kesamaan referensi** untuk menentukan perlu-tidaknya tata letak ulang. Ini adalah perilaku yang memang disengaja sebagai spesifikasi.

```tsx
// Contoh buruk — objek dibuat ulang pada setiap render, dan setiap kali itu seluruh halaman ditata letak ulang
<ReportPreview dataSource={{ rows: myRows }} fonts={{ jp: font }} />

// Contoh baik — tata letak ulang hanya terjadi saat isinya berubah
const dataSource = useMemo(() => ({ rows: myRows }), [myRows])
const fonts = useMemo(() => ({ jp: font }), [font])
<ReportPreview dataSource={dataSource} fonts={fonts} />
```

Yang perlu diperhatikan adalah `template`, `dataSource`, `fonts`, `source`, `fontIds`, `connector`, `resolveImage`, `resolveSubreportTemplate`. Terutama untuk `connector`, jika dibuat ulang setiap kali, cache font (yang disimpan per instance connector) tidak akan berfungsi, sehingga font akan diambil ulang.

## Cara penggunaan berdasarkan tujuan

### Ingin menampilkan template lokal, tetapi hanya font yang diambil dari server — `template` + `fontIds`

Konfigurasi untuk menampilkan template yang sedang diedit secara langsung, seperti pada editor. Jika template diteruskan secara langsung, `fetchTemplate()` milik connector tidak akan dipanggil, dan connector hanya digunakan untuk mengambil font (`connector` sama dengan yang dibuat pada "Langkah pertama").

```tsx
<ReportPreview
  template={editingTemplate}
  fontIds={useMemo(() => ['NotoSansJP'], [])}
  connector={connector}
  dataSource={dataSource}
/>
```

### Ingin memuat font sendiri juga — `fonts`

Konfigurasi di mana template maupun font disiapkan sendiri tanpa melalui server. Font dimuat dengan meneruskan byte array yang diambil melalui `fetch` atau sejenisnya ke `Font.load()`, lalu diteruskan ke properti `fonts` dengan dipetakan ke ID-nya.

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
    rows: [{ item: 'Komponen A', amount: 12000 }],
  }), [])

  if (fonts === null) return <p>Sedang memuat font…</p>

  return (
    <ReportPreview
      template={template}
      dataSource={dataSource}
      fonts={fonts}
      loadingFallback={<p>Sedang menata letak…</p>}
    />
  )
}
```

Key (dalam contoh ini `jp`) dipetakan sesuai dengan `fontFamily` pada style template.

Sebagai rangkuman, ada 3 cara penyediaan font. Paket ini sendiri tidak menyertakan font apa pun dan tidak mengambilnya secara otomatis.

| Cara | Situasi penggunaan |
| --- | --- |
| `connector` + `source` | Ketika menampilkan template yang sudah dipublikasikan. Dimuat secara otomatis sesuai daftar ID font yang dikembalikan server (konfigurasi pada Langkah pertama) |
| `connector` + `fontIds` | Ketika template sudah tersedia di lokal, dan hanya font yang diambil dari server |
| Meneruskan `Font` langsung ke `fonts` | Ketika font dimuat sendiri |

Perlu dicatat, **jangan pernah menebak sendiri font yang dibutuhkan berdasarkan template.** Font mana yang digunakan ditentukan oleh `fontIds` yang dihitung server dengan logika yang sama seperti saat pencetakan, dan itulah jawaban yang benar — mengikutinya adalah syarat agar pratinjau dan hasil cetak konsisten.

### Ingin mengontrol sendiri error dan loading — `useReportDocument()`

Digunakan ketika Anda ingin menangani state sendiri, bukan menyerahkannya ke komponen. `ReportPreview` adalah wrapper tipis dari hook ini.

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
      <p>{document.pages.length} halaman</p>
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

Hook ini tidak memiliki method untuk mencoba ulang. Jika ingin melakukan tata letak ulang, **buat ulang referensi** nilai yang diteruskan sebagai dependensi (`template`, `dataSource`, `connector`, dll).

**Yang penting adalah meneruskan `fonts` dari nilai kembalian ke `ReportPage`.** Ini adalah catatan "font yang benar-benar digunakan untuk pengukuran", termasuk yang dimuat melalui connector maupun yang dibawa oleh subreport. Jika ini tidak diteruskan, perhitungan lebar karakter akan tidak konsisten dengan bentuk huruf yang sebenarnya digambar (`ReportPreview` melakukan ini secara otomatis di dalamnya).

### Ingin menggambar satu halaman saja — `<ReportPage>`

Digunakan ketika Anda mengimplementasikan sendiri navigasi halaman, atau membuat thumbnail.

```tsx
<ReportPage page={document.pages[currentPage]} fonts={fonts} images={document.images} scale={0.4} />
```

### Ingin menampilkan halaman besar dengan mulus — `tileSize`

Membagi halaman menjadi tile-tile kecil, dan menggambar secara berurutan dari tile yang masuk ke layar. Efektif untuk halaman yang sangat besar atau halaman dengan banyak transparansi yang akan macet jika digambar dalam satu Canvas.

```tsx
<ReportPage page={page} fonts={fonts} images={images} tileSize={512} />
```

Tile tidak digambar sampai masuk ke layar, dan penggambaran dijalankan satu per satu dengan jeda, sehingga responsivitas scroll dan input tetap terjaga.

**`tileSize` khusus untuk `<ReportPage>`.** Karena tidak diteruskan ke `<ReportPreview>`, gunakan kombinasi `useReportDocument()` dan `<ReportPage>` jika Anda ingin menggunakan rendering tile.

### Ingin memperbesar/memperkecil — `scale`

```tsx
<ReportPreview template={template} dataSource={dataSource} fonts={fonts} scale={1.5} />
```

`scale` adalah rasio tampilan. Ketajaman pada layar beresolusi tinggi ditangani secara terpisah oleh `devicePixelRatio` (karena secara default menggunakan `window.devicePixelRatio`, biasanya tidak perlu ditentukan).

## Mengimplementasikan `PreviewConnector` sendiri

Jika Anda tidak menggunakan `tsreport-sdk` dan menyiapkan jalur pengambilan data sendiri, teruskan objek yang memiliki 4 method berikut. **Paket ini sama sekali tidak ikut campur dengan cara method-method ini mengambil data.**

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
    if (res.status === 404) return null // null jika tidak ditemukan
    return new Uint8Array(await res.arrayBuffer())
  },

  async resolveImage(ref) {
    // ref adalah string referensi persis seperti yang tertulis di templat. Jangan menambahkan aturan interpretasi sendiri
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

| Method | Kondisi pemanggilan | Nilai kembalian |
| --- | --- | --- |
| `fetchTemplate(source)` | Ketika `source` ditentukan tanpa meneruskan `template`. Jika `template` diteruskan langsung, method ini **tidak dipanggil** | `{ template, fontIds }` |
| `fetchFont(fontId)` | Ketika muncul ID font yang belum pernah dicoba (baik yang berasal dari template maupun dari subreport) | Byte array font. **`null` jika ID tidak dikenal** |
| `resolveImage(ref)` | Ketika opsi `resolveImage` tidak ditentukan, dan gambar belum ada di cache | Byte array / data URI / string URL. **`null` jika tidak ditemukan** |
| `fetchSubreportTemplate(ref, context)` | Ketika opsi `resolveSubreportTemplate` tidak ditentukan, dan subreport belum ada di cache | `{ template, fontIds }`. **`null` jika referensi tidak dikenal** |

Aturan yang perlu diperhatikan saat mengimplementasikan:

- **`null` berarti "tidak ditemukan".** Bukan exception. Bagaimana tampilannya ketika gambar bernilai `null` (menampilkan ikon, kosong, atau error) ditentukan oleh spesifikasi `onError` di sisi template
- **Kembalikan error sebagai exception (reject).** Jika ditelan begitu saja, pratinjau akan rusak secara diam-diam. Exception yang di-reject akan diteruskan apa adanya sebagai `error` ke pihak yang menggunakannya
- **Jangan mengolah `ref`.** String yang ditulis dalam template diteruskan apa adanya. Jika aturan interpretasi path ditambahkan di sisi connector, hasilnya akan berbeda dari hasil cetak
- Autentikasi adalah tanggung jawab aplikasi. Jangan merancang agar connector itu sendiri memegang kredensial (jika mengirim cookie, serahkan pada mekanisme browser seperti `credentials: 'include'`)

ID font yang sama **tidak akan diambil dan diparsing dua kali selama menggunakan instance connector yang sama** (di-cache lintas komponen). Karena efek ini akan hilang jika connector dibuat ulang setiap render, pastikan untuk memoisasinya.

## Bagaimana materi asinkron dan tata letak saling bekerja sama

Tata letak `tsreport-core` bekerja secara sinkron, tetapi pengambilan materi di browser bersifat asinkron. Celah ini diisi dengan cara berikut.

1. Menjalankan tata letak. Ketika menemukan gambar atau subreport yang belum tersedia, hal itu diperlakukan sebagai "tidak ada" untuk sementara, sambil memulai pengambilannya
2. Menunggu pengambilan selesai
3. Menambahkan materi yang baru diperoleh (serta font yang dibawa oleh subreport), lalu **melakukan tata letak sekali lagi**
4. Mengulangi sampai tidak ada lagi yang perlu diambil

Berkat proses konvergensi ini, gambar ditempatkan setelah ukuran sebenarnya diketahui, dan spesifikasi seperti `retainShape` yang mempertahankan rasio aspek juga dihitung dengan benar. Pengguna tidak perlu menyadari perilaku ini, tetapi mengetahui bahwa **tata letak tidak selesai dalam satu kali proses pertama** akan memudahkan Anda memahami perilakunya.

## Referensi API

### `<ReportPreview>`

Hanya `dataSource` yang wajib. Template diberikan melalui salah satu dari `template` atau `connector` + `source` (akan terjadi error jika keduanya tidak ada).

| Properti | Tipe | Wajib | Deskripsi |
| --- | --- | --- | --- |
| `dataSource` | DataSource | ✓ | Data yang dialirkan ke laporan (`{ rows, parameters?, resources? }`) |
| `template` | ReportTemplate |  | Definisi template. Jika dikosongkan, diambil melalui `connector` + `source` |
| `connector` | PreviewConnector |  | Jalur pengambilan materi. Jika digunakan bersama `source`, template itu sendiri juga akan diambil |
| `source` | PreviewTemplateSource |  | Alamat template publik (`{ workspace, path, tag }`). Memerlukan `connector` |
| `fontIds` | string[] |  | Daftar ID font yang akan dimuat melalui connector, ketika `template` diteruskan langsung |
| `fonts` | Record<string, Font> |  | ID font → `Font`. Digunakan baik untuk pengukuran lebar karakter maupun rendering |
| `resolveImage` | `(ref: string) => Promise<Uint8Array \| string \| null>` |  | Fungsi untuk menyelesaikan gambar. Jika ditentukan, akan diprioritaskan di atas `resolveImage` milik connector |
| `resolveSubreportTemplate` | SubreportTemplateResolver |  | Fungsi untuk menyelesaikan subreport (sinkron). Jika ditentukan, akan diprioritaskan di atas connector |
| `workingDirectory` | string |  | Direktori acuan untuk referensi relatif. Di browser, disarankan menentukan `""` (root) secara eksplisit |
| `scale` | number |  | Rasio tampilan. Default: 1 |
| `devicePixelRatio` | number |  | Override kepadatan piksel perangkat. Default: `window.devicePixelRatio` |
| `pageGap` | number |  | Jarak vertikal antar halaman (piksel CSS). Default: 16 |
| `pageBackground` | string \| null |  | Warna latar belakang halaman. `null` untuk tidak mewarnai latar. Default: `#FFFFFF` |
| `loadingFallback` | ReactNode |  | Konten yang ditampilkan selama tata letak berlangsung. Jika dikosongkan, tidak ada yang ditampilkan |
| `className` / `style` | string / CSSProperties |  | Diterapkan pada container terluar. `style` dapat menimpa style default |
| `pageClassName` / `pageStyle` | string / CSSProperties |  | Diterapkan pada Canvas masing-masing halaman |

Tidak ada properti callback (seperti `onLoad`, `onError`). Saat gagal, exception akan dilemparkan selama render. Jika Anda ingin menangani error sendiri, gunakan `useReportDocument()`.

### `<ReportPage>`

| Properti | Tipe | Wajib | Deskripsi |
| --- | --- | --- | --- |
| `page` | RenderPage | ✓ | Satu elemen dari `RenderDocument.pages` |
| `fonts` | Record<string, Font> |  | Jika ditentukan, akan menggambar bentuk huruf. Teruskan `fonts` yang dikembalikan oleh `useReportDocument()` |
| `images` | Record<string, string \| Uint8Array> |  | Teruskan `RenderDocument.images` apa adanya |
| `scale` | number |  | Rasio tampilan. Default: 1 |
| `devicePixelRatio` | number |  | Override kepadatan piksel perangkat. Default: `window.devicePixelRatio` |
| `background` | string \| null |  | Warna latar belakang. `null` untuk tidak mewarnai. Default: `#FFFFFF` |
| `tileSize` | number |  | Jika ditentukan, halaman dibagi menjadi tile seukuran ini (piksel CSS), dan digambar sesuai urutan masuk ke layar |
| `className` / `style` | string / CSSProperties |  | Diterapkan pada elemen Canvas (wrapper jika menggunakan tile) |

Jumlah piksel Canvas adalah `lebar halaman × scale × devicePixelRatio`, dan ukuran pada CSS adalah `lebar halaman × scale`.

### `useReportDocument(template, dataSource, options?)`

Argumen pertama adalah `ReportTemplate` atau `null` (jika mengambil dari connector).

Opsi terdiri dari 7 item: `fonts` / `resolveImage` / `resolveSubreportTemplate` / `workingDirectory` / `connector` / `source` / `fontIds`, dengan arti yang sama seperti properti bernama sama pada `ReportPreview`. Item yang ditentukan secara eksplisit selalu diprioritaskan di atas connector.

Nilai kembalian terdiri dari 4 item berikut, dan selalu tersedia semuanya.

| Field | Tipe | Deskripsi |
| --- | --- | --- |
| `document` | RenderDocument \| null | Tata letak yang telah selesai. `null` selama loading dan setelah gagal (hasil sukses sebelumnya tidak dipertahankan) |
| `fonts` | Record<string, Font> \| null | Catatan font yang benar-benar digunakan untuk pengukuran. **Teruskan ini ke `ReportPage`** |
| `loading` | boolean | Apakah tata letak atau pengambilan materi sedang berlangsung |
| `error` | Error \| null | Alasan kegagalan. Hook tidak melemparkan exception, melainkan memasukkannya ke sini |

### `createFontMap(fonts)` / `getTextMeasurer(font)`

Fungsi pembantu untuk menyusun pengukur yang diteruskan ke `tsreport-core`. Biasanya dipanggil secara internal jika Anda menggunakan properti `fonts`, sehingga tidak perlu digunakan secara langsung. `getTextMeasurer()` mengembalikan pengukur yang sama untuk `Font` yang sama, sehingga cache shaping dapat digunakan bersama.

## Pengujian

| Perintah | Isi |
| --- | --- |
| `npm test` | Pengujian unit & integrasi (memuat font sungguhan di jsdom untuk verifikasi) |
| `npm run test:live` | Pengujian integrasi server sungguhan yang **mengasumsikan tsreport-editor sedang berjalan dan data seed tersedia** |

`test:live` mereproduksi struktur 3 lapis seperti produksi — browser → endpoint aplikasi → server API — dalam satu proses, dan memverifikasi menggunakan font, gambar, dan subreport yang sesungguhnya.

## Lingkungan eksekusi

- React 18 ke atas / React DOM 18 ke atas (peer dependency)
- tsreport-core (peer dependency)
- Browser yang mendukung Canvas 2D
- Tidak ada paket dependensi saat runtime
- Mendukung ESM / CommonJS
- Semua ekspor adalah client component (mendukung Next.js App Router)

## Proyek terkait

- [tsreport-core](https://github.com/pontasan/tsreport-core)
- [tsreport-editor](https://github.com/pontasan/tsreport-editor)
- [tsreport-sdk](https://github.com/pontasan/tsreport-sdk)
- [tsreport-react](https://github.com/pontasan/tsreport-react)

## License

tsreport-react dapat digunakan berdasarkan pilihan pengguna di bawah [MIT License](./LICENSE-MIT) atau [Apache License 2.0](./LICENSE-APACHE) (SPDX: `MIT OR Apache-2.0`).
