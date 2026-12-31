import { act, render } from '@testing-library/react'

jest.mock('notion-utils', () => ({
  getBlockTitle: block =>
    (block?.properties?.title || []).map(part => part[0]).join('')
}))
jest.mock('react-notion-x', () => ({
  Text: ({ value }) => value.map(part => part[0]).join('')
}))
const mockHighlight = jest.fn()
jest.mock('@/lib/plugins/prismLanguages', () => ({
  __esModule: true,
  default: { highlightElement: (...args) => mockHighlight(...args) }
}))

import NotionCode from '@/components/NotionCode'

// 測試環境沒有 TextEncoder，先補上才能載入伺服器端輸出
global.TextEncoder = global.TextEncoder || require('util').TextEncoder
const { renderToString } = require('react-dom/server')

const block = (code, language, caption) => ({
  id: 'b1',
  type: 'code',
  properties: {
    title: [[code]],
    ...(language && { language: [[language]] }),
    ...(caption && { caption: [[caption]] })
  }
})

describe('NotionCode', () => {
  it('伺服器輸出的 HTML 就有程式碼與說明', () => {
    const html = renderToString(
      <NotionCode block={block('docker run <image>', 'Bash', '啟動指令')} />
    )
    expect(html).toContain('docker run &lt;image&gt;')
    expect(html).toContain('啟動指令')
    expect(html).toContain('class="language-bash"')
  })

  it.each([
    ['C++', 'language-cpp'],
    ['F#', 'language-fsharp'],
    ['JSON', 'language-json'],
    [null, 'language-typescript']
  ])('語言 %s 轉成 %s，折疊框標題要靠這個 class', (language, expected) => {
    const { container } = render(<NotionCode block={block('x', language)} />)
    expect(container.querySelector('code').className).toBe(expected)
    expect(container.querySelector('pre').className).toBe(
      `notion-code ${expected}`
    )
  })

  it('瀏覽器載入後才上色', async () => {
    mockHighlight.mockClear()
    const { container } = render(<NotionCode block={block('a = 1', 'JSON')} />)
    await act(async () => {
      await Promise.resolve()
      await new Promise(resolve => setTimeout(resolve, 0))
    })
    expect(mockHighlight).toHaveBeenCalledWith(container.querySelector('code'))
  })

  it('pre 被搬進折疊框之後，移除元件不會出錯', () => {
    const { container, unmount } = render(
      <article>
        <NotionCode block={block('x', 'JSON')} />
      </article>
    )
    const pre = container.querySelector('pre')
    const wrapper = document.createElement('div')
    pre.parentNode.insertBefore(wrapper, pre)
    wrapper.appendChild(pre)
    expect(() => unmount()).not.toThrow()
  })
})
