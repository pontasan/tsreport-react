'use client'

// Builds a RenderDocument from a report template and a data source using the
// core layout engine. The browser can only fetch resources asynchronously
// while the core resolves them synchronously, so the hook bridges the two
// with a discovery pass: the injected resolvers record every cache miss as a
// pending load, and once all loads settle the layout runs again with real
// data. Images converge to real bytes so scale modes (retainShape / clip /
// realSize) use actual image sizes; subreport templates fetched through a
// connector converge the same way, and any new font ids they introduce are
// loaded before the next pass so the whole document is measured with the
// fonts printing uses.

import { useEffect, useRef, useState } from 'react'
import { createReport, Font } from 'tsreport-core'
import type {
  DataSource,
  FontMap,
  RenderDocument,
  ReportTemplate,
  SubreportTemplateResolver,
} from 'tsreport-core'
import { createFontMap } from './font-map.js'
import type { PreviewConnector, PreviewTemplatePayload, PreviewTemplateSource } from './connector.js'

/**
 * Resolves an image reference ID to image bytes, a data URI / base64 string,
 * or a URL. Resolving to null marks the image as missing so the template's
 * onError setting (icon / blank / error) decides how it is presented.
 */
export type ImageResolver = (id: string) => Promise<Uint8Array | string | null>

export interface UseReportDocumentOptions {
  /** fontId -> Font mapping used for text measurement during layout. */
  fonts?: Record<string, Font>
  /** Asynchronous image resolver injected by the host application. */
  resolveImage?: ImageResolver
  /** Subreport template resolver injected by the host application. */
  resolveSubreportTemplate?: SubreportTemplateResolver
  /** Base directory for relative resource references. */
  workingDirectory?: string
  /**
   * Material connector. Supplies fonts, images, and subreport templates, and
   * fetches the template itself when `source` is given. Explicit low-level
   * options (`fonts` entries, `resolveImage`, `resolveSubreportTemplate`)
   * take precedence over the connector for what they cover.
   */
  connector?: PreviewConnector
  /**
   * Published template address fetched through the connector. Used when the
   * template argument is null; the payload's font ids are loaded through the
   * connector before layout.
   */
  source?: PreviewTemplateSource
  /**
   * Font ids to load through the connector when the template is passed
   * directly (the host knows the print-time font id set).
   */
  fontIds?: string[]
}

export interface UseReportDocumentResult {
  /** The laid-out document, or null while loading or after a failure. */
  document: RenderDocument | null
  /**
   * Effective fontId -> Font record used for measurement, including fonts
   * loaded through the connector (root and subreport font ids). Pass it to
   * page components so glyph drawing matches measurement.
   */
  fonts: Record<string, Font> | null
  /** True while layout or resource loading is in progress. */
  loading: boolean
  /**
   * Layout or resource resolution failure. Failures are never swallowed: the
   * owner must rethrow or present this error.
   */
  error: Error | null
}

function toError(value: unknown): Error {
  return value instanceof Error ? value : new Error(String(value))
}

// ─── Connector font loading ───

// Font.load results cached per connector instance and font id: the same
// connector never fetches or parses the same id twice, across every hook
// instance. Promises are cached so concurrent requests share one load. The
// WeakMap keeps caches collectable together with their connectors.
const connectorFontCaches = new WeakMap<PreviewConnector, Map<string, Promise<Font | null>>>()

function toFontArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  // Font.load parses an ArrayBuffer from offset 0; copy only when the view
  // does not span its whole buffer.
  if (bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength) {
    return bytes.buffer as ArrayBuffer
  }
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}

function parseFetchedFont(bytes: Uint8Array | null): Font | null {
  if (bytes === null) return null
  return Font.load(toFontArrayBuffer(bytes))
}

function loadConnectorFont(connector: PreviewConnector, fontId: string): Promise<Font | null> {
  let cache = connectorFontCaches.get(connector)
  if (cache === undefined) {
    cache = new Map()
    connectorFontCaches.set(connector, cache)
  }
  let promise = cache.get(fontId)
  if (promise === undefined) {
    promise = connector.fetchFont(fontId).then(parseFetchedFont)
    cache.set(fontId, promise)
    // A rejected fetch (e.g. a transient network error) must not poison the
    // cache: evict it so a later render can retry. The original promise is
    // still returned and rejects to the caller, so the error is not swallowed.
    const pending = promise
    pending.catch(function () {
      if (cache!.get(fontId) === pending) cache!.delete(fontId)
    })
  }
  return promise
}

/**
 * Loads every id in fontIds that has not been attempted yet and merges the
 * loaded fonts into a copy of base (base itself is returned untouched when
 * nothing new loads). Ids whose fetch returns null are recorded as attempted
 * but left out of the record so layout falls back per core rules.
 */
async function loadConnectorFonts(
  connector: PreviewConnector,
  fontIds: readonly string[],
  base: Record<string, Font> | null,
  attempted: Set<string>,
): Promise<Record<string, Font> | null> {
  const ids: string[] = []
  const loads: Promise<Font | null>[] = []
  for (let i = 0; i < fontIds.length; i++) {
    const id = fontIds[i]!
    if (attempted.has(id)) continue
    attempted.add(id)
    ids.push(id)
    loads.push(loadConnectorFont(connector, id))
  }
  if (ids.length === 0) return base
  const loaded = await Promise.all(loads)
  let record = base
  for (let i = 0; i < ids.length; i++) {
    const font = loaded[i]!
    if (font === null) continue
    if (record === null) record = {}
    else if (record === base) record = { ...base }
    record[ids[i]!] = font
  }
  return record
}

/** Collects font ids of every cached subreport payload not yet attempted. */
function collectSubreportFontIds(
  subreportCache: Map<string, PreviewTemplatePayload | null>,
  attempted: Set<string>,
): string[] {
  const ids: string[] = []
  for (const payload of subreportCache.values()) {
    if (payload === null) continue
    const fontIds = payload.fontIds
    for (let i = 0; i < fontIds.length; i++) {
      const id = fontIds[i]!
      if (!attempted.has(id) && !ids.includes(id)) ids.push(id)
    }
  }
  return ids
}

function subreportCacheKey(ref: string, workingDirectory: string): string {
  // NUL never appears in either part, so the composite key is collision-free.
  return workingDirectory + '\u0000' + ref
}

/**
 * Runs the core layout engine and returns the resulting RenderDocument
 * together with the effective fonts and loading / error state.
 *
 * Referential identity of template, dataSource, and every option value is
 * part of the contract: a new identity triggers a new layout run. Resources
 * resolved asynchronously (image bytes, subreport templates) are cached for
 * the lifetime of the component, so re-layouts caused by template or data
 * changes reuse loaded data.
 */
export function useReportDocument(
  template: ReportTemplate | null,
  dataSource: DataSource,
  options?: UseReportDocumentOptions,
): UseReportDocumentResult {
  const fonts = options?.fonts
  const resolveImage = options?.resolveImage
  const resolveSubreportTemplate = options?.resolveSubreportTemplate
  const workingDirectory = options?.workingDirectory
  const connector = options?.connector
  const source = options?.source
  const fontIds = options?.fontIds

  // Resource caches shared across layout runs of this hook instance.
  const imageCacheRef = useRef<Map<string, Uint8Array | string | null> | null>(null)
  if (imageCacheRef.current === null) imageCacheRef.current = new Map()
  const subreportCacheRef = useRef<Map<string, PreviewTemplatePayload | null> | null>(null)
  if (subreportCacheRef.current === null) subreportCacheRef.current = new Map()

  const [state, setState] = useState<UseReportDocumentResult>({
    document: null,
    fonts: null,
    loading: true,
    error: null,
  })

  useEffect(function () {
    let cancelled = false
    setState({ document: null, fonts: null, loading: true, error: null })

    const imageCache = imageCacheRef.current as Map<string, Uint8Array | string | null>
    const subreportCache = subreportCacheRef.current as Map<string, PreviewTemplatePayload | null>

    // Async loads started by cache misses during the current layout pass.
    let pendingLoads: Promise<void>[] = []

    // The explicit resolver wins; the connector supplies the default.
    const asyncResolveImage = resolveImage !== undefined
      ? resolveImage
      : connector !== undefined
        ? function (ref: string): Promise<Uint8Array | string | null> { return connector.resolveImage(ref) }
        : undefined

    const syncResolveImage = asyncResolveImage === undefined
      ? undefined
      : function (ref: string): string | Uint8Array | null {
        const cached = imageCache.get(ref)
        if (cached !== undefined) return cached
        pendingLoads.push(asyncResolveImage(ref).then(function (data) {
          imageCache.set(ref, data ?? null)
        }))
        return null
      }

    // Bridges the connector's asynchronous subreport fetch to the core's
    // synchronous resolver: a cache miss starts one fetch per reference and
    // reports the template as unresolved, and the settled pass retries with
    // the cached payload. The explicit synchronous resolver wins.
    const startedSubreportFetches = new Set<string>()
    const syncResolveSubreport = resolveSubreportTemplate !== undefined
      ? resolveSubreportTemplate
      : connector !== undefined
        ? function (ref: string, context: { workingDirectory: string }) {
          const key = subreportCacheKey(ref, context.workingDirectory)
          const cached = subreportCache.get(key)
          if (cached !== undefined) {
            return cached === null ? null : { template: cached.template }
          }
          if (!startedSubreportFetches.has(key)) {
            startedSubreportFetches.add(key)
            pendingLoads.push(connector.fetchSubreportTemplate(ref, context).then(function (payload) {
              subreportCache.set(key, payload ?? null)
            }))
          }
          return null
        }
        : undefined

    const run = async function (): Promise<void> {
      // Resolve the template through the connector when not passed directly.
      let effectiveTemplate = template
      let rootFontIds = fontIds
      if (effectiveTemplate === null) {
        if (connector === undefined || source === undefined) {
          throw new Error('useReportDocument requires a template, or a connector together with a source')
        }
        const payload = await connector.fetchTemplate(source)
        effectiveTemplate = payload.template
        rootFontIds = payload.fontIds
      }

      // Assemble the font record. Explicitly provided fonts win over the
      // connector for the same id and are never reloaded.
      let fontRecord: Record<string, Font> | null = fonts ?? null
      const attemptedFontIds = new Set<string>()
      if (fontRecord !== null) {
        const providedIds = Object.keys(fontRecord)
        for (let i = 0; i < providedIds.length; i++) attemptedFontIds.add(providedIds[i]!)
      }
      if (connector !== undefined && rootFontIds !== undefined) {
        fontRecord = await loadConnectorFonts(connector, rootFontIds, fontRecord, attemptedFontIds)
      }
      let fontMap: FontMap | undefined = fontRecord !== null ? createFontMap(fontRecord) : undefined

      // Convergence loop: lay out, wait for the resource loads the pass
      // discovered, load any fonts new subreport templates require, and lay
      // out again until a pass completes with nothing pending.
      for (;;) {
        pendingLoads = []
        let renderDocument: RenderDocument | undefined
        let failure: unknown
        let failed = false
        try {
          renderDocument = createReport(effectiveTemplate, dataSource as DataSource & Record<string, unknown>, {
            fontMap,
            workingDirectory,
            resources: syncResolveImage !== undefined ? { resolveImage: syncResolveImage } : undefined,
            resolveSubreportTemplate: syncResolveSubreport,
          })
        } catch (e) {
          // A discovery pass may fail on references whose loads it has just
          // started (e.g. an image element with onError "error"). The failure
          // is only authoritative when no loads are pending; otherwise wait
          // for the data and lay out again.
          failed = true
          failure = e
        }
        if (failed && pendingLoads.length === 0) throw failure
        if (pendingLoads.length > 0) {
          await Promise.all(pendingLoads)
          if (connector !== undefined) {
            // Newly fetched subreport templates may require fonts the record
            // does not hold yet; load them before the next pass so the
            // subreport content is measured with its real fonts.
            const ids = collectSubreportFontIds(subreportCache, attemptedFontIds)
            if (ids.length > 0) {
              const augmented = await loadConnectorFonts(connector, ids, fontRecord, attemptedFontIds)
              if (augmented !== fontRecord) {
                fontRecord = augmented
                fontMap = fontRecord !== null ? createFontMap(fontRecord) : undefined
              }
            }
          }
          continue
        }
        if (!cancelled) {
          setState({ document: renderDocument!, fonts: fontRecord, loading: false, error: null })
        }
        return
      }
    }

    run().catch(function (e: unknown) {
      // Surface layout and resource resolution failures through the error
      // state so the owner rethrows or presents them; never swallowed.
      if (!cancelled) {
        setState({ document: null, fonts: null, loading: false, error: toError(e) })
      }
    })

    return function () { cancelled = true }
  }, [template, dataSource, fonts, resolveImage, resolveSubreportTemplate, workingDirectory, connector, source, fontIds])

  return state
}
