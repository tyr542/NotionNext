jest.mock('@/lib/db/SiteDataApi', () => ({
  fetchGlobalAllData: jest.fn()
}))

jest.mock('@/themes/theme', () => ({
  DynamicLayout: () => null
}))

jest.mock('@/lib/config', () => ({
  siteConfig: jest.fn((key, defaultValue) => {
    if (key === 'POST_LIST_STYLE') return 'page'
    if (key === 'POSTS_PER_PAGE') return 12
    if (key === 'NEXT_REVALIDATE_SECOND') return 60
    return defaultValue
  })
}))

import { fetchGlobalAllData } from '@/lib/db/SiteDataApi'

const richPost = {
  id: 'post-1',
  type: 'Post',
  status: 'Published',
  title: 'Runtime stability',
  summary: 'Runtime summary',
  tags: ['ops'],
  category: 'infra',
  slug: 'runtime-stability',
  publishDate: 100,
  blockMap: { block: { heavy: { value: { type: 'text' } } } },
  content: ['heavy'],
  toc: [{ id: 'heavy' }]
}

function expectListItemToBeLightweight(item) {
  expect(item).toMatchObject({
    title: 'Runtime stability',
    summary: 'Runtime summary',
    tags: ['ops'],
    category: 'infra',
    slug: 'runtime-stability'
  })
  expect(item).not.toHaveProperty('blockMap')
  expect(item).not.toHaveProperty('content')
  expect(item).not.toHaveProperty('toc')
}

function expectNoticeToBeLightweight(props) {
  expect(props.notice).toMatchObject({ title: 'Notice' })
  expect(props.notice).not.toHaveProperty('blockMap')
  expect(props.notice).not.toHaveProperty('content')
  expect(props.notice).not.toHaveProperty('toc')
}

describe('non-article list page props', () => {
  beforeEach(() => {
    fetchGlobalAllData.mockResolvedValue({
      NOTION_CONFIG: {},
      allPages: [{ ...richPost }],
      latestPosts: [{ ...richPost }],
      notice: {
        title: 'Notice',
        blockMap: { block: { notice: { value: { type: 'text' } } } },
        content: ['notice'],
        toc: [{ id: 'notice' }]
      }
    })
  })

  afterEach(() => {
    jest.clearAllMocks()
  })

  it('keeps search index props lightweight', async () => {
    const { getStaticProps } = await import('@/pages/search/index')

    const result = await getStaticProps({ locale: 'en' })

    expectListItemToBeLightweight(result.props.posts[0])
    expectNoticeToBeLightweight(result.props)
  })

  it('keeps archive props lightweight', async () => {
    const { getStaticProps } = await import('@/pages/archive/index')

    const result = await getStaticProps({ locale: 'en' })
    const month = Object.keys(result.props.archivePosts)[0]

    expectListItemToBeLightweight(result.props.posts[0])
    expectListItemToBeLightweight(result.props.archivePosts[month][0])
    expectNoticeToBeLightweight(result.props)
  })

  it('keeps category props lightweight', async () => {
    const { getStaticProps } = await import('@/pages/category/[category]/index')

    const result = await getStaticProps({
      params: { category: 'infra' },
      locale: 'en'
    })

    expectListItemToBeLightweight(result.props.posts[0])
    expectNoticeToBeLightweight(result.props)
  })

  it('keeps tag props lightweight', async () => {
    const { getStaticProps } = await import('@/pages/tag/[tag]/index')

    const result = await getStaticProps({
      params: { tag: 'ops' },
      locale: 'en'
    })

    expectListItemToBeLightweight(result.props.posts[0])
    expectNoticeToBeLightweight(result.props)
  })

  const listRoutes = [
    ['@/pages/tag/[tag]/index', { tag: 'ops' }],
    ['@/pages/tag/[tag]/page/[page]', { tag: 'ops', page: '1' }],
    ['@/pages/category/[category]/index', { category: 'infra' }],
    ['@/pages/category/[category]/page/[page]', { category: 'infra', page: '1' }],
    ['@/pages/page/[page]', { page: '1' }]
  ]

  it.each(listRoutes)('returns the posts for %s %j', async (path, params) => {
    const { getStaticProps } = await import(path)
    const result = await getStaticProps({ params, locale: 'en' })

    expect(result.notFound).toBeUndefined()
    expect(result.props.posts).toHaveLength(1)
  })

  it.each(listRoutes)(
    'keeps the previous page for %s %j when Notion is unavailable',
    async (path, params) => {
      fetchGlobalAllData.mockResolvedValue({
        NOTION_CONFIG: {},
        allPages: [],
        notionDataUnavailable: true
      })
      const { getStaticProps } = await import(path)

      await expect(
        getStaticProps({ params, locale: 'en', revalidateReason: 'stale' })
      ).rejects.toThrow('Notion data unavailable')
    }
  )

  it.each([
    ['@/pages/tag/[tag]/index', { tag: 'gone' }],
    ['@/pages/tag/[tag]/page/[page]', { tag: 'ops', page: '0' }],
    ['@/pages/tag/[tag]/page/[page]', { tag: 'ops', page: '2' }],
    ['@/pages/category/[category]/index', { category: 'inf' }],
    ['@/pages/category/[category]/page/[page]', { category: 'infra', page: '0' }],
    ['@/pages/category/[category]/page/[page]', { category: 'inf', page: '1' }],
    ['@/pages/page/[page]', { page: '0' }],
    ['@/pages/page/[page]', { page: '9' }]
  ])('returns a real 404 for the empty list %s %j', async (path, params) => {
    const { getStaticProps } = await import(path)

    await expect(getStaticProps({ params, locale: 'en' })).resolves.toEqual({
      notFound: true,
      revalidate: 60
    })
  })

  it('does not expose allPages on 404 props', async () => {
    const { getStaticProps } = await import('@/pages/404')

    const result = await getStaticProps({ locale: 'en' })

    expect(result.props.allPages).toBeUndefined()
    expectNoticeToBeLightweight(result.props)
  })
})
