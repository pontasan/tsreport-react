import type { ElementDef, ReportTemplate } from 'tsreport-core'

/** Builds a minimal single-band template with the given title elements. */
export function buildTemplate(elements: ElementDef[]): ReportTemplate {
  return {
    page: {
      width: 200,
      height: 100,
      margins: { top: 10, bottom: 10, left: 10, right: 10 },
    },
    bands: {
      title: { height: 50, elements },
    },
  }
}

// 1x1 transparent PNG.
const PNG_1X1_BASE64
  = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

export function png1x1(): Uint8Array {
  const binary = atob(PNG_1X1_BASE64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}
