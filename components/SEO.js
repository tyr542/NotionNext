import { siteConfig } from '@/lib/config'
import { extractFAQSchema } from '@/lib/db/notion/extractFAQSchema'
import { useGlobal } from '@/lib/global'
import { loadExternalResource } from '@/lib/utils'
import {
  describeOptions,
  describePosts,
  isNoindexPage,
  listSlug,
  pageSuffix,
  toAbsoluteUrl
} from '@/lib/utils/listPageSeo'
import Head from 'next/head'
import { useRouter } from 'next/router'
import { useEffect, useMemo } from 'react'

/**
 * 页面的Head头，有用于SEO
 * @param {*} param0
 * @returns
 */
const SEO = props => {
  const { children, siteInfo, post, NOTION_CONFIG } = props
  const PATH = siteConfig('PATH')
  const LINK = siteConfig('LINK')
  const SUB_PATH = siteConfig('SUB_PATH', '')
  let url = PATH?.length ? `${LINK}/${SUB_PATH}` : LINK
  let image
  const router = useRouter()
  const meta = getSEOMeta(props, router, useGlobal()?.locale)
  const webFontUrl = siteConfig('FONT_URL')

  useEffect(() => {
    // 使用WebFontLoader字体加载
    loadExternalResource(
      'https://cdnjs.cloudflare.com/ajax/libs/webfont/1.6.28/webfontloader.js',
      'js'
    ).then(url => {
      const WebFont = window?.WebFont
      if (WebFont) {
        // console.log('LoadWebFont', webFontUrl)
        WebFont.load({
          custom: {
            // families: ['"LXGW WenKai"'],
            urls: webFontUrl
          }
        })
      }
    })
  }, [])

  // SEO关键词
  const KEYWORDS = siteConfig('KEYWORDS')
  let keywords = meta?.tags || KEYWORDS
  if (post?.tags && post?.tags?.length > 0) {
    keywords = post?.tags?.join(',')
  }
  if (meta) {
    url = `${url}/${meta.slug ?? ''}`
    image = toAbsoluteUrl(meta.image, LINK) || `${LINK}/bg_image.jpg`
  }
  // 404、登入流程沒有自己的網址，不宣告標準網址（之前會變成 /undefined）
  const hasCanonical = typeof meta?.slug === 'string'
  const noindex = isNoindexPage(router.route, props)
  const TITLE = siteConfig('TITLE')
  const title = meta?.title || TITLE
  const description = meta?.description || `${siteInfo?.description}`
  // Open Graph 只认 article / website，Notion 的 Post 类型要转成 article
  const type = meta?.type === 'Post' ? 'article' : 'website'
  const TWITTER_SITE = siteConfig('TWITTER_SITE', null)
  const TWITTER_CREATOR = siteConfig('TWITTER_CREATOR', null)
  const lang = siteConfig('LANG').replace('-', '_') // Facebook OpenGraph 要 zh_CN 這樣的格式才抓得到語言
  const category = meta?.category || KEYWORDS // section 主要是像是 category 這樣的分類，Facebook 用這個來抓連結的分類
  const favicon = siteConfig('BLOG_FAVICON')
  const BACKGROUND_DARK = siteConfig('BACKGROUND_DARK', '', NOTION_CONFIG)

  const SEO_BAIDU_SITE_VERIFICATION = siteConfig(
    'SEO_BAIDU_SITE_VERIFICATION',
    null,
    NOTION_CONFIG
  )

  const SEO_GOOGLE_SITE_VERIFICATION = siteConfig(
    'SEO_GOOGLE_SITE_VERIFICATION',
    null,
    NOTION_CONFIG
  )

  const BLOG_FAVICON = siteConfig('BLOG_FAVICON', null, NOTION_CONFIG)

  const COMMENT_WEBMENTION_ENABLE = siteConfig(
    'COMMENT_WEBMENTION_ENABLE',
    null,
    NOTION_CONFIG
  )

  const COMMENT_WEBMENTION_HOSTNAME = siteConfig(
    'COMMENT_WEBMENTION_HOSTNAME',
    null,
    NOTION_CONFIG
  )
  const COMMENT_WEBMENTION_AUTH = siteConfig(
    'COMMENT_WEBMENTION_AUTH',
    null,
    NOTION_CONFIG
  )
  const ANALYTICS_BUSUANZI_ENABLE = siteConfig(
    'ANALYTICS_BUSUANZI_ENABLE',
    null,
    NOTION_CONFIG
  )

  const FACEBOOK_PAGE = siteConfig('FACEBOOK_PAGE', null, NOTION_CONFIG)

  const AUTHOR = siteConfig('AUTHOR')

  // FAQ Schema 自動化：文章頁若偵測到「常見問題」區塊，產生 FAQPage 結構化資料
  const faqSchema = useMemo(
    () => (post?.blockMap ? extractFAQSchema(post) : null),
    [post?.id]
  )

  return (
    <Head>
      <link rel='icon' href={favicon} />
      {hasCanonical && <link rel='canonical' href={url} />}
      <title>{title}</title>
      <meta name='theme-color' content={BACKGROUND_DARK} />
      <meta
        name='viewport'
        content='width=device-width, initial-scale=1.0, maximum-scale=5.0, minimum-scale=1.0'
      />
      <meta
        name='robots'
        content={
          noindex
            ? 'noindex, follow'
            : 'follow, index, max-snippet:-1, max-image-preview:large, max-video-preview:-1'
        }
      />
      <meta charSet='UTF-8' />
      <meta name='format-detection' content='telephone=no' />
      <meta name='mobile-web-app-capable' content='yes' />
      <meta name='apple-mobile-web-app-capable' content='yes' />
      <meta name='apple-mobile-web-app-status-bar-style' content='default' />
      <meta name='apple-mobile-web-app-title' content={title} />

      {/* 搜索引擎验证 */}
      {SEO_GOOGLE_SITE_VERIFICATION && (
        <meta
          name='google-site-verification'
          content={SEO_GOOGLE_SITE_VERIFICATION}
        />
      )}
      {SEO_BAIDU_SITE_VERIFICATION && (
        <meta
          name='baidu-site-verification'
          content={SEO_BAIDU_SITE_VERIFICATION}
        />
      )}
      <meta name="msvalidate.01" content="6048EFE071CE66119E2DBF256B6D96C3" />

      {/* 基础SEO元数据 */}
      <meta name='keywords' content={keywords} />
      <meta name='description' content={description} />
      <meta name='author' content={AUTHOR} />
      <meta name='generator' content='NotionNext' />

      {/* 语言和地区 */}
      <meta httpEquiv='content-language' content={siteConfig('LANG')} />
      <meta name='geo.region' content={siteConfig('GEO_REGION', 'TW')} />
      <meta name='geo.country' content={siteConfig('GEO_COUNTRY', 'TW')} />
      {/* Open Graph 元数据 */}
      <meta property='og:locale' content={lang} />
      <meta property='og:title' content={title} />
      <meta property='og:description' content={description} />
      <meta property='og:url' content={url} />
      <meta property='og:image' content={image} />
      <meta property='og:image:width' content='1200' />
      <meta property='og:image:height' content='630' />
      <meta property='og:image:alt' content={title} />
      <meta property='og:site_name' content={siteConfig('TITLE')} />
      <meta property='og:type' content={type} />

      {/* Twitter Card 元数据 */}
      <meta name='twitter:card' content='summary_large_image' />
      {TWITTER_SITE && <meta name='twitter:site' content={TWITTER_SITE} />}
      {TWITTER_CREATOR && (
        <meta name='twitter:creator' content={TWITTER_CREATOR} />
      )}
      <meta name='twitter:title' content={title} />
      <meta name='twitter:description' content={description} />
      <meta name='twitter:image' content={image} />
      <meta name='twitter:image:alt' content={title} />

      <link rel='icon' href={BLOG_FAVICON} />

      {COMMENT_WEBMENTION_ENABLE && (
        <>
          <link
            rel='webmention'
            href={`https://webmention.io/${COMMENT_WEBMENTION_HOSTNAME}/webmention`}
          />
          <link
            rel='pingback'
            href={`https://webmention.io/${COMMENT_WEBMENTION_HOSTNAME}/xmlrpc`}
          />
          {COMMENT_WEBMENTION_AUTH && (
            <link href={COMMENT_WEBMENTION_AUTH} rel='me' />
          )}
        </>
      )}

      {ANALYTICS_BUSUANZI_ENABLE && (
        <meta name='referrer' content='no-referrer-when-downgrade' />
      )}
      {/* 文章特定元数据 */}
      {meta?.type === 'Post' && (
        <>
          <meta property='article:published_time' content={meta.publishDay} />
          <meta property='article:modified_time' content={meta.lastEditedDay} />
          <meta property='article:author' content={AUTHOR} />
          <meta property='article:section' content={category} />
          <meta property='article:tag' content={keywords} />
          <meta property='article:publisher' content={FACEBOOK_PAGE} />
        </>
      )}

      {/* 结构化数据 */}
      <script
        type='application/ld+json'
        dangerouslySetInnerHTML={{
          __html: toJsonLd(generateStructuredData(meta, siteInfo, url, image, AUTHOR))
        }}
      />

      {/* FAQ 结构化数据（FAQPage），由文章内「常见问题」区块自动生成 */}
      {faqSchema && (
        <script
          type='application/ld+json'
          dangerouslySetInnerHTML={{ __html: toJsonLd(faqSchema) }}
        />
      )}

      {/* DNS预取和预连接 */}
      <link rel='dns-prefetch' href='//fonts.googleapis.com' />
      <link rel='dns-prefetch' href='//www.google-analytics.com' />
      <link rel='dns-prefetch' href='//www.googletagmanager.com' />
      <link rel='preconnect' href='https://fonts.gstatic.com' crossOrigin='anonymous' />
      <link rel='preconnect' href='https://www.notion.so' />
      <link rel='preconnect' href='https://img.notionusercontent.com' />

      {children}
    </Head>
  )
}

/**
 * 生成结构化数据
 * @param {*} meta
 * @param {*} siteInfo
 * @param {*} url
 * @param {*} image
 * @param {*} author
 * @returns
 */
const generateStructuredData = (meta, siteInfo, url, image, author) => {
  // 作者的社群連結（sameAs），用於 E-E-A-T 和 AI 交叉驗證
  const authorSameAs = [
    siteConfig('CONTACT_WEIBO', ''),
    siteConfig('CONTACT_TWITTER', ''),
    siteConfig('CONTACT_GITHUB', ''),
    siteConfig('CONTACT_LINKEDIN', ''),
    siteConfig('CONTACT_INSTAGRAM', ''),
    siteConfig('CONTACT_YOUTUBE', ''),
    siteConfig('CONTACT_PORTALY', '')
  ].filter(link => link && link.length > 0)

  const authorSchema = {
    '@type': 'Person',
    name: author,
    url: siteConfig('LINK'),
    ...(authorSameAs.length > 0 && { sameAs: authorSameAs })
  }

  const baseData = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: siteInfo?.title,
    description: siteInfo?.description,
    url: siteConfig('LINK'),
    author: authorSchema,
    publisher: {
      '@type': 'Organization',
      name: siteInfo?.title,
      logo: {
        '@type': 'ImageObject',
        url: siteInfo?.icon
      }
    }
  }

  // 如果是文章页面，添加文章结构化数据
  if (meta?.type === 'Post') {
    return {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: meta.title,
      description: meta.description,
      image: image,
      url: url,
      datePublished: meta.publishDay,
      dateModified: meta.lastEditedDay || meta.publishDay,
      author: authorSchema,
      publisher: {
        '@type': 'Organization',
        name: siteInfo?.title,
        logo: {
          '@type': 'ImageObject',
          url: siteInfo?.icon
        }
      },
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': url
      },
      keywords: meta.tags?.join(', '),
      articleSection: meta.category
    }
  }

  return baseData
}

/**
 * 输出到 <script type="application/ld+json"> 的 JSON，跳脱 < 避免内容里的 </script> 提前结束标签
 * @param {*} data
 * @returns {string}
 */
const toJsonLd = data => JSON.stringify(data).replace(/</g, '\\u003c')

/**
 * 转成 ISO 8601 时间，结构化数据与 article:*_time 需要这个格式
 * @param {number|string|Date} value
 * @returns {string|undefined}
 */
const toIsoTime = value => {
  if (!value) return undefined
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}

/**
 * 获取SEO信息
 * @param {*} props
 * @param {*} router
 */
const getSEOMeta = (props, router, locale) => {
  const { post, posts, postCount, siteInfo, tag, category, page } = props
  const siteDescription = `${siteInfo?.description}`
  const keyword = router?.query?.s

  const TITLE = siteConfig('TITLE')
  switch (router.route) {
    case '/':
      return {
        title: `${siteInfo?.title} | ${siteInfo?.description}`,
        description: `${siteInfo?.description}`,
        image: `${siteInfo?.pageCover}`,
        slug: '',
        type: 'website'
      }
    case '/archive':
      return {
        title: `${locale.NAV.ARCHIVE} | ${siteInfo?.title}`,
        description:
          describePosts('照時間排列的文章列表，', posts, postCount) ||
          siteDescription,
        image: `${siteInfo?.pageCover}`,
        slug: 'archive',
        type: 'website'
      }
    case '/page/[page]':
      return {
        title: `所有文章${pageSuffix(page)} | ${siteInfo?.title}`,
        description:
          describePosts(`文章列表第 ${page} 頁，`, posts, postCount) ||
          siteDescription,
        image: `${siteInfo?.pageCover}`,
        slug: listSlug('', '', page),
        type: 'website'
      }
    case '/category/[category]':
    case '/category/[category]/page/[page]':
      return {
        title: `${category}${pageSuffix(page)} | ${locale.COMMON.CATEGORY} | ${siteInfo?.title}`,
        description:
          describePosts(
            `分類「${category}」${pageSuffix(page)}`,
            posts,
            postCount
          ) || siteDescription,
        slug: listSlug('category', category, page),
        image: `${siteInfo?.pageCover}`,
        type: 'website'
      }
    case '/tag/[tag]':
    case '/tag/[tag]/page/[page]':
      return {
        title: `${tag}${pageSuffix(page)} | ${locale.COMMON.TAGS} | ${siteInfo?.title}`,
        description:
          describePosts(`標籤「${tag}」${pageSuffix(page)}`, posts, postCount) ||
          siteDescription,
        image: `${siteInfo?.pageCover}`,
        slug: listSlug('tag', tag, page),
        type: 'website'
      }
    case '/search':
      return {
        title: `${keyword || ''}${keyword ? ' | ' : ''}${locale.NAV.SEARCH} | ${siteInfo?.title}`,
        description: `${siteInfo?.description}`,
        image: `${siteInfo?.pageCover}`,
        slug: 'search',
        type: 'website'
      }
    case '/search/[keyword]':
    case '/search/[keyword]/page/[page]':
      return {
        title: `${keyword || ''}${keyword ? ' | ' : ''}${locale.NAV.SEARCH} | ${siteInfo?.title}`,
        description: TITLE,
        image: `${siteInfo?.pageCover}`,
        slug: 'search/' + (keyword || ''),
        type: 'website'
      }
    case '/404':
      return {
        title: `${siteInfo?.title} | ${locale.NAV.PAGE_NOT_FOUND}`,
        image: `${siteInfo?.pageCover}`
      }
    case '/tag':
      return {
        title: `${locale.COMMON.TAGS} | ${siteInfo?.title}`,
        description:
          describeOptions('用標籤找文章', props.tagOptions) || siteDescription,
        image: `${siteInfo?.pageCover}`,
        slug: 'tag',
        type: 'website'
      }
    case '/category':
      return {
        title: `${locale.COMMON.CATEGORY} | ${siteInfo?.title}`,
        description:
          describeOptions('用分類找文章', props.categoryOptions) ||
          siteDescription,
        image: `${siteInfo?.pageCover}`,
        slug: 'category',
        type: 'website'
      }
    default:
      return {
        title: post
          ? `${post?.title} | ${siteInfo?.title}`
          : `${siteInfo?.title} | loading`,
        description: post?.summary,
        type: post?.type,
        slug: post?.slug,
        image: post?.pageCoverThumbnail || `${siteInfo?.pageCover}`,
        // category 是字串，舊寫法 [0] 只取到第一個字
        category: Array.isArray(post?.category)
          ? post.category[0]
          : post?.category,
        tags: post?.tags,
        publishDay: toIsoTime(post?.publishDate),
        lastEditedDay: toIsoTime(post?.lastEditedDate) || toIsoTime(post?.publishDate)
      }
  }
}

export default SEO
