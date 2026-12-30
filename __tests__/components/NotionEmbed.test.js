import { act, fireEvent, render, screen } from '@testing-library/react'
import { Script } from 'node:vm'
import NotionEmbed, {
  HTML_ARTIFACT_MAX_HEIGHT,
  HTML_ARTIFACT_MEASURE_MESSAGE,
  HTML_ARTIFACT_MIN_HEIGHT,
  HTML_ARTIFACT_RESIZE_MESSAGE,
  normalizeHtmlArtifactHeight,
  withHtmlArtifactResizeBridge
} from '@/components/NotionEmbed'

const mockContext = {
  recordMap: { block: {}, signed_urls: {} },
  components: { Embed: 'custom-embed', Pdf: 'pdf' },
  darkMode: false,
  zoom: null
}

jest.mock('react-notion-x', () => ({
  useNotionContext: () => mockContext,
  NotionRenderer: ({ blockId, components, fullPage }) => (
    <div
      data-testid='default-renderer'
      data-block={blockId}
      data-components={Object.keys(components).join(',')}
      data-full-page={String(fullPage)}
    />
  )
}))

jest.mock('@/components/NotionTabs', () => ({
  __esModule: true,
  default: ({ block }) => <div data-testid='notion-tabs'>{block.id}</div>
}))

const renderEmbed = block => render(<NotionEmbed block={block} />)

const htmlBlock = {
  id: 'html-1',
  type: 'embed',
  format: {
    embed_variant: 'html_artifact',
    html_artifact_content: '<!doctype html><html><body><p>Quote</p></body></html>',
    block_height: 160
  },
  properties: { source: [['attachment:quote.html']] }
}

const sendMessage = (data, source) =>
  act(() => {
    window.dispatchEvent(new MessageEvent('message', { data, source }))
  })

describe('NotionEmbed', () => {
  it('renders an HTML block in a sandbox and follows its reported height', () => {
    renderEmbed(htmlBlock)

    const frame = screen.getByTitle('Notion HTML block')
    expect(frame).toHaveAttribute('sandbox', 'allow-scripts allow-forms allow-popups')
    expect(frame.getAttribute('srcdoc')).toContain('<p>Quote</p>')
    expect(frame.parentElement).toHaveStyle('height: 160px')

    sendMessage({ type: HTML_ARTIFACT_RESIZE_MESSAGE, height: 83.2 }, frame.contentWindow)
    expect(frame.parentElement).toHaveStyle('height: 84px')

    sendMessage({ type: HTML_ARTIFACT_RESIZE_MESSAGE, height: 240 }, window)
    sendMessage({ type: 'unrelated', height: 240 }, frame.contentWindow)
    expect(frame.parentElement).toHaveStyle('height: 84px')
  })

  it('adds a collapsed plain-text copy outside the frame for crawlers', () => {
    const { container } = renderEmbed({
      ...htmlBlock,
      format: {
        ...htmlBlock.format,
        html_artifact_content:
          '<p>蒸 8 分鐘</p><img src=x onerror=alert(1)><p>&lt;img src=x&gt;</p>'
      }
    })

    const details = container.querySelector('details')
    expect(details).not.toHaveAttribute('open')
    expect(details.closest('iframe')).toBeNull()
    expect([...details.querySelectorAll('p')].map(p => p.textContent)).toEqual([
      '蒸 8 分鐘',
      '<img src=x>'
    ])
    // 小工具的標籤只能待在隔離框裡，不能跑到部落格頁面上
    expect(details.querySelector('img')).toBeNull()
  })

  it('skips the text copy when the widget has no readable text', () => {
    const { container } = renderEmbed({
      ...htmlBlock,
      format: { ...htmlBlock.format, html_artifact_content: '<canvas></canvas>' }
    })
    expect(container.querySelector('iframe')).not.toBeNull()
    expect(container.querySelector('details')).toBeNull()
  })

  const runBridge = () => {
    const code = withHtmlArtifactResizeBridge('<p>x</p>').match(
      /<script data-notion-next-auto-height>([\s\S]*?)<\/script>/
    )[1]
    const listeners = {}
    const parent = { postMessage: jest.fn() }
    const fakeWindow = {
      parent,
      innerHeight: 500,
      addEventListener: (type, fn) => (listeners[type] = fn),
      requestAnimationFrame: fn => {
        fn()
        return null
      },
      getComputedStyle: () => ({ marginTop: '0', marginBottom: '0' })
    }
    const fakeDocument = {
      readyState: 'complete',
      addEventListener: (type, fn) => (listeners[type] = fn),
      body: {
        children: [],
        scrollHeight: 224,
        getBoundingClientRect: () => ({ top: 0, bottom: frame.height })
      }
    }
    const frame = { height: 224, parent }
    // eslint-disable-next-line no-new-func
    new Function('window', 'document', 'ResizeObserver', 'MutationObserver', code)(
      fakeWindow,
      fakeDocument,
      undefined,
      class {
        constructor(callback) {
          frame.mutate = callback
        }

        observe() {}
      }
    )
    frame.ask = () =>
      listeners.message({
        source: parent,
        data: { type: HTML_ARTIFACT_MEASURE_MESSAGE }
      })
    frame.heights = () => parent.postMessage.mock.calls.map(([data]) => data.height)
    return frame
  }

  it('answers every measure request even when the height has not changed', () => {
    const { ask, parent } = runBridge()
    ask()
    parent.postMessage.mockClear()
    ask()

    expect(parent.postMessage).toHaveBeenCalledWith(
      { type: HTML_ARTIFACT_RESIZE_MESSAGE, height: 224 },
      '*'
    )
  })

  it('follows the content when it grows and shrinks back quickly', () => {
    const frame = runBridge()
    for (const height of [400, 224]) {
      frame.height = height
      frame.mutate()
    }

    expect(frame.heights()).toEqual([224, 400, 224])
  })

  it('asks for a fresh measurement when the frame loads', () => {
    renderEmbed(htmlBlock)
    const frame = screen.getByTitle('Notion HTML block')
    const postMessage = jest.spyOn(frame.contentWindow, 'postMessage')

    fireEvent.load(frame)

    expect(postMessage).toHaveBeenCalledWith(
      { type: HTML_ARTIFACT_MEASURE_MESSAGE },
      '*'
    )
  })

  it('renders nothing when the HTML attachment could not be loaded', () => {
    const { container } = renderEmbed({
      ...htmlBlock,
      format: { embed_variant: 'html_artifact' }
    })
    expect(container.querySelector('iframe')).toBeNull()
  })

  it('hands ordinary embeds back to the default react-notion-x renderer', () => {
    renderEmbed({ id: 'embed-1', type: 'embed', format: { block_width: 420 } })

    const fallback = screen.getByTestId('default-renderer')
    expect(fallback).toHaveAttribute('data-block', 'embed-1')
    // 拿掉自己，否則會無限巢狀
    expect(fallback).toHaveAttribute('data-components', 'Pdf')
    expect(fallback).toHaveAttribute('data-full-page', 'false')
  })

  it('renders tabs blocks with NotionTabs', () => {
    renderEmbed({ id: 'tabs-1', type: 'embed', format: { embed_variant: 'notion_tabs' } })

    expect(screen.getByTestId('notion-tabs')).toHaveTextContent('tabs-1')
  })
})

describe('HTML artifact helpers', () => {
  it('normalizes and clamps heights', () => {
    expect(normalizeHtmlArtifactHeight(0)).toBeNull()
    expect(normalizeHtmlArtifactHeight('invalid')).toBeNull()
    expect(normalizeHtmlArtifactHeight(12)).toBe(HTML_ARTIFACT_MIN_HEIGHT)
    expect(normalizeHtmlArtifactHeight(83.2)).toBe(84)
    expect(normalizeHtmlArtifactHeight(99999)).toBe(HTML_ARTIFACT_MAX_HEIGHT)
  })

  it('injects a runnable script before the closing body tag', () => {
    const srcDoc = withHtmlArtifactResizeBridge(
      '<!doctype html><html><body>Content</body></html>'
    )
    const script = srcDoc.match(
      /<script data-notion-next-auto-height>([\s\S]*?)<\/script>\n<\/body><\/html>$/
    )?.[1]

    expect(script).toBeTruthy()
    expect(() => new Script(script)).not.toThrow()
    expect(withHtmlArtifactResizeBridge('<main>x</main>')).toMatch(
      /^<main>x<\/main>\n<script/
    )
  })
})
