jest.mock('@/lib/config', () => ({
  siteConfig: jest.fn(() => 60)
}))

import {
  isInCategory,
  toListStaticResult,
  toPostStaticResult
} from '@/lib/utils/postStaticProps'

describe('toPostStaticResult', () => {
  it('returns notFound when the post is missing', () => {
    expect(toPostStaticResult({ post: null }, 'stale')).toEqual({
      notFound: true,
      revalidate: 60
    })
  })

  it('returns props when the post exists', () => {
    const props = { post: { id: 'a' } }
    expect(toPostStaticResult(props, 'stale')).toEqual({ props, revalidate: 60 })
  })

  it('throws during ISR when Notion data is unavailable so the old page is kept', () => {
    expect(() =>
      toPostStaticResult({ post: null, notionDataUnavailable: true }, 'stale')
    ).toThrow('Notion data unavailable')
  })

  it('does not throw at build time even when Notion data is unavailable', () => {
    expect(
      toPostStaticResult({ post: null, notionDataUnavailable: true }, 'build')
    ).toEqual({ notFound: true, revalidate: 60 })
  })
})

describe('toListStaticResult', () => {
  const posts = [{ id: 'a' }]

  it('returns the list when it has posts', () => {
    expect(toListStaticResult({ posts }, '2')).toEqual({
      props: { posts },
      revalidate: 60
    })
    expect(toListStaticResult({ posts })).toEqual({
      props: { posts },
      revalidate: 60
    })
  })

  it.each(['0', '-1', 'abc', '1.5', '01'])('returns 404 for page %s', page => {
    expect(toListStaticResult({ posts }, page)).toEqual({
      notFound: true,
      revalidate: 60
    })
  })

  it('returns 404 when the list is empty', () => {
    expect(toListStaticResult({ posts: [] }, '9')).toEqual({
      notFound: true,
      revalidate: 60
    })
  })

  it('does not turn a Notion outage into a 404', () => {
    const props = { posts: [], notionDataUnavailable: true }
    expect(toListStaticResult(props, '2')).toEqual({ props, revalidate: 60 })
  })
})

describe('isInCategory', () => {
  it('matches the whole name only', () => {
    expect(isInCategory({ category: 'AI 技術白話文' }, 'AI 技術')).toBe(false)
    expect(isInCategory({ category: 'AI 技術白話文' }, 'AI 技術白話文')).toBe(true)
    expect(isInCategory({ category: ['AI 工具'] }, 'AI 工具')).toBe(true)
    expect(isInCategory({}, 'AI 工具')).toBe(false)
  })
})
