import { render } from '@testing-library/react'
import PaginationNumber from '@/themes/hexo/components/PaginationNumber'

jest.mock('next/router', () => ({
  useRouter: () => ({ asPath: '/', query: {} })
}))

jest.mock('@/lib/config', () => ({ siteConfig: () => 'https://gyozalab.com' }))

const hrefs = (page, totalPage) =>
  [
    ...render(
      <PaginationNumber page={page} totalPage={totalPage} />
    ).container.querySelectorAll('a')
  ].map(a => a.getAttribute('href'))

describe('PaginationNumber', () => {
  it('does not link to page 0 from the first page', () => {
    expect(hrefs(1, 3)).not.toContain('/page/0')
    expect(hrefs(1, 3)).toContain('/page/2')
  })

  it('does not link past the last page', () => {
    expect(hrefs(3, 3)).not.toContain('/page/4')
    expect(hrefs(3, 3)).toContain('/page/2')
  })
})
