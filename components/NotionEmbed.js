import NotionTabs from '@/components/NotionTabs'
import { getHtmlArtifactTextLines } from '@/lib/utils/htmlArtifactText'
import { useEffect, useMemo, useRef, useState } from 'react'
import { NotionRenderer, useNotionContext } from 'react-notion-x'

export const HTML_ARTIFACT_RESIZE_MESSAGE = 'notion-next:html-artifact-resize'
export const HTML_ARTIFACT_MEASURE_MESSAGE = 'notion-next:html-artifact-measure'
export const HTML_ARTIFACT_MIN_HEIGHT = 32
export const HTML_ARTIFACT_MAX_HEIGHT = 4096
const HTML_ARTIFACT_DEFAULT_HEIGHT = 640

// 塞進 iframe 裡的小程式：量內容高度，回報給外層調整框高
const HTML_ARTIFACT_RESIZE_BRIDGE = `<script data-notion-next-auto-height>
(() => {
  if (window.__notionNextHtmlArtifactAutoHeight) return
  window.__notionNextHtmlArtifactAutoHeight = true

  const messageType = ${JSON.stringify(HTML_ARTIFACT_RESIZE_MESSAGE)}
  const measureMessageType = ${JSON.stringify(HTML_ARTIFACT_MEASURE_MESSAGE)}
  let frameId = null
  let lastHeight = 0

  const measure = () => {
    frameId = null
    const body = document.body
    if (!body) return

    const bodyRect = body.getBoundingClientRect()
    let contentTop = bodyRect.top
    let contentBottom = bodyRect.bottom

    for (const element of body.children) {
      const rect = element.getBoundingClientRect()
      if (rect.width === 0 && rect.height === 0) continue
      contentTop = Math.min(contentTop, rect.top)
      contentBottom = Math.max(contentBottom, rect.bottom)
    }

    const style = window.getComputedStyle(body)
    const marginTop = Number.parseFloat(style.marginTop) || 0
    const marginBottom = Number.parseFloat(style.marginBottom) || 0
    let height = contentBottom - contentTop + marginTop + marginBottom

    if (body.scrollHeight > window.innerHeight + 1) {
      height = Math.max(height, body.scrollHeight + marginTop + marginBottom)
    }

    height = Math.ceil(height)
    if (!Number.isFinite(height) || height <= 0 || height === lastHeight) return

    lastHeight = height
    window.parent.postMessage({ type: messageType, height }, '*')
  }

  const scheduleMeasure = () => {
    if (frameId !== null) return
    frameId = window.requestAnimationFrame(measure)
  }

  window.addEventListener('message', event => {
    if (event.source !== window.parent) return
    if (event.data?.type !== measureMessageType) return
    // 第一次回報時外層可能還沒開始聽，被問到就一定要重報，不能因為高度沒變就跳過
    lastHeight = 0
    scheduleMeasure()
  })

  const start = () => {
    if (!document.body) return

    if (typeof ResizeObserver === 'function') {
      const resizeObserver = new ResizeObserver(scheduleMeasure)
      resizeObserver.observe(document.body)
    }

    if (typeof MutationObserver === 'function') {
      const mutationObserver = new MutationObserver(scheduleMeasure)
      mutationObserver.observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true
      })
    }

    window.addEventListener('load', scheduleMeasure, true)
    document.fonts?.ready?.then(scheduleMeasure).catch(() => {})
    scheduleMeasure()
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true })
  } else {
    start()
  }
})()
</script>`

export const withHtmlArtifactResizeBridge = srcDoc => {
  if (typeof srcDoc !== 'string' || !srcDoc) return srcDoc

  const injectBeforeClosingTag = tagName => {
    const closingTagPattern = new RegExp(`</${tagName}\\s*>`, 'gi')
    let closingTagIndex = -1

    for (const match of srcDoc.matchAll(closingTagPattern)) {
      closingTagIndex = match.index
    }

    if (closingTagIndex < 0) return null
    return `${srcDoc.slice(
      0,
      closingTagIndex
    )}${HTML_ARTIFACT_RESIZE_BRIDGE}\n${srcDoc.slice(closingTagIndex)}`
  }

  const documentWithBridge =
    injectBeforeClosingTag('body') || injectBeforeClosingTag('html')

  if (documentWithBridge) return documentWithBridge
  return `${srcDoc}\n${HTML_ARTIFACT_RESIZE_BRIDGE}`
}

export const normalizeHtmlArtifactHeight = value => {
  const height = Number(value)
  if (!Number.isFinite(height) || height <= 0) return null

  return Math.min(
    HTML_ARTIFACT_MAX_HEIGHT,
    Math.max(HTML_ARTIFACT_MIN_HEIGHT, Math.ceil(height))
  )
}

/**
 * Notion 的 HTML 積木，放進隔離的 iframe（沒有 allow-same-origin，碰不到部落格本身）
 */
const HtmlArtifact = ({ block }) => {
  const iframeRef = useRef(null)
  const html = block.format.html_artifact_content
  const srcDoc = useMemo(() => withHtmlArtifactResizeBridge(html), [html])
  const textLines = useMemo(() => getHtmlArtifactTextLines(html), [html])
  const [height, setHeight] = useState(
    () =>
      normalizeHtmlArtifactHeight(block.format.block_height) ||
      HTML_ARTIFACT_DEFAULT_HEIGHT
  )

  const requestHeight = () => {
    iframeRef.current?.contentWindow?.postMessage(
      { type: HTML_ARTIFACT_MEASURE_MESSAGE },
      '*'
    )
  }

  useEffect(() => {
    const handleResizeMessage = event => {
      if (event.source !== iframeRef.current?.contentWindow) return
      if (event.data?.type !== HTML_ARTIFACT_RESIZE_MESSAGE) return

      const nextHeight = normalizeHtmlArtifactHeight(event.data.height)
      if (nextHeight !== null) setHeight(nextHeight)
    }

    window.addEventListener('message', handleResizeMessage)
    // iframe 可能比這段程式早載完，補量一次
    requestHeight()
    return () => window.removeEventListener('message', handleResizeMessage)
  }, [])

  // 附件抓不到或太大
  if (!srcDoc) return null

  return (
    <figure className='notion-asset-wrapper notion-asset-wrapper-embed'>
      <div style={{ height, position: 'relative', width: '100%' }}>
        <iframe
          ref={iframeRef}
          className='notion-asset-object-fit'
          srcDoc={srcDoc}
          title={block.properties?.title?.[0]?.[0] || 'Notion HTML block'}
          frameBorder='0'
          loading='lazy'
          onLoad={requestHeight}
          sandbox='allow-scripts allow-forms allow-popups'
        />
      </div>
      {/* 框內的字爬蟲不一定會讀，這裡放一份純文字；收合時原始碼裡仍然有 */}
      {textLines.length > 0 && (
        <details className='notion-html-text'>
          <summary>小工具文字版</summary>
          {textLines.map((line, index) => (
            <p key={index}>{line}</p>
          ))}
        </details>
      )}
    </figure>
  )
}

/**
 * 一般嵌入交回 react-notion-x 原本的畫法，寬度、對齊、說明文字才不會掉
 */
const DefaultEmbed = ({ block }) => {
  const { components, zoom, ...context } = useNotionContext()
  const defaultComponents = useMemo(() => {
    const { Embed, ...others } = components
    return others
  }, [components])

  return (
    <NotionRenderer
      {...context}
      components={defaultComponents}
      blockId={block.id}
      fullPage={false}
    />
  )
}

const NotionEmbed = ({ block }) => {
  switch (block?.format?.embed_variant) {
    case 'notion_tabs':
      return <NotionTabs block={block} />
    case 'html_artifact':
      return <HtmlArtifact block={block} />
    default:
      return <DefaultEmbed block={block} />
  }
}

export default NotionEmbed
