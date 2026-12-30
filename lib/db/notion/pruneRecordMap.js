import BLOG from '@/blog.config'
import { siteConfig } from '@/lib/config'
import { isInRange } from '@/lib/utils/publishWindow'
import { hasPublishedStatus } from './publicContent'

/**
 * Notion 回傳文章時，會把上層的整個文章資料庫一起帶回來，草稿與隱藏文章的
 * 標題、內文也在裡面。這裡只留下「畫這篇文章用得到」的資料，其餘不送到前台。
 *
 * 採白名單：從文章本身往下走，走得到的才留。
 */

const UUID_PATTERN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
// 在文章裡只會畫成一個連結的類型
const LINKED_PAGE_TYPES = new Set(['page', 'collection_view_page'])
// 照原樣留著、不含其他文章內容的欄位
const PASSTHROUGH_SECTIONS = [
  '__version__',
  'preview_images',
  'automation',
  'automation_action'
]

function unwrapRecordValue(record) {
  return record?.value?.value || record?.value || null
}

/** 找出資料裡出現的所有編號 */
function collectIds(data, ids = new Set()) {
  if (typeof data === 'string') {
    if (UUID_PATTERN.test(data)) ids.add(data)
  } else if (data && typeof data === 'object') {
    Object.values(data).forEach(value => collectIds(value, ids))
  }
  return ids
}

/**
 * 找出文字裡提及的頁面與使用者。欄位格式是 [[文字, 裝飾], …]，提及記在裝飾裡；
 * 不看文字本身，正文剛好寫到某頁編號時才不會誤認
 */
function collectMentions(properties, ids = new Set()) {
  Object.values(properties || {}).forEach(segments => {
    if (!Array.isArray(segments)) return
    segments.forEach(segment => collectIds(segment?.[1], ids))
  })
  return ids
}

function getCollectionId(block, recordMap) {
  return (
    block.collection_id ||
    block.format?.collection_pointer?.id ||
    unwrapRecordValue(recordMap.collection_view?.[block.view_ids?.[0]])?.format
      ?.collection_pointer?.id
  )
}

/** 被連結到的頁面只需要標題與圖示，不帶內文和其他屬性 */
function toLinkStub(block) {
  const { id, type, parent_id: parentId, properties, format } = block
  return {
    id,
    type,
    ...(parentId && { parent_id: parentId }),
    ...(properties?.title && { properties: { title: properties.title } }),
    ...(format?.page_icon && { format: { page_icon: format.page_icon } })
  }
}

/** 畫面只用到姓名與頭像，email 等其他資料不送出去 */
function toPublicUser(user) {
  return Object.fromEntries(
    ['id', 'given_name', 'family_name', 'profile_photo']
      .filter(key => user[key] !== undefined)
      .map(key => [key, user[key]])
  )
}

/** 日期欄位的格式是 [[文字, [['d', 日期]]]] */
function readDate(value) {
  const decorations = value?.flatMap(segment => segment?.[1] || [])
  return decorations?.find(decoration => decoration?.[0] === 'd')?.[1]
}

function findPropertyKey(collection, name) {
  return Object.entries(collection?.schema || {}).find(
    ([, field]) => field?.name === name
  )?.[0]
}

/**
 * 是不是部落格的文章資料庫（多語系站點會有好幾個）：有狀態、類型、網址三欄，
 * 而且類型選得到「文章」。只看欄名會把剛好同名的一般表格也當成部落格
 */
function isBlogCollection(collection) {
  const { status, type, slug, type_post: post } = BLOG.NOTION_PROPERTY_NAME
  if (![status, type, slug].every(name => findPropertyKey(collection, name))) {
    return false
  }
  const field = collection.schema[findPropertyKey(collection, type)]
  if (field.type !== 'select') return false
  // 沒附選項就無法排除，當成部落格來過濾比較安全
  return (
    !field.options ||
    field.options.some(option => ['Post', post].includes(option?.value))
  )
}

function usesPageContentCover(view) {
  const covers = [view?.format?.gallery_cover, view?.format?.board_cover]
  return covers.some(cover => cover?.type?.startsWith('page_content'))
}

/** 從檢視的排序清單拿掉指定的列，不然表格會留下空白行 */
function withoutIds(data, ids) {
  if (Array.isArray(data)) {
    return data.filter(item => !ids.has(item)).map(item => withoutIds(item, ids))
  }
  if (!data || typeof data !== 'object') return data

  return Object.fromEntries(
    Object.entries(data).map(([key, value]) => [key, withoutIds(value, ids)])
  )
}

export function pruneRecordMapForPost(recordMap, postId, notionConfig) {
  if (!recordMap?.block) return recordMap

  // 跟 react-notion-x 一樣，找不到指定頁面就用第一個區塊當起點
  const rootId = recordMap.block[postId]
    ? postId
    : Object.keys(recordMap.block)[0]
  const getBlock = id => unwrapRecordValue(recordMap.block[id])

  const block = {}
  const linkedIds = new Set()
  const pruned = {
    block,
    collection: {},
    collection_view: {},
    collection_query: {},
    signed_urls: {},
    // react-notion-x 會直接讀這個欄位，沒有人也要給空的，否則整頁畫不出來
    notion_user: {}
  }

  PASSTHROUGH_SECTIONS.forEach(key => {
    if (recordMap[key] !== undefined) pruned[key] = recordMap[key]
  })

  const getRowCollection = row =>
    unwrapRecordValue(recordMap.collection?.[row.parent_id])

  const checkSchedule = siteConfig(
    'POST_SCHEDULE_PUBLISH',
    null,
    notionConfig || {}
  )

  /** 部落格的文章資料庫被嵌進來時，草稿、隱藏與還沒到發布時間的那幾列不能送出去 */
  const isUnpublishedPost = row => {
    const collection = getRowCollection(row)
    const isSiblingPost = row.parent_id === getBlock(rootId)?.parent_id
    // 拿不到所屬資料庫的欄位就無法判斷，當成未公開
    if (!collection?.schema) {
      return isSiblingPost || row.parent_table === 'collection'
    }
    if (!isSiblingPost && !isBlogCollection(collection)) return false

    const { status, date } = BLOG.NOTION_PROPERTY_NAME
    const getValue = name => row.properties?.[findPropertyKey(collection, name)]
    if (!hasPublishedStatus({ status: getValue(status)?.[0]?.[0] })) return true

    return Boolean(checkSchedule) && !isInRange(readDate(getValue(date)))
  }

  const isHiddenLink = id => {
    const linked = getBlock(id)
    return Boolean(linked) && isUnpublishedPost(linked)
  }

  /** 列資料拿掉明文密碼，以及關聯到未公開文章的連結（關聯欄位可能在畫面上藏起來） */
  const toPublicRow = row => {
    const collection = getRowCollection(row)
    const passwordKey = findPropertyKey(
      collection,
      BLOG.NOTION_PROPERTY_NAME.password
    )
    const isHiddenSegment = (key, segment) => {
      const ids = [...collectIds(segment?.[1])]
      // 關聯的頁面沒跟著回來就看不出公開了沒，連編號也不留
      if (collection?.schema?.[key]?.type === 'relation') {
        return ids.length > 0 && !ids.some(id => getBlock(id)?.id && !isHiddenLink(id))
      }
      return ids.some(isHiddenLink)
    }
    const properties = Object.entries(row.properties || {})
      .filter(([key]) => key !== passwordKey)
      .map(([key, value]) => [
        key,
        Array.isArray(value)
          ? value.filter(segment => !isHiddenSegment(key, segment))
          : value
      ])
    return { ...row, properties: Object.fromEntries(properties) }
  }

  const keepCollection = collectionBlock => {
    const collectionId = getCollectionId(collectionBlock, recordMap)
    if (!collectionId) return

    if (recordMap.collection?.[collectionId]) {
      pruned.collection[collectionId] = recordMap.collection[collectionId]
    }

    collectionBlock.view_ids?.forEach(viewId => {
      const viewRecord = recordMap.collection_view?.[viewId]
      const query = recordMap.collection_query?.[collectionId]?.[viewId]
      if (viewRecord) {
        // 手動排序清單畫面用不到，裡面卻有草稿的編號
        const view = { ...unwrapRecordValue(viewRecord) }
        delete view.page_sort
        pruned.collection_view[viewId] = { value: view }
      }
      if (!query) return

      const needsImages = usesPageContentCover(unwrapRecordValue(viewRecord))
      const hiddenIds = new Set()
      collectIds(query).forEach(rowId => {
        const row = getBlock(rowId)
        if (!row) return
        if (isUnpublishedPost(row)) {
          hiddenIds.add(rowId)
          return
        }
        const publicRow = toPublicRow(row)
        collectMentions(publicRow.properties, linkedIds)
        // 文章自己也可能是其中一列，內文要留著，另外補回表格要顯示的欄位
        if (rowId === rootId) {
          block[rowId] = { value: publicRow }
          return
        }

        const images = needsImages
          ? (row.content || []).filter(id => getBlock(id)?.type === 'image')
          : []
        // 同一列可能出現在多個檢視，有一個檢視要用圖片就留著
        const content = [
          ...new Set([...(block[rowId]?.value.content || []), ...images])
        ]
        images.forEach(id => (block[id] = { value: getBlock(id) }))
        block[rowId] = { value: { ...publicRow, content } }
      })

      pruned.collection_query[collectionId] = {
        ...pruned.collection_query[collectionId],
        [viewId]: withoutIds(query, hiddenIds)
      }
    })
  }

  /** 連到資料庫的連結，標題要從資料庫名稱來 */
  const keepCollectionName = collectionBlock => {
    const collectionId = getCollectionId(collectionBlock, recordMap)
    const collection = unwrapRecordValue(recordMap.collection?.[collectionId])
    if (!collection || pruned.collection[collectionId]) return collectionId

    pruned.collection[collectionId] = {
      value: {
        id: collectionId,
        name: collection.name || [],
        ...(collection.icon && { icon: collection.icon })
      }
    }
    return collectionId
  }

  const queue = [rootId]
  const visited = new Set()
  while (queue.length > 0) {
    const id = queue.shift()
    const value = getBlock(id)
    if (!value || visited.has(id)) continue
    visited.add(id)

    // 子頁面與整頁資料庫在文章裡只是一個連結
    if (LINKED_PAGE_TYPES.has(value.type) && id !== rootId) {
      linkedIds.add(id)
      continue
    }

    if (value.type === 'page') {
      // 文章自己的欄位（例如「相關文章」、密碼）不會畫出來，只留標題
      const title = value.properties?.title
      block[id] = { value: { ...value, properties: title ? { title } : {} } }
      collectMentions({ title }, linkedIds)
    } else {
      block[id] = recordMap.block[id]
      collectMentions(value.properties, linkedIds)
    }
    if (value.type?.startsWith('collection_view')) keepCollection(value)

    const aliasId = value.format?.alias_pointer?.id
    if (aliasId) linkedIds.add(aliasId)

    const syncedId = value.format?.transclusion_reference_pointer?.id
    if (syncedId) queue.push(syncedId)
    queue.push(...(value.content || []))
  }

  linkedIds.forEach(id => {
    const value = getBlock(id)
    // 沒有讀取權限的頁面，Notion 只回權限、不回內容
    if (!value?.id || block[id]) return

    // GitHub 預覽這類行內物件不是頁面，畫的時候需要完整資料
    if (value.type === 'external_object_instance') {
      block[id] = recordMap.block[id]
      return
    }

    const stub = toLinkStub(value)
    if (value.type?.startsWith('collection_view')) {
      stub.collection_id = keepCollectionName(value) ?? null
    }
    block[id] = { value: stub }
    // 標題裡又提到別的頁面時，那一頁的標題也要在；Set 走訪時會接著處理新加的
    collectMentions(stub.properties, linkedIds)
  })

  Object.keys(block).forEach(id => {
    const url = recordMap.signed_urls?.[id]
    if (url) pruned.signed_urls[id] = url
  })

  Object.entries(recordMap.notion_user || {}).forEach(([id, record]) => {
    const user = unwrapRecordValue(record)
    if (user && linkedIds.has(id)) {
      pruned.notion_user[id] = { value: toPublicUser(user) }
    }
  })

  return pruned
}
