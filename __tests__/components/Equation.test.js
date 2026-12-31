jest.mock('notion-utils', () => ({
  getBlockTitle: block =>
    (block?.properties?.title || []).map(part => part[0]).join('')
}))
import { Equation } from '@/components/Equation'

// 測試環境沒有 TextEncoder，先補上才能載入伺服器端輸出
global.TextEncoder = global.TextEncoder || require('util').TextEncoder
const { renderToString } = require('react-dom/server')

const block = math => ({ id: 'e1', properties: { title: [[math]] } })

describe('Equation', () => {
  it('伺服器輸出的 HTML 就有公式', () => {
    const html = renderToString(<Equation block={block('E = mc^2')} />)
    expect(html).toContain('katex')
    expect(html).toContain('E = mc^2')
  })

  it('化學式語法可用', () => {
    const html = renderToString(<Equation block={block('\\ce{H2O}')} />)
    expect(html).toContain('katex')
    expect(html).not.toContain('Undefined control sequence')
  })

  it('寫錯的公式不會讓整頁壞掉', () => {
    expect(() =>
      renderToString(<Equation block={block('\\frac{1')} />)
    ).not.toThrow()
  })
})
