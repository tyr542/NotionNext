import { getBlockValue } from 'notion-utils'
import { useEffect, useRef } from 'react'
import { useNotionContext } from 'react-notion-x'

// 內文欄寬：手機寫 340px，三倍螢幕才會拿 1024 那張，不會拿到 2048
const CONTENT_SIZES =
  '(max-width: 440px) 340px, (max-width: 719px) calc(100vw - 40px), (max-width: 1023px) 672px, 800px'

// Notion 圖床只輸出固定幾級寬度：要求 640 得到 1024、1080 得到 2048（2026-12-30 實測）
const SMALL = { param: 640, actual: 1024 }
const LARGE = { param: 1080, actual: 2048 }

const withWidth = (url, width) => {
  const next = new URL(url)
  next.searchParams.set('width', width)
  return next.toString()
}

/**
 * 內文圖片要給瀏覽器挑的兩種大小；不是 Notion 圖床的圖就回傳 null，照原網址顯示
 */
export const buildContentSources = src => {
  let url
  try {
    url = new URL(src)
  } catch (error) {
    return null
  }
  if (!url.pathname.startsWith('/image/') || !url.searchParams.has('width')) {
    return null
  }
  const small = withWidth(url, SMALL.param)
  const large = withWidth(url, LARGE.param)
  return {
    src: large,
    srcSet: `${small} ${SMALL.actual}w, ${large} ${LARGE.actual}w`,
    sizes: CONTENT_SIZES
  }
}

const isImageBlock = (src, recordMap) => {
  try {
    const id = new URL(src).searchParams.get('id')
    return getBlockValue(recordMap?.block?.[id])?.type === 'image'
  } catch (error) {
    return false
  }
}

/**
 * 文章裡的圖片。Notion 記的寬度是編輯器裡拉的寬度（例如 321），照那個寬度要圖再放大到整欄就會糊；
 * 內文圖片改成給兩種大小讓瀏覽器挑。圖示、書籤縮圖照原本的網址。
 * 網址維持直連 Notion：那邊有快取，比繞自己網站的圖片代理快。
 */
export default function NotionImage({ src, alt, className, style, onLoad }) {
  const { recordMap } = useNotionContext()
  const imageRef = useRef(null)
  const sources = isImageBlock(src, recordMap) ? buildContentSources(src) : null

  // onLoad 會掛上點圖放大。圖片可能在 React 接手前就載完，這時不會再觸發 load，補叫一次
  useEffect(() => {
    const image = imageRef.current
    if (image?.complete && image.naturalWidth > 0) {
      onLoad?.({ target: image })
    }
  }, [onLoad])

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={imageRef}
      className={className}
      style={style}
      alt={alt}
      loading='lazy'
      decoding='async'
      onLoad={onLoad}
      // src 一定要排在 srcSet 後面：Safari 收到 src 就開始下載
      sizes={sources?.sizes}
      srcSet={sources?.srcSet}
      src={sources?.src || src}
      // 點圖放大用：有寫這個，大圖載入失敗時放大套件會退回原圖，不會卡在遮罩
      data-zoom-src={sources?.src}
    />
  )
}
