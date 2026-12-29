jest.mock('@/lib/cache/cache_manager', () => ({
  getDataFromCache: jest.fn(),
  getOrSetDataWithCache: jest.fn(),
  setDataToCache: jest.fn()
}))

jest.mock('@/lib/db/notion/getNotionAPI', () => ({
  __esModule: true,
  default: {
    getPage: jest.fn(),
    getBlocks: jest.fn(),
    getSignedFileUrls: jest.fn(),
    __call: jest.fn()
  }
}))

import {
  formatNotionBlock,
  getPageWithRetry
} from '@/lib/db/notion/getPostBlocks'
import notionAPI from '@/lib/db/notion/getNotionAPI'
import { getDataFromCache } from '@/lib/cache/cache_manager'

describe('getPageWithRetry', () => {
  it('hydrates collection queries for wrapped collection_view_page responses', async () => {
    const recordMap = {
      block: {
        'db-page-id': {
          value: {
            value: {
              id: 'db-page-id',
              type: 'collection_view_page',
              collection_id: 'collection-1',
              view_ids: ['view-1'],
              space_id: 'space-1'
            },
            role: 'reader'
          }
        }
      },
      collection_view: {
        'view-1': {
          value: {
            value: {
              id: 'view-1',
              type: 'table',
              page_sort: ['older-post']
            }
          }
        }
      },
      collection_query: {}
    }

    notionAPI.getPage.mockResolvedValue(recordMap)
    notionAPI.__call.mockImplementation(async methodName => {
      if (methodName !== 'getCollectionData') {
        throw new Error(`unexpected method ${methodName}`)
      }

      return {
        recordMap: {
          block: {
            'latest-post': {
              value: {
                id: 'latest-post',
                type: 'page'
              }
            }
          },
          collection: {},
          collection_view: {},
          notion_user: {}
        },
        result: {
          reducerResults: {
            results: {
              blockIds: ['latest-post']
            }
          }
        }
      }
    })

    const result = await getPageWithRetry('db-page-id', 'unit-test')

    expect(notionAPI.__call).toHaveBeenCalledWith(
      'getCollectionData',
      'collection-1',
      'view-1',
      expect.objectContaining({
        id: 'view-1',
        type: 'table'
      }),
      expect.objectContaining({
        limit: 999,
        spaceId: 'space-1'
      })
    )
    expect(result.collection_query).toEqual({
      'collection-1': {
        'view-1': {
          results: {
            blockIds: ['latest-post']
          }
        }
      }
    })
    expect(result.block['latest-post']).toEqual({
      value: {
        id: 'latest-post',
        type: 'page'
      }
    })
  })

  it('reuses page content cache when the Notion API request fails', async () => {
    const cachedRecordMap = {
      block: {
        'db-page-id': {
          value: {
            id: 'db-page-id',
            type: 'page'
          }
        }
      }
    }

    notionAPI.getPage.mockRejectedValue(new Error('network down'))
    getDataFromCache.mockImplementation(async key => {
      if (key === 'page_content_db-page-id') {
        return cachedRecordMap
      }
      return null
    })

    const result = await getPageWithRetry('db-page-id', 'unit-test', 1)

    expect(getDataFromCache).toHaveBeenCalledWith('page_content_db-page-id')
    expect(result).toEqual(cachedRecordMap)
  })
})

describe('formatNotionBlock URL sanitization', () => {
  it('replaces scriptable Notion block URLs before rendering', () => {
    const result = formatNotionBlock({
      imageBlock: {
        value: {
          id: 'imageBlock',
          type: 'image',
          properties: {
            source: [['javascript:alert(1)']]
          },
          file: {
            url: 'data:text/html,<script>alert(1)</script>'
          },
          format: {
            page_cover: 'vbscript:msgbox(1)'
          }
        }
      }
    })

    expect(result.imageBlock.value.properties.source[0][0]).toBe(
      'https://via.placeholder.com/1x1?text=Invalid+Image'
    )
    expect(result.imageBlock.value.file.url).toBe(
      'https://via.placeholder.com/1x1?text=Invalid+Image'
    )
    expect(result.imageBlock.value.format.page_cover).toBe(
      'https://via.placeholder.com/1x1?text=Invalid+Image'
    )
  })

  it('preserves Notion attachment URLs so they can be signed later', () => {
    const result = formatNotionBlock({
      fileBlock: {
        value: {
          id: 'fileBlock',
          type: 'file',
          properties: {
            source: [['attachment:test-id:image.png']]
          }
        }
      }
    })

    expect(result.fileBlock.value.properties.source[0][0]).toBe(
      'https://notion.so/signed/attachment%3Atest-id%3Aimage.png?table=block&id=fileBlock'
    )
  })
})

describe('Notion HTML artifact blocks', () => {
  const originalFetch = global.fetch
  const source = 'attachment:file-1:widget.html'

  // Notion 回傳的原始形狀多包一層 value
  const createRecordMap = () => ({
    block: {
      html: {
        value: {
          value: {
            id: 'html',
            type: 'embed',
            format: { embed_variant: 'html_artifact', block_height: 200 },
            properties: { source: [[source]] }
          },
          role: 'reader'
        }
      },
      plain: {
        value: {
          id: 'plain',
          type: 'embed',
          properties: { source: [['https://example.com/widget']] }
        }
      }
    }
  })

  const loadHtmlBlock = async () => {
    notionAPI.getPage.mockResolvedValue(createRecordMap())
    const recordMap = await getPageWithRetry('page-1', 'unit-test')
    return formatNotionBlock(recordMap.block).html.value
  }

  beforeEach(() => {
    notionAPI.getSignedFileUrls.mockReset()
    notionAPI.getSignedFileUrls.mockResolvedValue({
      signedUrls: ['https://file.notion.com/signed']
    })
  })

  afterEach(() => {
    global.fetch = originalFetch
  })

  it('downloads the attachment and keeps it through formatting', async () => {
    global.fetch = jest.fn(async () => ({ ok: true, text: async () => '<p>Hi</p>' }))

    const block = await loadHtmlBlock()

    expect(notionAPI.getSignedFileUrls).toHaveBeenCalledWith([
      { permissionRecord: { table: 'block', id: 'html' }, url: source }
    ])
    expect(block.format.html_artifact_content).toBe('<p>Hi</p>')
  })

  it('recognises .html attachments that Notion left without an embed_variant', async () => {
    global.fetch = jest.fn(async () => ({ ok: true, text: async () => '<p>Hi</p>' }))
    const untagged = createRecordMap()
    delete untagged.block.html.value.value.format.embed_variant
    notionAPI.getPage.mockResolvedValue(untagged)

    const recordMap = await getPageWithRetry('page-1', 'unit-test')
    const blocks = formatNotionBlock(recordMap.block)

    expect(blocks.html.value.format).toMatchObject({
      embed_variant: 'html_artifact',
      html_artifact_content: '<p>Hi</p>',
      block_height: 200
    })
    // 一般外部嵌入不能被當成小工具
    expect(blocks.plain.value.format?.embed_variant).toBeUndefined()
  })

  it('skips attachments above the size limit', async () => {
    global.fetch = jest.fn(async () => ({
      ok: true,
      text: async () => '中'.repeat(200 * 1024)
    }))

    const block = await loadHtmlBlock()

    expect(block.format.html_artifact_content).toBeUndefined()
  })

  it('still returns the page when signing fails', async () => {
    notionAPI.getSignedFileUrls.mockRejectedValue(new Error('403'))

    const block = await loadHtmlBlock()

    expect(block.id).toBe('html')
    expect(block.format.html_artifact_content).toBeUndefined()
  })
})

describe('formatNotionBlock for newer Notion data', () => {
  it.each(['tab', 'tabs'])('maps %s containers to tabs embeds', type => {
    const result = formatNotionBlock({
      tabs: {
        value: {
          id: 'tabs',
          type,
          format: { block_color: 'gray_background' },
          content: ['tab-a', 'tab-b']
        }
      }
    })

    expect(result.tabs.value.type).toBe('embed')
    expect(result.tabs.value.content).toEqual(['tab-a', 'tab-b'])
    expect(result.tabs.value.format).toEqual({
      block_color: 'gray_background',
      embed_variant: 'notion_tabs'
    })
  })

  it('re-signs file blocks that carry an expiring file.notion.com URL', () => {
    const result = formatNotionBlock({
      file: {
        value: {
          id: 'file',
          type: 'file',
          properties: {
            source: [['https://file.notion.com/f/f/space/att/a.pdf?signature=x']]
          }
        }
      }
    })

    expect(result.file.value.properties.source[0][0]).toBe(
      'https://notion.so/signed/attachment%3Aatt%3Aa.pdf?table=block&id=file'
    )
  })
})
