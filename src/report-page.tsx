'use client'

// Report page rendering. Ordinary pages keep the single-canvas path. Large
// editor previews may opt into progressive tiles: every tile retains the
// original page coordinate system and only crops the final Canvas surface.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, ReactElement } from 'react'
import { CanvasBackend, CanvasRenderCache, renderPage } from 'tsreport-core'
import type { Font, RenderGroup, RenderNode, RenderPage } from 'tsreport-core'

export interface ReportPageProps {
  /** The page render tree, an entry of RenderDocument.pages. */
  page: RenderPage
  /** fontId -> Font mapping; glyph outlines are drawn when provided. */
  fonts?: Record<string, Font>
  /** Image resources from RenderDocument.images. */
  images?: Record<string, string | Uint8Array>
  /** Zoom factor (default: 1). */
  scale?: number
  /** Device pixel ratio override (default: window.devicePixelRatio). */
  devicePixelRatio?: number
  /** Page background color, or null to skip the background fill (default: white). */
  background?: string | null
  /**
   * Maximum CSS-pixel side of a progressive preview tile. Omit to preserve
   * the public single-canvas behavior. Tiling is intended for very large or
   * transparency-heavy pages.
   */
  tileSize?: number
  className?: string
  style?: CSSProperties
}

type PageTile = { x: number, y: number, width: number, height: number }
type Matrix = [number, number, number, number, number, number]
type Viewport = { x: number, y: number, width: number, height: number }
type LocalBounds = { minX: number, minY: number, maxX: number, maxY: number }

// Imported PDF paths can contain thousands of coordinates. Their local
// bounds do not change between preview tiles, so scan each typed array once.
const pathBoundsCache = new WeakMap<Float32Array, LocalBounds | null>()

type TilePaintTask = { run: () => void, cancelled: boolean }
const tilePaintQueue: TilePaintTask[] = []
let tilePaintTimer: ReturnType<typeof setTimeout> | null = null

function enqueueTilePaint(run: () => void): () => void {
  const task: TilePaintTask = { run, cancelled: false }
  tilePaintQueue.push(task)
  scheduleNextTilePaint(0)
  return function cancelTilePaint(): void { task.cancelled = true }
}

function scheduleNextTilePaint(delay: number): void {
  if (tilePaintTimer !== null) return
  tilePaintTimer = setTimeout(runNextTilePaint, delay)
}

function runNextTilePaint(): void {
  tilePaintTimer = null
  let task = tilePaintQueue.shift()
  while (task !== undefined && task.cancelled) task = tilePaintQueue.shift()
  if (task !== undefined) task.run()
  if (tilePaintQueue.length > 0) scheduleNextTilePaint(16)
}

/** Draws one report page through the core canvas backend. */
export function ReportPage(props: ReportPageProps): ReactElement {
  if (props.tileSize !== undefined && props.tileSize > 0) return <TiledReportPage {...props} />
  return <SingleCanvasReportPage {...props} />
}

function SingleCanvasReportPage(props: ReportPageProps): ReactElement {
  const { page, fonts, images, scale, devicePixelRatio, background, className, style } = props
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const renderCacheRef = useRef<CanvasRenderCache | null>(null)
  if (renderCacheRef.current === null) renderCacheRef.current = new CanvasRenderCache()
  const [imageDecodeTick, setImageDecodeTick] = useState(0)

  useLayoutEffect(function () {
    const canvas = canvasRef.current
    if (canvas === null) return
    paintCanvas(canvas, page, fonts, images, scale, devicePixelRatio, background, renderCacheRef.current!, function () {
      renderCacheRef.current!.clear()
      setImageDecodeTick(function (tick) { return tick + 1 })
    })
  }, [page, fonts, images, scale, devicePixelRatio, background, imageDecodeTick])

  return <canvas ref={canvasRef} className={className} style={style} />
}

function TiledReportPage(props: ReportPageProps): ReactElement {
  const { page, fonts, images, devicePixelRatio, background, className, style } = props
  const scale = props.scale ?? 1
  const tileSize = props.tileSize!
  const tiles = useMemo(function () {
    return planPageTiles(page.width, page.height, scale, tileSize)
  }, [page.width, page.height, scale, tileSize])
  const rootStyle: CSSProperties = {
    ...style,
    position: 'relative',
    width: page.width * scale,
    height: page.height * scale,
    overflow: 'hidden',
    background: background === undefined ? '#FFFFFF' : background ?? undefined,
  }

  return (
    <div className={className} style={rootStyle}>
      {tiles.map(function (tile, index) {
        return (
          <ReportPageTile
            key={`${tile.x}:${tile.y}`}
            page={page}
            tile={tile}
            index={index}
            fonts={fonts}
            images={images}
            scale={scale}
            devicePixelRatio={devicePixelRatio}
            background={background}
          />
        )
      })}
    </div>
  )
}

function ReportPageTile(props: {
  page: RenderPage,
  tile: PageTile,
  index: number,
  fonts?: Record<string, Font>,
  images?: Record<string, string | Uint8Array>,
  scale: number,
  devicePixelRatio?: number,
  background?: string | null,
}): ReactElement {
  const { page, tile, index, fonts, images, scale, devicePixelRatio, background } = props
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const renderCacheRef = useRef<CanvasRenderCache | null>(null)
  if (renderCacheRef.current === null) renderCacheRef.current = new CanvasRenderCache()
  const [imageDecodeTick, setImageDecodeTick] = useState(0)
  const [shouldPaint, setShouldPaint] = useState(false)

  useEffect(function () {
    const canvas = canvasRef.current
    if (canvas === null) return
    if (typeof IntersectionObserver === 'undefined') {
      setShouldPaint(true)
      return
    }
    const observer = new IntersectionObserver(function (entries) {
      if (entries[0]?.isIntersecting === true) {
        setShouldPaint(true)
        observer.disconnect()
      }
    }, { rootMargin: '192px' })
    observer.observe(canvas)
    return function () { observer.disconnect() }
  }, [])

  // Paint one tile per scheduled task. The shared serial queue prevents all
  // expired tile timers from running back-to-back without an input frame.
  useEffect(function () {
    const canvas = canvasRef.current
    if (canvas === null || !shouldPaint) return
    let disposed = false
    const cancel = enqueueTilePaint(function () {
      if (disposed || canvasRef.current === null) return
      const visiblePage = filterPageForViewport(page, tile)
      paintCanvas(
        canvasRef.current, visiblePage, fonts, images, scale, devicePixelRatio, background,
        renderCacheRef.current!,
        function () {
          renderCacheRef.current!.clear()
          setImageDecodeTick(function (tick) { return tick + 1 })
        },
        tile,
      )
    })
    return function () {
      disposed = true
      cancel()
    }
  }, [page, tile, index, fonts, images, scale, devicePixelRatio, background, imageDecodeTick, shouldPaint])

  return (
    <canvas
      ref={canvasRef}
      data-report-tile-x={tile.x}
      data-report-tile-y={tile.y}
      style={{
        position: 'absolute',
        display: 'block',
        left: tile.x * scale,
        top: tile.y * scale,
        width: tile.width * scale,
        height: tile.height * scale,
      }}
    />
  )
}

function paintCanvas(
  canvas: HTMLCanvasElement,
  page: RenderPage,
  fonts: Record<string, Font> | undefined,
  images: Record<string, string | Uint8Array> | undefined,
  scale: number | undefined,
  devicePixelRatio: number | undefined,
  background: string | null | undefined,
  renderCache: CanvasRenderCache,
  onImagesReady: () => void,
  viewport?: Viewport,
): void {
  const ctx = canvas.getContext('2d')
  if (ctx === null) throw new Error('Canvas 2D context is unavailable')
  const backend = new CanvasBackend(ctx, {
    scale,
    devicePixelRatio: devicePixelRatio ?? (window.devicePixelRatio || 1),
    fonts,
    images,
    background,
    viewport,
    renderCache,
    onImagesReady,
  })
  renderPage(page, backend)
}

function planPageTiles(width: number, height: number, scale: number, tileCssSize: number): PageTile[] {
  const tilePageSize = Math.max(1, tileCssSize / Math.max(scale, Number.EPSILON))
  const tiles: PageTile[] = []
  for (let y = 0; y < height; y += tilePageSize) {
    for (let x = 0; x < width; x += tilePageSize) {
      tiles.push({
        x,
        y,
        width: Math.min(tilePageSize, width - x),
        height: Math.min(tilePageSize, height - y),
      })
    }
  }
  return tiles
}

/**
 * Conservatively removes render nodes whose painted geometry cannot intersect
 * a tile. Paints and transforms are never rewritten: gradients, patterns,
 * soft masks and sheared vectors retain their original page-space semantics.
 */
export function filterPageForViewport(page: RenderPage, viewport: Viewport): RenderPage {
  const children = filterNodes(page.children, [1, 0, 0, 1, 0, 0], viewport)
  return children.length === page.children.length
    && children.every(function (node, index) { return node === page.children[index] })
    ? page
    : { ...page, children }
}

function filterNodes(nodes: RenderNode[], parent: Matrix, viewport: Viewport): RenderNode[] {
  const filtered: RenderNode[] = []
  for (let i = 0; i < nodes.length; i++) {
    const node = filterNode(nodes[i]!, parent, viewport)
    if (node !== null) filtered.push(node)
  }
  return filtered
}

function filterNode(node: RenderNode, parent: Matrix, viewport: Viewport): RenderNode | null {
  if (node.type !== 'group') return leafIntersects(node, parent, viewport) ? node : null

  const transform = groupTransform(node, parent)
  if (node.clip === true && !rectIntersects(transform, 0, 0, node.width, node.height, viewport)) return null
  if (node.clipPath !== undefined && !pathIntersects(node.clipPath.coords, transform, 0, viewport)) return null

  // The declared BBox is the compositing extent of an imported PDF Form /
  // transparency group. Its soft mask or backdrop may affect a tile even when
  // none of the child paths' own geometry intersects it, so child bounds are
  // not a valid rejection test for these atomic groups.
  if (isAtomicCompositingGroup(node)) {
    return rectIntersects(transform, 0, 0, node.width, node.height, viewport) ? node : null
  }

  const children = filterNodes(node.children, transform, viewport)
  if (children.length === 0) return null
  // PDF transparency groups are atomic compositing operations. Removing an
  // off-tile sibling after this group has been selected changes its backdrop,
  // shape and soft-mask calculation, exposing the tile as a rectangular
  // colour discontinuity. Culling decides whether the group is relevant; an
  // intersecting group must then be rendered with all of its children.
  if (children.length === node.children.length
    && children.every(function (child, index) { return child === node.children[index] })) return node
  // A soft mask is one coordinate-space group definition. Preserve it whole;
  // CanvasBackend rejects off-device mesh patches without changing the mask.
  return { ...node, children }
}

function isAtomicCompositingGroup(node: RenderGroup): boolean {
  return node.transparencyGroup === true
    || node.isolated === true
    || node.knockout === true
    || node.softMask !== undefined
    || (node.opacity !== undefined && node.opacity < 1)
}

function leafIntersects(node: Exclude<RenderNode, RenderGroup>, parent: Matrix, viewport: Viewport): boolean {
  switch (node.type) {
    case 'path': {
      const transform = node.affineTransform === undefined ? parent : multiply(parent, node.affineTransform)
      const miter = Math.max(1, node.strokeMiterLimit ?? 10)
      const padding = (node.strokeWidth ?? 0) * miter / 2 + 2
      if (node.pdfSourceVector !== undefined) {
        const source = node.pdfSourceVector
        for (let i = 0; i < source.instances.length; i++) {
          const instance = source.instances[i]!
          const definition = source.definitions[instance.definitionIndex]
          if (definition === undefined) throw new Error(`PDF source vector definition ${instance.definitionIndex} is missing`)
          if (pathIntersects(definition.coords, multiply(transform, instance.matrix), padding, viewport)) return true
        }
        return false
      }
      return pathIntersects(node.coords, transform, padding, viewport)
    }
    case 'line': {
      const padding = node.lineWidth / 2 + 2
      return rectIntersects(
        parent,
        Math.min(node.x1, node.x2) - padding,
        Math.min(node.y1, node.y2) - padding,
        Math.abs(node.x2 - node.x1) + padding * 2,
        Math.abs(node.y2 - node.y1) + padding * 2,
        viewport,
      )
    }
    case 'rect': {
      const padding = (node.strokeWidth ?? 0) / 2 + 2
      return rectIntersects(parent, node.x - padding, node.y - padding, node.width + padding * 2, node.height + padding * 2, viewport)
    }
    case 'ellipse': {
      const padding = (node.strokeWidth ?? 0) / 2 + 2
      return rectIntersects(parent, node.cx - node.rx - padding, node.cy - node.ry - padding, node.rx * 2 + padding * 2, node.ry * 2 + padding * 2, viewport)
    }
    case 'image':
      if (node.affineTransform !== undefined) return rectIntersects(multiply(parent, node.affineTransform), 0, 0, 1, 1, viewport)
      return rectIntersects(parent, node.x, node.y, node.width, node.height, viewport)
    case 'svg':
    case 'formField':
      return rectIntersects(parent, node.x, node.y, node.width, node.height, viewport)
    case 'text':
      // Font outlines, vertical metrics, AAT optical bounds and arbitrary
      // glyph substitutions can extend beyond a simple text rectangle. Text
      // nodes are comparatively few, so retain them rather than risk clipping.
      return true
  }
}

function groupTransform(group: RenderGroup, parent: Matrix): Matrix {
  let result = multiply(parent, [1, 0, 0, 1, group.x, group.y])
  if (group.affineTransform !== undefined) result = multiply(result, group.affineTransform)
  if (group.rotation !== undefined && group.rotation !== 0) {
    const originX = group.rotationOriginX ?? 0
    const originY = group.rotationOriginY ?? 0
    const radians = group.rotation * Math.PI / 180
    const cos = Math.cos(radians)
    const sin = Math.sin(radians)
    result = multiply(result, [1, 0, 0, 1, originX, originY])
    result = multiply(result, [cos, sin, -sin, cos, 0, 0])
    result = multiply(result, [1, 0, 0, 1, -originX, -originY])
  }
  return result
}

function pathIntersects(coords: Float32Array, transform: Matrix, padding: number, viewport: Viewport): boolean {
  let bounds = pathBoundsCache.get(coords)
  if (bounds === undefined) {
    bounds = computePathBounds(coords)
    pathBoundsCache.set(coords, bounds)
  }
  if (bounds === null) return true
  return rectIntersects(
    transform,
    bounds.minX - padding,
    bounds.minY - padding,
    bounds.maxX - bounds.minX + padding * 2,
    bounds.maxY - bounds.minY + padding * 2,
    viewport,
  )
}

function computePathBounds(coords: Float32Array): LocalBounds | null {
  if (coords.length < 2) return null
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (let i = 0; i + 1 < coords.length; i += 2) {
    const x = coords[i]!
    const y = coords[i + 1]!
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
  }
  return { minX, minY, maxX, maxY }
}

function rectIntersects(transform: Matrix, x: number, y: number, width: number, height: number, viewport: Viewport): boolean {
  const p0 = transformPoint(transform, x, y)
  const p1 = transformPoint(transform, x + width, y)
  const p2 = transformPoint(transform, x, y + height)
  const p3 = transformPoint(transform, x + width, y + height)
  const left = Math.min(p0.x, p1.x, p2.x, p3.x)
  const top = Math.min(p0.y, p1.y, p2.y, p3.y)
  const right = Math.max(p0.x, p1.x, p2.x, p3.x)
  const bottom = Math.max(p0.y, p1.y, p2.y, p3.y)
  return right >= viewport.x && left <= viewport.x + viewport.width
    && bottom >= viewport.y && top <= viewport.y + viewport.height
}

function transformPoint(matrix: Matrix, x: number, y: number): { x: number, y: number } {
  return { x: matrix[0] * x + matrix[2] * y + matrix[4], y: matrix[1] * x + matrix[3] * y + matrix[5] }
}

function multiply(left: Matrix, right: Matrix): Matrix {
  return [
    left[0] * right[0] + left[2] * right[1],
    left[1] * right[0] + left[3] * right[1],
    left[0] * right[2] + left[2] * right[3],
    left[1] * right[2] + left[3] * right[3],
    left[0] * right[4] + left[2] * right[5] + left[4],
    left[1] * right[4] + left[3] * right[5] + left[5],
  ]
}
