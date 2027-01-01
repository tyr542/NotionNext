import { latestLastmod, postLastmod } from '@/lib/utils/sitemapLastmod'

const older = {
  publishDay: '2026-01-26',
  lastEditedDate: new Date('2026-12-29T17:26:00Z')
}
const newer = { publishDay: '2026-02-01', lastEditedDate: 1798761600000 }

describe('sitemapLastmod', () => {
  it('uses the last edited date instead of the publish day', () => {
    expect(postLastmod(older)).toBe('2026-12-29')
  })

  it('falls back to the publish day', () => {
    expect(postLastmod({ publishDay: '2026-01-26' })).toBe('2026-01-26')
  })

  it('never throws on a broken date', () => {
    expect(postLastmod({ publishDay: 'nope' })).toMatch(/^\d{4}-\d\d-\d\d$/)
  })

  it('lets list pages follow the most recently edited post', () => {
    expect(latestLastmod([newer, older])).toBe('2027-01-01')
    expect(latestLastmod([older])).toBe('2026-12-29')
    expect(latestLastmod(undefined)).toMatch(/^\d{4}-\d\d-\d\d$/)
  })
})
