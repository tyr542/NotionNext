import BLOG from '@/blog.config'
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

export function pruneRecordMapForPost(recordMap, postId) {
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
    signed_urls: {}
  }

  PASSTHROUGH_SECTIONS.forEach(key => {
    if (recordMap[key] !== undefined) pruned[key] = recordMap[key]
  })

  /** 部落格自己的文章資料庫被嵌進文章時，還沒公開的那幾列不能送出去 */
  const isUnpublishedPost = (row, collection) => {
    if (row.parent_id !== getBlock(rootId)?.parent_id) return false

    const statusKey = Object.entries(collection?.schema || {}).find(
      ([, field]) => field?.name === BLOG.NOTION_PROPERTY_NAME.status
    )?.[0]
    // 沒有狀態欄就無法判斷，當成未公開
    return !hasPublishedStatus({ status: row.properties?.[statusKey]?.[0]?.[0] })
  }

  const keepCollection = collectionBlock => {
    const collectionId = getCollectionId(collectionBlock, recordMap)
    if (!collectionId) return

    if (recordMap.collection?.[collectionId]) {
      pruned.collection[collectionId] = recordMap.collection[collectionId]
    }

    const collection = unwrapRecordValue(recordMap.collection?.[collectionId])
    collectionBlock.view_ids?.forEach(viewId => {
      const viewRecord = recordMap.collection_view?.[viewId]
      const query = recordMap.collection_query?.[collectionId]?.[viewId]
      if (viewRecord) pruned.collection_view[viewId] = viewRecord
      if (!query) return

      const needsImages = usesPageContentCover(unwrapRecordValue(viewRecord))
      const hiddenIds = new Set()
      collectIds(query).forEach(rowId => {
        const row = getBlock(rowId)
        if (!row) return
        if (isUnpublishedPost(row, collection)) {
          hiddenIds.add(rowId)
          return
        }
        // 關聯欄位可能在畫面上藏起來，指到草稿時不能把標題帶出去
        collectMentions(row.properties).forEach(id => {
          const linked = getBlock(id)
          if (!linked || !isUnpublishedPost(linked, collection)) linkedIds.add(id)
        })
        // 文章自己也可能是其中一列，內文已經留著，不能清掉
        if (rowId === rootId) return

        const images = needsImages
          ? (row.content || []).filter(id => getBlock(id)?.type === 'image')
          : []
        // 同一列可能出現在多個檢視，有一個檢視要用圖片就留著
        const content = [
          ...new Set([...(block[rowId]?.value.content || []), ...images])
        ]
        images.forEach(id => (block[id] = { value: getBlock(id) }))
        block[rowId] = { value: { ...row, content } }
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

    block[id] = recordMap.block[id]
    // 文章自己的欄位（例如「相關文章」）不會畫出來，只看標題
    collectMentions(
      value.type === 'page'
        ? { title: value.properties?.title }
        : value.properties,
      linkedIds
    )
    if (value.type?.startsWith('collection_view')) keepCollection(value)

    const aliasId = value.format?.alias_pointer?.id
    if (aliasId) linkedIds.add(aliasId)

    const syncedId = value.format?.transclusion_reference_pointer?.id
    if (syncedId) queue.push(syncedId)
    queue.push(...(value.content || []))
  }

  linkedIds.forEach(id => {
    const value = getBlock(id)
    if (!value || block[id]) return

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

  const users = Object.entries(recordMap.notion_user || {}).filter(([id]) =>
    linkedIds.has(id)
  )
  if (users.length > 0) pruned.notion_user = Object.fromEntries(users)

  return pruned
}
