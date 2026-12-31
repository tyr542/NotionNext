import markCallouts from '@/lib/utils/markCallouts'

const callout = (icon, body) =>
  `<div class="notion-callout">${
    icon
      ? `<div class="notion-page-icon-inline"><span>${icon}</span></div>`
      : ''
  }<div class="notion-callout-text">${body}</div></div>`
const p = html => `<div class="notion-text">${html}</div>`

const mount = (...items) => {
  document.body.innerHTML = `<div id="article-wrapper">${items.join('')}</div>`
  const root = document.getElementById('article-wrapper')
  markCallouts(root)
  return { root, all: Array.from(root.querySelectorAll('.notion-callout')) }
}
const kindOf = el =>
  Array.from(el.classList).filter(name => /^(callout-|tldr-)/.test(name))

describe('markCallouts 分類', () => {
  it.each([
    ['🎯', p('結論'), ['tldr-callout']],
    ['❓', p('<b>問？</b>') + p('答'), ['callout-qa']],
    ['📌', p('<b>情境兩難：缺值的陷阱</b>') + p('內文'), ['callout-qa']],
    [
      '📌',
      p('<b>情境兩難：先讀哪篇</b><div>看下方筆記地圖</div>'),
      ['callout-qa']
    ],
    ['💡', p('小撇步'), ['callout-tip']],
    ['⚠️', p('不要關視窗'), ['callout-warn']],
    ['🚫', p('不要重做'), ['callout-warn']],
    ['', p('⚠️ <b>防呆警告</b>：不要信'), ['callout-warn']],
    ['📌', '<h4 class="notion-h">資料來源</h4>' + p('a'), ['callout-sources']],
    ['', '<h4 class="notion-h">參考資料</h4>' + p('a'), ['callout-sources']],
    ['📍', p('可參考站內相關文章：'), ['callout-related']],
    ['', '<h4>iPAS 筆記地圖</h4>', ['callout-map']],
    ['📝', p('更新日誌 (Changelog)') + p('2026.06.14'), ['callout-log']],
    // 用途混雜的維持一般提示框
    ['📌', p('結果出爐：86 分'), []],
    ['📌', p('讀到這裡，情境兩難就懂了'), []],
    ['📍', p('這門課程已經結束囉'), []],
    ['📝', p('一般筆記'), []],
    ['', p('沒有圖示'), []]
  ])('%s %s', (icon, body, expected) => {
    expect(kindOf(mount(callout(icon, body)).all[0])).toEqual(expected)
  })

  it.each([
    ['📌', p('<b>情境兩難：缺值的陷阱</b>'), true],
    ['📌', p('<b>腦力激盪：為什麼唱反調？</b>'), true],
    ['📌', p('<b>轉場思考：</b>該派誰？'), true],
    ['❓', p('想一想：你會怎麼選？'), true],
    ['❓', p('<b>問？</b>') + p('答'), false],
    ['💡', p('小撇步'), false]
  ])('只拋問題的卡蓋「想」章：%s %s', (icon, body, open) => {
    const el = mount(callout(icon, body)).all[0]
    expect(el.classList.contains('is-open')).toBe(open)
  })

  it('核心結論一篇只標第一個', () => {
    const { all } = mount(callout('🎯', p('一')), callout('🎯', p('二')))
    expect(all.map(el => kindOf(el).length)).toEqual([1, 0])
  })

  it('找不到文章容器時不出錯', () => {
    expect(() => markCallouts(null)).not.toThrow()
  })
})

describe('markCallouts 內容處理', () => {
  it('防呆警告只拿掉開頭，後面的粗體與連結留著', () => {
    const { all } = mount(
      callout(
        '',
        p('⚠️ <b>防呆警告</b>：不要 <b>外流</b> <a href="/x">金鑰</a>')
      )
    )
    const text = all[0].querySelector('.notion-callout-text')
    expect(text.textContent.trim()).toBe('不要 外流 金鑰')
    expect(text.querySelector('a').getAttribute('href')).toBe('/x')
  })

  it('內文中間的防呆警告不會被拿掉', () => {
    const { all } = mount(callout('⚠️', p('這是防呆警告：不要關')))
    expect(all[0].textContent).toContain('這是防呆警告：不要關')
  })

  it('更新日誌收成一行，新的在上，連結與沒有日期的內容都留著', () => {
    const { all } = mount(
      callout(
        '📝',
        p('更新日誌') +
          p('建立文章') +
          p('2026.6.9') +
          '<ul><li>舊的 <a href="/old">連結</a></li></ul>' +
          p('2026.06.14｜新的 <b>粗體</b>')
      )
    )
    const details = all[0].querySelector('details')
    expect(details.open).toBe(false)
    expect(details.querySelector('summary').textContent).toBe(
      '更新日誌最近更新 2026.06.14'
    )
    const rows = Array.from(details.querySelectorAll('.callout-log-row'))
    expect(rows.map(row => row.textContent)).toEqual([
      '2026.06.14新的 粗體',
      '2026.6.9舊的 連結',
      '建立文章'
    ])
    expect(rows[0].querySelector('b')).not.toBeNull()
    expect(rows[1].querySelector('a').getAttribute('href')).toBe('/old')
  })

  it('更新日誌只有標題時不收合', () => {
    const { all } = mount(callout('📝', p('更新日誌')))
    expect(all[0].querySelector('details')).toBeNull()
    expect(kindOf(all[0])).toEqual([])
  })

  it('標題那一段還有別的內容時維持原樣，不丟字', () => {
    const { all } = mount(
      callout('📝', p('更新日誌<br>2026.06.14 同段內容') + p('下一段'))
    )
    expect(all[0].querySelector('details')).toBeNull()
    expect(all[0].textContent).toContain('同段內容')
  })

  it('更新日誌裡的圖片會留著', () => {
    const { all } = mount(
      callout('📝', p('更新日誌') + p('2026.06.14') + '<figure><img></figure>')
    )
    expect(all[0].querySelector('.callout-log-body img')).not.toBeNull()
  })

  it('網站名稱跟標題重複時標記起來', () => {
    const link = (site, title) =>
      p(
        `<a class="notion-link-mention-link"><span class="notion-link-mention-provider">${site}</span><span class="notion-link-mention-title">${title}</span></a>`
      )
    const { root } = mount(
      callout(
        '📌',
        '<h4>資料來源</h4>' + link('OWASP', 'Top 10 | OWASP') + link('BBC', '新聞')
      )
    )
    const repeated = Array.from(
      root.querySelectorAll('.notion-link-mention-provider')
    ).map(el => el.classList.contains('is-repeated'))
    expect(repeated).toEqual([true, false])
  })

  it('重複執行結果一樣', () => {
    const { root } = mount(
      callout('🎯', p('結論')),
      callout('', p('⚠️ 防呆警告：防呆警告：兩次')),
      callout('📝', p('更新日誌') + p('2026.06.14') + p('內容'))
    )
    const once = root.innerHTML
    markCallouts(root)
    expect(root.innerHTML).toBe(once)
  })
})
