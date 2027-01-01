const mockPagePropsById = {}
let mockPageIds = ['published-1', 'invisible-1']

jest.mock('notion-utils', () => ({
  idToUuid: jest.fn(value => value)
}))

jest.mock('@/lib/cache/cache_manager', () => ({
  getOrSetDataWithCache: jest.fn(async () => ({
    block: {},
    collection: {},
    collection_query: {},
    collection_view: {}
  }))
}))

jest.mock('@/lib/db/notion/getAllCategories', () => ({
  getAllCategories: jest.fn(() => [])
}))

jest.mock('@/lib/db/notion/getAllPageIds', () => ({
  __esModule: true,
  default: jest.fn(() => mockPageIds)
}))

jest.mock('@/lib/db/notion/getAllTags', () => ({
  getAllTags: jest.fn(() => [])
}))

jest.mock('@/lib/db/notion/getNotionConfig', () => ({
  getConfigMapFromConfigPage: jest.fn(() => ({}))
}))

jest.mock('@/lib/db/notion/getPageProperties', () => ({
  __esModule: true,
  default: jest.fn(async id => mockPagePropsById[id] ?? null),
  adjustPageProperties: jest.fn()
}))

jest.mock('@/lib/db/notion/getPostBlocks', () => ({
  fetchInBatches: jest.fn(async () => ({})),
  fetchNotionPageBlocks: jest.fn(async id => ({
    block: {
      [id]: {
        value: {
          id,
          type: 'page'
        }
      }
    }
  })),
  formatNotionBlock: jest.fn(block => block)
}))

jest.mock('@/lib/db/notion/mapImage', () => ({
  compressImage: jest.fn(value => value),
  mapImgUrl: jest.fn(() => '/cover.png')
}))

jest.mock('@/lib/config', () => ({
  siteConfig: jest.fn((key, defaultValue) => defaultValue)
}))

jest.mock('@/lib/db/notion/normalizeUtil', () => ({
  normalizeNotionMetadata: jest.fn(() => ({
    type: 'collection_view_page',
    collection_id: 'collection-1',
    view_ids: ['view-1'],
    space_id: 'space-1'
  })),
  normalizeCollection: jest.fn(() => ({
    schema: {}
  })),
  normalizeSchema: jest.fn(() => ({})),
  normalizePageBlock: jest.fn(() => ({
    id: 'page-block'
  }))
}))

jest.mock('@/lib/db/notion/getNotionPost', () => ({
  fetchPageFromNotion: jest.fn()
}))

jest.mock('@/lib/utils/post-server', () => ({
  processPostData: jest.fn(async props => {
    props.processed = true
  })
}))

jest.mock('@/lib/utils/notion.util', () => ({
  adapterNotionBlockMap: jest.fn(blockMap => blockMap)
}))

describe('resolvePostProps', () => {
  beforeEach(() => {
    mockPageIds = ['published-1', 'invisible-1']

    mockPagePropsById['published-1'] = {
      id: 'published-1',
      type: 'Post',
      status: 'Published',
      title: 'Published post',
      slug: 'guides/published-post',
      tags: [],
      date: {}
    }

    mockPagePropsById['invisible-1'] = {
      id: 'invisible-1',
      type: 'Post',
      status: 'Invisible',
      title: 'Hidden preview',
      slug: 'guides/hidden-preview',
      tags: [],
      date: {}
    }
  })

  afterEach(() => {
    Object.keys(mockPagePropsById).forEach(key => {
      delete mockPagePropsById[key]
    })
    jest.clearAllMocks()
  })

  it('treats an unreadable database as unavailable instead of an empty site', async () => {
    const { fetchGlobalAllData } = await import('@/lib/db/SiteDataApi')

    // 清單查不到
    mockPageIds = []
    expect((await fetchGlobalAllData({ from: 't' })).notionDataUnavailable).toBe(true)

    // 清單有、內容抓不到
    mockPageIds = ['gone-1']
    expect((await fetchGlobalAllData({ from: 't' })).notionDataUnavailable).toBe(true)

    mockPageIds = ['published-1']
    expect(
      (await fetchGlobalAllData({ from: 't' })).notionDataUnavailable
    ).toBeUndefined()
  })

  it('resolves invisible posts by slug without re-exposing them in public lists', async () => {
    const { resolvePostProps } = await import('@/lib/db/SiteDataApi')

    const props = await resolvePostProps({
      prefix: 'guides',
      slug: 'hidden-preview',
      from: 'test-hidden-preview'
    })

    expect(props.post?.id).toBe('invisible-1')
    expect(props.post?.status).toBe('Invisible')
    expect(props.processed).toBe(true)
    expect(props.allPages).toBeUndefined()
    expect(props.invisiblePages).toBeUndefined()
  })

  it('keeps latest post list items lightweight in global site data', async () => {
    mockPagePropsById['published-1'].blockMap = {
      block: {
        heavy: { value: { type: 'text' } }
      }
    }
    mockPagePropsById['published-1'].content = ['heavy']
    mockPagePropsById['published-1'].toc = [{ id: 'heavy' }]

    const { fetchGlobalAllData } = await import('@/lib/db/SiteDataApi')

    const props = await fetchGlobalAllData({
      from: 'test-lightweight-latest-posts'
    })

    expect(props.latestPosts[0]).not.toHaveProperty('blockMap')
    expect(props.latestPosts[0]).not.toHaveProperty('content')
    expect(props.latestPosts[0]).not.toHaveProperty('toc')
  })

  it('keeps scheduled posts out of the latest and navigation lists', async () => {
    mockPageIds = ['published-1', ...Array(7).fill('scheduled-1')]
    mockPagePropsById['scheduled-1'] = {
      ...mockPagePropsById['published-1'],
      id: 'scheduled-1',
      title: 'Scheduled post',
      slug: 'guides/scheduled-post',
      date: { start_date: '2999-01-01' }
    }
    const { siteConfig } = await import('@/lib/config')
    siteConfig.mockImplementation((key, defaultValue) =>
      key === 'POST_SCHEDULE_PUBLISH' ? true : defaultValue
    )

    const { fetchGlobalAllData } = await import('@/lib/db/SiteDataApi')
    const props = await fetchGlobalAllData({ from: 'test-scheduled' })
    // 再多排程文章，也不能把已發布的擠出最新文章
    siteConfig.mockImplementation((key, defaultValue) => defaultValue)

    const slugs = list => list.map(post => post.slug)
    expect(slugs(props.latestPosts)).toEqual(['guides/published-post'])
    expect(slugs(props.allNavPages)).toEqual(['guides/published-post'])
    expect(slugs(props.allPages)).toEqual(['guides/published-post'])
    expect(props.postCount).toBe(1)
  })

  it('omits hidden notice from global public page props', async () => {
    mockPageIds = ['published-1', 'hidden-notice']
    mockPagePropsById['hidden-notice'] = {
      id: 'hidden-notice',
      type: 'Notice',
      status: 'Invisible',
      title: 'Hidden notice',
      slug: 'hidden-notice',
      tags: [],
      date: {},
      blockMap: { block: { heavy: { value: { type: 'text' } } } },
      content: ['heavy'],
      toc: [{ id: 'heavy' }]
    }

    const { fetchGlobalAllData } = await import('@/lib/db/SiteDataApi')

    const props = await fetchGlobalAllData({
      from: 'test-hidden-notice'
    })

    expect(props.notice).toBeNull()
  })

  it('does not carry drafts along with the published notice', async () => {
    mockPageIds = ['published-1', 'published-notice']
    mockPagePropsById['published-notice'] = {
      ...mockPagePropsById['published-1'],
      id: 'published-notice',
      type: 'Notice',
      slug: 'published-notice'
    }
    const { fetchNotionPageBlocks } = await import('@/lib/db/notion/getPostBlocks')
    fetchNotionPageBlocks.mockImplementationOnce(async id => ({
      block: {
        [id]: { value: { id, type: 'page', content: [] } },
        draft: { value: { id: 'draft', type: 'page' } }
      }
    }))

    const { fetchGlobalAllData } = await import('@/lib/db/SiteDataApi')
    const props = await fetchGlobalAllData({ from: 'test-notice-drafts' })

    expect(Object.keys(props.notice.blockMap.block)).toEqual(['published-notice'])
  })

  it('keeps explicitly published notice render data in global site data', async () => {
    mockPageIds = ['published-1', 'published-notice']
    mockPagePropsById['published-notice'] = {
      id: 'published-notice',
      type: 'Notice',
      status: 'Published',
      title: 'Published notice',
      slug: 'published-notice',
      tags: [],
      date: {}
    }

    const { fetchGlobalAllData } = await import('@/lib/db/SiteDataApi')

    const props = await fetchGlobalAllData({
      from: 'test-published-notice'
    })

    expect(props.notice?.title).toBe('Published notice')
    expect(props.notice?.blockMap).toMatchObject({
      block: {
        'published-notice': {
          value: {
            id: 'published-notice',
            type: 'page'
          }
        }
      }
    })
  })

  it('returns notice preview without rich fields in article page props', async () => {
    mockPageIds = ['published-1', 'published-notice']
    mockPagePropsById['published-notice'] = {
      id: 'published-notice',
      type: 'Notice',
      status: 'Published',
      title: 'Published notice',
      slug: 'published-notice',
      tags: [],
      date: {},
      content: ['heavy'],
      toc: [{ id: 'heavy' }]
    }

    const { resolvePostProps } = await import('@/lib/db/SiteDataApi')

    const props = await resolvePostProps({
      prefix: 'guides',
      slug: 'published-post',
      from: 'test-article-notice-preview'
    })

    expect(props.notice?.title).toBe('Published notice')
    expect(props.notice).not.toHaveProperty('blockMap')
    expect(props.notice).not.toHaveProperty('content')
    expect(props.notice).not.toHaveProperty('toc')
  })
})
