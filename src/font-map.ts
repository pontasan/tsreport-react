// Font measurement helpers shared by the document hook and page components.

import { TextMeasurer } from 'tsreport-core'
import type { Font, FontMap } from 'tsreport-core'

// TextMeasurer instances are cached per Font so shaping caches are shared
// across hook instances and re-renders. The WeakMap keeps unloaded fonts
// collectable.
const measurerCache = new WeakMap<Font, TextMeasurer>()

/** Returns the shared TextMeasurer for a Font instance. */
export function getTextMeasurer(font: Font): TextMeasurer {
  let measurer = measurerCache.get(font)
  if (measurer === undefined) {
    measurer = new TextMeasurer(font)
    measurerCache.set(font, measurer)
  }
  return measurer
}

/** Builds the core FontMap (fontId -> TextMeasurer) from a fontId -> Font record. */
export function createFontMap(fonts: Record<string, Font>): FontMap {
  const fontMap: FontMap = new Map()
  const fontIds = Object.keys(fonts)
  for (let i = 0; i < fontIds.length; i++) {
    const fontId = fontIds[i]!
    fontMap.set(fontId, getTextMeasurer(fonts[fontId]!))
  }
  return fontMap
}
