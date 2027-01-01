/**
 * 網站地圖的日期用「最後更新日」，搜尋引擎才知道舊文章改過、該回來重讀
 */
const toDay = value => {
  const date = new Date(value ?? NaN)
  return Number.isNaN(date.getTime())
    ? undefined
    : date.toISOString().split('T')[0]
}

export function postLastmod(post) {
  return (
    toDay(post?.lastEditedDate) ||
    toDay(post?.publishDate) ||
    toDay(post?.publishDay) ||
    toDay(Date.now())
  )
}

/**
 * 首頁、封存、分類、標籤這些列表，跟著最近更新的那篇走，不要每天都寫今天
 */
export function latestLastmod(pages) {
  const days = (pages || []).map(postLastmod).sort()
  return days[days.length - 1] || toDay(Date.now())
}
