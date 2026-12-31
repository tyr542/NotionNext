// 文章裡的 Notion callout 分類：看第一行文字，再看 emoji，貼上對應的 class。
// 樣式在 public/css/custom.css 第 15.9、15.10 節；認不出用途的維持一般提示框。

const DATE_PREFIX = /^\s*(20\d\d)[./-](\d\d?)[./-](\d\d?)/
const LOG_TITLE = /^(📝\s*)?更新日誌/
const LOG_TITLE_ONLY = /^(📝\s*)?更新日誌\s*([(（]Changelog[)）])?\s*[：:]?$/i

// 拋問題給讀者、當下不給答案的框，跟問答用同一張卡，只蓋「想」章
const OPEN_QUESTION = /^(想一想|情境兩難|腦力激盪|轉場思考)/

const classify = (icon, firstLine, text) => {
  if (LOG_TITLE.test(firstLine)) return 'log'
  if (/^(資料來源|參考資料)/.test(firstLine)) return 'sources'
  if (OPEN_QUESTION.test(firstLine)) return 'qa'
  if (firstLine.includes('筆記地圖')) return 'map'
  if (icon.includes('❓')) return 'qa'
  if (/[⚠🚫]/u.test(icon) || firstLine.startsWith('⚠')) return 'warn'
  if (icon.includes('💡')) return 'tip'
  // 📍 也用在課程公告，內文提到「站內」才是延伸閱讀
  if (icon.includes('📍') && text.includes('站內')) return 'related'
  return null
}

// 拿掉節點開頭符合 pattern 的字，保留後面的粗體與連結
const stripPrefix = (root, pattern) => {
  let left = (root.textContent.match(pattern) || [''])[0].length
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  while (left > 0 && walker.nextNode()) {
    const node = walker.currentNode
    const cut = Math.min(left, node.data.length)
    node.data = node.data.slice(cut)
    left -= cut
  }
}

const createDiv = (className, ...children) => {
  const div = document.createElement('div')
  div.className = className
  div.append(...children)
  return div
}

// 更新日誌收成一行：左日期、右內容，新的在上
const buildLog = textEl => {
  const [title, ...nodes] = Array.from(textEl.childNodes).filter(
    node => node.textContent.trim() || node.querySelector?.('img, video, iframe')
  )
  // 標題那一段還寫了別的內容時不重組，避免丟字
  if (nodes.length === 0 || !LOG_TITLE_ONLY.test(title.textContent.trim())) {
    return false
  }

  const rows = []
  nodes.forEach(node => {
    const match = node.textContent.match(DATE_PREFIX)
    if (match || rows.length === 0) {
      const label = match ? match[0].trim() : ''
      const key = match
        ? match[1] + match[2].padStart(2, '0') + match[3].padStart(2, '0')
        : ''
      const body = createDiv('callout-log-body')
      const el = createDiv(
        'callout-log-row',
        createDiv('callout-log-date', label),
        body
      )
      rows.push({ label, key, body, el })
    }
    if (match) {
      stripPrefix(node, /^\s*20\d\d[./-]\d\d?[./-]\d\d?[\s｜|:：]*/)
      if (!node.textContent.trim() && !node.querySelector?.('img')) return
    }
    rows[rows.length - 1].body.append(node)
  })
  rows.sort((a, b) => b.key.localeCompare(a.key))

  const summary = document.createElement('summary')
  summary.append(createDiv('callout-log-title', '更新日誌'))
  if (rows[0].label) {
    summary.append(createDiv('callout-log-latest', `最近更新 ${rows[0].label}`))
  }
  const details = document.createElement('details')
  details.append(summary, ...rows.map(row => row.el))
  textEl.replaceChildren(details)
  return true
}

// 網站名稱已經寫在標題裡就不用再列一次
const hideRepeatedProviders = callout => {
  callout.querySelectorAll('.notion-link-mention-link').forEach(link => {
    const provider = link.querySelector('.notion-link-mention-provider')
    const title = link.querySelector('.notion-link-mention-title')
    const name = provider?.textContent.trim()
    if (name && title?.textContent.includes(name)) {
      provider.classList.add('is-repeated')
    }
  })
}

const markCallouts = root => {
  if (!root) return
  const callouts = Array.from(root.querySelectorAll('.notion-callout'))

  callouts.forEach(callout => {
    // 會被 MutationObserver 重複呼叫，處理過就跳過
    if (callout.dataset.calloutMarked) return
    const textEl = callout.querySelector('.notion-callout-text')
    if (!textEl) return
    callout.dataset.calloutMarked = 'true'

    const iconEl = Array.from(callout.children).find(el => el !== textEl)
    const icon = iconEl?.textContent.trim() || ''

    if (icon.includes('🎯')) {
      // 核心結論一篇只有一個，取第一個
      if (!root.querySelector('.tldr-callout')) {
        callout.classList.add('tldr-callout')
      }
      return
    }

    const firstLine = (
      Array.from(textEl.childNodes).find(node => node.textContent.trim())
        ?.textContent || ''
    ).trim()
    const kind = classify(icon, firstLine, textEl.textContent)
    if (!kind) return
    if (kind === 'log' && !buildLog(textEl)) return
    if (kind === 'warn') {
      // 樣式已經有「注意」小標，不重複顯示 ⚠️ 與「防呆警告：」
      stripPrefix(textEl, /^\s*⚠\uFE0F?\s*(防呆警告\s*[：:]\s*)?/u)
    }
    if (kind === 'sources') hideRepeatedProviders(callout)
    if (kind === 'qa' && OPEN_QUESTION.test(firstLine)) {
      callout.classList.add('is-open')
    }
    callout.classList.add(`callout-${kind}`)
  })
}

export default markCallouts
