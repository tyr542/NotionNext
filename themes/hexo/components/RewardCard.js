import LazyImage from '@/components/LazyImage'
import { siteConfig } from '@/lib/config'
import { useGlobal } from '@/lib/global'

/**
 * 結尾卡：文章底部的兩個邀請，請喝咖啡（順便點菜）與訂閱電子報
 * 樣式在 public/css/custom.css 的 15.5
 * @returns {JSX.Element}
 */
export default function RewardCard() {
  const { siteInfo } = useGlobal()
  const supportLink =
    siteConfig('CONTACT_PORTALY_SUPPORT') ||
    'https://portaly.cc/gyozalab/support'
  const newsletterLink = siteConfig('CONTACT_NEWSLETTER')

  return (
    <section className='reward-card'>
      {siteInfo?.icon && (
        <LazyImage
          src={siteInfo.icon}
          alt=''
          className='reward-card-face'
          width={58}
          height={58}
          imageMaxWidth={192}
          sizes='58px'
        />
      )}
      <h3 className='reward-card-title'>
        <span>欸，這篇有幫到你嗎？</span>
      </h3>
      <div className='reward-card-options'>
        <div className='reward-card-option'>
          <div className='reward-card-name'>請煎餃喝咖啡 ☕</div>
          <p className='reward-card-desc'>歡迎留言點菜，心誠則靈。</p>
          <a
            href={supportLink}
            target='_blank'
            rel='noreferrer'
            className='reward-card-btn is-primary'>
            走，請你喝一杯
          </a>
        </div>
        {newsletterLink && (
          <div className='reward-card-option'>
            <div className='reward-card-name'>訂閱電子報</div>
            <p className='reward-card-desc'>有酷東西，馬上寄信告訴你～</p>
            <a
              href={newsletterLink}
              target='_blank'
              rel='noreferrer'
              className='reward-card-btn'>
              有新文章記得通知我
            </a>
          </div>
        )}
      </div>
    </section>
  )
}
