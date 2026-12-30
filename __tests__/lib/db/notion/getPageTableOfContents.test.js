import { getPageTableOfContents } from '@/lib/db/notion/getPageTableOfContents'

jest.mock('notion-utils', () => ({
  getTextContent: title => title?.flat?.().join('') ?? ''
}))

describe('getPageTableOfContents', () => {
  it('does not throw when Notion returns an unmapped header-like block type', () => {
    const page = {
      id: 'page-id',
      content: ['heading-1', 'unknown-heading', 'heading-2']
    }
    const recordMap = {
      block: {
        'heading-1': {
          value: {
            type: 'header',
            properties: { title: [['Top heading']] }
          }
        },
        'unknown-heading': {
          value: {
            type: 'toggle_header',
            properties: { title: [['Toggle heading']] }
          }
        },
        'heading-2': {
          value: {
            type: 'sub_header',
            properties: { title: [['Child heading']] }
          }
        }
      }
    }

    expect(() => getPageTableOfContents(page, recordMap)).not.toThrow()
  })

  it('skips unknown header-like block types instead of corrupting the indent stack', () => {
    const page = {
      id: 'page-id',
      content: ['heading-1', 'unknown-heading', 'heading-2']
    }
    const recordMap = {
      block: {
        'heading-1': {
          value: {
            type: 'header',
            properties: { title: [['Top heading']] }
          }
        },
        'unknown-heading': {
          value: {
            type: 'new_header_type',
            properties: { title: [['Unknown heading']] }
          }
        },
        'heading-2': {
          value: {
            type: 'sub_header',
            properties: { title: [['Child heading']] }
          }
        }
      }
    }

    expect(getPageTableOfContents(page, recordMap)).toEqual([
      expect.objectContaining({
        id: 'heading-1',
        text: 'Top heading',
        indentLevel: 0
      }),
      expect.objectContaining({
        id: 'heading-2',
        text: 'Child heading',
        indentLevel: 1
      })
    ])
  })

  it('includes heading 4 blocks one level under their heading 3', () => {
    const block = (type, text) => ({
      value: { type, properties: { title: [[text]] } }
    })
    const recordMap = {
      block: {
        a: block('sub_header', '常見問題'),
        b: block('sub_sub_header', '認識這張證照'),
        c: block('header_4', 'Q1'),
        d: block('sub_header', '延伸資源')
      }
    }

    const toc = getPageTableOfContents(
      { id: 'page-id', content: ['a', 'b', 'c', 'd'] },
      recordMap
    )

    expect(toc.map(item => [item.text, item.indentLevel])).toEqual([
      ['常見問題', 0],
      ['認識這張證照', 1],
      ['Q1', 2],
      ['延伸資源', 0]
    ])
  })
})
