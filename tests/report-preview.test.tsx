import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, waitFor } from '@testing-library/react'
import { Component } from 'react'
import type { ReactNode } from 'react'
import type { DataSource, ReportTemplate } from 'tsreport-core'
import { ReportPreview } from '../src/report-preview.js'
import { png1x1 } from './helpers.js'

class TestErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  constructor(props: { children: ReactNode }) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error: Error): { error: Error } {
    return { error }
  }

  override render(): ReactNode {
    if (this.state.error !== null) {
      return <div data-testid="boundary-error">{this.state.error.message}</div>
    }
    return this.props.children
  }
}

function multiPageTemplate(): ReportTemplate {
  return {
    page: {
      width: 200,
      height: 100,
      margins: { top: 10, bottom: 10, left: 10, right: 10 },
    },
    bands: {
      details: [{
        height: 60,
        elements: [{ type: 'rectangle', x: 0, y: 0, width: 50, height: 20 }],
      }],
    },
  }
}

describe('ReportPreview', function () {
  afterEach(function () {
    vi.restoreAllMocks()
  })

  it('renders one canvas per laid-out page', async function () {
    const template = multiPageTemplate()
    // Two 60pt detail bands in an 80pt content area produce two pages.
    const dataSource: DataSource = { rows: [{}, {}] }

    const { container } = render(
      <ReportPreview template={template} dataSource={dataSource} />,
    )

    await waitFor(function () {
      expect(container.querySelectorAll('canvas')).toHaveLength(2)
    })
  })

  it('shows the loading fallback until pending image loads settle', async function () {
    // An image element keeps the layout in the discovery pass until the
    // injected resolver delivers the bytes.
    const template: ReportTemplate = {
      page: {
        width: 200,
        height: 100,
        margins: { top: 10, bottom: 10, left: 10, right: 10 },
      },
      bands: {
        title: {
          height: 50,
          elements: [{ type: 'image', x: 0, y: 0, width: 50, height: 20, source: 'logo' }],
        },
      },
    }
    const dataSource: DataSource = { rows: [{}] }
    let deliverImage: (bytes: Uint8Array) => void = function () { return undefined }
    const resolveImage = function (): Promise<Uint8Array> {
      return new Promise(function (resolve) { deliverImage = resolve })
    }

    const { container, getByText } = render(
      <ReportPreview
        template={template}
        dataSource={dataSource}
        resolveImage={resolveImage}
        loadingFallback={<span>loading...</span>}
      />,
    )

    getByText('loading...')

    deliverImage(png1x1())
    await waitFor(function () {
      expect(container.querySelectorAll('canvas')).toHaveLength(1)
    })
    expect(container.textContent).not.toContain('loading...')
  })

  it('applies the page gap to the container', async function () {
    const template = multiPageTemplate()
    const dataSource: DataSource = { rows: [{}] }

    const { container } = render(
      <ReportPreview template={template} dataSource={dataSource} pageGap={32} />,
    )

    const wrapper = container.firstElementChild as HTMLElement
    expect(wrapper.style.rowGap).toBe('32px')

    await waitFor(function () {
      expect(container.querySelectorAll('canvas')).toHaveLength(1)
    })
  })

  it('rethrows layout failures to the nearest error boundary', async function () {
    // React logs boundary-caught errors; keep the test output quiet.
    vi.spyOn(console, 'error').mockImplementation(function () { return undefined })
    const dataSource: DataSource = { rows: [{}] }

    const { findByTestId } = render(
      <TestErrorBoundary>
        <ReportPreview
          template={null as unknown as ReportTemplate}
          dataSource={dataSource}
        />
      </TestErrorBoundary>,
    )

    const message = await findByTestId('boundary-error')
    expect(message.textContent).not.toBe('')
  })
})
