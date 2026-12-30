jest.mock('@/lib/cache/cache_manager', () => ({
  getDataFromCache: jest.fn(),
  getOrSetDataWithCache: jest.fn(),
  setDataToCache: jest.fn()
}))

jest.mock('@/lib/db/notion/getNotionAPI', () => ({
  __esModule: true,
  default: { getPage: jest.fn(), getBlocks: jest.fn(), __call: jest.fn() }
}))

import { formatNotionBlock } from '@/lib/db/notion/getPostBlocks'

const formatBlock = value =>
  formatNotionBlock({
    [value.id]: { value: { value, role: 'reader' } }
  })[value.id].value

// react-notion-x 看到引言沒有 properties 就回傳 null，整塊不顯示
describe('第一行空白的引言', () => {
  it('內容寫在裡面時補上 properties，才會顯示', () => {
    const quote = formatBlock({ id: 'q', type: 'quote', content: ['child'] })

    expect(quote.properties).toEqual({})
    expect(quote.content).toEqual(['child'])
  })

  it('完全空白的引言不補，免得畫出空框', () => {
    expect(formatBlock({ id: 'q', type: 'quote' }).properties).toBeUndefined()
    expect(
      formatBlock({ id: 'q', type: 'quote', content: [] }).properties
    ).toBeUndefined()
  })

  it('第一行有字的引言和其他區塊維持原樣', () => {
    const properties = { title: [['第一行']] }

    expect(
      formatBlock({ id: 'q', type: 'quote', properties, content: ['child'] })
        .properties
    ).toEqual(properties)
    expect(
      formatBlock({ id: 't', type: 'text', content: ['child'] }).properties
    ).toBeUndefined()
  })
})
