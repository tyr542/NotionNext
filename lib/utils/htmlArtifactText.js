/**
 * 把 HTML 小工具轉成純文字，給搜尋引擎、AI 爬蟲與看不到小工具的讀者。
 * 只用字串處理、不碰瀏覽器功能，伺服器與瀏覽器算出來才會一樣。
 */

const MAX_TEXT_LENGTH = 10000
// 註解與程式碼要一次比對：誰先出現算誰的，註解裡的 <script> 才不會吃掉後面的正文
const HIDDEN_PATTERN =
  /<!--[\s\S]*?(?:-->|$)|<(script|style|template|noscript|title)(?=[\s/>])[\s\S]*?(?:<\/\1\s*>|$)/gi
// 沒收尾的標籤一路吃到結尾（跟瀏覽器一樣），也避免壞掉的 HTML 讓比對重複掃描
const TAG_PATTERN =
  /<\/?([a-z][a-z0-9-]*)(?:"[^"]*(?:"|$)|'[^']*(?:'|$)|[^'">])*(?:>|$)/gi

// 夾在句子裡的標籤：拿掉後字要連著，不能斷開
const INLINE_TAGS = new Set(
  'a abbr b cite code del em font i ins kbd mark q s small strong sub sup time u wbr'.split(' ')
)
// 同一行並排的東西：中間補空白，「包一顆」「全部吃掉」才不會黏在一起
const SPACED_TAGS = new Set(
  'button data input label meter option output progress select span td th'.split(' ')
)

const ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  hellip: '…',
  middot: '·',
  bull: '•',
  ndash: '–',
  mdash: '—',
  times: '×',
  divide: '÷',
  larr: '←',
  rarr: '→',
  copy: '©'
}

function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, name) => {
    if (name[0] !== '#') return ENTITIES[name.toLowerCase()] ?? match

    const isHex = name[1].toLowerCase() === 'x'
    const code = Number.parseInt(name.slice(isHex ? 2 : 1), isHex ? 16 : 10)
    const isPrintable =
      code >= 0x20 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
    return isPrintable ? String.fromCodePoint(code) : ' '
  })
}

/**
 * @param {string} html 小工具原始碼
 * @returns {string[]} 一行一段文字；沒有可讀文字時是空陣列
 */
export function getHtmlArtifactTextLines(html) {
  if (typeof html !== 'string') return []

  const text = html
    .replace(HIDDEN_PATTERN, '\n')
    .replace(/<!doctype[^>]*(?:>|$)/gi, '')
    // 原始碼的換行只是排版，真正的分段看標籤
    .replace(/\s+/g, ' ')
    .replace(TAG_PATTERN, (_, tag) => {
      const name = tag.toLowerCase()
      if (INLINE_TAGS.has(name)) return ''
      return SPACED_TAGS.has(name) ? ' ' : '\n'
    })

  return decodeEntities(text)
    .slice(0, MAX_TEXT_LENGTH)
    .split('\n')
    .map(line => line.replace(/\s+/g, ' ').trim())
    // 只有符號或表情的行對讀者與爬蟲都沒有意義
    .filter(line => /[\p{L}\p{N}]/u.test(line))
}
