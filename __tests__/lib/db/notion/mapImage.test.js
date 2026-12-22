import { mapImgUrl } from '@/lib/db/notion/mapImage'

jest.mock('@/lib/config', () => ({ siteConfig: () => null }))

describe('mapImgUrl with the new Notion file host', () => {
  const block = { id: 'block-1', type: 'image' }

  it('turns an expiring signed URL into the stable Notion image URL', () => {
    const url = mapImgUrl(
      'https://file.notion.com/f/f/space/att-1/cover.png?expirationTimestamp=1&signature=x',
      block
    )

    expect(url).toMatch(
      /^https:\/\/www\.notion\.so\/image\/attachment%3Aatt-1%3Acover\.png\?/
    )
    expect(url).toContain('id=block-1')
    expect(url).not.toContain('signature')
  })

  it('gives the same result as the attachment form Notion returns today', () => {
    expect(
      mapImgUrl('https://file.notion.com/f/f/space/att-1/cover.png', block)
    ).toBe(mapImgUrl('attachment:att-1:cover.png', block))
  })
})
