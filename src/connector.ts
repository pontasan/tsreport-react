// Pure data contract for preview material transport. A connector abstracts
// how templates, fonts, images, and subreport templates are obtained so this
// package never knows about protocols, authentication, or URL shapes. The
// module has no React dependency.

import type { ReportTemplate } from 'tsreport-core'

/** Published template address on the API server. */
export interface PreviewTemplateSource {
  workspace: string
  /** Template path inside the workspace, e.g. "reports/invoice.report". */
  path: string
  /** Published tag. */
  tag: string
}

/**
 * Template payload with the font ids required to render it. The server
 * computes the font id set used at print time (default / math fonts
 * included), so the preview loads exactly the fonts printing uses; the
 * client never scans a template to guess fonts.
 */
export interface PreviewTemplatePayload {
  /** Core-format report template. */
  template: ReportTemplate
  /** fontFamily ids to load. */
  fontIds: string[]
}

/**
 * Pluggable material provider for report previews. Reference strings are
 * passed through exactly as the core layout engine hands them to its
 * resolvers; connectors must not add interpretation rules of their own.
 */
export interface PreviewConnector {
  /**
   * Fetches a published template. Hosts that pass a template directly never
   * call this.
   */
  fetchTemplate(source: PreviewTemplateSource): Promise<PreviewTemplatePayload>
  /**
   * Fetches font binary by fontFamily id. null = unknown id; the id is left
   * out of the font map so layout falls back per core rules.
   */
  fetchFont(fontId: string): Promise<Uint8Array | null>
  /** Resolves an image reference (the exact string core hands to resources.resolveImage). */
  resolveImage(ref: string): Promise<Uint8Array | string | null>
  /**
   * Resolves a subreport reference (the exact ref / context core hands to
   * its subreport template resolver). Returns a core-format template together
   * with its font ids, or null when the reference is unknown.
   */
  fetchSubreportTemplate(
    ref: string,
    context: { workingDirectory: string },
  ): Promise<PreviewTemplatePayload | null>
}
