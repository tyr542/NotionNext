import { loadExternalResource } from '@/lib/utils'
import { useRouter } from 'next/router'
import { useEffect } from 'react'

const prefersReducedMotion = () =>
  !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * 已經在畫面上的元素拿掉動畫標記
 * aos.css 一套用就會把有標記的元素變透明，不先拿掉，讀者會看到卡片出現、消失、再淡入
 */
export const skipVisibleElements = () => {
  document.querySelectorAll('[data-aos]').forEach(element => {
    if (element.getBoundingClientRect().top < window.innerHeight) {
      element.removeAttribute('data-aos')
    }
  })
}

const initAOS = async () => {
  // 已載入過就不重來，換頁後新增的卡片由 AOS 自己的 MutationObserver 接手
  if (window.AOS || prefersReducedMotion()) return
  // 文章頁沒有動畫卡片，整套不載
  if (!document.querySelector('[data-aos]')) return

  try {
    await loadExternalResource('/js/aos.js', 'js')
    skipVisibleElements()
    await loadExternalResource('/css/aos.css', 'css')
    window.AOS?.init({ debounceDelay: 100, throttleDelay: 120, once: true })
  } catch (error) {
    console.warn('[AOS] load failed:', error)
  }
}

/**
 * 載入滾動動畫，等瀏覽器有空才載，不跟首屏搶資源
 * https://michalsnik.github.io/aos/
 */
export default function AOSAnimation() {
  const { asPath } = useRouter()

  useEffect(() => {
    if (window.requestIdleCallback) {
      const id = window.requestIdleCallback(initAOS, { timeout: 3000 })
      return () => window.cancelIdleCallback(id)
    }
    const id = window.setTimeout(initAOS, 2000)
    return () => window.clearTimeout(id)
  }, [asPath])

  return null
}
