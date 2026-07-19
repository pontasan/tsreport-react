// Live regression tests against a running tsreport-editor API server.
//
// The browser side (jsdom) must never hold the OAuth client secret, so the
// tsreport-sdk endpoint helper (createPreviewEndpoint + toNodeHandler)
// runs as a local Node http server pointed at the real editor API, and the
// preview connects to it through createEndpointConnector — exactly the
// production topology (browser -> app endpoint -> API server) in one process.
//
// Prerequisites (seeded, credentials fixed by the seed — no environment
// variables are read):
// - editor API server at http://localhost:52005 (Docker)
// - OAuth client test-report-client / test-report-secret
// - the test account's workspace (fixed workspaceKey
//   00000000-0000-0000-0000-000000000002) with invoice.report published as
//   tag "v1" (canonical built-ins plus the legacy NotoSansJP and STIXTwoMath
//   ids used by the template, image assets/logo.png, sub.report)
//
// Run with `npm run test:live`. An unreachable server fails the suite with
// an explicit message; it never skips silently.

import { createServer } from 'node:http'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { render, renderHook, waitFor } from '@testing-library/react'
import { Font } from 'tsreport-core'
import type { DataSource, RenderImage, RenderNode, RenderPage, RenderText, ReportTemplate } from 'tsreport-core'
import { createEndpointConnector, TsreportClient } from 'tsreport-sdk'
import { createPreviewEndpoint, toNodeHandler } from 'tsreport-sdk/server'
import { ReportPreview } from '../../src/report-preview.js'
import { useReportDocument } from '../../src/use-report-document.js'
import type { PreviewConnector, PreviewTemplateSource } from '../../src/connector.js'

// ─── Seed constants (fixed by the seeded editor instance) ───

const EDITOR_BASE_URL = 'http://localhost:52005'
const OAUTH_CLIENT_ID = 'test-report-client'
const OAUTH_CLIENT_SECRET = 'test-report-secret'

const SOURCE: PreviewTemplateSource = { workspace: '00000000-0000-0000-0000-000000000002', path: 'invoice.report', tag: 'v1' }
const SEED_FONT_ID = 'NotoSansJP'
const SEED_IMAGE_PATH = 'assets/logo.png'
const SEED_SUBREPORT_TEXT = 'サブレポートのシード出力です。'

// Fetching and parsing the seeded font binaries takes seconds, not ms.
const LIVE_WAIT = { timeout: 90000 } as const

// The seeded template lives at the workspace root, so relative refs resolve
// against "". jsdom runs under Node where the core default working directory
// is process.cwd(); a real browser has none, so pin the root explicitly.
const WORKSPACE_ROOT = ''

let server: Server
let connector: PreviewConnector

// Canvas 2D method calls recorded by the recording context installed below.
const canvasCalls: string[] = []

// tests/setup.ts installs a silent no-op canvas mock; replace it with a
// recording variant so the preview test can assert that drawing happened.
function createRecordingContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const state: Record<PropertyKey, unknown> = { canvas }
  const methods = new Map<PropertyKey, (...args: unknown[]) => unknown>()
  return new Proxy(state, {
    get(target, prop) {
      if (prop in target) return target[prop]
      let fn = methods.get(prop)
      if (fn === undefined) {
        fn = function () {
          canvasCalls.push(String(prop))
          return undefined
        }
        methods.set(prop, fn)
      }
      return fn
    },
    set(target, prop, value) {
      target[prop] = value
      return true
    },
    has() {
      return true
    },
  }) as unknown as CanvasRenderingContext2D
}

const recordingContexts = new WeakMap<HTMLCanvasElement, CanvasRenderingContext2D>()

HTMLCanvasElement.prototype.getContext = function getContext(this: HTMLCanvasElement) {
  let ctx = recordingContexts.get(this)
  if (ctx === undefined) {
    ctx = createRecordingContext(this)
    recordingContexts.set(this, ctx)
  }
  return ctx
} as typeof HTMLCanvasElement.prototype.getContext

// ─── Render tree helpers ───

function collectNodes(pages: readonly RenderPage[]): RenderNode[] {
  const nodes: RenderNode[] = []
  const stack: RenderNode[] = []
  for (let i = 0; i < pages.length; i++) stack.push(...pages[i]!.children)
  while (stack.length > 0) {
    const node = stack.pop()!
    nodes.push(node)
    if (node.type === 'group') stack.push(...node.children)
  }
  return nodes
}

beforeAll(async function () {
  // Reachability check through the same global fetch the connector and the
  // endpoint helper use, so it also proves jsdom's fetch reaches real HTTP.
  let tokenResponse: Response
  try {
    const form = new URLSearchParams()
    form.set('grant_type', 'client_credentials')
    form.set('client_id', OAUTH_CLIENT_ID)
    form.set('client_secret', OAUTH_CLIENT_SECRET)
    tokenResponse = await fetch(EDITOR_BASE_URL + '/api/oauth/token', { method: 'POST', body: form })
  } catch (cause) {
    throw new Error(
      'tsreport-editor API server is not reachable at ' + EDITOR_BASE_URL
      + '. Start the Docker editor with the seeded sample workspace before running npm run test:live.',
      { cause },
    )
  }
  if (!tokenResponse.ok) {
    throw new Error(
      'tsreport-editor API server at ' + EDITOR_BASE_URL + ' rejected the seed OAuth client '
      + OAUTH_CLIENT_ID + ' (status ' + tokenResponse.status + '). Re-seed the editor before running npm run test:live.',
    )
  }

  // The endpoint helper holds the OAuth secret server-side; the connector
  // below talks to it exactly like a browser talks to an app BFF endpoint.
  const client = new TsreportClient({
    baseUrl: EDITOR_BASE_URL,
    clientId: OAUTH_CLIENT_ID,
    clientSecret: OAUTH_CLIENT_SECRET,
  })
  const handler = toNodeHandler(createPreviewEndpoint({ client }))
  server = createServer(function (req, res) {
    handler(req, res).catch(function (error: unknown) {
      // Surface helper failures to the connector as a 500 API error body so
      // the test's error state carries the original message.
      res.statusCode = 500
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({ message: String(error), statusCode: 500 }))
    })
  })
  await new Promise<void>(function (resolve) { server.listen(0, '127.0.0.1', resolve) })
  const address = server.address() as AddressInfo
  connector = createEndpointConnector<ReportTemplate>({
    endpoint: 'http://127.0.0.1:' + address.port + '/api/report-preview',
  })
})

afterAll(async function () {
  if (server !== undefined) {
    await new Promise<void>(function (resolve, reject) {
      server.close(function (error) {
        if (error) reject(error)
        else resolve()
      })
    })
  }
})

describe('editor live regression (seeded sample workspace)', function () {
  it('lays out the published seed template with live fonts, image, and subreport', async function () {
    const dataSource: DataSource = { rows: [{ item: 'live' }] }

    const { result } = renderHook(function () {
      return useReportDocument(null, dataSource, {
        connector,
        source: SOURCE,
        workingDirectory: WORKSPACE_ROOT,
      })
    })

    await waitFor(function () { expect(result.current.loading).toBe(false) }, LIVE_WAIT)

    expect(result.current.error).toBeNull()
    const document = result.current.document
    expect(document).not.toBeNull()
    expect(document!.pages.length).toBeGreaterThanOrEqual(1)

    // The document was measured with the real server font, not a fallback.
    expect(result.current.fonts).not.toBeNull()
    expect(result.current.fonts![SEED_FONT_ID]).toBeInstanceOf(Font)

    const nodes = collectNodes(document!.pages)

    // The seeded workspace image resolved to real bytes through the endpoint.
    const imageNodes = nodes.filter(function (n): n is RenderImage { return n.type === 'image' })
    expect(imageNodes.length).toBeGreaterThanOrEqual(1)
    const imageBytes = document!.images?.[SEED_IMAGE_PATH]
    expect(imageBytes).toBeInstanceOf(Uint8Array)
    expect((imageBytes as Uint8Array).byteLength).toBeGreaterThan(0)

    // Text nodes carry the seed font id and the live data source value.
    const textNodes = nodes.filter(function (n): n is RenderText { return n.type === 'text' })
    const liveTexts = textNodes.filter(function (n) { return n.text === 'live' })
    expect(liveTexts.length).toBeGreaterThanOrEqual(1)
    expect(liveTexts[0]!.fontId).toBe(SEED_FONT_ID)

    // The subreport referenced by the summary band resolved and rendered.
    const subreportTexts = textNodes.filter(function (n) { return n.text === SEED_SUBREPORT_TEXT })
    expect(subreportTexts.length).toBeGreaterThanOrEqual(1)
    expect(subreportTexts[0]!.fontId).toBe(SEED_FONT_ID)
  })

  it('draws the live preview onto a canvas through ReportPreview', async function () {
    const dataSource: DataSource = { rows: [{ item: 'live' }] }
    canvasCalls.length = 0

    const { container } = render(
      <ReportPreview
        connector={connector}
        source={SOURCE}
        dataSource={dataSource}
        workingDirectory={WORKSPACE_ROOT}
      />,
    )

    await waitFor(function () {
      expect(container.querySelectorAll('canvas').length).toBeGreaterThanOrEqual(1)
    }, LIVE_WAIT)

    // The core canvas backend issued draw calls against the 2D context.
    expect(canvasCalls.length).toBeGreaterThan(0)
  })

  it('surfaces a nonexistent published tag as an error state', async function () {
    const dataSource: DataSource = { rows: [{ item: 'live' }] }
    const missingSource: PreviewTemplateSource = {
      workspace: SOURCE.workspace,
      path: SOURCE.path,
      tag: 'no-such-tag',
    }

    const { result } = renderHook(function () {
      return useReportDocument(null, dataSource, { connector, source: missingSource })
    })

    await waitFor(function () { expect(result.current.loading).toBe(false) }, LIVE_WAIT)

    expect(result.current.document).toBeNull()
    expect(result.current.error).toBeInstanceOf(Error)
  })
})
