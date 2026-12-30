import { pruneRecordMapForPost } from '@/lib/db/notion/pruneRecordMap'

const uuid = n => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`
const POST = uuid(1)
const TEXT = uuid(2)
const NESTED = uuid(3)
const DRAFT = uuid(4)
const DRAFT_TEXT = uuid(5)
const DB_BLOCK = uuid(6)
const DB = uuid(7)
const VIEW = uuid(8)
const USER = uuid(9)

const record = value => ({ value })
const text = (id, title, extra) =>
  record({ id, type: 'text', properties: { title: [[title]] }, ...extra })

const createRecordMap = ({ postContent = [TEXT], extraBlocks = {} } = {}) => ({
  __version__: 3,
  team: { 'team-1': record({ id: 'team-1', name: '工作區' }) },
  notion_user: { [USER]: record({ id: USER, email: 'someone@example.com' }) },
  signed_urls: { [TEXT]: 'https://signed/post', [DRAFT_TEXT]: 'https://signed/draft' },
  collection: { [DB]: record({ id: DB, name: [['文章資料庫']] }) },
  collection_view: { [VIEW]: record({ id: VIEW, type: 'table' }) },
  collection_query: {
    [DB]: { [VIEW]: { collection_group_results: { blockIds: [POST, DRAFT] } } }
  },
  block: {
    [POST]: record({
      id: POST,
      type: 'page',
      parent_id: DB,
      properties: { title: [['公開文章']] },
      content: postContent
    }),
    [TEXT]: text(TEXT, '公開內文', { content: [NESTED] }),
    [NESTED]: text(NESTED, '巢狀內文'),
    [DB_BLOCK]: record({
      id: DB_BLOCK,
      type: 'collection_view_page',
      collection_id: DB,
      view_ids: [VIEW]
    }),
    [DRAFT]: record({
      id: DRAFT,
      type: 'page',
      parent_id: DB,
      properties: { title: [['草稿標題']], status: [['Draft']] },
      format: { page_icon: '🥟' },
      content: [DRAFT_TEXT]
    }),
    [DRAFT_TEXT]: text(DRAFT_TEXT, '草稿內文'),
    ...extraBlocks
  }
})

describe('pruneRecordMapForPost', () => {
  it('keeps only the post and drops the parent database, drafts and users', () => {
    const result = pruneRecordMapForPost(createRecordMap(), POST)

    expect(Object.keys(result.block)).toEqual([POST, TEXT, NESTED])
    expect(result.collection).toEqual({})
    expect(result.collection_view).toEqual({})
    expect(result.collection_query).toEqual({})
    expect(result.signed_urls).toEqual({ [TEXT]: 'https://signed/post' })
    expect(result.team).toBeUndefined()
    expect(result.notion_user).toBeUndefined()
    expect(result.__version__).toBe(3)

    const output = JSON.stringify(result)
    for (const leaked of ['草稿標題', '草稿內文', DRAFT, 'someone@example.com']) {
      expect(output).not.toContain(leaked)
    }
  })

  it.each([
    ['a child page', [DRAFT], {}],
    [
      'a page mention',
      [uuid(20)],
      {
        [uuid(20)]: record({
          id: uuid(20),
          type: 'text',
          properties: { title: [['‣', [['p', DRAFT, uuid(99)]]]] }
        })
      }
    ],
    [
      'an alias',
      [uuid(21)],
      {
        [uuid(21)]: record({
          id: uuid(21),
          type: 'alias',
          format: { alias_pointer: { id: DRAFT } }
        })
      }
    ]
  ])('keeps only the title and icon of a page linked by %s', (_, postContent, extraBlocks) => {
    const result = pruneRecordMapForPost(
      createRecordMap({ postContent, extraBlocks }),
      POST
    )

    expect(result.block[DRAFT].value).toEqual({
      id: DRAFT,
      type: 'page',
      parent_id: DB,
      properties: { title: [['草稿標題']] },
      format: { page_icon: '🥟' }
    })
    expect(result.block[DRAFT_TEXT]).toBeUndefined()
  })

  it('does not carry titles from relation fields of the post itself', () => {
    const recordMap = createRecordMap()
    recordMap.block[POST].value.properties.related = [['‣', [['p', DRAFT]]]]
    // 正文剛好寫到草稿編號，也不算提及
    recordMap.block[TEXT].value.properties.title = [[DRAFT]]

    const result = pruneRecordMapForPost(recordMap, POST)

    expect(result.block[DRAFT]).toBeUndefined()
  })

  it('follows synced blocks to their original content', () => {
    const [reference, container, child] = [uuid(30), uuid(31), uuid(32)]
    const result = pruneRecordMapForPost(
      createRecordMap({
        postContent: [reference],
        extraBlocks: {
          [reference]: record({
            id: reference,
            type: 'transclusion_reference',
            format: { transclusion_reference_pointer: { id: container } }
          }),
          [container]: record({
            id: container,
            type: 'transclusion_container',
            content: [child]
          }),
          [child]: text(child, '同步內文')
        }
      }),
      POST
    )

    expect(Object.keys(result.block)).toEqual([POST, reference, container, child])
  })

  it('keeps only the name of a database that is merely linked', () => {
    const result = pruneRecordMapForPost(
      createRecordMap({ postContent: [DB_BLOCK] }),
      POST
    )

    expect(result.block[DB_BLOCK].value.collection_id).toBe(DB)
    expect(result.collection[DB].value).toEqual({ id: DB, name: [['文章資料庫']] })
    expect(result.collection_query).toEqual({})
    expect(result.block[DRAFT]).toBeUndefined()
  })

  it('keeps pages mentioned inside the title of a linked page', () => {
    const [first, second] = [uuid(60), uuid(61)]
    const titleMention = id => ({ title: [['‣', [['p', id]]]] })
    const page = (id, properties) => record({ id, type: 'page', properties })
    const result = pruneRecordMapForPost(
      createRecordMap({
        postContent: [first],
        extraBlocks: {
          [first]: page(first, titleMention(second)),
          [second]: page(second, titleMention(DRAFT))
        }
      }),
      POST
    )

    expect(Object.keys(result.block)).toEqual([POST, first, second, DRAFT])
    expect(result.block[DRAFT_TEXT]).toBeUndefined()
  })

  it('keeps full data for inline previews such as GitHub links', () => {
    const [mention, preview] = [uuid(50), uuid(51)]
    const previewRecord = record({
      id: preview,
      type: 'external_object_instance',
      format: { domain: 'github.com', attributes: [{ id: 'title' }] }
    })
    const result = pruneRecordMapForPost(
      createRecordMap({
        postContent: [mention],
        extraBlocks: {
          [mention]: record({
            id: mention,
            type: 'text',
            properties: { title: [['‣', [['eoi', preview]]]] }
          }),
          [preview]: previewRecord
        }
      }),
      POST
    )

    expect(result.block[preview]).toEqual(previewRecord)
  })

  it('keeps an embedded database with its rows but not the row content', () => {
    const embedded = createRecordMap({ postContent: [DB_BLOCK] })
    embedded.block[DB_BLOCK].value.type = 'collection_view'
    embedded.block[DRAFT].value.parent_id = uuid(70)
    const result = pruneRecordMapForPost(embedded, POST)

    expect(result.collection[DB]).toBeDefined()
    expect(result.collection_view[VIEW]).toBeDefined()
    expect(result.collection_query[DB][VIEW]).toBeDefined()
    expect(result.block[DRAFT].value.properties.status).toEqual([['Draft']])
    expect(result.block[DRAFT_TEXT]).toBeUndefined()
    // 文章自己也是資料庫的一列，不能被當成列而清掉內容
    expect(result.block[POST].value.content).toEqual([DB_BLOCK])
  })

  it('hides unpublished posts when the blog database itself is embedded', () => {
    const sibling = uuid(71)
    const recordMap = createRecordMap({
      postContent: [DB_BLOCK],
      extraBlocks: {
        [sibling]: record({
          id: sibling,
          type: 'page',
          parent_id: DB,
          properties: {
            title: [['另一篇']],
            status: [['Published']],
            related: [['‣', [['p', DRAFT]]]]
          }
        })
      }
    })
    const query = recordMap.collection_query[DB][VIEW].collection_group_results
    query.blockIds.push(sibling)
    recordMap.block[DB_BLOCK].value.type = 'collection_view'
    recordMap.collection[DB].value.schema = { status: { name: 'status' } }
    recordMap.block[POST].value.properties.status = [['Published']]
    // 當篇文章也是其中一列，關聯到檢視外的已發布文章
    const outside = uuid(72)
    recordMap.block[POST].value.properties.related = [['‣', [['p', outside]]]]
    recordMap.block[outside] = record({
      id: outside,
      type: 'page',
      parent_id: DB,
      properties: { title: [['檢視外文章']], status: [['Published']] }
    })

    const result = pruneRecordMapForPost(recordMap, POST)

    expect(result.collection_query[DB][VIEW]).toEqual({
      collection_group_results: { blockIds: [POST, sibling] }
    })
    expect(result.block[sibling]).toBeDefined()
    expect(result.block[outside].value.properties).toEqual({ title: [['檢視外文章']] })
    expect(result.block[POST].value.content).toEqual([DB_BLOCK])
    expect(result.block[DRAFT]).toBeUndefined()
    expect(JSON.stringify(result)).not.toContain('草稿標題')
  })

  it('keeps row images when a view uses them as the card cover', () => {
    const image = uuid(40)
    const recordMap = createRecordMap({
      postContent: [DB_BLOCK],
      extraBlocks: { [image]: record({ id: image, type: 'image' }) }
    })
    recordMap.block[DB_BLOCK].value.type = 'collection_view'
    recordMap.block[DRAFT].value.parent_id = uuid(70)
    recordMap.block[DRAFT].value.content = [DRAFT_TEXT, image]
    recordMap.collection_view[VIEW].value.format = {
      gallery_cover: { type: 'page_content' }
    }

    const result = pruneRecordMapForPost(recordMap, POST)

    expect(result.block[DRAFT].value.content).toEqual([image])
    expect(result.block[image]).toBeDefined()
    expect(result.block[DRAFT_TEXT]).toBeUndefined()
  })

  it('starts from the first block when the post id is not in the map', () => {
    const result = pruneRecordMapForPost(createRecordMap(), 'unknown')
    expect(Object.keys(result.block)).toEqual([POST, TEXT, NESTED])
  })

  it('leaves missing record maps alone', () => {
    expect(pruneRecordMapForPost(null, POST)).toBeNull()
  })
})
