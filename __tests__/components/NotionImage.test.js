import { render } from '@testing-library/react'

jest.mock('notion-utils', () => ({
  // 跟套件一樣：資料可能多包一層 value
  getBlockValue: block => block?.value?.value || block?.value
}))
const mockContext = { recordMap: { block: {} } }
jest.mock('react-notion-x', () => ({ useNotionContext: () => mockContext }))

import NotionImage, { buildContentSources } from '@/components/NotionImage'

const NOTION =
  'https://www.notion.so/image/attachment%3Aabc%3Apic.png?table=block&id=img1&t=img1&width=321&cache=v2'

beforeEach(() => {
  mockContext.recordMap = {
    block: {
      img1: { value: { id: 'img1', type: 'image' } },
      nested: { value: { value: { id: 'nested', type: 'image' } } },
      mark1: { value: { id: 'mark1', type: 'bookmark' } }
    }
  }
})

describe('NotionImage', () => {
  it('內文圖片給 1024 與 2048 兩種，不照編輯器寬度要小圖', () => {
    const { container } = render(<NotionImage src={NOTION} alt='圖' />)
    const img = container.querySelector('img')
    expect(img.getAttribute('src')).toContain('width=1080')
    expect(img.getAttribute('srcset')).toMatch(
      /width=640\S* 1024w, \S*width=1080\S* 2048w/
    )
    expect(img.getAttribute('srcset')).not.toContain('width=321')
    expect(img.getAttribute('sizes')).toContain('800px')
    // 點圖放大用這張，載入失敗才退得回原圖
    expect(img.getAttribute('data-zoom-src')).toBe(img.getAttribute('src'))
    // 維持直連 Notion，不繞圖片代理
    expect(img.getAttribute('src')).toMatch(/^https:\/\/www\.notion\.so\/image\//)
  })

  it('區塊資料多包一層時也認得出是圖片', () => {
    const { container } = render(
      <NotionImage src={NOTION.replace('id=img1', 'id=nested')} alt='圖' />
    )
    expect(container.querySelector('img').hasAttribute('srcset')).toBe(true)
  })

  it('書籤縮圖與外站圖片照原網址', () => {
    for (const src of [
      NOTION.replace('id=img1', 'id=mark1'),
      'https://example.com/a.png?t=img1'
    ]) {
      const { container, unmount } = render(<NotionImage src={src} alt='' />)
      const img = container.querySelector('img')
      expect(img.getAttribute('src')).toBe(src)
      expect(img.hasAttribute('srcset')).toBe(false)
      expect(img.hasAttribute('data-zoom-src')).toBe(false)
      unmount()
    }
    expect(buildContentSources('/relative.png')).toBeNull()
  })

  it('圖片在 React 接手前就載完，仍會掛上點圖放大', () => {
    const complete = jest
      .spyOn(HTMLImageElement.prototype, 'complete', 'get')
      .mockReturnValue(true)
    const natural = jest
      .spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get')
      .mockReturnValue(1024)
    const onLoad = jest.fn()
    const { container } = render(
      <NotionImage src={NOTION} alt='' onLoad={onLoad} />
    )
    expect(onLoad).toHaveBeenCalledWith({
      target: container.querySelector('img')
    })
    complete.mockRestore()
    natural.mockRestore()
  })
})
