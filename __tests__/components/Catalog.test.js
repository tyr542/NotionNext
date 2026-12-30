import { act, render } from '@testing-library/react'
import Catalog from '@/themes/hexo/components/Catalog'

jest.mock('@/lib/global', () => ({
  useGlobal: () => ({ locale: { COMMON: { TABLE_OF_CONTENTS: '目錄' } } })
}))
jest.mock('@/themes/hexo/components/Progress', () => () => null)
jest.mock('notion-utils', () => ({ uuidToId: id => id }))
jest.mock('lodash.throttle', () => fn => fn, { virtual: true })

const toc = [
  { id: 'a'.repeat(32), text: '第一段', indentLevel: 0 },
  { id: 'b'.repeat(32), text: '標題很長會換行的第二段', indentLevel: 0 },
  { id: 'c'.repeat(32), text: '第三段', indentLevel: 0 }
]

describe('文章目錄', () => {
  it('照實際位置把正在讀的段落捲到目錄中間', () => {
    const scrollTo = jest.fn()
    Element.prototype.scrollTo = scrollTo
    // 目錄視窗在 100，高 144；目前段落在 400，高 60
    jest.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(144)
    jest
      .spyOn(Element.prototype, 'getBoundingClientRect')
      .mockImplementation(function () {
        if (this.classList.contains('notion-h')) {
          return { top: Number(this.dataset.top), bottom: 0 }
        }
        return this.classList.contains('catalog-item')
          ? { top: 400, height: 60 }
          : { top: 100, height: 144 }
      })
    document.body.innerHTML = toc
      .map(
        (t, i) =>
          `<h2 class="notion-h" data-id="${t.id}" data-top="${[-900, -10, 800][i]}"></h2>`
      )
      .join('')

    const { container } = render(<Catalog toc={toc} />)
    act(() => {
      window.dispatchEvent(new Event('scroll'))
    })

    const active = container.querySelectorAll('.catalog-item.active')
    expect(active).toHaveLength(1)
    expect(active[0].textContent).toBe('標題很長會換行的第二段')
    // 400 - 100 - (144 - 60) / 2
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 258, behavior: 'smooth' })
  })
})
