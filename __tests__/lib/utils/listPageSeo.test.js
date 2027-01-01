import {
  describeOptions,
  describePosts,
  isNoindexPage,
  listSlug,
  toAbsoluteUrl
} from '@/lib/utils/listPageSeo'

describe('listPageSeo', () => {
  it('encodes names so a slash in a tag does not become another path level', () => {
    expect(listSlug('tag', 'No-Code/Low-Code')).toBe('tag/No-Code%2FLow-Code')
  })

  it('gives each page after the first its own address', () => {
    expect(listSlug('tag', 'n8n', '1')).toBe('tag/n8n')
    expect(listSlug('tag', 'n8n', '2')).toBe('tag/n8n/page/2')
    expect(listSlug('', '', '3')).toBe('page/3')
  })

  it('describes a list with its count and first titles', () => {
    const posts = ['A', 'B', 'C', 'D'].map(title => ({ title }))
    expect(describePosts('標籤「n8n」', posts, 4)).toBe(
      '標籤「n8n」共 4 篇文章：A、B、C。'
    )
    expect(describePosts('標籤「n8n」', [], 0)).toBeUndefined()
  })

  it('lists the most used names first', () => {
    const options = [
      { name: 'a', count: 1 },
      { name: 'b', count: 5 }
    ]
    expect(describeOptions('用標籤找文章', options)).toBe(
      '用標籤找文章：b、a。'
    )
    expect(describeOptions('用標籤找文章', undefined)).toBeUndefined()
  })

  it.each([
    ['/404', {}, true],
    ['/search', {}, true],
    ['/search/[keyword]/page/[page]', {}, true],
    ['/auth/result', {}, true],
    ['/tag/[tag]', { postCount: 1 }, true],
    ['/tag/[tag]', { postCount: 2 }, false],
    ['/tag/[tag]', {}, false],
    // Notion 取不到資料時篇數是 0，不能因此叫搜尋引擎別收錄
    ['/tag/[tag]', { postCount: 0 }, false],
    ['/tag', { postCount: 1 }, false],
    ['/category/[category]', { postCount: 1 }, false],
    ['/', { postCount: 1 }, false],
    ['/[prefix]', { post: { slug: 'search-tips' } }, false]
  ])('noindex for %s %j is %s', (route, props, expected) => {
    expect(isNoindexPage(route, props)).toBe(expected)
  })

  it('turns relative share images into full addresses', () => {
    const link = 'https://gyozalab.com'
    expect(toAbsoluteUrl('/bg_image.jpg', link)).toBe(`${link}/bg_image.jpg`)
    expect(toAbsoluteUrl('https://x.com/a.png', link)).toBe('https://x.com/a.png')
    expect(toAbsoluteUrl(undefined, link)).toBeUndefined()
  })
})
