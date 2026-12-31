import { act, render } from '@testing-library/react'

jest.mock('next/navigation', () => {
  const router = {}
  return { useRouter: () => router }
})
jest.mock('@/lib/global', () => ({ useGlobal: () => ({ isDarkMode: false }) }))
jest.mock('@/lib/config', () => ({
  siteConfig: key => ({ CODE_LINE_NUMBERS: true, CODE_COLLAPSE: false })[key]
}))
jest.mock('@/lib/utils', () => ({
  loadExternalResource: jest.fn(() => Promise.resolve())
}))

import PrismMac from '@/components/PrismMac'

const setArticle = html => {
  const article = document.createElement('div')
  article.id = 'notion-article'
  article.innerHTML = html
  document.body.replaceChildren(article)
  return article
}
const flush = () => act(async () => { await new Promise(r => setTimeout(r, 30)) })

describe('PrismMac', () => {
  it('流程圖程式碼當純文字寫入，裡面的 HTML 不會變成元素', async () => {
    const article = setArticle(
      '<pre class="notion-code language-mermaid"><code class="language-mermaid"></code></pre>'
    )
    const code = article.querySelector('code')
    code.textContent = 'graph TD; A[<img src=x onerror=alert(1)>]'
    render(<PrismMac />)
    await flush()
    const pre = article.querySelector('pre')
    pre.className = 'notion-code language-mermaid'
    await flush()
    const chart = article.querySelector('.mermaid')
    expect(chart).not.toBeNull()
    expect(chart.querySelector('img')).toBeNull()
    expect(chart.textContent).toContain('<img src=x')
  })

  it('離開頁面時，監看全部收掉', async () => {
    const disconnect = jest.spyOn(MutationObserver.prototype, 'disconnect')
    setArticle('<pre class="notion-code language-js"><code class="language-js">1</code></pre>')
    const { unmount } = render(<PrismMac />)
    await flush()
    disconnect.mockClear()
    unmount()
    expect(disconnect).toHaveBeenCalledTimes(2)
    disconnect.mockRestore()
  })

  it('同頁兩個程式碼框重跑兩次，標題列各只有一條', async () => {
    const article = setArticle(
      '<div class="code-toolbar"><pre class="notion-code language-js"><code class="language-js">1</code></pre></div>'.repeat(2)
    )
    const first = render(<PrismMac />)
    await flush()
    first.unmount()
    render(<PrismMac />)
    await flush()
    const bars = [...article.querySelectorAll(':scope > .code-toolbar')]
    expect(bars).toHaveLength(2)
    for (const bar of bars) {
      expect(bar.querySelectorAll(':scope > .pre-mac')).toHaveLength(1)
    }
  })
})
