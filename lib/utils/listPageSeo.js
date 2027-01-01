/**
 * 列表頁（首頁分頁、分類、標籤、封存）的搜尋資訊：摘要、標準網址、要不要給搜尋引擎收錄
 */

const DESCRIPTION_TITLES = 3
const DESCRIPTION_OPTIONS = 8

const joinTitles = posts =>
  (posts || [])
    .map(post => post?.title)
    .filter(Boolean)
    .slice(0, DESCRIPTION_TITLES)
    .join('、')

/**
 * 有文章的列表：名稱、篇數，加上這一頁前幾篇的標題
 */
export function describePosts(label, posts, postCount) {
  const titles = joinTitles(posts)
  if (!titles) return undefined
  const count = postCount > 0 ? `共 ${postCount} 篇文章` : '文章'
  return `${label}${count}：${titles}。`
}

/**
 * 分類總覽、標籤總覽：列出文章最多的幾個名稱
 */
export function describeOptions(label, options) {
  const names = [...(options || [])]
    .sort((a, b) => (b?.count || 0) - (a?.count || 0))
    .map(option => option?.name)
    .filter(Boolean)
    .slice(0, DESCRIPTION_OPTIONS)
  return names.length > 0 ? `${label}：${names.join('、')}。` : undefined
}

/**
 * 列表頁的網址。第 1 頁就是列表本身，所以不帶 page；名稱要轉碼，
 * 不然「No-Code/Low-Code」的斜線會被當成下一層路徑
 * @param {string} base 例如 tag、category，首頁給空字串
 */
export function listSlug(base, name, page) {
  const parts = []
  if (base) parts.push(base)
  if (name) parts.push(encodeURIComponent(name))
  if (Number(page) > 1) parts.push('page', String(page))
  return parts.join('/')
}

export const pageSuffix = page => (Number(page) > 1 ? `（第 ${page} 頁）` : '')

/**
 * 404、站內搜尋、登入流程，以及只有一篇文章的標籤頁，內容都在別的頁面有了，不給搜尋引擎收錄
 */
export function isNoindexPage(route, props) {
  if (/^\/(404|search|auth|sign-in|sign-up|dashboard)(\/|$)/.test(route || '')) {
    return true
  }
  return Boolean(route?.startsWith('/tag/[tag]') && props?.postCount === 1)
}

/**
 * 分享圖要完整網址，社群平台不認得 /bg_image.jpg 這種相對路徑
 */
export function toAbsoluteUrl(url, link) {
  if (!url || /^https?:\/\//i.test(url)) return url
  if (url.startsWith('//')) return `https:${url}`
  return `${(link || '').replace(/\/$/, '')}/${url.replace(/^\//, '')}`
}
