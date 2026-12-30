import BLOG from '@/blog.config'
import {
  getDataFromCache,
  getOrSetDataWithCache,
  setDataToCache
} from '@/lib/cache/cache_manager'
import { deepClone, delay } from '../../utils'
import notionAPI from '@/lib/db/notion/getNotionAPI'
import { convertFileCdnUrl } from '@/lib/db/notion/convertFileCdnUrl'

const HTML_ARTIFACT_MAX_BYTES = 512 * 1024
const NOTION_TABS_BLOCK_TYPES = new Set(['tab', 'tabs'])

/**
 * 获取文章内容块
 * @param {string} id
 * @param {*} from
 * @param {*} slice
 */
export async function fetchNotionPageBlocks(id, from = null, slice = 0) {
  const cacheKey = `page_content_${id}`

  // 1️⃣ 统一由缓存工具负责「读 / 写 / 兜底获取」
  const pageBlock = await getOrSetDataWithCache(
    cacheKey,
    async () => {
      // 抓取最新数据
      return await getPageWithRetry(id, from)
    }
  )

  // 2️⃣ 防御式返回
  if (!pageBlock) {
    console.warn('[getPage] empty pageBlock:', id)
    return null
  }

  // 3️⃣ 转换为 post
  return pageBlock
}


/**
 * 调用接口，失败会重试
 * @param {*} id
 * @param {*} retryAttempts
 */
export async function getPageWithRetry(id, from, retryAttempts = 3) {
  if (retryAttempts && retryAttempts > 0) {
    console.log(
      '[API-->>请求]',
      `from:${from}`,
      `id:${id}`,
      retryAttempts < 3 ? `剩余重试次数:${retryAttempts}` : ''
    )
    try {
      const start = new Date().getTime()
      const pageData = await notionAPI.getPage(id)
      await hydrateWrappedCollectionQueries(pageData)
      await addHtmlArtifactContent(pageData)
      const end = new Date().getTime()
      console.log('[API<<--响应]', `耗时:${end - start}ms - from:${from}`)
      return pageData
    } catch (e) {
      console.warn('[API<<--异常]:', e)
      await delay(1000)
      const cacheKey = 'page_content_' + id
      const pageBlock = await getDataFromCache(cacheKey)
      if (pageBlock) {
        // console.log('[重试缓存]', `from:${from}`, `id:${id}`)
        return pageBlock
      }
      return await getPageWithRetry(id, from, retryAttempts - 1)
    }
  } else {
    console.error('[请求失败]:', `from:${from}`, `id:${id}`)
    return null
  }
}

function unwrapRecordValue(record) {
  return record?.value?.value || record?.value || null
}

function getCollectionQueryTargets(recordMap) {
  const targets = []
  const seen = new Set()

  Object.values(recordMap?.block || {}).forEach(blockRecord => {
    const block = unwrapRecordValue(blockRecord)

    if (
      !block ||
      !['collection_view', 'collection_view_page'].includes(block.type)
    ) {
      return
    }

    const collectionId =
      block.collection_id || block.format?.collection_pointer?.id

    if (!collectionId || !Array.isArray(block.view_ids)) {
      return
    }

    block.view_ids.forEach(collectionViewId => {
      if (!collectionViewId) {
        return
      }

      const key = `${collectionId}:${collectionViewId}`
      if (seen.has(key)) {
        return
      }

      if (recordMap?.collection_query?.[collectionId]?.[collectionViewId]) {
        return
      }

      const collectionView = unwrapRecordValue(
        recordMap?.collection_view?.[collectionViewId]
      )

      if (!collectionView) {
        return
      }

      seen.add(key)
      targets.push({
        collectionId,
        collectionViewId,
        collectionView,
        spaceId: block.space_id
      })
    })
  })

  return targets
}

async function hydrateWrappedCollectionQueries(recordMap) {
  const targets = getCollectionQueryTargets(recordMap)

  if (targets.length === 0 || typeof notionAPI.__call !== 'function') {
    return recordMap
  }

  recordMap.collection_query = recordMap.collection_query || {}
  recordMap.collection = recordMap.collection || {}
  recordMap.collection_view = recordMap.collection_view || {}
  recordMap.notion_user = recordMap.notion_user || {}
  recordMap.block = recordMap.block || {}

  await Promise.all(
    targets.map(
      async ({ collectionId, collectionViewId, collectionView, spaceId }) => {
        try {
          const collectionData = await notionAPI.__call(
            'getCollectionData',
            collectionId,
            collectionViewId,
            collectionView,
            {
              limit: 999,
              spaceId
            }
          )

          recordMap.block = {
            ...recordMap.block,
            ...collectionData?.recordMap?.block
          }

          recordMap.collection = {
            ...recordMap.collection,
            ...collectionData?.recordMap?.collection
          }

          recordMap.collection_view = {
            ...recordMap.collection_view,
            ...collectionData?.recordMap?.collection_view
          }

          recordMap.notion_user = {
            ...recordMap.notion_user,
            ...collectionData?.recordMap?.notion_user
          }

          recordMap.collection_query[collectionId] = {
            ...recordMap.collection_query[collectionId],
            [collectionViewId]: collectionData?.result?.reducerResults || {}
          }
        } catch (error) {
          console.warn(
            '[hydrateWrappedCollectionQueries] getCollectionData failed:',
            collectionId,
            collectionViewId,
            error
          )
        }
      }
    )
  )

  return recordMap
}

/**
 * 是不是 HTML 積木。Notion 不一定會標 embed_variant（2026-12-30 線上實測：
 * 只有 attachment:…:檔名.html），所以附件副檔名是 .html 也算
 */
function isHtmlArtifactBlock(block) {
  const source = block?.properties?.source?.[0]?.[0]
  if (block?.type !== 'embed' || !source?.startsWith('attachment:')) return false

  return (
    block.format?.embed_variant === 'html_artifact' || /\.html?$/i.test(source)
  )
}

/**
 * Notion 的 HTML 積木內容存成附件，先抓回來放進 blockMap，前台才畫得出來
 */
async function addHtmlArtifactContent(recordMap) {
  const blocks = Object.values(recordMap?.block || {})
    .map(unwrapRecordValue)
    .filter(isHtmlArtifactBlock)

  if (blocks.length === 0) return

  // 前台靠這個標記決定怎麼畫；抓不到內容時也要標，才不會畫出打不開的空白框
  blocks.forEach(block => {
    block.format = { ...block.format, embed_variant: 'html_artifact' }
  })

  try {
    const { signedUrls } = await notionAPI.getSignedFileUrls(
      blocks.map(block => ({
        permissionRecord: { table: 'block', id: block.id },
        url: block.properties.source[0][0]
      }))
    )

    await Promise.all(
      blocks.map(async (block, index) => {
        const html = await fetchHtmlArtifact(signedUrls?.[index])
        if (html) {
          block.format.html_artifact_content = html
        }
      })
    )
  } catch (error) {
    console.warn('[Notion HTML artifact] getSignedFileUrls failed:', error)
  }
}

async function fetchHtmlArtifact(url) {
  if (!url) return null

  try {
    const response = await fetch(url, {
      // Notion 的 Cloudflare 封鎖 Node 預設 UA（回 403），與 getNotionAPI.js 同一根因
      headers: {
        'user-agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
      }
    })
    if (!response.ok) {
      console.warn('[Notion HTML artifact] fetch failed:', response.status)
      return null
    }

    // 內容會整份進頁面資料，太大的不收，免得拖慢整頁
    const html = await response.text()
    if (Buffer.byteLength(html) > HTML_ARTIFACT_MAX_BYTES) {
      console.warn('[Notion HTML artifact] skipped large file:', html.length)
      return null
    }
    return html
  } catch (error) {
    console.warn('[Notion HTML artifact] fetch failed:', error)
    return null
  }
}

/**
 * react-notion-x 不認識分頁標籤，轉成 embed 交給 NotionEmbed 畫
 */
function normalizeNotionTabsBlock(block) {
  if (!NOTION_TABS_BLOCK_TYPES.has(block.type)) return

  block.format = { ...block.format, embed_variant: 'notion_tabs' }
  block.type = 'embed'
}

/**
 * 引言第一行空白、內容寫在裡面時，Notion 不給 properties，
 * react-notion-x 會整塊跳過，讀者看不到。補上空的 properties 就會照畫
 */
function normalizeEmptyTitleQuote(block) {
  if (block.type !== 'quote' || block.properties) return
  if (!block.content?.length) return

  block.properties = {}
}

/**
 * Notion页面BLOCK格式化处理
 * 1.删除冗余字段
 * 2.比如文件、视频、音频、url格式化
 * 3.代码块等元素兼容
 * @param {*} id 页面ID
 * @param {*} blockMap 页面元素
 * @param {*} slice 截取数量
 * @returns
 */
export function formatNotionBlock(block) {
  const clonedBlock = deepClone(block)
  const blocksToProcess = Object.keys(clonedBlock || {})

  for (let i = 0; i < blocksToProcess.length; i++) {
    const blockId = blocksToProcess[i]
    let b = clonedBlock[blockId]

    // ✅ 【新增】统一结构：兼容新版双层嵌套格式
    // 新格式: { spaceId, value: { value: { id, type }, role } }
    // 次格式: { value: { id, type }, role }
    // 旧格式: { value: { id, type } }
    if (b?.value?.value?.id) {
      // 新格式，剥掉外层，只保留真实 block value
      clonedBlock[blockId] = { value: b.value.value }
      b = clonedBlock[blockId]
    } else if (!b?.value?.id && b?.value?.role !== undefined) {
      // role:none 等无权限 block，直接跳过
      continue
    }

    // ✅ 【新增】清理 crdt 字段，react-notion-x 不认识会报 Unsupported block type
    if (b?.value) {
      delete b.value.crdt_data
      delete b.value.crdt_format_version
      normalizeNotionTabsBlock(b.value)
      normalizeEmptyTitleQuote(b.value)
    }

    // 原有逻辑不变 ↓↓↓

    sanitizeBlockUrls(b?.value)

    if (b?.value?.type === 'sync_block' && b?.value?.children) {
      const childBlocks = b.value.children
      delete clonedBlock[blockId]
      childBlocks.forEach((childBlock, index) => {
        const newBlockId = `${blockId}_child_${index}`
        clonedBlock[newBlockId] = childBlock
        blocksToProcess.splice(i + index + 1, 0, newBlockId)
      })
      i--
      continue
    }

    if (b?.value?.type === 'code') {
      if (b?.value?.properties?.language?.[0][0] === 'C++') {
        b.value.properties.language[0][0] = 'cpp'
      }
      if (b?.value?.properties?.language?.[0][0] === 'C#') {
        b.value.properties.language[0][0] = 'csharp'
      }
      if (b?.value?.properties?.language?.[0][0] === 'Assembly') {
        b.value.properties.language[0][0] = 'asm6502'
      }
    }

    if (
      ['file', 'pdf', 'video', 'audio'].includes(b?.value?.type) &&
      b?.value?.properties?.source?.[0][0] &&
      (b?.value?.properties?.source?.[0][0]?.startsWith('attachment') ||
        convertFileCdnUrl(b?.value?.properties?.source?.[0][0]) ||
        b?.value?.properties?.source?.[0][0].indexOf('amazonaws.com') > 0)
    ) {
      const source = b?.value?.properties?.source?.[0][0]
      const oldUrl = convertFileCdnUrl(source) || source
      const newUrl = `https://notion.so/signed/${encodeURIComponent(oldUrl)}?table=block&id=${b?.value?.id}`
      b.value.properties.source[0][0] = newUrl
    }
  }

  return clonedBlock
}

/**
 * 根据[]ids，批量抓取blocks
 * 在获取数据库文章列表时，超过一定数量的block会被丢弃，因此根据pageId批量抓取block
 * @param {*} ids
 * @param {*} batchSize
 * @returns
 */
export const fetchInBatches = async (ids, batchSize = 100) => {
  // 如果 ids 不是数组，则将其转换为数组
  if (!Array.isArray(ids)) {
    ids = [ids]
  }

  let fetchedBlocks = {}
  for (let i = 0; i < ids.length; i += batchSize) {
    const batch = ids.slice(i, i + batchSize)
    console.log('[API-->>请求] Fetching missing blocks', ids.length)
    const start = new Date().getTime()
    const pageChunk = await notionAPI.getBlocks(batch)
    const end = new Date().getTime()
    console.log(
      `[API<<--响应] 耗时:${end - start}ms Fetching missing blocks count:${ids.length} `
    )

    console.log('[API<<--响应]')
    fetchedBlocks = Object.assign(
      {},
      fetchedBlocks,
      pageChunk?.recordMap?.block
    )
  }
  return fetchedBlocks
}


/**
 * 强制修复 block 中所有可能的非法 URL 字段
 * @param {Object} blockValue - block.value
 */
function sanitizeBlockUrls(blockValue) {
  if (!blockValue || typeof blockValue !== 'object') return

  const invalidUrlPlaceholder = 'https://via.placeholder.com/1x1?text=Invalid+Image'

  const fixUrl = (url) => {
    if (typeof url !== 'string') return url

    if (url.startsWith('/')) {
      return url
    }

    if (url.startsWith('attachment')) {
      return url
    }

    // 修复 http:xxx → http://xxx
    if (url.startsWith('http:') && !url.startsWith('http://')) {
      url = 'http://' + url.slice(5)
    } else if (url.startsWith('https:') && !url.startsWith('https://')) {
      url = 'https://' + url.slice(6)
    }

    // 再次验证是否合法，否则替换为占位图
    try {
      const parsedUrl = new URL(url)
      if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
        console.warn('[Sanitize URL] Unsafe URL protocol replaced:', url)
        return invalidUrlPlaceholder
      }
      return url
    } catch {
      console.warn('[Sanitize URL] Invalid URL replaced:', url)
      return invalidUrlPlaceholder
    }
  }

  // 1. 处理 properties.source（用于 image, embed, bookmark, file, pdf 等）
  if (
    blockValue.properties?.source?.[0]?.[0] &&
    typeof blockValue.properties.source[0][0] === 'string'
  ) {
    blockValue.properties.source[0][0] = fixUrl(blockValue.properties.source[0][0])
  }

  // 2. 处理 file.url（用于 file block）
  if (blockValue.file?.url && typeof blockValue.file.url === 'string') {
    blockValue.file.url = fixUrl(blockValue.file.url)
  }

  // 3. 处理 format.page_cover（页面封面）
  if (blockValue.format?.page_cover && typeof blockValue.format.page_cover === 'string') {
    blockValue.format.page_cover = fixUrl(blockValue.format.page_cover)
  }

  // 4. 处理其他可能的 URL 字段（可选扩展）
  // 例如：video、audio 的 source 可能也走 properties.source，已覆盖
}
