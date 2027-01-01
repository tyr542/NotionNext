import BLOG from '@/blog.config'
import { siteConfig } from '@/lib/config'

/**
 * 列表类路由（分类、标签、归档、分页、搜索）用：执行期取不到 Notion 时抛错，保留上一版页面，
 * 避免把兜底的假文章与 NOTION_PAGE_ID 缓存进页面
 * @param {*} props fetchGlobalAllData 的结果
 * @param {'build'|'stale'|'on-demand'|undefined} revalidateReason
 */
export function assertNotionDataAvailable(props, revalidateReason) {
  if (props?.notionDataUnavailable && revalidateReason && revalidateReason !== 'build') {
    throw new Error('[ISR] Notion data unavailable, keep the previously generated page')
  }
}

/**
 * 列表類路由的統一返回：沒有文章的列表（改名刪掉的分類與標籤、超出範圍的頁碼）回真正的 404，
 * 之前是 200 的空白頁，會被 Google 收錄。Notion 取不到資料時照舊，不把暫時的空清單當成 404
 * @param {*} props 已經篩好 posts 的頁面資料
 * @param {string} [page] 網址上的頁碼
 */
export function toListStaticResult(props, page) {
  const revalidate = process.env.EXPORT
    ? undefined
    : siteConfig(
      'NEXT_REVALIDATE_SECOND',
      BLOG.NEXT_REVALIDATE_SECOND,
      props?.NOTION_CONFIG
    )
  const validPage = page === undefined || /^[1-9]\d*$/.test(page)

  if (!props?.notionDataUnavailable && (!validPage || !props?.posts?.length)) {
    return { notFound: true, revalidate }
  }

  return { props, revalidate }
}

/**
 * 分類要整個名稱相同才算。之前用字串的 includes，「AI 技術」會撈到「AI 技術白話文」的文章
 */
export function isInCategory(post, category) {
  return [].concat(post?.category ?? []).includes(category)
}

/**
 * 文章类路由 getStaticProps 的统一返回
 * - Notion 数据取不到时：执行期（ISR 重建）直接抛错，Next 会继续提供上一版成功的页面，
 *   避免把「空站 / 找不到」写进缓存；构建期照常返回，让构建不中断
 * - 找不到文章：返回 notFound，回应真正的 404（之前是 200 的软 404）
 * @param {*} props resolvePostProps 的结果
 * @param {'build'|'stale'|'on-demand'|undefined} revalidateReason Next 15 getStaticProps context 提供
 * @returns
 */
export function toPostStaticResult(props, revalidateReason) {
  const revalidate = process.env.EXPORT
    ? undefined
    : siteConfig(
      'NEXT_REVALIDATE_SECOND',
      BLOG.NEXT_REVALIDATE_SECOND,
      props?.NOTION_CONFIG
    )

  if (props?.notionDataUnavailable && revalidateReason && revalidateReason !== 'build') {
    throw new Error('[ISR] Notion data unavailable, keep the previously generated page')
  }

  if (!props?.post) {
    return { notFound: true, revalidate }
  }

  return { props, revalidate }
}
