import { getHtmlArtifactTextLines } from '@/lib/utils/htmlArtifactText'

describe('getHtmlArtifactTextLines', () => {
  it('keeps readable text and drops code, styles, comments and the page title', () => {
    const html = `<!doctype html><html><head><title>檔名</title><style>p{color:red}</style></head>
      <body><!-- 內部備註 --><h2>煎餃計算機</h2>
      <p>大顆要<b>12</b> 分鐘</p>
      <script>const secret = "<p>程式</p>"</script><noscript>請開啟</noscript></body></html>`

    expect(getHtmlArtifactTextLines(html)).toEqual(['煎餃計算機', '大顆要12 分鐘'])
  })

  it('separates neighbouring buttons and table cells', () => {
    expect(
      getHtmlArtifactTextLines(
        '<button>包一顆</button><button>全部吃掉</button><table><tr><td>小顆</td><td>8 分鐘</td></tr></table>'
      )
    ).toEqual(['包一顆 全部吃掉', '小顆 8 分鐘'])
  })

  it('decodes entities once and survives invalid ones', () => {
    expect(
      getHtmlArtifactTextLines('<p>A&amp;B &#x9905; &#39184; &amp;lt; &#xFFFFFFF; &unknown;</p>')
    ).toEqual(['A&B 餅 餐 &lt; &unknown;'])
  })

  it('is not fooled by ">" inside attributes or unclosed scripts', () => {
    expect(
      getHtmlArtifactTextLines('<p title="a > b">內容</p><script>const leaked = 1')
    ).toEqual(['內容'])
  })

  it('handles comments and scripts that contain each other', () => {
    expect(
      getHtmlArtifactTextLines(
        '<!-- <script> --><p>第一段</p><script>const a = "<!--"</script><p>第二段</p>'
      )
    ).toEqual(['第一段', '第二段'])
  })

  it('does not confuse custom elements with hidden tags', () => {
    expect(
      getHtmlArtifactTextLines('<title-card>卡片</title-card><p>後文</p>')
    ).toEqual(['卡片', '後文'])
  })

  it('returns nothing when there is no readable text', () => {
    for (const html of ['<div>🥟 →</div>', '<canvas></canvas>', '', null, undefined]) {
      expect(getHtmlArtifactTextLines(html)).toEqual([])
    }
  })

  it('caps very long text and stays fast on broken markup', () => {
    const { length } = getHtmlArtifactTextLines(`<p>${'字'.repeat(50000)}</p>`)[0]
    expect(length).toBeGreaterThan(9000)
    expect(length).toBeLessThanOrEqual(10000)

    const start = Date.now()
    for (const broken of ['<a "', '<a ', '<script>', '<!--', '<!doctype']) {
      getHtmlArtifactTextLines(broken.repeat(20000))
    }
    expect(Date.now() - start).toBeLessThan(2000)
  })
})
