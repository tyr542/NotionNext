import { getBlockTitle } from 'notion-utils'
import { useEffect, useRef } from 'react'
import { Text } from 'react-notion-x'

const DEFAULT_LANGUAGE = 'typescript'
const LANGUAGE_ALIAS = { 'c++': 'cpp', 'f#': 'fsharp' }

/**
 * 文章裡的程式碼框。取代 react-notion-x 的 Code：那支一載入就連帶載入 prismjs，只能在瀏覽器跑，
 * 爬蟲抓到的網頁就沒有程式碼。這裡先把文字直接寫進 HTML，上色等瀏覽器載入後再補；
 * 複製鈕與折疊由 PrismMac 處理。
 */
export default function NotionCode({ block, defaultLanguage, className }) {
  const codeRef = useRef(null)
  const content = getBlockTitle(block, null)
  const name = (
    block?.properties?.language?.[0]?.[0] ||
    defaultLanguage ||
    DEFAULT_LANGUAGE
  ).toLowerCase()
  const language = LANGUAGE_ALIAS[name] || name
  const caption = block?.properties?.caption

  useEffect(() => {
    let cancelled = false
    import('@/lib/plugins/prismLanguages')
      .then(({ default: prism }) => {
        if (!cancelled && codeRef.current) {
          prism.highlightElement(codeRef.current)
        }
      })
      .catch(error => console.warn('prismjs highlight error', error))
    return () => {
      cancelled = true
    }
  }, [])

  // 外面多包一層：PrismMac 會把 pre 搬進折疊框，換頁時 React 移除的是這層，才不會找不到節點
  return (
    <div className='notion-code-block w-full'>
      <pre
        className={['notion-code', `language-${language}`, className]
          .filter(Boolean)
          .join(' ')}
        tabIndex={0}>
        <code className={`language-${language}`} ref={codeRef}>
          {content}
        </code>
      </pre>
      {caption && (
        <figcaption className='notion-asset-caption'>
          <Text value={caption} block={block} />
        </figcaption>
      )}
    </div>
  )
}
