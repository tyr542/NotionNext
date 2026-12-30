import { siteConfig } from '@/lib/config'
import { toImageProxyUrl } from '@/lib/utils/imageProxy'
import Head from 'next/head'
import { useRef } from 'react'

/**
 * 圖片載入元件
 * priority=true → eager + preload + 走 image proxy
 * priority=false → 瀏覽器原生 loading="lazy"，不再用自製 IntersectionObserver
 *   （舊版 IO 在 viewport 跳躍式滾動時會漏觸發，導致圖片永遠停在 placeholder）
 *
 * @param {Object} [props]
 * @param {boolean} [props.priority]
 * @param {string} [props.id]
 * @param {string} [props.src]
 * @param {string} [props.alt]
 * @param {string} [props.placeholderSrc]
 * @param {string} [props.className]
 * @param {number|string} [props.width]
 * @param {number|string} [props.height]
 * @param {number} [props.imageMaxWidth]
 * @param {string} [props.sizes] 圖片在版面上的實際寬度（同 img 的 sizes）。有給才輸出 srcset，讓瀏覽器自己挑檔案大小
 * @param {string} [props.title]
 * @param {Function} [props.onLoad]
 * @param {Function} [props.onClick]
 * @param {Object} [props.style]
 */
export default function LazyImage({
  priority,
  id,
  src,
  alt,
  placeholderSrc,
  className,
  width,
  height,
  imageMaxWidth,
  sizes,
  title,
  onLoad,
  onClick,
  style
} = {}) {
  const maxWidth = imageMaxWidth || siteConfig('IMAGE_COMPRESS_WIDTH')
  const defaultPlaceholderSrc = siteConfig('IMG_LAZY_LOAD_PLACEHOLDER')
  // 有給 sizes 就把 src 固定在 maxWidth（不管有沒有 srcset）：伺服器與瀏覽器算出同一個網址，
  // 才不會先載一張大圖、又預載一張小圖
  const srcSet = sizes ? buildSrcSet(src, maxWidth) : undefined
  const sizedSrc = sizes
    ? setImageWidth(src, maxWidth)
    : resizeImageForViewport(src, maxWidth)
  // 所有 Notion 圖都走 /api/image proxy；非 Notion URL toImageProxyUrl 會原樣返回。
  // 原本只有 priority=true 走 proxy，導致非 priority（LOGO、第 3 篇之後封面）直接打
  // notion.so/image/... 被 Notion 的 hotlink 防護擋掉。
  const finalSrc = toImageProxyUrl(sizedSrc)
  const imageRef = useRef(null)

  const handleImageLoaded = () => {
    if (typeof onLoad === 'function') {
      onLoad()
    }
  }

  const handleImageError = () => {
    if (!imageRef.current) return
    // srcset 優先於 src，不拿掉就看不到備用圖
    imageRef.current.removeAttribute('srcset')
    if (placeholderSrc && imageRef.current.src !== placeholderSrc) {
      imageRef.current.src = placeholderSrc
    } else if (defaultPlaceholderSrc) {
      imageRef.current.src = defaultPlaceholderSrc
    }
  }

  if (!src) {
    return null
  }

  const imgProps = {
    ref: imageRef,
    'data-src': src,
    // 裝飾用的圖可以傳空字串，報讀器會略過
    alt: alt ?? 'Lazy loaded image',
    onLoad: handleImageLoaded,
    onError: handleImageError,
    className: className || '',
    style,
    width: width || 'auto',
    height: height || 'auto',
    onClick,
    loading: priority ? 'eager' : 'lazy',
    decoding: 'async',
    fetchpriority: priority ? 'high' : 'auto'
  }

  if (srcSet) {
    imgProps.srcSet = srcSet
    imgProps.sizes = sizes
  }
  if (id) imgProps.id = id
  if (title) imgProps.title = title
  // src 一定要最後設：Safari 收到 src 就開始下載，srcset 晚到會再載一張
  imgProps.src = finalSrc || defaultPlaceholderSrc

  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img {...imgProps} />
      {priority && finalSrc && (
        <Head>
          <link
            rel='preload'
            as='image'
            // 有 srcset 就不給 href，看不懂 imagesrcset 的舊瀏覽器才不會多載一張
            href={srcSet ? undefined : finalSrc}
            imageSrcSet={srcSet}
            imageSizes={srcSet ? sizes : undefined}
            fetchpriority='high'
          />
        </Head>
      )}
    </>
  )
}

const resizeImageForViewport = (src, maxWidth) => {
  if (!src) {
    return null
  }

  const screenWidth = Math.min(
    (typeof window !== 'undefined' && window?.screen?.width) || maxWidth,
    maxWidth
  )

  return setImageWidth(src, screenWidth)
}

const setImageWidth = (src, width) => {
  try {
    const url = new URL(src)

    if (url.searchParams.has('width')) {
      url.searchParams.set('width', width)
      return url.toString()
    }

    if (url.searchParams.has('w')) {
      url.searchParams.set('w', width)
      return url.toString()
    }

    if (url.pathname.startsWith('/image/')) {
      url.searchParams.set('width', width)
      url.searchParams.set('cache', 'v2')
      return url.toString()
    }
  } catch (error) {
    return src
  }

  return src
}

// Notion 圖床只輸出固定幾級寬度：要求 480 得到 512、640 得到 1024、1080 得到 2048（2026-12-30 實測）
const NOTION_WIDTH_STEPS = [
  [480, 512],
  [640, 1024],
  [1080, 2048]
]

const buildSrcSet = (src, maxWidth) => {
  // toImageProxyUrl 只改寫 Notion 圖；其他圖床的寬度級距不同，維持單一網址
  if (!src || toImageProxyUrl(src) === src) return undefined
  const candidates = NOTION_WIDTH_STEPS.filter(
    ([param]) => param <= maxWidth
  ).map(([param, actual]) => [setImageWidth(src, param), actual])
  // 網址不能改寬度時每個候選都一樣，給 srcset 沒有意義
  if (new Set(candidates.map(([url]) => url)).size < 2) return undefined
  return candidates
    .map(([url, actual]) => `${toImageProxyUrl(url)} ${actual}w`)
    .join(', ')
}
