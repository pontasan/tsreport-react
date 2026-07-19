import { describe, expect, it } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import type { DataSource, ImageDef, ReportTemplate } from 'tsreport-core'
import { useReportDocument } from '../src/use-report-document.js'
import { buildTemplate, png1x1 } from './helpers.js'

function imageElement(overrides?: Partial<ImageDef>): ImageDef {
  return {
    type: 'image',
    x: 0,
    y: 0,
    width: 50,
    height: 20,
    source: 'logo',
    scaleMode: 'retainShape',
    ...overrides,
  }
}

describe('useReportDocument', function () {
  it('lays out a document and reports the loading transition', async function () {
    const template = buildTemplate([{ type: 'rectangle', x: 0, y: 0, width: 50, height: 20 }])
    const dataSource: DataSource = { rows: [{}] }

    const { result } = renderHook(function () {
      return useReportDocument(template, dataSource)
    })

    await waitFor(function () { expect(result.current.loading).toBe(false) })

    expect(result.current.error).toBeNull()
    expect(result.current.document).not.toBeNull()
    expect(result.current.document!.pages).toHaveLength(1)
  })

  it('loads images in two passes and re-runs the layout with real bytes', async function () {
    const template = buildTemplate([imageElement()])
    const dataSource: DataSource = { rows: [{}] }
    const bytes = png1x1()
    const resolvedIds: string[] = []
    const resolveImage = function (id: string): Promise<Uint8Array> {
      resolvedIds.push(id)
      return Promise.resolve(bytes)
    }

    const { result } = renderHook(function () {
      return useReportDocument(template, dataSource, { resolveImage })
    })

    // The discovery pass leaves the hook loading until the bytes arrive.
    expect(result.current.loading).toBe(true)
    expect(result.current.document).toBeNull()

    await waitFor(function () { expect(result.current.loading).toBe(false) })

    // The resolver ran once (the second pass hits the cache) and the final
    // document carries the resolved bytes for the canvas backend.
    expect(resolvedIds).toEqual(['logo'])
    expect(result.current.error).toBeNull()
    expect(result.current.document!.images).toBeDefined()
    expect(result.current.document!.images!['logo']).toBe(bytes)
  })

  it('retries a discovery pass that fails while image loads are pending', async function () {
    // onError "error" makes the first pass throw on the still-missing image;
    // the hook must wait for the started load and lay out again.
    const template = buildTemplate([imageElement({ onError: 'error' })])
    const dataSource: DataSource = { rows: [{}] }
    const bytes = png1x1()
    const resolveImage = function (): Promise<Uint8Array> {
      return Promise.resolve(bytes)
    }

    const { result } = renderHook(function () {
      return useReportDocument(template, dataSource, { resolveImage })
    })

    await waitFor(function () { expect(result.current.loading).toBe(false) })

    expect(result.current.error).toBeNull()
    expect(result.current.document!.images!['logo']).toBe(bytes)
  })

  it('surfaces a missing image as an error when the template demands it', async function () {
    const template = buildTemplate([imageElement({ onError: 'error' })])
    const dataSource: DataSource = { rows: [{}] }
    const resolveImage = function (): Promise<null> {
      return Promise.resolve(null)
    }

    const { result } = renderHook(function () {
      return useReportDocument(template, dataSource, { resolveImage })
    })

    await waitFor(function () { expect(result.current.loading).toBe(false) })

    expect(result.current.document).toBeNull()
    expect(result.current.error).toBeInstanceOf(Error)
    expect(result.current.error!.message).toContain('logo')
  })

  it('surfaces image resolver rejections through the error state', async function () {
    const template = buildTemplate([imageElement()])
    const dataSource: DataSource = { rows: [{}] }
    const failure = new Error('image fetch failed')
    const resolveImage = function (): Promise<Uint8Array> {
      return Promise.reject(failure)
    }

    const { result } = renderHook(function () {
      return useReportDocument(template, dataSource, { resolveImage })
    })

    await waitFor(function () { expect(result.current.loading).toBe(false) })

    expect(result.current.document).toBeNull()
    expect(result.current.error).toBe(failure)
  })

  it('surfaces synchronous layout failures through the error state', async function () {
    const dataSource: DataSource = { rows: [{}] }

    const { result } = renderHook(function () {
      return useReportDocument(null as unknown as ReportTemplate, dataSource)
    })

    await waitFor(function () { expect(result.current.loading).toBe(false) })

    expect(result.current.document).toBeNull()
    expect(result.current.error).toBeInstanceOf(Error)
  })

  it('reuses cached image bytes across data source changes', async function () {
    const template = buildTemplate([imageElement()])
    const bytes = png1x1()
    const resolvedIds: string[] = []
    const resolveImage = function (id: string): Promise<Uint8Array> {
      resolvedIds.push(id)
      return Promise.resolve(bytes)
    }
    const firstData: DataSource = { rows: [{}] }
    const secondData: DataSource = { rows: [{ value: 1 }] }

    const { result, rerender } = renderHook(function (props: { data: DataSource }) {
      return useReportDocument(template, props.data, { resolveImage })
    }, { initialProps: { data: firstData } })

    await waitFor(function () { expect(result.current.loading).toBe(false) })
    expect(resolvedIds).toEqual(['logo'])

    rerender({ data: secondData })
    await waitFor(function () { expect(result.current.loading).toBe(false) })

    // The second layout run hits the per-instance cache: no new resolution.
    expect(resolvedIds).toEqual(['logo'])
    expect(result.current.document!.images!['logo']).toBe(bytes)
  })
})
