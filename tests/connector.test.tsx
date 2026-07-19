import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { render, renderHook, waitFor } from '@testing-library/react'
import { Font } from 'tsreport-core'
import type { DataSource, RenderNode, RenderPage, ReportTemplate } from 'tsreport-core'
import { ReportPreview } from '../src/report-preview.js'
import { useReportDocument } from '../src/use-report-document.js'
import type { PreviewConnector, PreviewTemplatePayload, PreviewTemplateSource } from '../src/connector.js'
import { buildTemplate } from './helpers.js'

const fontPath = join(process.cwd(), 'tests/fixtures/fonts/Roboto-Regular.ttf')
const FONT_BYTES = new Uint8Array(readFileSync(fontPath))

const SOURCE: PreviewTemplateSource = { workspace: 'ws', path: 'reports/main.report', tag: 'v1' }

interface MockConnectorSetup {
  payload?: PreviewTemplatePayload
  fonts?: Record<string, Uint8Array | null>
  subreports?: Record<string, PreviewTemplatePayload | null>
}

interface MockConnector {
  connector: PreviewConnector
  fetchTemplateCalls: PreviewTemplateSource[]
  fetchFontCalls: string[]
  resolveImageCalls: string[]
  fetchSubreportCalls: { ref: string; workingDirectory: string }[]
}

function createMockConnector(setup: MockConnectorSetup): MockConnector {
  const fetchTemplateCalls: PreviewTemplateSource[] = []
  const fetchFontCalls: string[] = []
  const resolveImageCalls: string[] = []
  const fetchSubreportCalls: { ref: string; workingDirectory: string }[] = []
  const connector: PreviewConnector = {
    fetchTemplate(source) {
      fetchTemplateCalls.push(source)
      if (setup.payload === undefined) return Promise.reject(new Error('no payload configured'))
      return Promise.resolve(setup.payload)
    },
    fetchFont(fontId) {
      fetchFontCalls.push(fontId)
      return Promise.resolve(setup.fonts?.[fontId] ?? null)
    },
    resolveImage(ref) {
      resolveImageCalls.push(ref)
      return Promise.resolve(null)
    },
    fetchSubreportTemplate(ref, context) {
      fetchSubreportCalls.push({ ref, workingDirectory: context.workingDirectory })
      return Promise.resolve(setup.subreports?.[ref] ?? null)
    },
  }
  return { connector, fetchTemplateCalls, fetchFontCalls, resolveImageCalls, fetchSubreportCalls }
}

function collectTexts(page: RenderPage): { text: string; fontId: string }[] {
  const texts: { text: string; fontId: string }[] = []
  const stack: RenderNode[] = [...page.children]
  while (stack.length > 0) {
    const node = stack.pop()!
    if (node.type === 'text') texts.push({ text: node.text, fontId: node.fontId })
    if ('children' in node && node.children !== undefined) stack.push(...node.children)
  }
  return texts
}

describe('PreviewConnector integration', function () {
  it('fetches the template through the connector from a source', async function () {
    const template = buildTemplate([{ type: 'rectangle', x: 0, y: 0, width: 50, height: 20 }])
    const { connector, fetchTemplateCalls } = createMockConnector({
      payload: { template, fontIds: [] },
    })
    const dataSource: DataSource = { rows: [{}] }

    const { container } = render(
      <ReportPreview connector={connector} source={SOURCE} dataSource={dataSource} />,
    )

    await waitFor(function () {
      expect(container.querySelectorAll('canvas')).toHaveLength(1)
    })
    expect(fetchTemplateCalls).toEqual([SOURCE])
  })

  it('loads the payload font ids through the connector and exposes the fonts', async function () {
    const template = buildTemplate([
      { type: 'staticText', x: 0, y: 0, width: 100, height: 20, text: 'HELLO' },
    ])
    const { connector, fetchFontCalls } = createMockConnector({
      payload: { template, fontIds: ['roboto'] },
      fonts: { roboto: FONT_BYTES },
    })
    const dataSource: DataSource = { rows: [{}] }

    const { result } = renderHook(function () {
      return useReportDocument(null, dataSource, { connector, source: SOURCE })
    })

    await waitFor(function () { expect(result.current.loading).toBe(false) })

    expect(result.current.error).toBeNull()
    expect(result.current.document).not.toBeNull()
    expect(fetchFontCalls).toEqual(['roboto'])
    expect(result.current.fonts).not.toBeNull()
    expect(result.current.fonts!['roboto']).toBeInstanceOf(Font)
  })

  it('never reloads a font id for the same connector instance', async function () {
    const template = buildTemplate([{ type: 'rectangle', x: 0, y: 0, width: 50, height: 20 }])
    const { connector, fetchFontCalls } = createMockConnector({
      payload: { template, fontIds: ['roboto'] },
      fonts: { roboto: FONT_BYTES },
    })
    const dataSource: DataSource = { rows: [{}] }

    const first = renderHook(function () {
      return useReportDocument(null, dataSource, { connector, source: SOURCE })
    })
    await waitFor(function () { expect(first.result.current.loading).toBe(false) })
    expect(fetchFontCalls).toEqual(['roboto'])
    first.unmount()

    // A second consumer of the same connector hits the per-connector cache.
    const second = renderHook(function () {
      return useReportDocument(null, dataSource, { connector, source: SOURCE })
    })
    await waitFor(function () { expect(second.result.current.loading).toBe(false) })

    expect(fetchFontCalls).toEqual(['roboto'])
    expect(second.result.current.fonts!['roboto']).toBeInstanceOf(Font)
  })

  it('leaves a font id out of the font record when fetchFont returns null', async function () {
    const template = buildTemplate([{ type: 'rectangle', x: 0, y: 0, width: 50, height: 20 }])
    const { connector, fetchFontCalls } = createMockConnector({
      payload: { template, fontIds: ['roboto', 'ghost'] },
      fonts: { roboto: FONT_BYTES, ghost: null },
    })
    const dataSource: DataSource = { rows: [{}] }

    const { result } = renderHook(function () {
      return useReportDocument(null, dataSource, { connector, source: SOURCE })
    })

    await waitFor(function () { expect(result.current.loading).toBe(false) })

    // The unknown id was attempted but the layout falls back per core rules:
    // the record carries only the resolved font.
    expect(result.current.error).toBeNull()
    expect(result.current.document).not.toBeNull()
    expect(fetchFontCalls).toEqual(['roboto', 'ghost'])
    expect(result.current.fonts!['roboto']).toBeInstanceOf(Font)
    expect('ghost' in result.current.fonts!).toBe(false)
  })

  it('loads fonts from the fontIds option when the template is passed directly', async function () {
    const template = buildTemplate([{ type: 'rectangle', x: 0, y: 0, width: 50, height: 20 }])
    const { connector, fetchTemplateCalls, fetchFontCalls } = createMockConnector({
      fonts: { roboto: FONT_BYTES },
    })
    const dataSource: DataSource = { rows: [{}] }
    const fontIds = ['roboto']

    const { result } = renderHook(function () {
      return useReportDocument(template, dataSource, { connector, fontIds })
    })

    await waitFor(function () { expect(result.current.loading).toBe(false) })

    expect(result.current.error).toBeNull()
    expect(fetchTemplateCalls).toHaveLength(0)
    expect(fetchFontCalls).toEqual(['roboto'])
    expect(result.current.fonts!['roboto']).toBeInstanceOf(Font)
  })

  it('converges subreport resolution and loads the fonts the subreport introduces', async function () {
    const childTemplate: ReportTemplate = {
      page: { width: 200, height: 100, margins: { top: 0, bottom: 0, left: 0, right: 0 } },
      styles: [{ name: 'child', fontFamily: 'sub-font', fontSize: 10 }],
      bands: {
        title: {
          height: 20,
          elements: [{ type: 'staticText', x: 0, y: 0, width: 100, height: 20, text: 'CHILD', style: 'child' }],
        },
      },
    }
    const rootTemplate: ReportTemplate = {
      page: { width: 200, height: 400, margins: { top: 0, bottom: 0, left: 0, right: 0 } },
      bands: {
        details: [{
          height: 20,
          elements: [{
            type: 'subreport', x: 0, y: 0, width: 200, height: 20,
            templateExpression: "'sub1'",
          }],
        }],
      },
    }
    const { connector, fetchFontCalls, fetchSubreportCalls } = createMockConnector({
      fonts: { 'sub-font': FONT_BYTES },
      subreports: { sub1: { template: childTemplate, fontIds: ['sub-font'] } },
    })
    // Two rows: the subreport reference is resolved per row but fetched once.
    const dataSource: DataSource = { rows: [{}, {}] }

    const { result } = renderHook(function () {
      return useReportDocument(rootTemplate, dataSource, { connector })
    })

    await waitFor(function () { expect(result.current.loading).toBe(false) })

    expect(result.current.error).toBeNull()
    expect(fetchSubreportCalls).toHaveLength(1)
    expect(fetchSubreportCalls[0]!.ref).toBe('sub1')
    expect(fetchFontCalls).toEqual(['sub-font'])
    expect(result.current.fonts!['sub-font']).toBeInstanceOf(Font)

    // The converged document carries the subreport content measured with the
    // font its payload introduced.
    const texts = collectTexts(result.current.document!.pages[0]!)
    const childTexts = texts.filter(function (t) { return t.text === 'CHILD' })
    expect(childTexts).toHaveLength(2)
    expect(childTexts[0]!.fontId).toBe('sub-font')
  })

  it('surfaces fetchTemplate failures through the error state', async function () {
    const failure = new Error('template fetch failed')
    const connector: PreviewConnector = {
      fetchTemplate() { return Promise.reject(failure) },
      fetchFont() { return Promise.resolve(null) },
      resolveImage() { return Promise.resolve(null) },
      fetchSubreportTemplate() { return Promise.resolve(null) },
    }
    const dataSource: DataSource = { rows: [{}] }

    const { result } = renderHook(function () {
      return useReportDocument(null, dataSource, { connector, source: SOURCE })
    })

    await waitFor(function () { expect(result.current.loading).toBe(false) })

    expect(result.current.document).toBeNull()
    expect(result.current.error).toBe(failure)
  })

  it('surfaces fetchFont failures through the error state', async function () {
    const template = buildTemplate([{ type: 'rectangle', x: 0, y: 0, width: 50, height: 20 }])
    const failure = new Error('font fetch failed')
    const connector: PreviewConnector = {
      fetchTemplate() { return Promise.resolve({ template, fontIds: ['roboto'] }) },
      fetchFont() { return Promise.reject(failure) },
      resolveImage() { return Promise.resolve(null) },
      fetchSubreportTemplate() { return Promise.resolve(null) },
    }
    const dataSource: DataSource = { rows: [{}] }

    const { result } = renderHook(function () {
      return useReportDocument(null, dataSource, { connector, source: SOURCE })
    })

    await waitFor(function () { expect(result.current.loading).toBe(false) })

    expect(result.current.document).toBeNull()
    expect(result.current.error).toBe(failure)
  })

  it('fails when neither a template nor a connector with a source is given', async function () {
    const dataSource: DataSource = { rows: [{}] }

    const { result } = renderHook(function () {
      return useReportDocument(null, dataSource)
    })

    await waitFor(function () { expect(result.current.loading).toBe(false) })

    expect(result.current.document).toBeNull()
    expect(result.current.error).toBeInstanceOf(Error)
  })

  it('routes image references to the connector resolver', async function () {
    const template = buildTemplate([
      { type: 'image', x: 0, y: 0, width: 50, height: 20, source: 'logo' },
    ])
    const { connector, resolveImageCalls } = createMockConnector({
      payload: { template, fontIds: [] },
    })
    const dataSource: DataSource = { rows: [{}] }

    const { result } = renderHook(function () {
      return useReportDocument(null, dataSource, { connector, source: SOURCE })
    })

    await waitFor(function () { expect(result.current.loading).toBe(false) })

    expect(result.current.error).toBeNull()
    expect(resolveImageCalls).toEqual(['logo'])
  })
})
