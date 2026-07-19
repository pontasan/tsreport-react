'use client'

// Multi-page report preview. Runs the layout through useReportDocument and
// stacks every page vertically as ReportPage canvases.

import type { CSSProperties, ReactElement, ReactNode } from 'react'
import type { DataSource, Font, ReportTemplate, SubreportTemplateResolver } from 'tsreport-core'
import { ReportPage } from './report-page.js'
import { useReportDocument } from './use-report-document.js'
import type { ImageResolver } from './use-report-document.js'
import type { PreviewConnector, PreviewTemplateSource } from './connector.js'

export interface ReportPreviewProps {
  /**
   * The report template to lay out. Omit it to fetch the template through
   * the connector from `source` instead.
   */
  template?: ReportTemplate
  /** The data source fed to the layout engine. */
  dataSource: DataSource
  /**
   * Material connector supplying fonts, images, and subreport templates —
   * and the template itself when `source` is given. Explicit low-level props
   * (`fonts` entries, `resolveImage`, `resolveSubreportTemplate`) take
   * precedence over the connector for what they cover.
   */
  connector?: PreviewConnector
  /** Published template address fetched through the connector (requires `connector`, omit `template`). */
  source?: PreviewTemplateSource
  /** Font ids to load through the connector when `template` is passed directly. */
  fontIds?: string[]
  /** fontId -> Font mapping used for both text measurement and canvas drawing. */
  fonts?: Record<string, Font>
  /** Asynchronous image resolver injected by the host application. */
  resolveImage?: ImageResolver
  /** Subreport template resolver injected by the host application. */
  resolveSubreportTemplate?: SubreportTemplateResolver
  /** Base directory for relative resource references. */
  workingDirectory?: string
  /** Zoom factor applied to every page (default: 1). */
  scale?: number
  /** Device pixel ratio override (default: window.devicePixelRatio). */
  devicePixelRatio?: number
  /** Vertical gap between pages in CSS pixels (default: 16). */
  pageGap?: number
  /** Page background color, or null to skip the background fill (default: white). */
  pageBackground?: string | null
  /** Rendered while the document is being laid out. */
  loadingFallback?: ReactNode
  className?: string
  style?: CSSProperties
  /** Class applied to each page canvas. */
  pageClassName?: string
  /** Style applied to each page canvas. */
  pageStyle?: CSSProperties
}

/**
 * Renders every page of a report vertically.
 *
 * Layout or resource resolution failures are rethrown during render so the
 * nearest React error boundary presents them; wrap the preview in an error
 * boundary to display failures inline.
 */
export function ReportPreview(props: ReportPreviewProps): ReactElement {
  const {
    template, dataSource, connector, source, fontIds,
    fonts, resolveImage, resolveSubreportTemplate, workingDirectory,
    scale, devicePixelRatio, pageGap, pageBackground, loadingFallback,
    className, style, pageClassName, pageStyle,
  } = props

  const { document, fonts: effectiveFonts, loading, error } = useReportDocument(template ?? null, dataSource, {
    fonts,
    resolveImage,
    resolveSubreportTemplate,
    workingDirectory,
    connector,
    source,
    fontIds,
  })

  // Surface failures to the nearest error boundary instead of swallowing them.
  if (error !== null) throw error

  const containerStyle: CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    rowGap: pageGap ?? 16,
    ...style,
  }

  return (
    <div className={className} style={containerStyle}>
      {loading || document === null
        ? loadingFallback
        : document.pages.map(function (page, index) {
          return (
            <ReportPage
              key={index}
              page={page}
              fonts={effectiveFonts ?? undefined}
              images={document.images}
              scale={scale}
              devicePixelRatio={devicePixelRatio}
              background={pageBackground}
              className={pageClassName}
              style={pageStyle}
            />
          )
        })}
    </div>
  )
}
