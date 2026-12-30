import { useGlobal } from '@/lib/global'
import throttle from 'lodash.throttle'
import { uuidToId } from 'notion-utils'
import { useCallback, useEffect, useRef, useState } from 'react'
import Progress from './Progress'

/**
 * 目录导航组件
 * @param toc
 * @returns {JSX.Element}
 * @constructor
 */
const Catalog = ({ toc }) => {
  const { locale } = useGlobal()
  // 监听滚动事件
  useEffect(() => {
    window.addEventListener('scroll', actionSectionScrollSpy, { passive: true })
    actionSectionScrollSpy()
    return () => {
      window.removeEventListener('scroll', actionSectionScrollSpy)
    }
  }, [])

  // 目录自动滚动
  const tRef = useRef(null)

  // 同步选中目录事件
  const [activeSection, setActiveSection] = useState(null)

  const throttleMs = 200
  const actionSectionScrollSpy = useCallback(
    throttle(() => {
      const sections = document.getElementsByClassName('notion-h')
      let prevBBox = null
      let currentSectionId = activeSection
      for (let i = 0; i < sections.length; ++i) {
        const section = sections[i]
        if (!section || !(section instanceof Element)) continue
        if (!currentSectionId) {
          currentSectionId = section.getAttribute('data-id')
        }
        const bbox = section.getBoundingClientRect()
        const prevHeight = prevBBox ? bbox.top - prevBBox.bottom : 0
        const offset = Math.max(150, prevHeight / 4)
        // GetBoundingClientRect returns values relative to viewport
        if (bbox.top - offset < 0) {
          currentSectionId = section.getAttribute('data-id')
          prevBBox = bbox
          continue
        }
        // No need to continue loop, if last element has been detected
        break
      }
      setActiveSection(currentSectionId)
    }, throttleMs)
  )

  // 把目前段落捲到目錄中間。量實際位置，標題換行、手機目錄較矮時也捲得準
  useEffect(() => {
    const box = tRef.current
    const item = box?.querySelector('.catalog-item.active')
    if (!item) return
    const boxRect = box.getBoundingClientRect()
    const itemRect = item.getBoundingClientRect()
    const top =
      box.scrollTop +
      (itemRect.top - boxRect.top) -
      (box.clientHeight - itemRect.height) / 2
    box.scrollTo({ top: Math.max(0, top), behavior: 'smooth' })
  }, [activeSection])

  // 无目录就直接返回空
  if (!toc || toc.length < 1) {
    return <></>
  }

  return (
    <div className='px-3 py-1'>
      <div className='section-heading mb-2 flex flex-nowrap justify-between'>
        <div className='section-heading-label'>
          <i className='section-heading-icon mr-2 fas fa-stream' />
          {locale.COMMON.TABLE_OF_CONTENTS}
        </div>
        <div className='section-heading-divider' />
      </div>
      <div className='w-full py-3'>
        <Progress />
      </div>
      <div
        className='overflow-y-auto max-h-36 lg:max-h-96 overscroll-none scroll-hidden'
        ref={tRef}>
        <nav className='h-full  text-black'>
          {toc.map(tocItem => {
            const id = uuidToId(tocItem.id)
            return (
              <a
                key={id}
                href={`#${id}`}
                className={`notion-table-of-contents-item-indent-level-${tocItem.indentLevel} catalog-item ${activeSection === id ? 'active' : ''}`}>
                <span>
                  {tocItem.text}
                </span>
              </a>
            )
          })}
        </nav>
      </div>
    </div>
  )
}

export default Catalog
