import KaTeX from 'katex'
import { memo, useMemo } from 'react'

const escapeHtml = text =>
  String(text).replace(/[&<>"]/g, char => `&#${char.charCodeAt(0)};`)

/**
 * 数学公式
 * @param {*} param0
 * @returns
 */
const TeX = ({
  children,
  math,
  block,
  errorColor,
  renderError,
  settings,
  as: asComponent,
  ...props
}) => {
  const Component = asComponent || (block ? 'div' : 'span')
  const content = (children ?? math)

  // 直接在算畫面時產生，伺服器輸出的 HTML 才有公式
  const state = useMemo(() => {
    try {
      const innerHtml = KaTeX.renderToString(content, {
        displayMode: true,
        errorColor,
        throwOnError: !!renderError,
        ...settings
      })

      return { innerHtml }
    } catch (error) {
      if (error instanceof KaTeX.ParseError || error instanceof TypeError) {
        if (renderError) {
          return { errorElement: renderError(error) }
        }
        return { innerHtml: escapeHtml(error.message) }
      }
      throw error
    }
  }, [block, content, errorColor, renderError, settings])

  if ('errorElement' in state) {
    return state.errorElement
  }

  return (
    <Component
      {...props}
      dangerouslySetInnerHTML={{ __html: state.innerHtml }}
    />
  )
}

export default memo(TeX)
