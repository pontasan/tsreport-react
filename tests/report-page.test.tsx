import { describe, expect, it, vi } from 'vitest'
import { act, render } from '@testing-library/react'
import type { RenderPage } from 'tsreport-core'
import { filterPageForViewport, ReportPage } from '../src/report-page.js'

describe('ReportPage', function () {
  it('sizes the canvas from the page size, scale, and device pixel ratio', function () {
    const page: RenderPage = { width: 100, height: 200, children: [] }

    const { container } = render(
      <ReportPage page={page} scale={2} devicePixelRatio={3} />,
    )

    const canvas = container.querySelector('canvas')
    expect(canvas).not.toBeNull()
    // CanvasBackend.beginPage: pixel size = page size x scale x dpr,
    // CSS size = page size x scale.
    expect(canvas!.width).toBe(600)
    expect(canvas!.height).toBe(1200)
    expect(canvas!.style.width).toBe('200px')
    expect(canvas!.style.height).toBe('400px')
  })

  it('applies className and style to the canvas element', function () {
    const page: RenderPage = { width: 100, height: 100, children: [] }

    const { container } = render(
      <ReportPage page={page} devicePixelRatio={1} className="page" style={{ marginTop: 4 }} />,
    )

    const canvas = container.querySelector('canvas')
    expect(canvas!.className).toBe('page')
    expect(canvas!.style.marginTop).toBe('4px')
  })

  it('progressively tiles a large page while preserving its CSS page size', function () {
    vi.useFakeTimers()
    try {
      const page: RenderPage = { width: 100, height: 200, children: [] }
      const { container } = render(
        <ReportPage
          page={page}
          scale={2}
          devicePixelRatio={1}
          tileSize={200}
          className="page"
          style={{ marginTop: 4 }}
        />,
      )

      const root = container.querySelector('.page') as HTMLDivElement
      expect(root.tagName).toBe('DIV')
      expect(root.style.width).toBe('200px')
      expect(root.style.height).toBe('400px')
      expect(root.style.marginTop).toBe('4px')
      const canvases = container.querySelectorAll('canvas')
      expect(canvases).toHaveLength(2)

      act(function () { vi.runAllTimers() })
      expect(canvases[0]!.width).toBe(200)
      expect(canvases[0]!.height).toBe(200)
      expect(canvases[1]!.width).toBe(200)
      expect(canvases[1]!.height).toBe(200)
      expect(canvases[1]!.style.top).toBe('200px')
    } finally {
      vi.useRealTimers()
    }
  })

  it('retains a shared PDF source-vector instance that intersects the viewport', function () {
    const page: RenderPage = {
      width: 200,
      height: 100,
      children: [{
        type: 'path',
        commands: new Uint8Array([0, 1, 1, 1, 3]),
        coords: new Float32Array([0, 0, 10, 0, 10, 10, 0, 10]),
        fill: '#000000',
        pdfSourceVector: {
          definitions: [{
            commands: new Uint8Array([0, 1, 1, 1, 3]),
            coords: new Float32Array([0, 0, 10, 0, 10, 10, 0, 10]),
          }],
          instances: [{ definitionIndex: 0, matrix: [1, 0, 0, 1, 150, 20] }],
        },
      }],
    }

    const filtered = filterPageForViewport(page, { x: 100, y: 0, width: 100, height: 100 })

    expect(filtered.children).toHaveLength(1)
    expect(filtered.children[0]).toBe(page.children[0])
  })

  it('retains every child of a transparency group whose compositing bounds intersect the viewport', function () {
    const group = {
      type: 'group' as const,
      x: 0,
      y: 0,
      width: 200,
      height: 100,
      transparencyGroup: true,
      children: [
        { type: 'rect' as const, x: 120, y: 10, width: 20, height: 20, fill: '#000000' },
        { type: 'rect' as const, x: 150, y: 10, width: 20, height: 20, fill: '#ffffff' },
      ],
    }
    const page: RenderPage = { width: 200, height: 100, children: [group] }

    const filtered = filterPageForViewport(page, { x: 0, y: 0, width: 100, height: 100 })

    expect(filtered.children).toHaveLength(1)
    expect(filtered.children[0]).toBe(group)
    expect((filtered.children[0] as typeof group).children).toHaveLength(2)
  })

})
